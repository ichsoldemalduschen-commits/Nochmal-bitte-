import {
  AiActionType,
  AiVoiceSettings,
  AppFeedbackCategory,
  Attachment,
  BanditUserPreferences,
  KnowledgeKind,
  PriorityType,
  Project,
  ThinkingDepth,
  VoiceInteractionMode
} from '../types';
import { BRAND_CONFIG, getActiveBrandMeta } from '../config/brandConfig';
import {
  STORAGE_KEYS,
  getActiveAiMode,
  getIdbItemSync,
  loadUserPrefs,
  saveIdbItem,
  triggerHapticFeedback
} from './storage';
import { speakText, stopAllSpeech, stopSpeaking, testGiselaVoice, unlockAudioPlayback } from './azureSpeech';
import { classifyLiveSpeechIntent } from './voiceModeClassifier';

export {
  speakText,
  stopAllSpeech,
  stopSpeaking,
  testGiselaVoice,
  triggerHapticFeedback,
  unlockAudioPlayback
};

function inferMimeFromFilename(fileName?: string): string {
  const lower = String(fileName || '').trim().toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  if (lower.endsWith('.heic')) return 'image/heic';
  if (lower.endsWith('.heif')) return 'image/heif';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  return 'image/jpeg';
}

function isCompressibleImageFile(file: File): boolean {
  const mime = String(file.type || '').toLowerCase();
  if (mime === 'image/svg+xml') return false;
  if (mime.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name || '');
}

function normalizeDataUrlMime(rawUrl: string, file: File): string {
  if (!rawUrl.startsWith('data:')) return rawUrl;
  const fallbackMime = file.type && file.type !== 'application/octet-stream'
    ? file.type
    : inferMimeFromFilename(file.name);
  return rawUrl.replace(/^data:(?:application\/octet-stream)?;base64,/i, `data:${fallbackMime};base64,`);
}

/**
 * Bereinigt optionale Markdown-Codefences (```json ... ```) und extrahiert ein gültiges JSON-Objekt/Array.
 */
export function parseGeminiJsonResponse<T = unknown>(rawText: string): T {
  const trimmed = String(rawText || '').trim();
  const withoutFences = trimmed
    .replace(/^```(?:json|JSON)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(withoutFences) as T;
  } catch {
    const firstObj = withoutFences.indexOf('{');
    const lastObj = withoutFences.lastIndexOf('}');
    if (firstObj >= 0 && lastObj > firstObj) {
      return JSON.parse(withoutFences.slice(firstObj, lastObj + 1)) as T;
    }
    const firstArr = withoutFences.indexOf('[');
    const lastArr = withoutFences.lastIndexOf(']');
    if (firstArr >= 0 && lastArr > firstArr) {
      return JSON.parse(withoutFences.slice(firstArr, lastArr + 1)) as T;
    }
    throw new SyntaxError('Die KI-Antwort enthielt kein gültiges JSON-Format.');
  }
}

/**
 * Update 1 (Performance): Komprimiert große Handy-Fotos automatisch vor dem Speichern/API-Upload
 */
export async function compressImageFile(file: File): Promise<{ dataUrl: string; sizeKB: string }> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => {
      resolve({
        dataUrl: '',
        sizeKB: `${Math.max(1, Math.round((file.size || 1024) / 1024))} KB`
      });
    };
    reader.onload = (ev) => {
      const rawUrl = normalizeDataUrlMime(String(ev.target?.result || ''), file);
      if (!isCompressibleImageFile(file)) {
        resolve({
          dataUrl: rawUrl,
          sizeKB: `${Math.max(1, Math.round(file.size / 1024))} KB`
        });
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({
              dataUrl: rawUrl,
              sizeKB: `${Math.max(1, Math.round(file.size / 1024))} KB`
            });
            return;
          }

          const encodeAt = (maxEdge: number, quality: number): string => {
            let { width, height } = img;
            if (!width || !height) return rawUrl;
            if (width > maxEdge || height > maxEdge) {
              if (width > height) {
                height = Math.max(1, Math.round((height * maxEdge) / width));
                width = maxEdge;
              } else {
                width = Math.max(1, Math.round((width * maxEdge) / height));
                height = maxEdge;
              }
            }
            canvas.width = width;
            canvas.height = height;
            ctx.drawImage(img, 0, 0, width, height);
            return canvas.toDataURL('image/jpeg', quality);
          };

          let compressed = encodeAt(1400, 0.82);
          if (compressed.length > 1_800_000) compressed = encodeAt(1200, 0.72);
          if (compressed.length > 1_800_000) compressed = encodeAt(1000, 0.62);

          const approxKB = Math.max(1, Math.round((compressed.length * 0.75) / 1024));
          resolve({ dataUrl: compressed, sizeKB: `${approxKB} KB` });
        } catch {
          resolve({
            dataUrl: rawUrl,
            sizeKB: `${Math.max(1, Math.round(file.size / 1024))} KB`
          });
        }
      };
      img.onerror = () => {
        resolve({
          dataUrl: rawUrl,
          sizeKB: `${Math.max(1, Math.round(file.size / 1024))} KB`
        });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function getPreferredModelMode(): string {
  return getIdbItemSync<string>(STORAGE_KEYS.PREFERRED_MODEL, 'SMART_PRO');
}

export function setPreferredModelMode(mode: string): void {
  saveIdbItem(STORAGE_KEYS.PREFERRED_MODEL, mode);
}

export function getTtsEnabled(): boolean {
  return getIdbItemSync<boolean>(STORAGE_KEYS.TTS_ENABLED, true);
}

export function setTtsEnabled(enabled: boolean): void {
  saveIdbItem(STORAGE_KEYS.TTS_ENABLED, enabled);
}

export interface StructuredAiActionPlan {
  actionType: AiActionType;
  knowledgeKind?: KnowledgeKind;
  targetProjectId: string;
  targetItemId?: string;
  destinationProjectId?: string;
  completed?: boolean;
  feedbackCategory?: AppFeedbackCategory;
  confirmed?: boolean;
  shortCheckableTitle: string;
  detailedExplanation: string;
  assemblyGroup?: string;
  quantityOrMeasure?: string;
  estimatedPrice?: string;
  changeFooterNote: string;
  estimatedMinutes?: number;
  priority?: PriorityType;
}

export interface StructuredAiResponse {
  summary: string;
  spokenFeedback: string;
  directAnswer?: string;
  isQuestion?: boolean;
  needsClarification?: boolean;
  requiresConfirmation?: boolean;
  detectedMode?: VoiceInteractionMode;
  expectFollowUp?: boolean;
  thinkingDepthUsed?: ThinkingDepth;
  isErrorFallback?: boolean;
  errorReason?: 'timeout' | 'network' | 'api';
  actions: StructuredAiActionPlan[];
}

export interface ChatTurnHistory {
  role: 'user' | 'assistant';
  text: string;
}

export const DEMO_VOICE_COMMANDS: Array<{ id: string; label: string; text: string }> = [];

export const enforceMaxSixWords = (str: string, fallback = 'Neuer Eintrag'): string => {
  if (!str || typeof str !== 'string') return fallback;
  const words = str.trim().replace(/\s+/g, ' ').split(' ');
  return words.length <= 6 ? words.join(' ') : words.slice(0, 6).join(' ');
};

export async function fetchAvailableGeminiModels(
  apiKey: string,
  signal?: AbortSignal
): Promise<string[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey || signal?.aborted) return [];
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cleanKey)}`,
      { signal }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const models: string[] = (data.models || [])
      .filter(
        (m: any) =>
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent') &&
          typeof m.name === 'string' &&
          m.name.includes('gemini') &&
          !m.name.includes('embedding') &&
          !m.name.includes('vision-only')
      )
      .map((m: any) => String(m.name).replace(/^models\//, ''));

    return models.sort((a, b) => {
      const verA = parseFloat(a.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] || '0');
      const verB = parseFloat(b.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] || '0');
      if (verB !== verA) return verB - verA;
      const isProA = a.includes('pro') ? 1 : 0;
      const isProB = b.includes('pro') ? 1 : 0;
      return isProB - isProA;
    });
  } catch {
    return [];
  }
}

