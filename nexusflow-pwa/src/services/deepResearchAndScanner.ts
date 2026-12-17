import { Project, ScannedReceiptItem } from '../types';
import { compressImageFile, parseGeminiJsonResponse } from './aiRouter';
import { BRAND_CONFIG } from '../config/brandConfig';
import { API_TIMEOUT_PRO_MS } from '../config/runtimeConfig';
import { STORAGE_KEYS, getIdbItemSync, saveIdbItem } from './storage';
import { MODEL_DEEP, MODEL_FLASH, MODEL_LITE } from './geminiModels';

export type { ScannedReceiptItem };

export interface AuditWatchlistItem {
  id: string;
  projectId: string;
  projectName: string;
  topic: string;
  detectedReason: string;
  createdAt: string;
  completed: boolean;
}

export interface AutoAuditSettings {
  weeklyAutoAuditEnabled: boolean;
  lastRunIso: string | null;
}

export interface ScannedReceiptResult {
  storeName: string;
  purchaseDate: string;
  totalAmount: string;
  items: ScannedReceiptItem[];
  summary: string;
  netAmount?: number;
  vatAmount?: number;
  vatRate?: number;
  category?: string;
}

export interface DeepResearchResult {
  title: string;
  markdownDossier: string;
  sources: Array<{ title: string; url: string }>;
  followUpTasks: string[];
  modelUsed: string;
}

export function loadAuditSettings(): AutoAuditSettings {
  return getIdbItemSync<AutoAuditSettings>(STORAGE_KEYS.AUDIT_SETTINGS, {
    weeklyAutoAuditEnabled: true,
    lastRunIso: null
  });
}

export function saveAuditSettings(settings: AutoAuditSettings): void {
  saveIdbItem(STORAGE_KEYS.AUDIT_SETTINGS, settings);
}

export function loadAuditWatchlist(projects: Project[]): AuditWatchlistItem[] {
  // Feste Themen nur für Projekte, die es auf diesem Gerät gibt (leerer Start: keine)
  const ids = new Set((projects || []).map((p) => p.id));
  const defaults = (BRAND_CONFIG.defaultAuditWatchlist as AuditWatchlistItem[]).filter((w) => ids.has(w.projectId));
  const loaded = getIdbItemSync<AuditWatchlistItem[]>(STORAGE_KEYS.AUDIT_WATCHLIST, defaults);
  if (Array.isArray(loaded) && loaded.length > 0) {
    return loaded;
  }
  saveAuditWatchlist(defaults);
  return defaults;
}

export function saveAuditWatchlist(list: AuditWatchlistItem[]): void {
  saveIdbItem(STORAGE_KEYS.AUDIT_WATCHLIST, list);
}

/**
 * Prüft automatisch neue Eingaben auf rechtlich/technisch kritische Schlagworte
 * und setzt sie still auf die Auto-Audit-Warteliste.
 */
export function inspectAndQueueCriticalTopic(
  text: string,
  projectId: string,
  projectName: string,
  allProjects: Project[]
): void {
  if (!loadAuditSettings().weeklyAutoAuditEnabled) return;
  const criticalRegex = BRAND_CONFIG.criticalAuditKeywords;
  if (!criticalRegex.test(text)) return;

  const list = loadAuditWatchlist(allProjects);
  const exists = list.some(
    (item) => item.topic.toLowerCase() === text.trim().toLowerCase()
  );
  if (exists) return;

  const newItem: AuditWatchlistItem = {
    id: `watch-${Date.now()}`,
    projectId,
    projectName,
    topic: text.trim(),
    detectedReason: 'Automatisch als abnahme-/rechtsrelevant erkannt',
    createdAt: new Date().toLocaleDateString('de-DE'),
    completed: false
  };
  saveAuditWatchlist([newItem, ...list]);
}

/**
 * Kombiniertes Deep-Research- & Auto-Audit-Modul mit Google Search Grounding
 */
