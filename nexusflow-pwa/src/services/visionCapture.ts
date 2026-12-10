import { Attachment, Project, VisionCaptureCategory, VisionCaptureItem } from '../types';
import { API_TIMEOUT_PRO_MS } from '../config/runtimeConfig';
import { compressImageFile, parseGeminiJsonResponse } from './aiRouter';
import { formatNow } from './storage';

export interface GeneralVisionAnalysisResult {
  ok: boolean;
  item: VisionCaptureItem;
  usedFallback: boolean;
  notice?: string;
}

export type ChatPhotoAutoCategory =
  | 'receipt'
  | 'nameplate'
  | 'sketch'
  | 'site_photo'
  | 'general';

export interface ChatPhotoAutoAnalysis {
  ok: boolean;
  usedFallback: boolean;
  category: ChatPhotoAutoCategory;
  categoryLabel: string;
  title: string;
  summary: string;
  extractedSpecs: string[];
  suggestedTaskTitle?: string;
  suggestedCartItems?: string[];
  receiptDraft?: {
    storeName: string;
    purchaseDate: string;
    totalAmount: string;
    netAmount?: number;
    vatAmount?: number;
    vatRate?: number;
    category?: string;
    items: Array<{ title: string; quantity: string; price: string }>;
  };
  thumbnailDataUrl?: string;
  modelUsed?: string;
  error?: string;
}

const CATEGORY_LABELS: Record<VisionCaptureCategory, string> = {
  nameplate: 'Typenschild',
  sketch: 'Skizze',
  'site-photo': 'Baustellen-Foto'
};

const CHAT_AUTO_CATEGORY_LABELS: Record<ChatPhotoAutoCategory, string> = {
  receipt: 'Beleg / Rechnung',
  nameplate: 'Typenschild / Technik',
  sketch: 'Skizze / Plan',
  site_photo: 'Baustellen- / Werkstatt-Foto',
  general: 'Foto-Notiz'
};

const GENERAL_VISION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: {
      type: 'STRING',
      description: 'Klarer, präziser Titel (z. B. Gerät/Bauteil/Skizze, max. 8 Wörter)'
    },
    summary: {
      type: 'STRING',
      description: 'Kurze fachliche Zusammenfassung des Bildinhalts (1-3 Sätze)'
    },
    extractedSpecs: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description:
        'Konkrete technische Daten, Modellnummern, Volt/Watt/Ampere, Maße oder Materialangaben'
    },
    suggestedTaskTitle: {
      type: 'STRING',
      description: 'Optionaler kurzer Aufgabenvorschlag (max. 6 Wörter), falls Handlungsbedarf erkennbar'
    },
    suggestedCartItems: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: 'Optionale erkannte benötigte Teile/Materialien für die Einkaufsliste'
    }
  },
  required: ['title', 'summary', 'extractedSpecs']
};

const CHAT_AUTO_VISION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    category: {
      type: 'STRING',
      enum: ['receipt', 'nameplate', 'sketch', 'site_photo', 'general'],
      description:
        'Automatische Bildklassifikation: receipt (Kassenbon/Rechnung/Quittung), nameplate (Typenschild/Geräteschild/Etikett), sketch (Skizze/Bauplan/Maßzeichnung), site_photo (Baustelle/Werkstatt/Montage/Schaden), general (Sonstiges).'
    },
    title: {
      type: 'STRING',
      description: 'Kurzer prägnanter Titel auf Deutsch (max. 8 Wörter)'
    },
    summary: {
      type: 'STRING',
      description: 'Verständliche, ruhige Zusammenfassung aller wichtigen Bildinhalte auf Deutsch (2-4 Sätze)'
    },
    extractedSpecs: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description:
        'Strukturierte Stichpunkte (Maße, Seriennummer, Modell, Leistung, Materialien, Betrag, offene Punkte)'
    },
    suggestedTaskTitle: {
      type: 'STRING',
      description: 'Optionaler kurzer To-do-Vorschlag (max. 6 Wörter), falls sinnvoll'
    },
    suggestedCartItems: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: 'Optionale benötigte Materialien/Teile für den Einkaufswagen'
    },
    receiptData: {
      type: 'OBJECT',
      description: 'Nur ausfüllen wenn category === "receipt"',
      properties: {
        storeName: { type: 'STRING' },
        purchaseDate: { type: 'STRING' },
        totalAmount: { type: 'STRING' },
        netAmount: { type: 'NUMBER' },
        vatAmount: { type: 'NUMBER' },
        vatRate: { type: 'NUMBER' },
        receiptCategory: { type: 'STRING' },
        items: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING' },
              quantity: { type: 'STRING' },
              price: { type: 'STRING' }
            }
          }
        }
      }
    }
  },
  required: ['category', 'title', 'summary', 'extractedSpecs']
};