const DEEP_ANALYSIS_REGEX =
  /(tiefenanalyse|ausführlicher\s+vergleich|rechtlich\s+prüfen|gutachten)/i;

export function resolveEffectiveThinkingDepth(
  rawText: string,
  attachment?: Attachment | null,
  requestedDepth?: ThinkingDepth,
  requestedMode?: 'flash' | 'research',
  settings?: Partial<AiVoiceSettings>,
  prefs?: Partial<BanditUserPreferences>
): {
  thinkingDepth: ThinkingDepth;
  effectiveMode: 'flash' | 'research';
  autoUpscaledToPro: boolean;
  preferredModelMode: string;
} {
  const preferredModelMode = settings?.preferredModelMode ?? getPreferredModelMode();

  // 1. Explizit gewählte Denktiefe hat strikt Vorrang — niemals durch alte activeAiMode/preferredModelMode-Reste überschreiben!
  if (requestedDepth === 'blitz' || requestedDepth === 'standard' || requestedDepth === 'deep') {
    return {
      thinkingDepth: requestedDepth,
      effectiveMode: requestedDepth === 'deep' ? 'research' : 'flash',
      autoUpscaledToPro: false,
      preferredModelMode
    };
  }

  // 2. Expliziter Legacy-Override (z. B. "Mit 🧠 Pro" Reprocess)
  if (requestedMode === 'research') {
    return {
      thinkingDepth: 'deep',
      effectiveMode: 'research',
      autoUpscaledToPro: false,
      preferredModelMode
    };
  }

  // 3. Fallback auf gespeicherte Default-Denktiefe aus User-Prefs
  const savedDepth = prefs?.defaultThinkingDepth;
  if (savedDepth === 'blitz' || savedDepth === 'standard' || savedDepth === 'deep') {
    return {
      thinkingDepth: savedDepth,
      effectiveMode: savedDepth === 'deep' ? 'research' : 'flash',
      autoUpscaledToPro: false,
      preferredModelMode
    };
  }

  if (preferredModelMode === 'ALWAYS_PRO') {
    return {
      thinkingDepth: 'deep',
      effectiveMode: 'research',
      autoUpscaledToPro: false,
      preferredModelMode
    };
  }
  if (preferredModelMode === 'ALWAYS_FLASH') {
    return {
      thinkingDepth: 'blitz',
      effectiveMode: 'flash',
      autoUpscaledToPro: false,
      preferredModelMode
    };
  }

  const currentMode = requestedMode || settings?.activeAiMode || getActiveAiMode() || 'flash';
  const hasPhoto = Boolean(attachment && attachment.dataUrl && attachment.dataUrl.startsWith('data:image/'));
  const isDeepAnalysisQuery = DEEP_ANALYSIS_REGEX.test(rawText);
  const autoUpscaledToPro = currentMode === 'flash' && (hasPhoto || isDeepAnalysisQuery);
  const resolvedDepth: ThinkingDepth =
    autoUpscaledToPro || currentMode === 'research' ? 'deep' : 'standard';

  return {
    thinkingDepth: resolvedDepth,
    effectiveMode: resolvedDepth === 'deep' ? 'research' : 'flash',
    autoUpscaledToPro,
    preferredModelMode
  };
}

export function resolveEffectiveAiMode(
  rawText: string,
  attachment?: Attachment | null,
  requestedMode?: 'flash' | 'research',
  settings?: Partial<AiVoiceSettings>,
  requestedDepth?: ThinkingDepth
): { effectiveMode: 'flash' | 'research'; autoUpscaledToPro: boolean; preferredModelMode: string } {
  const res = resolveEffectiveThinkingDepth(
    rawText,
    attachment,
    requestedDepth,
    requestedMode,
    settings,
    loadUserPrefs()
  );
  return {
    effectiveMode: res.effectiveMode,
    autoUpscaledToPro: res.autoUpscaledToPro,
    preferredModelMode: res.preferredModelMode
  };
}

async function buildModelCandidateList(
  _apiKey: string,
  _task: 'sort' | 'qa',
  effectiveMode?: 'flash' | 'research',
  preferredModelModeOverride?: string,
  thinkingDepth?: ThinkingDepth
): Promise<string[]> {
  const mode = (preferredModelModeOverride || getPreferredModelMode() || 'SMART_PRO').trim();
  const isCustomDirectModel =
    mode !== '' && mode !== 'SMART_PRO' && mode !== 'ALWAYS_PRO' && mode !== 'ALWAYS_FLASH';

  if (thinkingDepth === 'blitz') {
    const list = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];
    if (isCustomDirectModel && mode.includes('flash')) {
      return Array.from(new Set(['gemini-2.5-flash', mode, 'gemini-2.5-flash-lite']));
    }
    return list;
  }

  if (thinkingDepth === 'standard') {
    const list = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro'];
    if (isCustomDirectModel) {
      return Array.from(new Set(['gemini-2.5-flash', mode, 'gemini-2.5-flash-lite']));
    }
    return list;
  }

  if (thinkingDepth === 'deep') {
    const list = ['gemini-2.5-pro', 'gemini-2.5-flash'];
    if (isCustomDirectModel) {
      return Array.from(new Set(['gemini-2.5-pro', mode, 'gemini-2.5-flash']));
    }
    return list;
  }

  const defaultsProFirst = ['gemini-2.5-pro', 'gemini-2.5-flash'];
  const defaultsFlashFirst = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];

  let baseList: string[] = [];
  if (isCustomDirectModel) {
    baseList = [mode, ...(effectiveMode === 'research' ? defaultsProFirst : defaultsFlashFirst)];
  } else if (mode === 'ALWAYS_PRO') {
    baseList = defaultsProFirst;
  } else if (mode === 'ALWAYS_FLASH') {
    baseList = defaultsFlashFirst;
  } else {
    baseList = effectiveMode === 'research' ? defaultsProFirst : defaultsFlashFirst;
  }

  return Array.from(new Set(baseList));
}

const modelsRejectingThinkingConfig = new Set<string>();

function withFlashThinkingDisabled(
  payload: Record<string, unknown>,
  modelName: string,
  effectiveMode?: 'flash' | 'research',
  thinkingDepth?: ThinkingDepth
): { bodyPayload: Record<string, unknown>; usedThinkingConfig: boolean } {
  const isFlash25 = modelName.includes('2.5-flash');
  if (!isFlash25 || modelsRejectingThinkingConfig.has(modelName) || !payload.generationConfig) {
    return { bodyPayload: payload, usedThinkingConfig: false };
  }

  const resolvedDepth: ThinkingDepth =
    thinkingDepth || (effectiveMode === 'research' ? 'deep' : 'blitz');

  let budget: number | null = null;
  if (resolvedDepth === 'blitz') {
    budget = 0;
  } else if (resolvedDepth === 'standard' && !modelName.includes('lite')) {
    budget = 512;
  }

  if (budget === null) {
    return { bodyPayload: payload, usedThinkingConfig: false };
  }

  return {
    bodyPayload: {
      ...payload,
      generationConfig: {
        ...(payload.generationConfig as Record<string, unknown>),
        thinkingConfig: { thinkingBudget: budget }
      }
    },
    usedThinkingConfig: true
  };
}