export async function runDeepResearchWithCitations(
  topic: string,
  projectName: string,
  apiKey: string,
  depth: 'quick' | 'full_dossier' = 'full_dossier'
): Promise<DeepResearchResult> {
  const cleanKey = apiKey.trim();
  const nowStr = new Date().toLocaleString('de-DE');

  if (!cleanKey) {
    return {
      title: `Prüfprotokoll (Offline-Entwurf): ${topic.slice(0, 42)}`,
      markdownDossier: [
        `# RECHTS- & NORMEN-PRÜFPROTOKOLL (${nowStr})`,
        `**Projekt:** ${projectName}`,
        `**Prüfgegenstand:** ${topic}`,
        '',
        '> Hinweis: Kein aktiver Gemini API-Key hinterlegt. Bitte in den Einstellungen deinen Google AI Studio Key eintragen, um Live-Web-Recherchen mit echten Gesetzes-Zitaten und Quellenlinks durchzuführen.',
        '',
        '## Vorbereitete Prüfpunkte für deine Abnahme:',
        '- Einschlägige DIN- / DVGW- / DGUV- und LMHV-Vorgaben vor Endmontage gegenprüfen.',
        '- Prüfbescheinigungen und Hersteller-Datenblätter unter Projekt-Infos als PDF hinterlegen.'
      ].join('\n'),
      sources: [],
      followUpTasks: [`Abnahme-Nachweise für "${topic.slice(0, 30)}" prüfen`],
      modelUsed: 'Offline-Vorlage'
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      title: `Offline-Entwurf: ${topic.slice(0, 42)}`,
      markdownDossier:
        'Keine Internetverbindung aktiv. Live-Web-Recherche wird gestartet, sobald wieder Empfang besteht.',
      sources: [],
      followUpTasks: [],
      modelUsed: 'Offline'
    };
  }

  const candidateModels = [MODEL_DEEP, MODEL_FLASH];
  const timeoutMs = Math.max(API_TIMEOUT_PRO_MS, 45_000);

  const prompt = `Du bist ein juristisch und ingenieurtechnisch präziser Deep-Research-Prüfer für das deutsche Handwerks-, Bau-, Gastronomie- und Fahrzeugrecht.
Erstelle für das Projekt "${projectName}" zum Thema:
"${topic}"

ein ${
    depth === 'full_dossier'
      ? 'umfassendes, abnahmefähiges Rechts-, Normen- und Praxis-Dossier'
      : 'kompaktes Prüfprotokoll mit den wichtigsten Belegen'
  }.

STRIKTE ANFORDERUNGEN:
1. Nutze die Google-Suche, um echte deutsche Gesetze, Verordnungen (z. B. LMHV, Verordnung (EG) Nr. 852/2004, ArbStättV, ASR), technische Regeln (z. B. DVGW Arbeitsblatt G 607, DGUV Vorschrift 79, DIN 10500, VDI 2052) und Behördenleitfäden heranzuziehen.
2. Gliedere das Protokoll exakt in diese 4 Abschnitte (ohne Emojis, klare Fachsprache):
   - ABSCHNITT 1: Kritische Prüfpunkte & Risikobewertung
   - ABSCHNITT 2: Gesetzliche & Technische Belege (Nenne konkrete Paragraphen/Norm-Nummern und füge wörtliche Kern-Zitate in Anführungszeichen ein)
   - ABSCHNITT 3: Praktische Umsetzung & Behörden-Abnahme (Worauf achtet der Prüfer vor Ort konkret?)
   - ABSCHNITT 4: Abgeleitete To-dos (Schreibe am Ende 2 bis 4 kurze, abhakbare Aufgaben-Zeilen im Format "TODO: [Maximal 6 Wörter]")`;

  let lastError = 'Unbekannter Fehler';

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
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          tools: [{ googleSearch: {} }],
          generationConfig: {
            temperature: 0.15
          }
        })
      });

      if (!res.ok) {
        if (res.status === 404) continue;
        // Falls das Modell kein googleSearch-Tool im aktuellen Tarif akzeptiert, zweiter Versuch ohne Tool-Parameter
        const retryRes = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.15 }
          })
        });
        if (!retryRes.ok) {
          const errJson = await retryRes.json().catch(() => ({}));
          lastError = errJson?.error?.message || `HTTP ${retryRes.status}`;
          continue;
        }
        const retryData = await retryRes.json();
        const text =
          retryData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        return parseResearchOutput(topic, text, [], model);
      }

      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';

      // Extrahiere verifizierte Web-Quellen aus dem Google Search Grounding
      const chunks =
        data?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const sources: Array<{ title: string; url: string }> = [];
      for (const ch of chunks) {
        if (ch?.web?.uri) {
          sources.push({
            title: ch.web.title || ch.web.uri,
            url: ch.web.uri
          });
        }
      }

      return parseResearchOutput(topic, text, sources, model);
    } catch (e: any) {
      lastError =
        e?.name === 'AbortError'
          ? 'Zeitüberschreitung (> 45 s) bei der Deep-Research-Anfrage.'
          : e?.message || 'Netzwerkfehler';
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    title: `Fehler bei der Recherche: ${topic.slice(0, 30)}`,
    markdownDossier: `Die Recherche konnte nicht abgeschlossen werden: ${lastError}`,
    sources: [],
    followUpTasks: [],
    modelUsed: 'Fehler'
  };
}