export function getVisionCategoryLabel(category: VisionCaptureCategory): string {
  return CATEGORY_LABELS[category] || 'Foto';
}

export function getChatPhotoCategoryLabel(category: ChatPhotoAutoCategory): string {
  return CHAT_AUTO_CATEGORY_LABELS[category] || 'Foto';
}

async function createThumbnailDataUrl(sourceDataUrl: string, maxDim = 480): Promise<string | undefined> {
  if (!sourceDataUrl || typeof document === 'undefined') return undefined;
  if (sourceDataUrl.startsWith('data:image/svg+xml')) {
    return sourceDataUrl.length <= 80_000 ? sourceDataUrl : undefined;
  }
  if (!sourceDataUrl.startsWith('data:image/')) return undefined;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (!width || !height) {
          resolve(sourceDataUrl.length <= 140_000 ? sourceDataUrl : undefined);
          return;
        }
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.max(1, Math.round((height * maxDim) / width));
            width = maxDim;
          } else {
            width = Math.max(1, Math.round((width * maxDim) / height));
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(sourceDataUrl.length <= 140_000 ? sourceDataUrl : undefined);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      } catch {
        resolve(sourceDataUrl.length <= 140_000 ? sourceDataUrl : undefined);
      }
    };
    img.onerror = () => {
      resolve(sourceDataUrl.length <= 140_000 ? sourceDataUrl : undefined);
    };
    img.src = sourceDataUrl;
  });
}