async function callGeminiWithAutoFallback(
  apiKey: string,
  task: 'sort' | 'qa',
  payload: Record<string, unknown>,
  effectiveMode?: 'flash' | 'research',
  preferredModelModeOverride?: string,
  signal?: AbortSignal,
  thinkingDepth?: ThinkingDepth
): Promise<{
  ok: boolean;
  data?: any;
  usedModel: string;
  errorMessage?: string;
  errorReason?: 'network' | 'api';
  aborted?: boolean;
}> {
  const cleanKey = apiKey.trim();
  const candidates = await buildModelCandidateList(
    cleanKey,
    task,
    effectiveMode,
    preferredModelModeOverride,
    thinkingDepth
  );
  let lastError = 'Unbekannter API-Fehler';
  let lastErrorReason: 'network' | 'api' = 'api';
  let sawOnly404 = true;

  for (const modelName of candidates) {
    if (signal?.aborted) {
      return { ok: false, usedModel: modelName, errorMessage: 'Abgebrochen', aborted: true };
    }
    const endpoint =
      `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=` +
      encodeURIComponent(cleanKey);

    try {
      const { bodyPayload, usedThinkingConfig } = withFlashThinkingDisabled(
        payload,
        modelName,
        effectiveMode,
        thinkingDepth
      );
      let res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
        signal
      });

      // Sicherer Retry ohne thinkingConfig, falls das Modell den Parameter mit HTTP 400 ablehnt (pro Session merken)
      if (res.status === 400 && usedThinkingConfig && !signal?.aborted) {
        modelsRejectingThinkingConfig.add(modelName);
        res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal
        });
      }

      if (res.ok) {
        const data = await res.json();
        return { ok: true, data, usedModel: modelName };
      }

      const errData = await res.json().catch(() => ({}));
      lastError = errData?.error?.message || `HTTP ${res.status}`;
      lastErrorReason = 'api';
      if (res.status !== 404) {
        sawOnly404 = false;
      }
      // Sauberer Fallback auf nächstes Modell (z. B. Flash-Lite oder Flash) bei 404, 429 (Quota) oder 5xx
      if (res.status === 404 || res.status === 429 || res.status >= 500) {
        continue;
      }
      break;
    } catch (err: any) {
      if (signal?.aborted || err?.name === 'AbortError') {
        return { ok: false, usedModel: modelName, errorMessage: 'Abgebrochen', aborted: true };
      }
      lastError = err?.message || 'Netzwerkfehler';
      lastErrorReason = 'network';
      sawOnly404 = false;
      break;
    }
  }

  // Live-Modellermittlung ausschließlich dann, wenn ALLE Kandidaten mit 404 (Modell nicht gefunden) scheiterten
  if (!sawOnly404 || signal?.aborted) {
    return {
      ok: false,
      usedModel: candidates[0],
      errorMessage: signal?.aborted ? 'Abgebrochen' : lastError,
      errorReason: lastErrorReason,
      aborted: Boolean(signal?.aborted)
    };
  }

  const liveModels = await fetchAvailableGeminiModels(cleanKey, signal);
  for (const liveModel of liveModels.slice(0, 3)) {
    if (signal?.aborted) {
      return { ok: false, usedModel: liveModel, errorMessage: 'Abgebrochen', aborted: true };
    }
    const endpoint =
      `https://generativelanguage.googleapis.com/v1beta/models/${liveModel}:generateContent?key=` +
      encodeURIComponent(cleanKey);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal
      });
      if (res.ok) {
        const data = await res.json();
        return { ok: true, data, usedModel: liveModel };
      }
      const errData = await res.json().catch(() => ({}));
      lastError = errData?.error?.message || `HTTP ${res.status}`;
      lastErrorReason = 'api';
      if (res.status !== 404) break;
    } catch (err: any) {
      if (signal?.aborted || err?.name === 'AbortError') {
        return { ok: false, usedModel: liveModel, errorMessage: 'Abgebrochen', aborted: true };
      }
      lastError = err?.message || 'Netzwerkfehler';
      lastErrorReason = 'network';
      break;
    }
  }

  return { ok: false, usedModel: candidates[0], errorMessage: lastError, errorReason: lastErrorReason };
}

const AI_ROUTER_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    isQuestion: {
      type: 'BOOLEAN',
      description: 'TRUE bei Fragen, Beratungen, Briefings oder Rückfragen. FALSE bei reinen Befehlen.'
    },
    needsClarification: {
      type: 'BOOLEAN',
      description: 'TRUE, wenn eine Angabe unklar ist und das Mikrofon nach der Antwort direkt wieder zuhören soll.'
    },
    requiresConfirmation: {
      type: 'BOOLEAN',
      description: 'TRUE bei Sammel-Löschungen (z. B. CLEAR_BOUGHT_CART_ITEMS), bevor endgültig gelöscht wird.'
    },
    detectedMode: {
      type: 'STRING',
      enum: ['quick', 'collect', 'dialog'],
      description: 'Erkannter Gesprächsmodus: quick (kurzer Befehl), collect (mehrteiliges Einsammeln), dialog (Beratung/Nachdenken).'
    },
    expectFollowUp: {
      type: 'BOOLEAN',
      description: 'TRUE, wenn nach der Antwort ein direkter Anschlussbeitrag erwartet wird (collect, dialog oder Rückfrage). FALSE bei abgeschlossenen Quick-Befehlen.'
    },
    spokenFeedback: {
      type: 'STRING',
      description: 'Gesprochene Rückmeldung. Bei kurzen Befehlen nur 2-4 Wörter ("Ist erledigt."). Bei Fragen/Briefings eine prägnante gesprochene Antwort.'
    },
    directAnswer: {
      type: 'STRING',
      description: 'Ausführliche, sachliche Textantwort für das KI-Kontextfenster (ohne Emojis).'
    },
    summary: {
      type: 'STRING',
      description: 'Kurzfassung der durchgeführten Aktionen.'
    },
    actions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          actionType: {
            type: 'STRING',
            enum: [
              'ADD_TASK',
              'ADD_KNOWLEDGE',
              'UPDATE_EXPLANATION',
              'ADD_INFO',
              'ADD_CART_ITEM',
              'CHECK_OFF_TASK',
              'DELETE_CART_ITEM',
              'CLEAR_BOUGHT_CART_ITEMS',
              'DELETE_TASK',
              'MOVE_TASK',
              'UPDATE_TASK',
              'LOG_APP_FEEDBACK'
            ]
          },
          targetProjectId: {
            type: 'STRING'
          },
          targetItemId: {
            type: 'STRING',
            description: 'Exakte ID eines bestehenden Tasks oder Einkaufsartikels aus DATENBESTAND (sofern bekannt).'
          },
          destinationProjectId: {
            type: 'STRING',
            description: 'Ziel-Projekt-ID bei MOVE_TASK.'
          },
          completed: {
            type: 'BOOLEAN',
            description: 'Neuer Status bei UPDATE_TASK.'
          },
          feedbackCategory: {
            type: 'STRING',
            enum: ['bug', 'idea', 'ux'],
            description: 'Kategorie bei LOG_APP_FEEDBACK (bug, idea oder ux).'
          },
          confirmed: {
            type: 'BOOLEAN',
            description: 'TRUE nur wenn der Nutzer eine Sammel-Löschung (CLEAR_BOUGHT_CART_ITEMS) ausdrücklich bestätigt hat.'
          },
          shortCheckableTitle: {
            type: 'STRING',
            description: 'STRIKT maximal 6 Wörter, sachlich, ohne Emojis.'
          },
          detailedExplanation: {
            type: 'STRING',
            description: 'Technische Details, Maße, Feedback-Beschreibung oder der erste 2-Minuten-Handgriff.'
          },
          assemblyGroup: {
            type: 'STRING',
            description: 'Optionale Baugruppe oder Phase, z. B. "1. Auszugtisch", "3. Ofen/Gas", "Deckenbau".'
          },
          quantityOrMeasure: {
            type: 'STRING'
          },
          estimatedPrice: {
            type: 'STRING'
          },
          changeFooterNote: {
            type: 'STRING'
          },
          estimatedMinutes: {
            type: 'NUMBER'
          },
          priority: {
            type: 'STRING',
            enum: ['Niedrig', 'Mittel', 'Hoch']
          }
        },
        required: [
          'actionType',
          'targetProjectId',
          'shortCheckableTitle',
          'detailedExplanation',
          'changeFooterNote',
          'priority'
        ]
      }
    }
  },
  required: ['isQuestion', 'needsClarification', 'spokenFeedback', 'directAnswer', 'summary', 'actions']
};