function parseResearchOutput(
  topic: string,
  rawText: string,
  sources: Array<{ title: string; url: string }>,
  modelUsed: string
): DeepResearchResult {
  const todoLines = rawText
    .split('\n')
    .filter((line) => /TODO:/i.test(line))
    .map((line) =>
      line
        .replace(/^.*TODO:\s*/i, '')
        .replace(/[*#-]/g, '')
        .trim()
    )
    .filter(Boolean);

  const sourceBlock =
    sources.length > 0
      ? '\n\n---\n### VERIFIZIERTE QUELLEN & BELEGE:\n' +
        sources.map((s, i) => `${i + 1}. ${s.title} – ${s.url}`).join('\n')
      : '';

  return {
    title: `Deep-Research Beleg: ${topic.slice(0, 48)}`,
    markdownDossier: `${rawText.trim()}${sourceBlock}`,
    sources,
    followUpTasks: todoLines.slice(0, 4),
    modelUsed
  };
}

/**
 * Update 4: Kassenbon- & Rechnungs-Scanner (Vision-KI)
 */
const RECEIPT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    storeName: { type: 'STRING', description: 'Name des Händlers oder Baumarkts' },
    purchaseDate: { type: 'STRING', description: 'Kaufdatum auf dem Beleg' },
    totalAmount: { type: 'STRING', description: 'Gesamtbetrag in Euro, z. B. "84.50"' },
    netAmount: { type: 'NUMBER', description: 'Optionaler Nettobetrag in Euro, falls ausgewiesen' },
    vatAmount: { type: 'NUMBER', description: 'Optionaler MwSt-Betrag in Euro, falls ausgewiesen' },
    vatRate: { type: 'NUMBER', description: 'Optionaler Steuersatz in Prozent (z. B. 19 oder 7)' },
    category: {
      type: 'STRING',
      description: 'Passende Kategorie: Material, Lebensmittel, Werkzeug, Betrieb oder Sonstiges'
    },
    summary: { type: 'STRING', description: 'Kurze Zusammenfassung des Belegs' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          title: {
            type: 'STRING',
            description: 'Klare Artikelbezeichnung (max. 6 Wörter)'
          },
          quantity: { type: 'STRING', description: 'Menge, z. B. "2x" oder "1 Set"' },
          price: { type: 'STRING', description: 'Einzel- oder Positionspreis in Euro' }
        },
        required: ['title', 'quantity', 'price']
      }
    }
  },
  required: ['storeName', 'purchaseDate', 'totalAmount', 'summary', 'items']
};

export async function scanReceiptImageWithGemini(
  file: File,
  apiKey: string
): Promise<{ ok: boolean; result?: ScannedReceiptResult; error?: string }> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return {
      ok: false,
      error: 'Bitte zuerst in den Einstellungen deinen Gemini API-Key hinterlegen.'
    };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      error: 'Keine Internetverbindung – Beleg kann erst online gescannt werden.'
    };
  }

  try {
    const { dataUrl } = await compressImageFile(file);
    const [meta = '', base64Data = ''] = dataUrl.split(',');
    if (!base64Data) {
      return {
        ok: false,
        error: 'Bilddatei konnte nicht eingelesen werden (leere Bilddaten).'
      };
    }
    const mimeMatch = meta.match(/data:(.*?);base64/);
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const resolvedMimeType =
      mimeMatch?.[1] && mimeMatch[1] !== 'application/octet-stream'
        ? mimeMatch[1]
        : isPdf
          ? 'application/pdf'
          : file.type || 'image/jpeg';

    const candidateModels = [MODEL_FLASH, MODEL_LITE];
    const timeoutMs = Math.max(API_TIMEOUT_PRO_MS, 45_000);
    let lastError = 'Vision-API derzeit nicht erreichbar.';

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
                  {
                    text: 'Analysiere diesen Kassenbon oder diese Rechnung (Bild oder PDF). Extrahiere Händler, Datum, Gesamtsumme, nach Möglichkeit Netto/MwSt/Steuersatz/Kategorie und alle gekauften Einzelpositionen mit klarer Bezeichnung, Menge und Preis in Euro.'
                  },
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
              temperature: 0.1,
              responseMimeType: 'application/json',
              responseSchema: RECEIPT_SCHEMA
            }
          })
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          lastError = err?.error?.message || `Vision-API-Fehler (HTTP ${res.status})`;
          if (res.status === 404 || res.status === 429 || res.status >= 500) {
            continue;
          }
          return { ok: false, error: lastError };
        }

        const data = await res.json();
        const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawJson) {
          lastError = 'Die KI hat keine Belegdaten zurückgegeben.';
          continue;
        }
        try {
          const parsed = parseGeminiJsonResponse<ScannedReceiptResult>(rawJson);
          return { ok: true, result: parsed };
        } catch {
          return {
            ok: false,
            error:
              'Beleg-Antwort konnte nicht als JSON gelesen werden – bitte ein schärferes Foto testen.'
          };
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          lastError = 'Zeitüberschreitung (> 45 s) beim Beleg-Scan – versuche Fallback.';
          continue;
        }
        lastError = err?.message || 'Netzwerkfehler beim Beleg-Scan.';
      } finally {
        clearTimeout(timer);
      }
    }

    return { ok: false, error: lastError };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'Fehler beim Scannen des Belegs.' };
  }
}