function buildFallbackCapture(
  category: VisionCaptureCategory,
  userHint: string,
  activeProject: Project,
  fileName: string,
  thumbnailDataUrl?: string,
  notice?: string
): GeneralVisionAnalysisResult {
  const cleanHint = userHint.trim();
  const catLabel = getVisionCategoryLabel(category);
  const cleanFileName = fileName.replace(/\.[a-z0-9]+$/i, '').trim();
  const title = cleanHint || (cleanFileName ? `${catLabel}: ${cleanFileName}` : `${catLabel}-Aufnahme`);

  const specs: string[] = [`Kategorie: ${catLabel}`];
  if (cleanHint) {
    specs.push(`Kontext: ${cleanHint}`);
  }
  specs.push('Offline-Ablage (ohne Live-KI)');

  return {
    ok: true,
    usedFallback: true,
    notice:
      notice ||
      'Offline-Fallback aktiv: Foto & Kontext wurden sicher im Projekt abgelegt.',
    item: {
      id: `vis-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      projectId: activeProject.id,
      category,
      title,
      summary: cleanHint
        ? `Lokale ${catLabel}-Notiz zu „${cleanHint}“ im Projekt ${activeProject.name} gesichert.`
        : `Lokales ${catLabel} im Projekt ${activeProject.name} ohne API-Analyse gesichert.`,
      extractedSpecs: specs,
      ...(cleanHint ? { suggestedTaskTitle: `${catLabel} prüfen: ${cleanHint.slice(0, 28)}` } : {}),
      ...(thumbnailDataUrl ? { thumbnailDataUrl } : {}),
      createdAt: formatNow()
    }
  };
}

export async function analyzeGeneralImageWithGemini(
  file: File,
  category: VisionCaptureCategory,
  userHint: string,
  activeProject: Project,
  apiKey: string
): Promise<GeneralVisionAnalysisResult> {
  const { dataUrl } = await compressImageFile(file);
  const thumbnailDataUrl = await createThumbnailDataUrl(dataUrl, 480);

  const cleanKey = (apiKey || '').trim();
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;

  if (!cleanKey) {
    return buildFallbackCapture(
      category,
      userHint,
      activeProject,
      file.name,
      thumbnailDataUrl,
      'Kein Gemini API-Key hinterlegt – Foto & Notiz im Offline-Modus gesichert.'
    );
  }

  if (!isOnline) {
    return buildFallbackCapture(
      category,
      userHint,
      activeProject,
      file.name,
      thumbnailDataUrl,
      'Funkloch erkannt – Foto & Notiz lokal im Projekt gesichert.'
    );
  }

  const [meta = '', base64Data = ''] = dataUrl.split(',');
  const mimeMatch = meta.match(/data:(.*?);base64/);
  const resolvedMimeType = mimeMatch?.[1] || file.type || 'image/jpeg';
  const catLabel = getVisionCategoryLabel(category);

  const categoryInstruction =
    category === 'nameplate'
      ? 'Fokus TYPENSCHILD: Lies Hersteller, Modellbezeichnung, Seriennummer, Spannung (V), Leistung (W/kW), Strom (A), Schutzart (IP), Gasart/Druck (mbar) oder Baujahr exakt ab.'
      : category === 'sketch'
        ? 'Fokus SKIZZE / PLAN: Extrahiere alle sichtbaren Maße, Winkel, Beschriftungen, Bauteile und benötigte Materialien.'
        : 'Fokus BAUSTELLEN-FOTO: Beschreibe Zustand, Montage-Details, Anschlüsse, erkennbare Maße/Mängel und sinnvolle nächste Schritte.';

  const prompt = [
    `Analysiere dieses Bild (${catLabel}) für das Projekt "${activeProject.name}".`,
    categoryInstruction,
    userHint.trim() ? `Nutzer-Hinweis: "${userHint.trim()}"` : '',
    'Antworte ausschließlich im vorgegebenen JSON-Schema auf Deutsch.'
  ]
    .filter(Boolean)
    .join('\n');

  const candidateModels = ['gemini-2.5-flash', 'gemini-2.5-pro'];
  const timeoutMs = Math.max(API_TIMEOUT_PRO_MS, 45_000);

  for (const model of candidateModels) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const endpoint =
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=` +
        encodeURIComponent(cleanKey);

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType: resolvedMimeType,
                    data: base64Data
                  }
                }
              ]
            }
          ],
          generationConfig: {
            temperature: 0.15,
            responseMimeType: 'application/json',
            responseSchema: GENERAL_VISION_SCHEMA
          }
        })
      });

      if (!res.ok) {
        if (res.status === 404 || res.status === 429 || res.status >= 500) continue;
        return buildFallbackCapture(
          category,
          userHint,
          activeProject,
          file.name,
          thumbnailDataUrl,
          `Vision-API nicht erreichbar (${res.status}) – Foto lokal gesichert.`
        );
      }

      const data = await res.json();
      const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawJson) continue;

      const parsed = parseGeminiJsonResponse<{
        title?: string;
        summary?: string;
        extractedSpecs?: string[];
        suggestedTaskTitle?: string;
        suggestedCartItems?: string[];
      }>(rawJson);

      const specs = Array.isArray(parsed.extractedSpecs)
        ? parsed.extractedSpecs.map((s) => String(s || '').trim()).filter(Boolean)
        : [];
      const cartItems = Array.isArray(parsed.suggestedCartItems)
        ? parsed.suggestedCartItems.map((s) => String(s || '').trim()).filter(Boolean)
        : [];

      return {
        ok: true,
        usedFallback: false,
        item: {
          id: `vis-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          projectId: activeProject.id,
          category,
          title: (parsed.title || userHint || `${catLabel}-Analyse`).trim(),
          summary: (parsed.summary || `${catLabel} ausgewertet.`).trim(),
          extractedSpecs: specs.length > 0 ? specs : [`Kategorie: ${catLabel}`],
          ...(cartItems.length > 0 ? { suggestedCartItems: cartItems } : {}),
          ...(parsed.suggestedTaskTitle?.trim()
            ? { suggestedTaskTitle: parsed.suggestedTaskTitle.trim() }
            : {}),
          ...(thumbnailDataUrl ? { thumbnailDataUrl } : {}),
          createdAt: formatNow()
        }
      };
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
  }

  return buildFallbackCapture(
    category,
    userHint,
    activeProject,
    file.name,
    thumbnailDataUrl,
    'Verbindung unterbrochen – Foto & Notiz im Offline-Modus gesichert.'
  );
}

/**
 * Vollautomatische Chat-Foto-Analyse ohne vorherige Kategorie-Auswahl.
 * Klassifiziert selbstständig in: receipt | nameplate | sketch | site_photo | general.
 * WICHTIG: Schreibt Belege NIEMALS ungefragt in SCANNED_RECEIPTS (DATEV-Schutzregel)!
 */
export async function analyzeChatPhotoAutoWithGemini(
  attachment: Attachment,
  captionText: string,
  activeProject: Project,
  apiKey: string,
  externalSignal?: AbortSignal
): Promise<ChatPhotoAutoAnalysis> {
  const cleanKey = (apiKey || '').trim();
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  const thumbnailDataUrl = attachment.dataUrl
    ? await createThumbnailDataUrl(attachment.dataUrl, 480)
    : undefined;
  const cleanCaption = captionText.trim();
  const cleanFileName = (attachment.name || 'Foto').replace(/\.[a-z0-9]+$/i, '').trim();

  if (!cleanKey) {
    return {
      ok: true,
      usedFallback: true,
      category: 'general',
      categoryLabel: CHAT_AUTO_CATEGORY_LABELS.general,
      title: cleanCaption || cleanFileName || 'Foto-Upload',
      summary:
        'Kein aktiver Gemini API-Key hinterlegt. Bitte in der Zentrale (KI) einen Key eintragen, damit Fotos automatisch ausgewertet werden können.',
      extractedSpecs: cleanCaption ? [`Hinweis: ${cleanCaption}`] : ['Ohne API-Key lokal angehängt'],
      ...(thumbnailDataUrl ? { thumbnailDataUrl } : {})
    };
  }

  if (!isOnline) {
    return {
      ok: false,
      usedFallback: true,
      category: 'general',
      categoryLabel: CHAT_AUTO_CATEGORY_LABELS.general,
      title: cleanCaption || cleanFileName || 'Foto-Upload (Offline)',
      summary: 'Keine Internetverbindung – Foto konnte nicht online ausgewertet werden.',
      extractedSpecs: ['Offline-Status erkannt'],
      ...(thumbnailDataUrl ? { thumbnailDataUrl } : {}),
      error: 'Keine Internetverbindung.'
    };
  }

  const [meta = '', base64Data = ''] = String(attachment.dataUrl || '').split(',');
  if (!base64Data) {
    return {
      ok: false,
      usedFallback: true,
      category: 'general',
      categoryLabel: CHAT_AUTO_CATEGORY_LABELS.general,
      title: cleanFileName || 'Foto-Fehler',
      summary: 'Die Bilddatei enthält keine lesbaren Bilddaten.',
      extractedSpecs: ['Leere Bilddaten'],
      error: 'Keine Bilddaten vorhanden.'
    };
  }

  const mimeMatch = meta.match(/data:(.*?);base64/);
  const resolvedMimeType =
    mimeMatch?.[1] && mimeMatch[1] !== 'application/octet-stream'
      ? mimeMatch[1]
      : attachment.mimeType || 'image/jpeg';

  const prompt = [
    `Analysiere dieses hochgeladene Bild vollautomatisch ohne vorherige Kategorie-Angabe für das Projekt "${activeProject.name}".`,
    '1. Klassifiziere den Bildtyp präzise als category:',
    '   - "receipt": Kassenbon, Rechnung, Lieferschein mit Beträgen oder Quittung.',
    '   - "nameplate": Typenschild, Geräteschild, Seriennummer, Leistungs-/Spannungsdaten.',
    '   - "sketch": Handskizze, Bauplan, Grundriss, Maßzeichnung.',
    '   - "site_photo": Baustellen-, Montage-, Küchen- oder Werkstatt-Foto.',
    '   - "general": Alles andere.',
    '2. Extrahiere strukturierte Fakten (extractedSpecs) wie Maße, Betrag, MwSt., Händler, Seriennummer, Material oder offene To-dos.',
    '3. Falls category === "receipt", fülle zusätzlich "receiptData" sauber aus.',
    cleanCaption ? `Begleittext vom Nutzer: "${cleanCaption}"` : '',
    'Antworte ausschließlich im vorgegebenen JSON-Schema auf Deutsch.'
  ]
    .filter(Boolean)
    .join('\n');

  const candidateModels = ['gemini-2.5-flash', 'gemini-2.5-pro'];
  const timeoutMs = Math.max(API_TIMEOUT_PRO_MS, 45_000);
  let lastError = 'Vision-API derzeit nicht erreichbar.';

  for (const model of candidateModels) {
    if (externalSignal?.aborted) {
      return {
        ok: false,
        usedFallback: true,
        category: 'general',
        categoryLabel: CHAT_AUTO_CATEGORY_LABELS.general,
        title: cleanCaption || cleanFileName,
        summary: 'Analyse abgebrochen.',
        extractedSpecs: [],
        error: 'Abgebrochen'
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const abortListener = () => controller.abort();
    externalSignal?.addEventListener('abort', abortListener, { once: true });

    try {
      const endpoint =
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=` +
        encodeURIComponent(cleanKey);

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType: resolvedMimeType,
                    data: base64Data
                  }
                }
              ]
            }
          ],
          generationConfig: {
            temperature: 0.15,
            responseMimeType: 'application/json',
            responseSchema: CHAT_AUTO_VISION_SCHEMA
          }
        })
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        lastError = errJson?.error?.message || `Vision-API-Fehler (HTTP ${res.status})`;
        if (res.status === 404 || res.status === 429 || res.status >= 500) continue;
        return {
          ok: false,
          usedFallback: true,
          category: 'general',
          categoryLabel: CHAT_AUTO_CATEGORY_LABELS.general,
          title: cleanCaption || cleanFileName,
          summary: `Foto-Analyse fehlgeschlagen: ${lastError}`,
          extractedSpecs: [],
          ...(thumbnailDataUrl ? { thumbnailDataUrl } : {}),
          error: lastError
        };
      }

      const data = await res.json();
      const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawJson) {
        lastError = 'Leere Antwort der Vision-API.';
        continue;
      }

      const parsed = parseGeminiJsonResponse<{
        category?: string;
        title?: string;
        summary?: string;
        extractedSpecs?: string[];
        suggestedTaskTitle?: string;
        suggestedCartItems?: string[];
        receiptData?: {
          storeName?: string;
          purchaseDate?: string;
          totalAmount?: string;
          netAmount?: number;
          vatAmount?: number;
          vatRate?: number;
          receiptCategory?: string;
          items?: Array<{ title?: string; quantity?: string; price?: string }>;
        };
      }>(rawJson);

      const rawCat = String(parsed.category || 'general').trim().toLowerCase();
      const validCat: ChatPhotoAutoCategory =
        rawCat === 'receipt' ||
        rawCat === 'nameplate' ||
        rawCat === 'sketch' ||
        rawCat === 'site_photo' ||
        rawCat === 'general'
          ? rawCat
          : 'general';

      const specs = Array.isArray(parsed.extractedSpecs)
        ? parsed.extractedSpecs.map((s) => String(s || '').trim()).filter(Boolean)
        : [];
      const cartItems = Array.isArray(parsed.suggestedCartItems)
        ? parsed.suggestedCartItems.map((s) => String(s || '').trim()).filter(Boolean)
        : [];

      let receiptDraft: ChatPhotoAutoAnalysis['receiptDraft'];
      if (validCat === 'receipt') {
        const rd = parsed.receiptData || {};
        receiptDraft = {
          storeName: String(rd.storeName || parsed.title || 'Kassenbon').trim(),
          purchaseDate:
            String(rd.purchaseDate || '').trim() || new Date().toLocaleDateString('de-DE'),
          totalAmount: String(rd.totalAmount || '0,00').trim(),
          ...(typeof rd.netAmount === 'number' ? { netAmount: rd.netAmount } : {}),
          ...(typeof rd.vatAmount === 'number' ? { vatAmount: rd.vatAmount } : {}),
          ...(typeof rd.vatRate === 'number' ? { vatRate: rd.vatRate } : {}),
          ...(rd.receiptCategory ? { category: String(rd.receiptCategory).trim() } : {}),
          items: Array.isArray(rd.items)
            ? rd.items
                .filter((it) => it && String(it.title || '').trim())
                .map((it) => ({
                  title: String(it.title || '').trim(),
                  quantity: String(it.quantity || '1x').trim(),
                  price: String(it.price || '').trim()
                }))
            : []
        };
      }

      return {
        ok: true,
        usedFallback: false,
        category: validCat,
        categoryLabel: CHAT_AUTO_CATEGORY_LABELS[validCat],
        title: String(parsed.title || cleanCaption || CHAT_AUTO_CATEGORY_LABELS[validCat]).trim(),
        summary: String(parsed.summary || 'Foto wurde automatisch ausgewertet.').trim(),
        extractedSpecs: specs,
        ...(parsed.suggestedTaskTitle?.trim()
          ? { suggestedTaskTitle: parsed.suggestedTaskTitle.trim() }
          : {}),
        ...(cartItems.length > 0 ? { suggestedCartItems: cartItems } : {}),
        ...(receiptDraft ? { receiptDraft } : {}),
        ...(thumbnailDataUrl ? { thumbnailDataUrl } : {}),
        modelUsed: model
      };
    } catch (err: any) {
      if (externalSignal?.aborted) {
        return {
          ok: false,
          usedFallback: true,
          category: 'general',
          categoryLabel: CHAT_AUTO_CATEGORY_LABELS.general,
          title: cleanCaption || cleanFileName,
          summary: 'Analyse abgebrochen.',
          extractedSpecs: [],
          error: 'Abgebrochen'
        };
      }
      lastError =
        err?.name === 'AbortError'
          ? 'Zeitüberschreitung (> 45 s) bei der Foto-Auswertung.'
          : err?.message || 'Netzwerkfehler bei der Foto-Auswertung.';
      continue;
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', abortListener);
    }
  }

  return {
    ok: false,
    usedFallback: true,
    category: 'general',
    categoryLabel: CHAT_AUTO_CATEGORY_LABELS.general,
    title: cleanCaption || cleanFileName || 'Foto-Analyse',
    summary: `Foto konnte nicht automatisch ausgewertet werden (${lastError}).`,
    extractedSpecs: [],
    ...(thumbnailDataUrl ? { thumbnailDataUrl } : {}),
    error: lastError
  };
}