function buildWorkspaceContextSummary(
  projects: Project[],
  activeProjectId?: string,
  thinkingDepth: ThinkingDepth = 'standard'
): string {
  if (!Array.isArray(projects) || projects.length === 0) return 'Keine Projekte geladen.';
  const activeProjects = projects.filter((p) => !p.archived);
  if (activeProjects.length === 0) return 'Keine aktiven Projekte geladen.';

  const resolvedActiveId =
    activeProjectId && activeProjects.some((p) => p.id === activeProjectId)
      ? activeProjectId
      : activeProjects[0].id;

  if (thinkingDepth === 'blitz') {
    return activeProjects
      .map((p) => {
        if (p.id === resolvedActiveId) {
          const openTaskIds = p.tasks
            .filter((t) => !t.completed)
            .slice(0, 10)
            .map((t) => t.id)
            .join(', ');
          const openCartIds = p.cart
            .filter((c) => !c.completed)
            .slice(0, 10)
            .map((c) => c.id)
            .join(', ');
          const boughtCount = p.cart.filter((c) => c.completed).length;
          return (
            `PROJEKT ID="${p.id}" | NAME="${p.name}" | BEREICH="${p.domain}" (AKTIV)` +
            `${openTaskIds ? ` | TASK_IDS=[${openTaskIds}]` : ''}` +
            `${openCartIds ? ` | EINKAUF_IDS=[${openCartIds}]` : ''}` +
            `${boughtCount > 0 ? ` | ERLEDIGTE_EINKÄUFE=${boughtCount}` : ''}`
          );
        }
        return `PROJEKT ID="${p.id}" | NAME="${p.name}" | BEREICH="${p.domain}"`;
      })
      .join('\n');
  }

  const maxActiveTasks = thinkingDepth === 'deep' ? 15 : 8;
  const maxActiveCartOpen = thinkingDepth === 'deep' ? 10 : 8;
  const maxActiveCartDone = thinkingDepth === 'deep' ? 5 : 3;
  const maxActiveKnowledge = thinkingDepth === 'deep' ? 8 : 4;
  const maxOtherItems = thinkingDepth === 'deep' ? 5 : 3;

  return activeProjects
    .map((p) => {
      if (p.id === resolvedActiveId) {
        const openTasks = p.tasks
          .filter((t) => !t.completed)
          .slice(0, maxActiveTasks)
          .map(
            (t) =>
              `- [Task id="${t.id}"] ${t.title}${t.assemblyGroup ? ` (Gruppe: ${t.assemblyGroup})` : ''}`
          )
          .join('\n');
        const openCart = p.cart
          .filter((c) => !c.completed)
          .slice(0, maxActiveCartOpen)
          .map((c) => `- [Einkauf id="${c.id}"] ${c.title} (${c.quantity})`)
          .join('\n');
        const boughtCart = p.cart
          .filter((c) => c.completed)
          .slice(0, maxActiveCartDone)
          .map((c) => `- [Einkauf erledigt id="${c.id}"] ${c.title} (${c.quantity})`)
          .join('\n');
        const knowledgeTitles = (p.knowledge || [])
          .slice(0, maxActiveKnowledge)
          .map((k) => `- [Wissen id="${k.id}"] ${String(k.title || '').trim().slice(0, 80)}`)
          .join('\n');
        return `PROJEKT ID="${p.id}" | NAME="${p.name}" | BEREICH="${p.domain}" (AKTIV):\n${
          openTasks || '(Keine offenen Tasks)'
        }${openCart ? `\n${openCart}` : ''}${boughtCart ? `\n${boughtCart}` : ''}${
          knowledgeTitles ? `\n${knowledgeTitles}` : ''
        }`;
      }

      const anchorTitles = [
        ...p.tasks
          .filter((t) => !t.completed)
          .map((t) => `- [Task id="${t.id}"] ${String(t.title || '').trim().slice(0, 80)}`),
        ...p.cart
          .filter((c) => !c.completed)
          .map((c) => `- [Einkauf id="${c.id}"] ${String(c.title || '').trim().slice(0, 80)}`)
      ]
        .slice(0, maxOtherItems)
        .join('\n');

      return `PROJEKT ID="${p.id}" | NAME="${p.name}" | BEREICH="${p.domain}"${
        anchorTitles ? `:\n${anchorTitles}` : ''
      }`;
    })
    .join('\n\n');
}

const APP_FEEDBACK_OFFLINE_REGEX =
  /\b(?:app[- ]?bug|app[- ]?feedback|fehler\s+in\s+der\s+app|für\s+die\s+app[- ]?werkstatt|app[- ]?werkstatt|app[- ]?idee)\b/i;

const EXPLICIT_OFFLINE_COMMAND_REGEX =
  /^(?:notiere|erstelle|füge|lege|packe|ergänze|erinnere|kaufe|bestelle|besorge|hake|lösche|entferne|streiche|leere|verschiebe|app[- ]?bug|app[- ]?feedback)\b|\b(?:aufgabe\s+(?:anlegen|erstellen|notieren|hinzufügen|löschen|entfernen|verschieben)|auf\s+(?:den\s+)?einkauf(?:swagen)?|in\s+(?:den\s+)?einkauf(?:swagen)?|aus\s+(?:dem\s+)?einkauf(?:swagen)?|von\s+der\s+einkaufsliste|auf\s+die\s+einkaufsliste|notiere\s+(?:mir\s+)?(?:mal\s+)?(?:aufgabe|task|info|wissen)|erstelle\s+(?:eine\s+)?aufgabe|erinnere\s+mich\s+an|als\s+(?:aufgabe|task|einkauf|wissen|info)\s+(?:speichern|eintragen|anlegen)|(?:ist\s+)?(?:erledigt|abgehakt)|app[- ]?bug|app[- ]?feedback|fehler\s+in\s+der\s+app|app[- ]?werkstatt)\b/i;

const PROJECT_STOP_WORDS = new Set([
  'und',
  'oder',
  'für',
  'mit',
  'von',
  'aus',
  'der',
  'die',
  'das',
  'im',
  'in',
  'am'
]);

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function doesTextMatchProject(lowerText: string, project: Project): boolean {
  const brandProj = (BRAND_CONFIG.projects as Record<string, any>)[project.id];
  if (brandProj?.routingKeywords && brandProj.routingKeywords.test(lowerText)) {
    return true;
  }
  const sourceText = `${project.name || ''} ${project.subtitle || ''}`.toLowerCase();
  const tokens = sourceText
    .split(/[^a-zäöüß0-9]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !PROJECT_STOP_WORDS.has(t));

  return tokens.some((tok) => {
    const pattern = new RegExp(`(?:^|[^a-zäöüß0-9])${escapeRegExp(tok)}(?:$|[^a-zäöüß0-9])`, 'i');
    return pattern.test(lowerText);
  });
}

export function buildLocalFallbackPlan(
  rawText: string,
  defaultProjectId: string,
  allProjects?: Project[],
  hintMode?: VoiceInteractionMode,
  previousMode?: VoiceInteractionMode | null
): StructuredAiResponse {
  const prefs: BanditUserPreferences = loadUserPrefs();
  const brandMeta = getActiveBrandMeta(prefs.starterProfile);
  const activeProjects = Array.isArray(allProjects) ? allProjects.filter((p) => !p.archived) : [];
  const trimmed = rawText.trim();
  const lowerTrimmed = trimmed.toLowerCase();
  const words = trimmed.split(/\s+/).filter(Boolean);
  const classifiedHint = hintMode || classifyLiveSpeechIntent(trimmed, previousMode).mode;
  const isQuestion =
    trimmed.includes('?') ||
    /^(wie|was|wo|wann|warum|wieso|welche|welcher|welches|kannst du|weißt du|zeig mir|gib mir)\b/i.test(
      trimmed
    );

  if (isQuestion) {
    return {
      isQuestion: true,
      needsClarification: false,
      detectedMode: 'dialog',
      expectFollowUp: true,
      spokenFeedback: 'Bitte prüfe den API-Schlüssel in den Einstellungen.',
      directAnswer:
        'Offline-Modus aktiv: Für autonome Antworten und Analysen bitte in den Einstellungen unter KI-Schnittstelle den Gemini API-Key prüfen.',
      summary: 'Frage im Offline-Modus',
      actions: []
    };
  }

  const hasExplicitCommand = EXPLICIT_OFFLINE_COMMAND_REGEX.test(trimmed);
  const isLongBrainstorming = words.length > 15 && !hasExplicitCommand;
  const isNonCommandDialog = classifiedHint === 'dialog' && !hasExplicitCommand;

  // Im echten Offline-Fallback bei Grübeln, > 15 Wörtern ohne Kommando oder Dialog-Modus keine blinde Aufgabe anlegen
  if (!hasExplicitCommand || isLongBrainstorming || isNonCommandDialog) {
    return {
      isQuestion: false,
      needsClarification: false,
      detectedMode: 'dialog',
      expectFollowUp: false,
      spokenFeedback: 'Offline wurde nichts automatisch einsortiert.',
      directAnswer:
        'Offline-Modus: Kein eindeutiges Aufgaben- oder Einkaufskommando erkannt – es wurde nichts automatisch einsortiert.',
      summary: 'Offline-Nachdenken – nichts automatisch angelegt.',
      actions: []
    };
  }

  // App-Werkstatt / App-Feedback immer vor Projekt-Tasks abfangen
  if (APP_FEEDBACK_OFFLINE_REGEX.test(trimmed)) {
    const isIdea = /\b(?:idee|vorschlag|wunsch|verbesserung)\b/i.test(trimmed);
    const isUx = /\b(?:ux|design|layout|button|knopf|anzeige|darstellung)\b/i.test(trimmed);
    const cleanFeedbackTitle = trimmed
      .replace(/^(?:app[- ]?bug|app[- ]?feedback|fehler\s+in\s+der\s+app|für\s+die\s+app[- ]?werkstatt|app[- ]?werkstatt|app[- ]?idee)[:\s–-]*/i, '')
      .trim();
    const fallbackFeedbackProjectId =
      (activeProjects.some((p) => p.id === defaultProjectId) ? defaultProjectId : undefined) ||
      activeProjects[0]?.id ||
      defaultProjectId ||
      brandMeta.defaultProjectId;
    return {
      isQuestion: false,
      needsClarification: false,
      detectedMode: 'quick',
      expectFollowUp: false,
      spokenFeedback: 'Im App-Werkstatt-Log notiert.',
      directAnswer: `App-Feedback gespeichert: ${cleanFeedbackTitle || trimmed}`,
      summary: 'App-Werkstatt-Eintrag gespeichert.',
      actions: [
        {
          actionType: 'LOG_APP_FEEDBACK',
          feedbackCategory: isIdea ? 'idea' : isUx ? 'ux' : 'bug',
          targetProjectId: fallbackFeedbackProjectId,
          shortCheckableTitle: enforceMaxSixWords(cleanFeedbackTitle || trimmed, 'App-Feedback'),
          detailedExplanation: trimmed,
          changeFooterNote: 'App-Werkstatt-Log',
          priority: 'Mittel'
        }
      ]
    };
  }

  // Rückfrage-Schutz bei neutralen / mehrdeutigen Begriffen ohne Projektkontext
  const hasKnownProjectMatch =
    activeProjects.length > 0
      ? activeProjects.some((p) => doesTextMatchProject(lowerTrimmed, p))
      : Object.values(BRAND_CONFIG.projects).some((cfg) =>
          cfg.routingKeywords?.test(lowerTrimmed)
        );

  const isAmbiguous =
    /(?:^|\b)(silikon|schrauben|maße|acryl|dichtband|malerband|dübel|nägel)(?:\b|$)/i.test(
      trimmed
    ) && !hasKnownProjectMatch;

  if (isAmbiguous && activeProjects.length !== 1) {
    const p1 = activeProjects[0]?.name;
    const p2 = activeProjects[1]?.name;
    const choiceHint = p1 && p2 ? ` – ${p1} oder ${p2}` : '';
    const bracketExamples = p1 && p2 ? ` (z. B. ${p1} oder ${p2})` : '';
    return {
      isQuestion: true,
      needsClarification: true,
      detectedMode: classifiedHint,
      expectFollowUp: true,
      spokenFeedback: `Für welches Projekt soll ich das eintragen${choiceHint}?`,
      directAnswer: `Rückfrage: Zu welchem Projekt gehört das${bracketExamples}?`,
      summary: 'Rückfrage zu Projektzuordnung',
      actions: []
    };
  }

  const validDefaultProjectId =
    (activeProjects.some((p) => p.id === defaultProjectId) ? defaultProjectId : undefined) ||
    activeProjects[0]?.id ||
    defaultProjectId ||
    brandMeta.defaultProjectId;

  const segments = trimmed
    .split(
      /;|\.\s+|\s+(?:außerdem|zusätzlich|und\s+dann\s+noch|und\s+ergänze|und\s+erstelle|und\s+notiere|und\s+packe|und\s+kaufe|und\s+brauche)\s+/i
    )
    .map((s) => s.trim())
    .filter(Boolean);

  const actions: StructuredAiActionPlan[] = segments.map((seg) => {
    const lower = seg.toLowerCase();
    let targetProjectId = validDefaultProjectId;

    if (activeProjects.length > 0) {
      for (const proj of activeProjects) {
        if (doesTextMatchProject(lower, proj)) {
          targetProjectId = proj.id;
          break;
        }
      }
    } else {
      for (const pConfig of Object.values(BRAND_CONFIG.projects)) {
        if (pConfig.routingKeywords && pConfig.routingKeywords.test(lower)) {
          targetProjectId = pConfig.id;
          break;
        }
      }
    }

    let actionType: AiActionType = 'ADD_TASK';
    if (APP_FEEDBACK_OFFLINE_REGEX.test(lower)) {
      actionType = 'LOG_APP_FEEDBACK';
    } else if (
      /(?:abgehakte|erledigte|gekaufte).*(?:leeren|löschen|entfernen)|einkaufsliste\s+(?:leeren|aufräumen)/i.test(
        lower
      )
    ) {
      actionType = 'CLEAR_BOUGHT_CART_ITEMS';
    } else if (
      /(?:lösche|entferne|streiche).*(?:einkauf|liste)|(?:aus|von)\s+(?:dem\s+|der\s+)?einkauf(?:swagen|sliste)?\s+(?:löschen|entfernen|streichen)/i.test(
        lower
      )
    ) {
      actionType = 'DELETE_CART_ITEM';
    } else if (
      /(?:lösche|entferne|streiche).*(?:aufgabe|task)|(?:aufgabe|task).*(?:löschen|entfernen|streichen)/i.test(
        lower
      )
    ) {
      actionType = 'DELETE_TASK';
    } else if (
      /(einkauf|kaufe|besorgen|bestellen|brauche|säcke|paar|rollen|set|pakete|kartusche|schrauben|winkel)/i.test(
        lower
      )
    ) {
      actionType = 'ADD_CART_ITEM';
    } else if (/(erklärung|anleitung|rezept|ablauf|schritt)/i.test(lower)) {
      actionType = 'ADD_KNOWLEDGE';
    } else if (/(wissen|info|maß|maße|merke|notiere\s+info|daten|dossier)/i.test(lower)) {
      actionType = 'ADD_KNOWLEDGE';
    } else if (/(erledigt|abgehakt|ist\s+fertig|gemacht)/i.test(lower)) {
      actionType = 'CHECK_OFF_TASK';
    }

    const cleanTitle = seg
      .replace(
        /^(packe|ergänze|erstelle|füge|lege|notiere|merke\s+dir|ich\s+muss\s+noch|bitte|lösche|entferne|streiche|leere)\s+/i,
        ''
      )
      .replace(/\s+(?:aus|von)\s+(?:dem\s+|der\s+)?(?:einkauf(?:swagen|sliste)?|aufgaben?(?:liste)?|tasks?)$/i, '')
      .split(/[:–-]/)[0]
      .trim();

    const starterHint =
      prefs.adhdMasterEnabled && prefs.adhdTwoMinuteStarter && actionType === 'ADD_TASK'
        ? `${seg}\nErster 2-Minuten-Handgriff: Werkzeug und Maßband am Einsatzort bereitlegen.`
        : seg;

    return {
      actionType,
      targetProjectId,
      shortCheckableTitle: enforceMaxSixWords(cleanTitle, 'Neuer Eintrag'),
      detailedExplanation: starterHint,
      quantityOrMeasure: '1x',
      estimatedPrice: '',
      changeFooterNote: 'Lokal zugeordnet',
      estimatedMinutes: 25,
      priority: 'Mittel'
    };
  });

  const resolvedMode: VoiceInteractionMode =
    actions.length > 1 || classifiedHint === 'collect'
      ? 'collect'
      : classifiedHint === 'dialog'
        ? 'dialog'
        : 'quick';
  const expectFollowUp = resolvedMode !== 'quick';
  const fallbackSpoken =
    resolvedMode === 'collect'
      ? `${actions.length} Punkt${actions.length === 1 ? '' : 'e'} geparkt – noch was?`
      : resolvedMode === 'dialog'
        ? `Notiert: ${actions[0]?.shortCheckableTitle || 'Eintrag'}. Worauf sollen wir als Nächstes schauen?`
        : actions.length === 1 && actions[0].actionType === 'ADD_CART_ITEM'
          ? 'Steht auf Einkauf.'
          : 'Ist erledigt.';

  return {
    isQuestion: false,
    needsClarification: false,
    detectedMode: resolvedMode,
    expectFollowUp,
    spokenFeedback: fallbackSpoken,
    directAnswer: `${actions.length} Eintrag/Einträge lokal zugeordnet.`,
    summary: `${actions.length} Punkt(e) zugeordnet.`,
    actions
  };
}

export async function routeVoiceCommand(
  rawText: string,
  apiKey: string,
  defaultProjectId: string,
  allProjects?: Project[],
  chatHistory?: ChatTurnHistory[],
  attachment?: Attachment | null,
  requestedMode?: 'flash' | 'research',
  options?: {
    signal?: AbortSignal;
    settings?: AiVoiceSettings;
    hintMode?: VoiceInteractionMode;
    previousMode?: VoiceInteractionMode | null;
    thinkingDepth?: ThinkingDepth;
  }
): Promise<{
  plan: StructuredAiResponse;
  engine: string;
  thinkingDepthUsed?: ThinkingDepth;
  autoUpscaledToPro?: boolean;
  detectedMode?: VoiceInteractionMode;
  expectFollowUp?: boolean;
  aborted?: boolean;
}> {
  const cleanKey = apiKey ? apiKey.trim() : '';
  const prefs: BanditUserPreferences = loadUserPrefs();
  const brandMeta = getActiveBrandMeta(prefs.starterProfile);
  const activeProjectsList = Array.isArray(allProjects)
    ? allProjects.filter((p) => !p.archived)
    : [];
  const signal = options?.signal;
  const autoHint = options?.hintMode || classifyLiveSpeechIntent(rawText, options?.previousMode).mode;

  // 3-Stufen-Denktiefe: Blitz | Standard | Tief (explizite Wahl greift sofort ohne Stör-Overrides)
  const { thinkingDepth, effectiveMode, autoUpscaledToPro, preferredModelMode } =
    resolveEffectiveThinkingDepth(
      rawText,
      attachment,
      options?.thinkingDepth,
      requestedMode,
      options?.settings,
      prefs
    );

  if (signal?.aborted) {
    return {
      plan: {
        isQuestion: false,
        needsClarification: false,
        spokenFeedback: '',
        directAnswer: '',
        summary: '',
        actions: []
      },
      engine: 'Abgebrochen',
      autoUpscaledToPro,
      aborted: true
    };
  }

  const toneInstruction =
    prefs.aiTone === 'short'
      ? 'Antworte extrem knapp im Kommando-Stil (1-2 Sätze).'
      : prefs.aiTone === 'coach'
        ? 'Antworte strukturiert, motivierend und halte den Fokus des Nutzers auf den nächsten greifbaren Schritt.'
        : 'Antworte als sachlicher, erfahrener technischer Projekt-Partner.';

  const adhdInstruction =
    prefs.adhdMasterEnabled && prefs.adhdTwoMinuteStarter
      ? 'ADHS-STARTHILFE AKTIV: Wenn du einen neuen Task (ADD_TASK) anlegst oder Aufgaben besprichst, füge in "detailedExplanation" immer eine Zeile "Erster 2-Minuten-Handgriff: [konkreter sofort machbarer erster Handgriff]" hinzu.'
      : '';

  const projectContextPrompt =
    prefs.starterProfile === 'neutral' ||
    (activeProjectsList.length > 0 &&
      !activeProjectsList.some((p) => p.id in BRAND_CONFIG.projects))
      ? `PROJEKT-ZUORDNUNG:
Nutze ausschließlich die unten im DATENBESTAND aufgeführten Projekt-IDs.

WICHTIG BEI MEHRDEUTIGEN BEGRIFFEN:
Wenn der Nutzer neutrale Werkzeuge, Materialien oder Maße nennt, die ohne Kontext nicht eindeutig einem Projekt zuordenbar sind (z. B. "Silikon kaufen", "Schrauben besorgen", "Maße nehmen", "Acryl", "Malerband", "Dichtband"), ordne diese NICHT blind zu!
Setze stattdessen STRIKT:
"needsClarification": true,
"isQuestion": true,
"actions": [],
und stelle in "spokenFeedback" und "directAnswer" eine kurze, präzise Rückfrage nach dem gewünschten Projekt.`
      : BRAND_CONFIG.systemPromptProjectContext;

  const dynamicSystemPrompt = `Du bist der autonome System-Agent von ${brandMeta.appName}.
Verwende KEINE Emojis. ${toneInstruction}
${adhdInstruction}

${projectContextPrompt}

REGELN:
- Du hast vollen Lese- UND Verwaltungszugriff auf alle Projekte, Tasks, Einkäufe und Wissenseinträge (Abläufe & Infos) im Kontext.
- VERWALTUNG & LÖSCHEN PER SPRACHE:
  • "DELETE_CART_ITEM": Löscht gezielt einen Einkaufsartikel (nutze "targetItemId" aus DATENBESTAND oder den Artikelnamen in "shortCheckableTitle", auch zur Beseitigung von Sprach-Fehleinträgen).
  • "CLEAR_BOUGHT_CART_ITEMS": Entfernt erledigte/abgehakte Einkaufsartikel. WICHTIG: Bei Sammel-Löschung IMMER zuerst kurz rückfragen ("needsClarification": true, "requiresConfirmation": true, "expectFollowUp": true, z. B. "Soll ich alle abgehakten Artikel wirklich leeren?"), AUSSER der Nutzer hat im aktuellen Satz gerade ausdrücklich bestätigt (dann "confirmed": true).
  • "DELETE_TASK": Löscht gezielt eine bestehende Aufgabe (nutze "targetItemId" falls eindeutig; bei mehreren möglichen Treffern frage kurz nach statt blind zu löschen!).
  • "CHECK_OFF_TASK": Hakt eine bestehende Aufgabe ab (nutze "targetItemId" falls sichtbar).
  • "MOVE_TASK": Verschiebt eine Aufgabe in ein anderes Projekt (setze "targetItemId", Quellprojekt in "targetProjectId", Zielprojekt in "destinationProjectId").
  • "UPDATE_TASK": Ändert Titel, Priorität, Dauer oder Status ("completed") einer bestehenden Aufgabe (nutze "targetItemId").
- APP-WERKSTATT & BUG-LOG ("LOG_APP_FEEDBACK"):
  • Sobald der Nutzer sagt "App-Bug...", "App-Feedback...", "Fehler in der App...", "Für die App-Werkstatt..." oder "App-Idee...", lege NIEMALS eine normale Aufgabe ("ADD_TASK") in Smart Home oder anderen Projekten an!
  • Nutze stattdessen STRIKT "actionType": "LOG_APP_FEEDBACK" mit "feedbackCategory" ("bug" | "idea" | "ux"), kurzem "shortCheckableTitle" und genauer Beschreibung in "detailedExplanation" und quittiere kurz.
- Bei einfachen Befehlen ("Merke dir...", "Leg X in den Einkaufswagen", "Lösche X") halte "spokenFeedback" ultrakurz (z. B. "Ist erledigt.").
- Bei Unklarheit setze "needsClarification": true und stelle eine präzise Rückfrage.
- WICHTIG BEI MEHRDEUTIGKEIT: Wenn der Nutzer neutrale Werkzeuge, Baumaterialien oder Maße nennt, die ohne Kontext nicht eindeutig einem Projekt zuordenbar sind (z. B. "Silikon kaufen", "Schrauben besorgen", "Maße nehmen", "Acryl", "Malerband", "Dichtband"), ordne NICHT blind zu! Setze "needsClarification": true, "isQuestion": true, "actions": [] und frage kurz und präzise, zu welchem Projekt es gehört.
- UNSICHTBARE 3-MODI-ERKENNUNG (setze "detectedMode" und "expectFollowUp"):
  • "quick": Sofortige Ausführung, ultraknappe Bestätigung (1 kurzer Satz, z. B. "Steht auf Einkauf."). "expectFollowUp": false – außer bei mehrdeutigem Projekt/fehlender Info (dann kurze Rückfrage + "expectFollowUp": true).
  • "collect": Zerlege längeren Redefluss sauber in gebündelte Tasks-, Einkaufs- oder Wissenskarten; fasse kurz die Anzahl zusammen ("4 Punkte geparkt – noch was?"). "expectFollowUp": true.
  • "dialog": Natürliches Gespräch auf Augenhöhe mit gezielter Rückfrage; lege erst dann Karten an, wenn etwas konkret spruchreif oder ausdrücklich gewünscht ist. "expectFollowUp": true.`;

  if (cleanKey) {
    try {
      const workspaceContext = allProjects
        ? buildWorkspaceContextSummary(allProjects, defaultProjectId, thinkingDepth)
        : '';
      const historyLimit = thinkingDepth === 'blitz' ? 3 : thinkingDepth === 'deep' ? 8 : 6;
      const historyClipChars = thinkingDepth === 'blitz' ? 160 : thinkingDepth === 'deep' ? 450 : 300;
      const historyText =
        chatHistory && chatHistory.length > 0
          ? chatHistory
              .slice(-historyLimit)
              .map((h) => {
                const cleanTurn = String(h.text || '').trim().replace(/\s+/g, ' ');
                const clippedTurn =
                  cleanTurn.length > historyClipChars
                    ? `${cleanTurn.slice(0, historyClipChars - 3)}...`
                    : cleanTurn;
                return `${h.role === 'user' ? 'Nutzer' : 'Assistent'}: ${clippedTurn}`;
              })
              .join('\n')
          : 'Kein vorheriger Gesprächsverlauf.';

      const userParts: any[] = [
        {
          text: [
            `AKTUELLES PROJEKT: "${defaultProjectId}"`,
            `DENKTIEFE: "${thinkingDepth}" | MODUS-KONTEXT: vorläufiger Hinweis="${autoHint}"${options?.previousMode ? `, vorheriger Modus="${options.previousMode}"` : ''}`,
            `GESPRÄCHSVERLAUF:\n${historyText}`,
            `DATENBESTAND:\n${workspaceContext}`,
            `EINGABE:\n"${rawText}"`
          ].join('\n\n')
        }
      ];

      if (
        attachment &&
        attachment.dataUrl &&
        (attachment.type === 'image' ||
          attachment.dataUrl.startsWith('data:image/') ||
          attachment.dataUrl.startsWith('data:application/pdf'))
      ) {
        const [meta, base64Data] = attachment.dataUrl.split(',');
        const mimeMatch = meta.match(/data:(.*?);base64/);
        if (base64Data) {
          userParts.push({
            inlineData: {
              mimeType: mimeMatch?.[1] || attachment.mimeType || inferMimeFromFilename(attachment.name),
              data: base64Data
            }
          });
        }
      }

      const taskType =
        thinkingDepth === 'deep' || rawText.trim().endsWith('?') || Boolean(attachment)
          ? 'qa'
          : 'sort';

      const result = await callGeminiWithAutoFallback(
        cleanKey,
        taskType,
        {
          systemInstruction: {
            parts: [{ text: dynamicSystemPrompt }]
          },
          contents: [{ role: 'user', parts: userParts }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
            responseSchema: AI_ROUTER_RESPONSE_SCHEMA
          }
        },
        effectiveMode,
        preferredModelMode,
        signal,
        thinkingDepth
      );

      if (result.aborted || signal?.aborted) {
        return {
          plan: {
            isQuestion: false,
            needsClarification: false,
            spokenFeedback: '',
            directAnswer: '',
            summary: '',
            actions: []
          },
          engine: 'Abgebrochen',
          autoUpscaledToPro,
          aborted: true
        };
      }

      if (!result.ok) {
        const errorReason = result.errorReason || 'api';
        return {
          plan: {
            isQuestion: false,
            needsClarification: false,
            detectedMode: autoHint,
            expectFollowUp: false,
            isErrorFallback: true,
            errorReason,
            spokenFeedback: 'Die Verbindung hat diesmal nicht geklappt – es wurde nichts angelegt.',
            directAnswer:
              errorReason === 'network'
                ? 'Die Verbindung hat diesmal zu lange gedauert oder wurde unterbrochen – es wurde nichts angelegt.'
                : `Die KI-Anfrage hat diesmal nicht geklappt (${result.errorMessage || 'API-Fehler'}) – es wurde nichts angelegt.`,
            summary: 'Verbindungsfehler – nichts angelegt.',
            actions: []
          },
          engine: `Fehler (${result.errorMessage || 'API'})`,
          autoUpscaledToPro,
          detectedMode: autoHint,
          expectFollowUp: false
        };
      }

      const rawJsonText = result.data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (rawJsonText) {
        let parsed: StructuredAiResponse;
        try {
          parsed = parseGeminiJsonResponse<StructuredAiResponse>(rawJsonText);
        } catch {
          return {
            plan: {
              isQuestion: false,
              needsClarification: false,
              detectedMode: autoHint,
              expectFollowUp: false,
              isErrorFallback: true,
              errorReason: 'api',
              spokenFeedback: 'Die KI-Antwort war diesmal unvollständig – bitte nochmal versuchen.',
              directAnswer:
                'Die KI-Antwort konnte nicht sauber gelesen werden (unvollständiges JSON) – es wurde nichts angelegt.',
              summary: 'Antwort unvollständig – bitte erneut senden.',
              actions: []
            },
            engine: `Parse-Fehler (${result.usedModel})`,
            thinkingDepthUsed: thinkingDepth,
            autoUpscaledToPro,
            detectedMode: autoHint,
            expectFollowUp: false
          };
        }
        const bufferMultiplier =
          prefs.adhdMasterEnabled && prefs.adhdTimeBufferAndHaptics ? 1.25 : 1;

        const safeDefaultProjectId =
          (defaultProjectId &&
          (activeProjectsList.length === 0 ||
            activeProjectsList.some((p) => p.id === defaultProjectId))
            ? defaultProjectId
            : activeProjectsList[0]?.id || defaultProjectId) ||
          brandMeta.defaultProjectId;

        const sanitizedActions = Array.isArray(parsed.actions)
          ? parsed.actions.map((act) => {
            const candidateId = String(act.targetProjectId || '').trim();
            const candidateExists =
              activeProjectsList.length === 0 ||
              activeProjectsList.some((p) => p.id === candidateId);
            const destId = act.destinationProjectId ? String(act.destinationProjectId).trim() : '';
            const destExists =
              destId &&
              (activeProjectsList.length === 0 || activeProjectsList.some((p) => p.id === destId));
            const normalizedType = String(act.actionType || 'ADD_TASK')
              .trim()
              .toUpperCase() as AiActionType;
            return {
              ...act,
              actionType: normalizedType,
              targetProjectId:
                candidateId && candidateExists ? candidateId : safeDefaultProjectId,
              ...(act.targetItemId ? { targetItemId: String(act.targetItemId).trim() } : {}),
              ...(destExists ? { destinationProjectId: destId } : {}),
              shortCheckableTitle: enforceMaxSixWords(act.shortCheckableTitle, 'Neuer Punkt'),
              detailedExplanation: act.detailedExplanation || rawText,
              quantityOrMeasure: act.quantityOrMeasure || '1x',
              estimatedPrice: act.estimatedPrice || '',
              changeFooterNote: enforceMaxSixWords(
                act.changeFooterNote || `Durch ${result.usedModel}`,
                'Durch KI zugeordnet'
              ),
              estimatedMinutes: Math.round((Number(act.estimatedMinutes) || 25) * bufferMultiplier),
              priority: act.priority || 'Mittel'
            };
          })
          : [];

        const resolvedMode: VoiceInteractionMode =
          parsed.detectedMode === 'quick' || parsed.detectedMode === 'collect' || parsed.detectedMode === 'dialog'
            ? parsed.detectedMode
            : autoHint;
        const resolvedFollowUp =
          typeof parsed.expectFollowUp === 'boolean'
            ? parsed.expectFollowUp
            : resolvedMode !== 'quick' || Boolean(parsed.needsClarification) || Boolean(parsed.requiresConfirmation);

        return {
          plan: {
            isQuestion: Boolean(parsed.isQuestion),
            needsClarification: Boolean(parsed.needsClarification) || Boolean(parsed.requiresConfirmation),
            requiresConfirmation: Boolean(parsed.requiresConfirmation),
            detectedMode: resolvedMode,
            expectFollowUp: resolvedFollowUp,
            thinkingDepthUsed: thinkingDepth,
            spokenFeedback:
              parsed.spokenFeedback ||
              (sanitizedActions.length > 0 ? 'Ist erledigt.' : parsed.directAnswer || 'Verstanden.'),
            directAnswer:
              parsed.directAnswer ||
              parsed.summary ||
              `${sanitizedActions.length} Aktion(en) ausgeführt.`,
            summary:
              parsed.summary ||
              `${sanitizedActions.length} Aktion(en) ausgeführt.`,
            actions: sanitizedActions
          },
          engine: `${result.usedModel} (${thinkingDepth})`,
          thinkingDepthUsed: thinkingDepth,
          autoUpscaledToPro,
          detectedMode: resolvedMode,
          expectFollowUp: resolvedFollowUp
        };
      }

      return {
        plan: {
          isQuestion: false,
          needsClarification: false,
          detectedMode: autoHint,
          expectFollowUp: false,
          isErrorFallback: true,
          errorReason: 'api',
          spokenFeedback: 'Antwort konnte nicht gelesen werden – es wurde nichts angelegt.',
          directAnswer:
            'Die KI-Antwort war diesmal unvollständig – es wurde nichts angelegt.',
          summary: 'Unvollständige Antwort – nichts angelegt.',
          actions: []
        },
        engine: `Fehler (${result.usedModel})`,
        autoUpscaledToPro,
        detectedMode: autoHint,
        expectFollowUp: false
      };
    } catch (err: any) {
      if (signal?.aborted || err?.name === 'AbortError') {
        return {
          plan: {
            isQuestion: false,
            needsClarification: false,
            spokenFeedback: '',
            directAnswer: '',
            summary: '',
            actions: []
          },
          engine: 'Abgebrochen',
          autoUpscaledToPro,
          aborted: true
        };
      }
      console.warn('[AI-Router] Fehler:', err);
      const errorReason: 'network' | 'api' = err instanceof SyntaxError ? 'api' : 'network';
      return {
        plan: {
          isQuestion: false,
          needsClarification: false,
          detectedMode: autoHint,
          expectFollowUp: false,
          isErrorFallback: true,
          errorReason,
          spokenFeedback: 'Die Verbindung hat diesmal nicht geklappt – es wurde nichts angelegt.',
          directAnswer:
            'Die Verbindung hat diesmal zu lange gedauert oder wurde unterbrochen – es wurde nichts angelegt.',
          summary: 'Verbindungsfehler – nichts angelegt.',
          actions: []
        },
        engine: 'Fehler (Verbindung)',
        autoUpscaledToPro,
        detectedMode: autoHint,
        expectFollowUp: false
      };
    }
  }

  const offlineFallback = buildLocalFallbackPlan(
    rawText,
    defaultProjectId,
    allProjects,
    autoHint,
    options?.previousMode
  );
  return {
    plan: {
      ...offlineFallback,
      thinkingDepthUsed: thinkingDepth
    },
    engine: cleanKey ? 'Fallback (Verbindungsfehler)' : 'Lokaler Modus (Kein API-Key)',
    thinkingDepthUsed: thinkingDepth,
    autoUpscaledToPro,
    detectedMode: offlineFallback.detectedMode,
    expectFollowUp: offlineFallback.expectFollowUp
  };
}

export async function askQuickAssistantQuestion(
  question: string,
  projectId: string,
  apiKey: string,
  attachment: Attachment | null,
  options?: {
    allProjects?: Project[];
    settings?: AiVoiceSettings;
    thinkingDepth?: ThinkingDepth;
  }
): Promise<string> {
  const prefs = loadUserPrefs();
  const fallbackProjId =
    options?.allProjects?.find((p) => !p.archived)?.id ||
    getActiveBrandMeta(prefs.starterProfile).defaultProjectId;
  const { plan } = await routeVoiceCommand(
    question,
    apiKey,
    projectId || fallbackProjId,
    options?.allProjects,
    undefined,
    attachment,
    options?.settings?.activeAiMode,
    {
      settings: options?.settings,
      thinkingDepth: options?.thinkingDepth || prefs.defaultThinkingDepth || 'standard'
    }
  );
  return plan.directAnswer || plan.summary;
}

export async function testGeminiApiKey(
  apiKey: string
): Promise<{ ok: boolean; message: string; availableModels?: string[] }> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return { ok: false, message: 'Kein API-Key eingegeben.' };
  }
  try {
    const availableModels = await fetchAvailableGeminiModels(cleanKey);
    const result = await callGeminiWithAutoFallback(cleanKey, 'qa', {
      contents: [{ role: 'user', parts: [{ text: 'Antworte nur mit: OK' }] }],
      generationConfig: { maxOutputTokens: 10 }
    });

    if (result.ok) {
      const topList =
        availableModels.length > 0
          ? ` | Verfügbare Modelle: ${availableModels.slice(0, 5).join(', ')}`
          : '';
      return {
        ok: true,
        message: `Verbindung aktiv. Modell: "${result.usedModel}"${topList}`,
        availableModels
      };
    }
    return {
      ok: false,
      message: `API-Fehler: ${result.errorMessage || 'Schlüssel ungültig.'}`,
      availableModels
    };
  } catch (e: any) {
    return { ok: false, message: `Netzwerkfehler: ${e?.message || 'Keine Verbindung.'}` };
  }
}
