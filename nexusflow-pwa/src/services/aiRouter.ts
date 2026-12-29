import {
  AiActionType,
  AiVoiceSettings,
  AppFeedbackCategory,
  Attachment,
  BanditUserPreferences,
  CompanionOperatingMode,
  CompanionRule,
  GoogleCalendarEventItem,
  InventoryItem,
  KnowledgeKind,
  PriorityType,
  Project,
  ReminderRecurrence,
  CartItem,
  TaskItem,
  ThinkingDepth,
  VoiceInteractionMode,
  WeekChange,
  WeekdayId,
  WeeklyPlanBlock
} from '../types';
import {
  BRAND_CONFIG,
  COMPANION_MODE_PROMPTS,
  getActiveBrandMeta
} from '../config/brandConfig';
import {
  STORAGE_KEYS,
  getActiveAiMode,
  getIdbItemSync,
  loadCompanionRules,
  loadGoogleCalendarCache,
  loadInventoryItems,
  loadUserPrefs,
  loadWeeklyPlanBlocks,
  saveIdbItem,
  triggerHapticFeedback
} from './storage';
import { WEEKDAY_ORDER, getWeekdayLabel, parseWeekdayToken } from './weeklyPlanManager';
import {
  dateToWeekdayId,
  describeBaseWeek,
  describeDay,
  describeNextDays,
  parseDateKey,
  parseFreeDay,
  startOfWeek,
  toDateKey
} from './weekSchedule';
import type { TaskPlan } from './rounds';
import { formatGoogleEventsCompactSummary } from './googleCalendarBridge';
import { beschreibeWissen } from './masse';
import { speakText, stopAllSpeech, stopSpeaking, testGiselaVoice, unlockAudioPlayback } from './azureSpeech';
import { classifyLiveSpeechIntent } from './voiceModeClassifier';
import { countLabel } from './germanCount';
import { moveMeasuresToDetails } from './measureTitle';
import {
  formatReminderSpoken,
  normalizeRecurrence,
  normalizeReminderAt,
  parseSpokenReminder
} from './reminderText';
import { toLocalDateTimeInputValue } from './reminderTime';
import { describeKeptThought, isLateActionAllowed } from './inbox';
import { mentionsWeekList, parseOfflineNumberToken, splitOfflineCartItem } from './offlineQuantity';
import { isShortClearCommand } from './shortCommand';
import {
  MODEL_DEEP,
  MODEL_FLASH,
  MODEL_LITE,
  MODEL_LITE_FALLBACK,
  costRank,
  isExpensiveModel,
  isOutdatedDirectModel,
  isRetiredModel,
  thinkingConfigFor
} from './geminiModels';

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
  const stored = getIdbItemSync<string>(STORAGE_KEYS.PREFERRED_MODEL, 'SMART_PRO');
  // Eine fest gewählte ausgemusterte oder teure Direktwahl (z. B. Argon) frisst Tokens: zurück auf Smart-Mix
  if (isOutdatedDirectModel(stored)) {
    saveIdbItem(STORAGE_KEYS.PREFERRED_MODEL, 'SMART_PRO');
    return 'SMART_PRO';
  }
  return stored;
}


export function setPreferredModelMode(mode: string): void {
  saveIdbItem(STORAGE_KEYS.PREFERRED_MODEL, mode);
}

interface StructuredAiActionPlan {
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
  /** Lokale Zeit „YYYY-MM-DDTHH:mm“, „none“ entfernt die Erinnerung */
  reminderAt?: string;
  reminderRecurrence?: ReminderRecurrence;
  /** Aufgabe für einen Tag oder eine Woche vormerken, ohne Uhrzeit */
  planTask?: TaskPlan;
  /** Einkauf: Wocheneinkauf oder Liste des Projekts */
  shoppingList?: 'week' | 'project';
  shoppingWhen?: 'now' | 'later';
  /** Einkauf: Laden, in dem es gekauft wird („Metro“) */
  shoppingStore?: string;
  inventoryName?: string;
  inventoryQuantity?: number;
  inventoryUnit?: string;
  inventoryMode?: 'set' | 'delta';
  inventoryMinQuantity?: number;
  inventoryCategory?: string;
  inventoryNotes?: string;
  companionMode?: CompanionOperatingMode;
  quietHours?: number;
  quietUntilHour?: number;
  ruleText?: string;
  ruleScope?: 'always' | CompanionOperatingMode;
  ruleQuery?: string;
  weeklyWeekday?: WeekdayId;
  weeklyStartTime?: string;
  weeklyEndTime?: string;
  weeklyTitle?: string;
  weeklyProjectId?: string;
  weeklyTargetMode?: CompanionOperatingMode;
  weeklyAutoQuiet?: boolean;
  weeklyNotes?: string;
  weeklyTheme?: string;
  weeklyEveryTwoWeeks?: boolean;
  weeklyLeadMinutes?: number;
  weeklyTakeAlong?: string;
  weeklyPrivate?: boolean;
  weeklyQuery?: string;
  /** Nur für dieses Datum: frei, einen Eintrag streichen, eintragen/ändern, wie Grundwoche */
  dayChange?: 'free' | 'skip' | 'set' | 'restore';
  blockId?: string;
  title?: string;
  dateIso?: string;
  startTime?: string;
  endTime?: string;
  description?: string;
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
  /** Die Eingabe enthält etwas, das noch nirgends abgelegt ist */
  openThought?: boolean;
  thinkingDepthUsed?: ThinkingDepth;
  isErrorFallback?: boolean;
  errorReason?: 'timeout' | 'network' | 'api';
  actions: StructuredAiActionPlan[];
}

export interface ChatTurnHistory {
  role: 'user' | 'assistant';
  text: string;
}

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
      .filter((m: any) => {
        const lowerName = typeof m?.name === 'string' ? m.name.toLowerCase() : '';
        return (
          Array.isArray(m?.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent') &&
          lowerName.includes('gemini') &&
          !lowerName.includes('embedding') &&
          !lowerName.includes('vision-only')
        );
      })
      .map((m: any) => String(m.name).replace(/^models\//i, ''))
      // Ausgemusterte Modelle (z. B. Argon) werden nur noch umgeleitet: nicht mehr anbieten
      .filter((name: string) => !isRetiredModel(name));

    const modelTierRank = (name: string): number => {
      const lower = name.toLowerCase();
      if (lower.includes('carbon') || lower.includes('ultra') || lower.includes('pro')) return 3;
      if (lower.includes('neon') || lower.includes('plus')) return 2;
      if (lower.includes('hydrogen') || (lower.includes('flash') && !lower.includes('lite'))) {
        return 1;
      }
      return 0;
    };

    return models.sort((a, b) => {
      const verA = parseFloat(a.match(/gemini-(\d+(?:\.\d+)?)/i)?.[1] || '0');
      const verB = parseFloat(b.match(/gemini-(\d+(?:\.\d+)?)/i)?.[1] || '0');
      if (verB !== verA) return verB - verA;
      return modelTierRank(b) - modelTierRank(a);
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

  // 1. Expliziter Einzel-Override auf Blitz oder Tief hat strikt Vorrang
  if (requestedDepth === 'blitz' || requestedDepth === 'deep') {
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

  // 3. Keine feste Tiefe mehr: Gisela wählt selbst. Ein alter Experten-Fallback
  //    (ALWAYS_PRO/ALWAYS_FLASH) greift nur noch ohne gespeicherte Einstellungen.
  const hasExplicitStandardDepth = requestedDepth === 'standard' || Boolean(prefs);
  if (!hasExplicitStandardDepth) {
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
  }

  const currentMode = requestedMode || settings?.activeAiMode || getActiveAiMode() || 'flash';
  const isDeepAnalysisQuery = DEEP_ANALYSIS_REGEX.test(rawText);
  // Kurze, eindeutige Befehle laufen über Blitz – außer ein Modell ist ausdrücklich festgelegt
  const hasPinnedModel = !['', 'SMART_PRO', 'ALWAYS_FLASH'].includes(preferredModelMode.trim());
  if (!attachment && !hasPinnedModel && isShortClearCommand(rawText)) {
    return {
      thinkingDepth: 'blitz',
      effectiveMode: 'flash',
      autoUpscaledToPro: false,
      preferredModelMode
    };
  }
  // Das teure Denkmodell gibt es nur über „Genauer nachforschen“, nie von selbst
  const autoUpscaledToPro = false;
  void isDeepAnalysisQuery;
  const resolvedDepth: ThinkingDepth =
    autoUpscaledToPro || (!hasExplicitStandardDepth && currentMode === 'research')
      ? 'deep'
      : 'standard';

  return {
    thinkingDepth: resolvedDepth,
    effectiveMode: resolvedDepth === 'deep' ? 'research' : 'flash',
    autoUpscaledToPro,
    preferredModelMode
  };
}

async function buildModelCandidateList(
  _apiKey: string,
  _task: 'sort' | 'qa',
  effectiveMode?: 'flash' | 'research',
  preferredModelModeOverride?: string,
  thinkingDepth?: ThinkingDepth
): Promise<string[]> {
  const rawMode = (preferredModelModeOverride || getPreferredModelMode() || 'SMART_PRO').trim();
  // Ausgemusterte Direktwahl (z. B. Argon) zählt nicht mehr
  const mode = isRetiredModel(rawMode) ? 'SMART_PRO' : rawMode;
  const isCustomDirectModel =
    mode !== '' && mode !== 'SMART_PRO' && mode !== 'ALWAYS_PRO' && mode !== 'ALWAYS_FLASH';
  // Ein teures Denkmodell kommt nur bei „Tief“ zum Zug, nie bei kurzen Befehlen oder im Alltag
  const directForEveryday = isCustomDirectModel && !isExpensiveModel(mode);

  if (thinkingDepth === 'blitz') {
    const list = [MODEL_LITE, MODEL_LITE_FALLBACK, MODEL_FLASH];
    return directForEveryday ? Array.from(new Set([mode, ...list])) : list;
  }

  if (thinkingDepth === 'standard') {
    const list = [MODEL_FLASH, MODEL_LITE, MODEL_LITE_FALLBACK];
    return directForEveryday ? Array.from(new Set([mode, ...list])) : list;
  }

  if (thinkingDepth === 'deep') {
    const list = [MODEL_DEEP, MODEL_FLASH];
    if (isCustomDirectModel) {
      return Array.from(new Set([mode, ...list]));
    }
    return list;
  }

  const defaultsProFirst = [MODEL_DEEP, MODEL_FLASH];
  const defaultsFlashFirst = [MODEL_FLASH, MODEL_LITE, MODEL_LITE_FALLBACK];

  let baseList: string[] = [];
  if (isCustomDirectModel && (effectiveMode === 'research' || !isExpensiveModel(mode))) {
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
  if (modelsRejectingThinkingConfig.has(modelName)) {
    return { bodyPayload: payload, usedThinkingConfig: false };
  }

  const resolvedDepth: ThinkingDepth =
    thinkingDepth || (effectiveMode === 'research' ? 'deep' : 'blitz');
  const thinkingConfig = thinkingConfigFor(modelName, resolvedDepth);

  if (!thinkingConfig) {
    return { bodyPayload: payload, usedThinkingConfig: false };
  }

  return {
    bodyPayload: {
      ...payload,
      generationConfig: {
        ...((payload.generationConfig as Record<string, unknown>) || {}),
        thinkingConfig
      }
    },
    usedThinkingConfig: true
  };
}

export async function callGeminiWithAutoFallback(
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

  // Notfall: das günstigste verfügbare Modell nehmen, nie automatisch ein teures Denkmodell
  const liveModels = (await fetchAvailableGeminiModels(cleanKey, signal))
    .filter((name) => !isExpensiveModel(name))
    .sort((a, b) => costRank(a) - costRank(b));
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
    openThought: {
      type: 'BOOLEAN',
      description:
        'TRUE, wenn die Eingabe etwas enthält, das der Nutzer wiederfinden will (Vorhaben, Idee, Besorgung, Merkposten) und das du mit deinen Aktionen noch nicht abgelegt hast. FALSE bei reinen Fragen, Plauderei, Abbruch oder wenn alles abgelegt ist.'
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
              'LOG_APP_FEEDBACK',
              'UPSERT_INVENTORY_ITEM',
              'DELETE_INVENTORY_ITEM',
              'SET_COMPANION_MODE',
              'SAVE_COMPANION_RULE',
              'DELETE_COMPANION_RULE',
              'UPSERT_WEEKLY_BLOCK',
              'DELETE_WEEKLY_BLOCK',
              'CHANGE_DAY',
              'CREATE_GOOGLE_CALENDAR_EVENT',
              'OPEN_ITEM'
            ]
          },
          targetProjectId: {
            type: 'STRING'
          },
          targetItemId: {
            type: 'STRING',
            description:
              'Exakte ID eines bestehenden Eintrags aus DATENBESTAND (Task, Einkauf, Wissen, Bestand oder Google-Termin), sofern bekannt.'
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
            description:
              'STRIKT maximal 6 Wörter, sachlich, ohne Emojis. Nennt nur das Ding oder den Handgriff, NIEMALS Maße (richtig: "Windfang-Verdeckung").'
          },
          detailedExplanation: {
            type: 'STRING',
            description:
              'Technische Details, gegliederte Maße (je Maß eine Zeile), Feedback-Beschreibung oder der erste 2-Minuten-Handgriff.'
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
            type: 'NUMBER',
            description: 'Dauer in Minuten. NUR setzen, wenn der Nutzer selbst eine Dauer nennt. Niemals schätzen.'
          },
          priority: {
            type: 'STRING',
            enum: ['Niedrig', 'Mittel', 'Hoch']
          },
          reminderAt: {
            type: 'STRING',
            description:
              'Erinnerungszeitpunkt bei ADD_TASK oder UPDATE_TASK als lokale Zeit "YYYY-MM-DDTHH:mm". Nur setzen, wenn der Nutzer Tag oder Uhrzeit nennt. "none" entfernt eine Erinnerung.'
          },
          reminderRecurrence: {
            type: 'STRING',
            enum: ['none', 'daily', 'weekly'],
            description: 'Wiederholung der Erinnerung: daily = jeden Tag, weekly = jede Woche am selben Wochentag.'
          },
          planTask: {
            type: 'STRING',
            enum: ['today', 'tomorrow', 'this-week', 'next-week', 'none'],
            description: 'Aufgabe bei ADD_TASK oder UPDATE_TASK ohne Uhrzeit für einen Tag oder eine Woche vormerken.'
          },
          shoppingList: {
            type: 'STRING',
            enum: ['week', 'project'],
            description: 'Liste bei ADD_CART_ITEM: week = Wocheneinkauf, project = Liste von targetProjectId.'
          },
          shoppingWhen: {
            type: 'STRING',
            enum: ['now', 'later'],
            description: 'Bei ADD_CART_ITEM: later = irgendwann, eilt nicht. Sonst now.'
          },
          shoppingStore: {
            type: 'STRING',
            description: 'Bei ADD_CART_ITEM: Laden, wenn genannt („Mehl von der Metro“ = Metro). Sonst leer lassen.'
          },
          inventoryName: {
            type: 'STRING',
            description: 'Artikelname für UPSERT_INVENTORY_ITEM oder DELETE_INVENTORY_ITEM.'
          },
          inventoryQuantity: {
            type: 'NUMBER',
            description: 'Menge (absolut bei mode=set, oder positive/negative Änderung bei mode=delta).'
          },
          inventoryUnit: {
            type: 'STRING',
            description: 'Einheit, z. B. kg, Stk., Karton, L, Sack.'
          },
          inventoryMode: {
            type: 'STRING',
            enum: ['set', 'delta'],
            description: 'set für absoluten Bestand, delta für Zu- oder Abbuchen.'
          },
          inventoryMinQuantity: {
            type: 'NUMBER',
            description: 'Optionaler Mindestbestand.'
          },
          inventoryCategory: {
            type: 'STRING'
          },
          inventoryNotes: {
            type: 'STRING'
          },
          companionMode: {
            type: 'STRING',
            enum: ['workshop', 'feierabend'],
            description: 'Ziel-Betriebsmodus bei SET_COMPANION_MODE.'
          },
          quietHours: {
            type: 'NUMBER',
            description: 'Optionale Ruhezeit-Stunden ab jetzt (z. B. 10).'
          },
          quietUntilHour: {
            type: 'NUMBER',
            description: 'Optionale Ziel-Uhrzeit für Ruhezeit bis morgen früh (z. B. 7 für 07:00).'
          },
          ruleText: {
            type: 'STRING',
            description: 'Regeltext bei SAVE_COMPANION_RULE.'
          },
          ruleScope: {
            type: 'STRING',
            enum: ['always', 'workshop', 'feierabend'],
            description: 'Geltungsbereich der Regel bei SAVE_COMPANION_RULE.'
          },
          ruleQuery: {
            type: 'STRING',
            description: 'Suchbegriff bei DELETE_COMPANION_RULE.'
          },
          weeklyWeekday: {
            type: 'STRING',
            enum: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
            description: 'Wochentag bei UPSERT_WEEKLY_BLOCK oder DELETE_WEEKLY_BLOCK.'
          },
          weeklyStartTime: {
            type: 'STRING',
            description: 'Startzeit HH:mm bei UPSERT_WEEKLY_BLOCK.'
          },
          weeklyEndTime: {
            type: 'STRING',
            description: 'Endzeit HH:mm bei UPSERT_WEEKLY_BLOCK.'
          },
          weeklyTitle: {
            type: 'STRING',
            description: 'Titel des Wochenblocks bei UPSERT_WEEKLY_BLOCK.'
          },
          weeklyProjectId: {
            type: 'STRING',
            description: 'Optionale Projekt-ID für UPSERT_WEEKLY_BLOCK.'
          },
          weeklyTargetMode: {
            type: 'STRING',
            enum: ['workshop', 'feierabend'],
            description: 'Optionaler Betriebs-Modus während des Blocks.'
          },
          weeklyAutoQuiet: {
            type: 'BOOLEAN',
            description: 'TRUE wenn Erinnerungen während des Blocks stummgeschaltet werden sollen.'
          },
          weeklyNotes: {
            type: 'STRING',
            description: 'Optionale Notiz für UPSERT_WEEKLY_BLOCK.'
          },
          weeklyTheme: {
            type: 'STRING',
            description: 'Thema des Blocks, möglichst wörtlich ein vorhandenes Thema (Gruppe) der Aufgaben.'
          },
          weeklyEveryTwoWeeks: {
            type: 'BOOLEAN',
            description: 'TRUE, wenn der Block nur jede zweite Woche ist. Dann "dateIso" = nächster Termin.'
          },
          weeklyLeadMinutes: {
            type: 'NUMBER',
            description: 'So viele Minuten vorher soll die App sich melden (z. B. 30 vor dem Bus).'
          },
          weeklyTakeAlong: { type: 'STRING', description: 'Was mitzunehmen ist, kommagetrennt.' },
          weeklyPrivate: {
            type: 'BOOLEAN',
            description: 'TRUE, wenn der Titel nicht in Meldungen erscheinen soll (Arzt, Therapie, Privates).'
          },
          dayChange: {
            type: 'STRING',
            enum: ['free', 'skip', 'set', 'restore'],
            description: 'Art der Änderung bei CHANGE_DAY, gilt nur für "dateIso".'
          },
          weeklyQuery: {
            type: 'STRING',
            description: 'Suchbegriff (Titel/Zeitfenster) bei DELETE_WEEKLY_BLOCK.'
          },
          blockId: {
            type: 'STRING',
            description:
              'Exakte Block-ID aus [id: ...] in GRUNDWOCHE oder DIE NÄCHSTEN TAGE bei DELETE_WEEKLY_BLOCK und CHANGE_DAY.'
          },
          title: {
            type: 'STRING',
            description: 'Titel des Termins bei CREATE_GOOGLE_CALENDAR_EVENT.'
          },
          dateIso: {
            type: 'STRING',
            description: 'Datum YYYY-MM-DD bei CREATE_GOOGLE_CALENDAR_EVENT und CHANGE_DAY (aus HEUTIGES DATUM ableiten).'
          },
          startTime: {
            type: 'STRING',
            description: 'Startzeit HH:mm bei CREATE_GOOGLE_CALENDAR_EVENT.'
          },
          endTime: {
            type: 'STRING',
            description: 'Endzeit HH:mm bei CREATE_GOOGLE_CALENDAR_EVENT.'
          },
          description: {
            type: 'STRING',
            description: 'Optionale Beschreibung bei CREATE_GOOGLE_CALENDAR_EVENT.'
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

/** Priorität, Dauer und Erinnerung, damit Fragen wie „Was ist morgen dran?“ beantwortbar sind. */
function describeTaskForAi(task: TaskItem): string {
  const parts = [
    task.priority && task.priority !== 'Mittel' ? `Priorität ${task.priority}` : '',
    task.estimatedMinutes > 0 ? `${task.estimatedMinutes} Min.` : '',
    task.reminderAt ? `Erinnerung ${formatReminderSpoken(task.reminderAt, task.reminderRecurrence)}` : '',
    task.plannedDay === toDateKey(new Date()) ? 'für heute vorgemerkt' : '',
    task.plannedWeek && task.plannedWeek >= toDateKey(startOfWeek(new Date()))
      ? `vorgemerkt für Woche ab ${task.plannedWeek}`
      : ''
  ].filter(Boolean);
  return parts.length > 0 ? ` (${parts.join(', ')})` : '';
}

/** Auf welcher Einkaufsliste ein Artikel steht, wenn es nicht die normale Projektliste ist. */
function describeCartItemForAi(item: CartItem): string {
  const parts = [item.list === 'week' ? 'Wocheneinkauf' : '', item.later ? 'irgendwann' : ''].filter(Boolean);
  return parts.length > 0 ? ` (${parts.join(', ')})` : '';
}

function buildWorkspaceContextSummary(
  projects: Project[],
  activeProjectId?: string,
  thinkingDepth: ThinkingDepth = 'standard',
  inventoryItems: InventoryItem[] = [],
  companionMode: CompanionOperatingMode = 'workshop',
  weeklyPlanBlocks: WeeklyPlanBlock[] = [],
  weekChanges: WeekChange[] = [],
  googleCalendarSyncEnabled = false,
  googleCalendarEvents: GoogleCalendarEventItem[] = [],
  /** Wonach gerade gefragt wird; danach richtet sich, welches Wissen mit Inhalt mitgeht */
  question = ''
): string {
  if (!Array.isArray(projects) || projects.length === 0) return 'Keine Projekte geladen.';
  const activeProjects = projects.filter((p) => !p.archived);
  if (activeProjects.length === 0) return 'Keine aktiven Projekte geladen.';

  // Ohne geöffnetes Projekt (Startseite) sind alle Projekte gleich wichtig
  const resolvedActiveId =
    activeProjectId && activeProjects.some((p) => p.id === activeProjectId) ? activeProjectId : '';

  const inventorySummaryLine =
    inventoryItems.length > 0
      ? `\n\nBESTAND (${inventoryItems.length} Artikel):\n${inventoryItems
        .slice(0, thinkingDepth === 'blitz' ? 6 : 16)
        .map(
          (inv) =>
            `- [Bestand id="${inv.id}" proj="${inv.projectId}"] ${inv.name}: ${inv.quantity} ${inv.unit}${typeof inv.minQuantity === 'number' ? ` (Min: ${inv.minQuantity})` : ''
            }`
        )
        .join('\n')}`
      : '';

  const knowledge = beschreibeWissen(activeProjects, resolvedActiveId, question, thinkingDepth);
  const knowledgeBlock = knowledge ? `\n\n${knowledge}` : '';

  const nextDays = describeNextDays(weeklyPlanBlocks, weekChanges, activeProjects, new Date(), true);
  const weeklySummaryBlock = nextDays
    ? `\n\nGRUNDWOCHE (wiederholt sich):\n${describeBaseWeek(weeklyPlanBlocks, activeProjects) || '(leer)'}` +
      `\n\nDIE NÄCHSTEN TAGE (so läuft es wirklich):\n${nextDays}`
    : '';

  if (thinkingDepth === 'blitz') {
    const clipBlitzTitle = (rawTitle: string): string => {
      const compact = String(rawTitle || '').trim().replace(/\s+/g, ' ');
      return compact.length > 36 ? `${compact.slice(0, 35)}…` : compact;
    };
    const base = activeProjects
      .map((p) => {
        if (p.id === resolvedActiveId) {
          const openTasksCompact = p.tasks
            .filter((t) => !t.completed)
            .slice(0, 8)
            .map((t) => `${t.id}: ${clipBlitzTitle(t.title)}${describeTaskForAi(t)}`)
            .join(' | ');
          const openCartCompact = p.cart
            .filter((c) => !c.completed)
            .slice(0, 8)
            .map((c) => `${c.id}: ${clipBlitzTitle(c.title)}${describeCartItemForAi(c)}`)
            .join(' | ');
          const boughtCount = p.cart.filter((c) => c.completed).length;
          return (
            `PROJEKT ID="${p.id}" | NAME="${p.name}" | BEREICH="${p.domain}" (AKTIV)` +
            `${openTasksCompact ? ` | OFFENE_TASKS=[${openTasksCompact}]` : ''}` +
            `${openCartCompact ? ` | OFFENE_EINKÄUFE=[${openCartCompact}]` : ''}` +
            `${boughtCount > 0 ? ` | ERLEDIGTE_EINKÄUFE=${boughtCount}` : ''}`
          );
        }
        return `PROJEKT ID="${p.id}" | NAME="${p.name}" | BEREICH="${p.domain}"`;
      })
      .join('\n');
    return `${base}${knowledgeBlock}${inventorySummaryLine}${weeklySummaryBlock}`;
  }

  const maxActiveTasks = thinkingDepth === 'deep' ? 15 : 8;
  const maxActiveCartOpen = thinkingDepth === 'deep' ? 10 : 8;
  const maxActiveCartDone = thinkingDepth === 'deep' ? 5 : 3;
  const maxOtherItems = !resolvedActiveId ? maxActiveTasks : thinkingDepth === 'deep' ? 5 : 3;

  const reminderLines = activeProjects
    .flatMap((p) =>
      p.tasks
        .filter((t) => !t.completed && t.reminderAt?.trim())
        .map((t) => `- [Task id="${t.id}"] ${t.title} (${p.name})${describeTaskForAi(t)}`)
    )
    .slice(0, 12)
    .join('\n');
  const reminderBlock = reminderLines ? `\n\nGESTELLTE ERINNERUNGEN:\n${reminderLines}` : '';

  const projectLines = activeProjects
    .map((p) => {
      if (p.id === resolvedActiveId) {
        const openTasks = p.tasks
          .filter((t) => !t.completed)
          .slice(0, maxActiveTasks)
          .map(
            (t) =>
              `- [Task id="${t.id}"] ${t.title}${t.assemblyGroup ? ` (Thema: ${t.assemblyGroup})` : ''}${describeTaskForAi(t)}`
          )
          .join('\n');
        const completedTasks =
          companionMode === 'feierabend' || thinkingDepth === 'deep'
            ? p.tasks
              .filter((t) => t.completed)
              .slice(0, 6)
              .map((t) => `- [Task erledigt id="${t.id}"] ${t.title}`)
              .join('\n')
            : '';
        const openCart = p.cart
          .filter((c) => !c.completed)
          .slice(0, maxActiveCartOpen)
          .map((c) => `- [Einkauf id="${c.id}"] ${c.title} (${c.quantity})${describeCartItemForAi(c)}`)
          .join('\n');
        const boughtCart = p.cart
          .filter((c) => c.completed)
          .slice(0, maxActiveCartDone)
          .map((c) => `- [Einkauf erledigt id="${c.id}"] ${c.title} (${c.quantity})`)
          .join('\n');
        return `PROJEKT ID="${p.id}" | NAME="${p.name}" | BEREICH="${p.domain}" (AKTIV):\n${openTasks || '(Keine offenen Tasks)'
          }${completedTasks ? `\n${completedTasks}` : ''}${openCart ? `\n${openCart}` : ''}${boughtCart ? `\n${boughtCart}` : ''
          }`;
      }

      const anchorTitles = [
        ...p.tasks
          .filter((t) => !t.completed)
          .map(
            (t) =>
              `- [Task id="${t.id}"] ${String(t.title || '').trim().slice(0, 80)}${describeTaskForAi(t)}`
          ),
        ...p.cart
          .filter((c) => !c.completed)
          .map((c) => `- [Einkauf id="${c.id}"] ${String(c.title || '').trim().slice(0, 80)}${describeCartItemForAi(c)}`)
      ]
        .slice(0, maxOtherItems)
        .join('\n');

      const completedOther =
        companionMode === 'feierabend'
          ? p.tasks
            .filter((t) => t.completed)
            .slice(0, 3)
            .map((t) => `- [Task erledigt id="${t.id}"] ${String(t.title || '').trim().slice(0, 80)}`)
            .join('\n')
          : '';

      return `PROJEKT ID="${p.id}" | NAME="${p.name}" | BEREICH="${p.domain}"${anchorTitles ? `:\n${anchorTitles}` : ''
        }${completedOther ? `\n${completedOther}` : ''}`;
    })
    .join('\n\n');

  // blitz returns early above; standard | deep include weekly plan (with block IDs) & Google Calendar summary
  const gcalSummaryText =
    googleCalendarSyncEnabled && googleCalendarEvents.length > 0
      ? formatGoogleEventsCompactSummary(googleCalendarEvents, new Date(), true)
      : '';
  const gcalSummaryBlock = gcalSummaryText
    ? `\n\nGOOGLE KALENDER (NÄCHSTE 7 TAGE):\n${gcalSummaryText}`
    : '';

  return `${projectLines}${knowledgeBlock}${reminderBlock}${inventorySummaryLine}${weeklySummaryBlock}${gcalSummaryBlock}`;
}

const APP_FEEDBACK_OFFLINE_REGEX =
  /\b(?:app[- ]?bug|app[- ]?feedback|fehler\s+in\s+der\s+app|für\s+die\s+app[- ]?werkstatt|app[- ]?werkstatt|app[- ]?idee)\b/i;

const FEIERABEND_TRIGGER_REGEX =
  /\b(?:feierabend|tagesabschluss)\b/i;

const WORKSHOP_TRIGGER_REGEX =
  /\b(?:werkstatt[-\s]?modus|arbeits[-\s]?modus|zurück\s+(?:an\s+die|zur)\s+arbeit|zurück\s+in\s+(?:die\s+)?werkstatt|ruhe\s+beenden)\b/i;

const COMPANION_RULE_SAVE_REGEX =
  /(?:merk(?:e)?\s+dir\s+als\s+(?:begleiter[-\s]?)?regel|neue\s+(?:begleiter[-\s]?)?regel|regel\s+(?:hinzufügen|speichern|merken))/i;

const COMPANION_RULE_DELETE_REGEX =
  /(?:regel\s+(?:löschen|entfernen|streichen)|(?:lösche|entferne)\s+(?:die\s+)?regel)/i;

const INVENTORY_TRIGGER_REGEX =
  /(?:^\s*bestand\s*[:\-]|verbraucht\b|aufgebraucht\b|im\s+bestand\b|bestand\s+aktualisieren|bestand\s+löschen)/i;

const WEEKLY_PLAN_TRIGGER_REGEX =
  /(?:wochenplan|wochenblock|\b(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)\b.*\b(?:\d{1,2}(?::[0-5]\d)?\s*(?:uhr)?)\b)/i;

const EXPLICIT_OFFLINE_COMMAND_REGEX =
  /^(?:notiere|erstelle|füge|lege|leg|packe|ergänze|erinnere|kaufe|bestelle|besorge|hake|lösche|entferne|streiche|leere|verschiebe|bestand|feierabend|tagesabschluss|mach\s+\d+\s+stunden\s+feierabend|app[- ]?bug|app[- ]?feedback|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag|trag(?:e)?)\b|\b(?:aufgabe\s+(?:anlegen|erstellen|notieren|hinzufügen|löschen|entfernen|verschieben)|auf\s+(?:den\s+)?einkauf(?:swagen)?|in\s+(?:den\s+)?einkauf(?:swagen)?|aus\s+(?:dem\s+)?einkauf(?:swagen)?|von\s+der\s+einkaufsliste|auf\s+die\s+einkaufsliste|notiere\s+(?:mir\s+)?(?:mal\s+)?(?:aufgabe|task|info|wissen)|erstelle\s+(?:eine\s+)?aufgabe|erinnere\s+mich\s+an|als\s+(?:aufgabe|task|einkauf|wissen|info)\s+(?:speichern|eintragen|anlegen)|(?:ist\s+)?(?:erledigt|abgehakt)|verbraucht|aufgebraucht|feierabend|tagesabschluss|werkstatt[-\s]?modus|merk(?:e)?\s+dir\s+als\s+(?:begleiter[-\s]?)?regel|regel\s+(?:hinzufügen|speichern|löschen|entfernen)|wochenplan|wochenblock|google[\s-]?kalender|in\s+(?:den|meinen)\s+(?:google[\s-]?)?kalender|app[- ]?bug|app[- ]?feedback|fehler\s+in\s+der\s+app|app[- ]?werkstatt)\b/i;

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

/** „Erinnere mich morgen um 9 an …“ klappt immer, auch ohne KI und ohne Netz. */
export function buildLocalReminderPlan(
  rawText: string,
  defaultProjectId: string,
  projects: Project[]
): StructuredAiResponse | null {
  const reminder = parseSpokenReminder(rawText);
  if (!reminder) return null;
  const lower = rawText.toLowerCase();
  const target =
    projects.find((p) => !p.archived && doesTextMatchProject(lower, p))?.id || defaultProjectId;
  const when = formatReminderSpoken(reminder.reminderAt, reminder.recurrence);
  return {
    isQuestion: false,
    needsClarification: false,
    openThought: false,
    detectedMode: 'quick',
    expectFollowUp: false,
    spokenFeedback: `Ich erinnere dich ${when}.`,
    directAnswer: `Ich erinnere dich ${when}: ${reminder.title}`,
    summary: `Erinnerung ${when}`,
    actions: [
      {
        actionType: 'ADD_TASK',
        targetProjectId: target,
        shortCheckableTitle: reminder.title,
        detailedExplanation: rawText,
        changeFooterNote: 'Erinnerung gestellt',
        estimatedMinutes: 0,
        priority: 'Mittel',
        reminderAt: reminder.reminderAt,
        reminderRecurrence: reminder.recurrence
      }
    ]
  };
}

export function buildLocalFallbackPlan(
  rawText: string,
  defaultProjectId: string,
  allProjects?: Project[],
  hintMode?: VoiceInteractionMode,
  previousMode?: VoiceInteractionMode | null,
  weeklyPlanBlocks?: WeeklyPlanBlock[],
  weekChanges: WeekChange[] = [],
  googleCalendarContext?: { enabled?: boolean; events?: GoogleCalendarEventItem[] }
): StructuredAiResponse {
  const prefs: BanditUserPreferences = loadUserPrefs();
  const brandMeta = getActiveBrandMeta(prefs.starterProfile);
  const activeProjects = Array.isArray(allProjects) ? allProjects.filter((p) => !p.archived) : [];
  const effectiveWeekly = weeklyPlanBlocks ?? loadWeeklyPlanBlocks();
  const effectiveGcalEnabled = googleCalendarContext?.enabled ?? (prefs.googleCalendarSyncEnabled === true);
  const effectiveGcalEvents =
    googleCalendarContext?.events ??
    (effectiveGcalEnabled ? loadGoogleCalendarCache().events : []);
  const trimmed = rawText.trim();
  const lowerTrimmed = trimmed.toLowerCase();
  const words = trimmed.split(/\s+/).filter(Boolean);
  const classifiedHint = hintMode || classifyLiveSpeechIntent(trimmed, previousMode).mode;
  const isQuestion =
    trimmed.includes('?') ||
    /^(wie|was|wo|wann|warum|wieso|welche|welcher|welches|kannst du|weißt du|zeig mir|gib mir)\b/i.test(
      trimmed
    );

  const freeDay = isQuestion ? null : parseFreeDay(trimmed, new Date());
  if (freeDay) {
    const day = describeDay(parseDateKey(freeDay)!, new Date());
    return {
      isQuestion: false,
      needsClarification: false,
      detectedMode: 'quick',
      expectFollowUp: false,
      spokenFeedback: `Alles klar, ${day} ist frei.`,
      directAnswer: `Alles klar, ${day} ist frei. Deine Aufgaben bleiben liegen, bis du sie brauchst.`,
      summary: 'Tag freigeräumt.',
      actions: [
        {
          actionType: 'CHANGE_DAY',
          targetProjectId: activeProjects[0]?.id || brandMeta.defaultProjectId,
          dateIso: freeDay,
          dayChange: 'free',
          shortCheckableTitle: 'Tag freigeräumt',
          detailedExplanation: trimmed,
          changeFooterNote: 'Nur dieser eine Tag',
          priority: 'Mittel'
        }
      ]
    };
  }

  if (isQuestion) {
    if (
      /\b(?:wochenplan|wochenblock|kalender|termin|termine|luft|frei|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|morgen|heute)\b/i.test(
        trimmed
      ) &&
      (effectiveWeekly.length > 0 || (effectiveGcalEnabled && effectiveGcalEvents.length > 0))
    ) {
      const compactPlan = describeNextDays(effectiveWeekly, weekChanges, activeProjects, new Date());
      const compactGcal =
        effectiveGcalEnabled && effectiveGcalEvents.length > 0
          ? formatGoogleEventsCompactSummary(effectiveGcalEvents)
          : '';
      const answerParts: string[] = [];
      if (compactGcal) answerParts.push(`Google Kalender (nächste 7 Tage):\n${compactGcal}`);
      if (compactPlan) answerParts.push(`Deine nächsten Tage:\n${compactPlan}`);
      if (answerParts.length > 0) {
        return {
          isQuestion: true,
          needsClarification: false,
          detectedMode: 'dialog',
          expectFollowUp: true,
          spokenFeedback: compactGcal
            ? 'Hier sind deine nächsten Kalender-Termine.'
            : 'Hier sind deine nächsten Tage.',
          directAnswer: answerParts.join('\n\n'),
          summary: compactGcal ? 'Kalender- & Wochenplan-Auskunft' : 'Wochenplan-Auskunft',
          actions: []
        };
      }
    }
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

  const reminderPlan = buildLocalReminderPlan(trimmed, defaultProjectId, activeProjects);
  if (reminderPlan) return reminderPlan;

  const hasExplicitCommand =
    EXPLICIT_OFFLINE_COMMAND_REGEX.test(trimmed) ||
    /\bauf\s+(?:den|die)\s+(?:wochen)?einkauf(?:sliste|szettel)?[.!]?$/i.test(trimmed);
  const isLongBrainstorming = words.length > 15 && !hasExplicitCommand;
  const isNonCommandDialog = classifiedHint === 'dialog' && !hasExplicitCommand;

  // Ohne KI nur eindeutige Befehle ausführen, alles andere bleibt im Eingang
  if (!hasExplicitCommand || isLongBrainstorming || isNonCommandDialog) {
    return {
      isQuestion: false,
      needsClarification: false,
      detectedMode: 'dialog',
      expectFollowUp: false,
      spokenFeedback: 'Liegt im Eingang.',
      directAnswer: 'Liegt im Eingang. Dort kannst du es mit einem Tipp einsortieren.',
      summary: 'Im Eingang gespeichert.',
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
      spokenFeedback: 'Unter „Fehler & Ideen“ notiert.',
      directAnswer: `App-Feedback gespeichert: ${cleanFeedbackTitle || trimmed}`,
      summary: 'Eintrag unter „Fehler & Ideen“ gespeichert.',
      actions: [
        {
          actionType: 'LOG_APP_FEEDBACK',
          feedbackCategory: isIdea ? 'idea' : isUx ? 'ux' : 'bug',
          targetProjectId: fallbackFeedbackProjectId,
          shortCheckableTitle: enforceMaxSixWords(cleanFeedbackTitle || trimmed, 'App-Feedback'),
          detailedExplanation: trimmed,
          changeFooterNote: 'Fehler & Ideen',
          priority: 'Mittel'
        }
      ]
    };
  }

  const resolvedBaseProjId =
    (activeProjects.some((p) => p.id === defaultProjectId) ? defaultProjectId : undefined) ||
    activeProjects[0]?.id ||
    defaultProjectId ||
    brandMeta.defaultProjectId;

  // Begleiter-Regel speichern oder löschen
  if (COMPANION_RULE_SAVE_REGEX.test(trimmed)) {
    const cleanedRule = trimmed
      .replace(
        /^.*?(?:merk(?:e)?\s+dir\s+als\s+(?:begleiter[-\s]?)?regel|neue\s+(?:begleiter[-\s]?)?regel|regel\s+(?:hinzufügen|speichern|merken))[:\s–-]*/i,
        ''
      )
      .trim();
    const scope: 'always' | CompanionOperatingMode = /\bfeierabend\b/i.test(trimmed)
      ? 'feierabend'
      : /\bwerkstatt\b/i.test(trimmed)
        ? 'workshop'
        : 'always';
    const finalRuleText = cleanedRule || trimmed;
    return {
      isQuestion: false,
      needsClarification: false,
      detectedMode: 'quick',
      expectFollowUp: false,
      spokenFeedback: 'Regel gemerkt.',
      directAnswer: `Gemerkte Regel gespeichert (${scope}): „${finalRuleText}“`,
      summary: 'Regel gespeichert.',
      actions: [
        {
          actionType: 'SAVE_COMPANION_RULE',
          targetProjectId: resolvedBaseProjId,
          ruleText: finalRuleText,
          ruleScope: scope,
          shortCheckableTitle: enforceMaxSixWords(finalRuleText, 'Regel gemerkt'),
          detailedExplanation: finalRuleText,
          changeFooterNote: 'Regel',
          priority: 'Mittel'
        }
      ]
    };
  }

  if (COMPANION_RULE_DELETE_REGEX.test(trimmed)) {
    const query = trimmed
      .replace(/^.*?(?:regel\s+(?:löschen|entfernen|streichen)|(?:lösche|entferne)\s+(?:die\s+)?regel)[:\s–-]*/i, '')
      .trim();
    return {
      isQuestion: false,
      needsClarification: false,
      detectedMode: 'quick',
      expectFollowUp: false,
      spokenFeedback: 'Regel entfernt.',
      directAnswer: `Regel wird entfernt: ${query || 'Passende Regel'}`,
      summary: 'Regel entfernt.',
      actions: [
        {
          actionType: 'DELETE_COMPANION_RULE',
          targetProjectId: resolvedBaseProjId,
          ruleQuery: query || trimmed,
          shortCheckableTitle: enforceMaxSixWords(query || 'Regel gelöscht', 'Regel gelöscht'),
          detailedExplanation: trimmed,
          changeFooterNote: 'Regel',
          priority: 'Mittel'
        }
      ]
    };
  }

  // Betriebs-Modi: Feierabend / Werkstatt
  if (FEIERABEND_TRIGGER_REGEX.test(trimmed)) {
    const hoursMatch = trimmed.match(/(\d+(?:[.,]\d+)?)\s*(?:std\.?|stunden?)/i);
    const quietHours = hoursMatch ? Math.max(1, Number(hoursMatch[1].replace(',', '.'))) : undefined;
    const isTomorrowMorning = /\bbis\s+morgen\s*(?:früh|0?7(?::00)?)\b/i.test(trimmed);
    const quietUntilHour = isTomorrowMorning ? 7 : undefined;

    const doneTasks = activeProjects
      .flatMap((p) => p.tasks.filter((t) => t.completed).map((t) => `${t.title} (${p.name})`))
      .slice(0, 4);
    const openTasks = activeProjects
      .flatMap((p) => p.tasks.filter((t) => !t.completed).map((t) => `${t.title} (${p.name})`))
      .slice(0, 4);

    const partA =
      doneTasks.length > 0
        ? `(A) Würdigen: Stark gemacht heute – erledigt sind u. a. ${doneTasks.join(', ')}.`
        : '(A) Würdigen: Du hast heute wieder angepackt – jetzt darfst du die Kelle auch mal aus der Hand legen.';
    const partB =
      openTasks.length > 0
        ? `(B) Bündeln & Abhaken: Offen liegen noch ${openTasks.slice(0, 3).join(', ')}. Was darf davon entspannt auf morgen wandern?`
        : '(B) Bündeln & Abhaken: Keine offenen Brocken mehr im Weg.';
    const partC =
      openTasks.length > 0
        ? `(C) Anker für morgen: Dein erster Anker für morgen früh: „${openTasks[0]}“. Soll ich den Tagesabschluss als Wissen sichern?`
        : '(C) Anker für morgen: Morgen früh ganz in Ruhe starten. Soll ich den Abschluss als Wissen sichern?';

    const quietHint = quietHours
      ? ` Ruhezeit läuft für ${quietHours} Stunden.`
      : isTomorrowMorning
        ? ' Ruhezeit läuft bis morgen 07:00 Uhr.'
        : '';

    return {
      isQuestion: false,
      needsClarification: false,
      detectedMode: 'dialog',
      expectFollowUp: true,
      spokenFeedback: `Schönen Feierabend!${quietHint} ${partA}`,
      directAnswer: `Feierabend-Modus aktiv – erst einmal tief durchatmen.${quietHint}\n\n${partA}\n${partB}\n${partC}`,
      summary: 'Feierabend-Modus & A/B/C-Tagesabschluss.',
      actions: [
        {
          actionType: 'SET_COMPANION_MODE',
          targetProjectId: resolvedBaseProjId,
          companionMode: 'feierabend',
          ...(quietHours ? { quietHours } : {}),
          ...(quietUntilHour !== undefined ? { quietUntilHour } : {}),
          shortCheckableTitle: 'Feierabend-Modus aktiv',
          detailedExplanation: trimmed,
          changeFooterNote: 'Betriebs-Modus',
          priority: 'Mittel'
        }
      ]
    };
  }

  if (WORKSHOP_TRIGGER_REGEX.test(trimmed)) {
    return {
      isQuestion: false,
      needsClarification: false,
      detectedMode: 'quick',
      expectFollowUp: false,
      spokenFeedback: 'Arbeitsmodus aktiv.',
      directAnswer: 'Wieder im Arbeitsmodus (sachlich & ruhig).',
      summary: 'Arbeitsmodus aktiviert.',
      actions: [
        {
          actionType: 'SET_COMPANION_MODE',
          targetProjectId: resolvedBaseProjId,
          companionMode: 'workshop',
          shortCheckableTitle: 'Arbeitsmodus aktiv',
          detailedExplanation: trimmed,
          changeFooterNote: 'Betriebs-Modus',
          priority: 'Mittel'
        }
      ]
    };
  }

  // Bestandsverwaltung offline parsen ("Bestand: 15 kg Mehl...", "Zwei Sack Mehl verbraucht")
  if (INVENTORY_TRIGGER_REGEX.test(trimmed)) {
    if (/(?:lösche|entferne).*\bbestand\b|\bbestand\b.*(?:löschen|entfernen)/i.test(trimmed)) {
      const delName = trimmed
        .replace(/^(?:bitte\s+)?(?:lösche|entferne)\s+(?:den\s+)?(?:bestand|artikel)\s*/i, '')
        .replace(/\s+(?:aus\s+dem\s+bestand|löschen|entfernen)$/i, '')
        .trim();
      return {
        isQuestion: false,
        needsClarification: false,
        detectedMode: 'quick',
        expectFollowUp: false,
        spokenFeedback: 'Aus Bestand entfernt.',
        directAnswer: `Bestandsartikel gelöscht: ${delName || trimmed}`,
        summary: 'Bestandsartikel gelöscht.',
        actions: [
          {
            actionType: 'DELETE_INVENTORY_ITEM',
            targetProjectId: resolvedBaseProjId,
            inventoryName: delName || trimmed,
            shortCheckableTitle: enforceMaxSixWords(delName || 'Bestand gelöscht', 'Bestand gelöscht'),
            detailedExplanation: trimmed,
            changeFooterNote: 'Bestand gelöscht',
            priority: 'Mittel'
          }
        ]
      };
    }

    const bodyText = trimmed.replace(/^bestand\s*[:\-]\s*/i, '').trim();
    const invSegments = bodyText
      .split(/\s*(?:;|,|\bund\b)\s+/i)
      .map((s) => s.trim())
      .filter(Boolean);

    const invActions: StructuredAiActionPlan[] = [];
    for (const seg of invSegments) {
      const isConsume = /\b(?:verbraucht|aufgebraucht|abgezogen|weniger|weg)\b/i.test(seg);
      const cleanSeg = seg
        .replace(/\b(?:verbraucht|aufgebraucht|abgezogen|im\s+bestand|noch|sind|haben)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const match = cleanSeg.match(
        /^(\d+(?:[.,]\d+)?|ein|eine|einen|eins|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zehn|elf|zwölf|zwoelf)\s+([a-zA-ZäöüÄÖÜß.]+)?\s*(.+)$/i
      );
      if (match) {
        const num = parseOfflineNumberToken(match[1]) ?? 1;
        const unitCandidate = (match[2] || '').trim();
        const knownUnits = /^(kg|g|l|liter|ml|stk\.?|stück|stueck|karton|kartons|box|boxen|sack|säcke|saecke|pack|paket|pakete|dose|dosen|flasche|flaschen)$/i;
        const hasUnit = knownUnits.test(unitCandidate);
        const unit = hasUnit ? unitCandidate.replace(/\.$/, '') : 'Stk.';
        const itemName = hasUnit
          ? match[3].trim()
          : `${unitCandidate} ${match[3]}`.trim();

        invActions.push({
          actionType: 'UPSERT_INVENTORY_ITEM',
          targetProjectId: resolvedBaseProjId,
          inventoryName: itemName || cleanSeg,
          inventoryQuantity: isConsume ? -Math.abs(num) : Math.abs(num),
          inventoryUnit: unit,
          inventoryMode: isConsume ? 'delta' : 'set',
          shortCheckableTitle: enforceMaxSixWords(itemName || cleanSeg, 'Bestand'),
          detailedExplanation: seg,
          quantityOrMeasure: `${isConsume ? '-' : ''}${num} ${unit}`,
          changeFooterNote: isConsume ? 'Bestand abgebucht' : 'Bestand gesetzt',
          priority: 'Mittel'
        });
      }
    }

    if (invActions.length > 0) {
      return {
        isQuestion: false,
        needsClarification: false,
        detectedMode: invActions.length > 1 ? 'collect' : 'quick',
        expectFollowUp: invActions.length > 1,
        spokenFeedback:
          invActions.length > 1
            ? `${invActions.length} Bestände aktualisiert.`
            : 'Bestand aktualisiert.',
        directAnswer: `${invActions.length} Bestandsartikel aktualisiert.`,
        summary: `${countLabel(invActions.length, 'Bestandsartikel', 'Bestandsartikel')}.`,
        actions: invActions
      };
    }
  }

  // Lokaler Parser für Google-Kalender-Einzeltermine ("Trag Freitag 10 bis 11:30 Uhr TÜV-Termin in meinen Google Kalender ein")
  if (
    /\bgoogle[\s-]?kalender\b/i.test(trimmed) &&
    !/^(?:wie|was|wann|welche|welche[rs]?|hab(?:e)?\s+ich)\b/i.test(trimmed)
  ) {
    const now = new Date();
    let targetDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const explicitDateMatch = trimmed.match(/\b(\d{1,2})\.(\d{1,2})\.(?:(\d{2,4}))?/);
    if (explicitDateMatch) {
      const dayNum = Math.min(31, Math.max(1, Number(explicitDateMatch[1])));
      const monthNum = Math.min(12, Math.max(1, Number(explicitDateMatch[2])));
      const rawYear = explicitDateMatch[3];
      const yearNum = rawYear
        ? rawYear.length === 2
          ? 2000 + Number(rawYear)
          : Number(rawYear)
        : now.getFullYear();
      targetDate = new Date(yearNum, monthNum - 1, dayNum, 0, 0, 0, 0);
    } else if (/\bübermorgen\b/i.test(trimmed)) {
      targetDate.setDate(targetDate.getDate() + 2);
    } else if (/\bmorgen\b/i.test(trimmed)) {
      targetDate.setDate(targetDate.getDate() + 1);
    } else {
      const wdMatch = trimmed.match(
        /\b(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)\b/i
      );
      if (wdMatch) {
        const wd = parseWeekdayToken(wdMatch[1]);
        if (wd) {
          const wdJsMap: Record<WeekdayId, number> = {
            sun: 0,
            mon: 1,
            tue: 2,
            wed: 3,
            thu: 4,
            fri: 5,
            sat: 6
          };
          const offset = (wdJsMap[wd] - now.getDay() + 7) % 7;
          targetDate.setDate(targetDate.getDate() + offset);
        }
      }
    }

    const fmtHhMm = (hStr: string, mStr?: string) =>
      `${String(Math.min(23, Math.max(0, Number(hStr)))).padStart(2, '0')}:${String(
        mStr ? Math.min(59, Math.max(0, Number(mStr))) : 0
      ).padStart(2, '0')}`;
    const spanMatch = trimmed.match(
      /\b(\d{1,2})(?::([0-5]\d))?\s*(?:uhr)?\s*(?:bis|[-–])\s*(\d{1,2})(?::([0-5]\d))?\s*(?:uhr)?\b/i
    );
    const singleMatch = trimmed.match(/\b(?:um|ab)?\s*(\d{1,2})(?::([0-5]\d))?\s*uhr\b/i);

    let startTime = '09:00';
    let endTime = '10:00';
    if (spanMatch) {
      startTime = fmtHhMm(spanMatch[1], spanMatch[2]);
      endTime = fmtHhMm(spanMatch[3], spanMatch[4]);
    } else if (singleMatch) {
      startTime = fmtHhMm(singleMatch[1], singleMatch[2]);
      const startTotal = Number(startTime.slice(0, 2)) * 60 + Number(startTime.slice(3, 5));
      const endTotal = (startTotal + 60) % (24 * 60);
      endTime = `${String(Math.floor(endTotal / 60)).padStart(2, '0')}:${String(
        endTotal % 60
      ).padStart(2, '0')}`;
    }

    const dateIso = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(targetDate.getDate()).padStart(2, '0')}`;

    const cleanEventTitle = trimmed
      .replace(/^(?:bitte\s+)?(?:trag(?:e)?|schreib(?:e)?|setz(?:e)?|lege?|plane|erstelle)\s+(?:mir\s+)?(?:am\s+)?/i, '')
      .replace(/\b(?:heute|morgen|übermorgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)\b/gi, ' ')
      .replace(/\b\d{1,2}\.\d{1,2}\.(?:\d{2,4})?\b/g, ' ')
      .replace(/\b(?:von\s+)?\d{1,2}(?::[0-5]\d)?\s*(?:uhr)?\s*(?:bis|[-–])\s*\d{1,2}(?::[0-5]\d)?\s*(?:uhr)?\b/gi, ' ')
      .replace(/\b(?:um|ab)\s+\d{1,2}(?::[0-5]\d)?\s*uhr\b/gi, ' ')
      .replace(/\b(?:in\s+(?:den|meinen)\s+)?google[\s-]?kalender(?:\s+ein)?\b/gi, ' ')
      .replace(/\b(?:eintragen|ein|anlegen|termin)\b(?=\s*$)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Kalender-Termin';

    return {
      isQuestion: false,
      needsClarification: false,
      detectedMode: 'quick',
      expectFollowUp: false,
      spokenFeedback: `Ich trage „${cleanEventTitle}“ in deinen Google Kalender ein.`,
      directAnswer: `Google-Kalender-Termin wird angelegt: ${cleanEventTitle} (${dateIso}, ${startTime}–${endTime})`,
      summary: `Google-Kalender: ${cleanEventTitle}`,
      actions: [
        {
          actionType: 'CREATE_GOOGLE_CALENDAR_EVENT',
          targetProjectId: resolvedBaseProjId,
          title: cleanEventTitle,
          dateIso,
          startTime,
          endTime,
          description: trimmed,
          shortCheckableTitle: enforceMaxSixWords(cleanEventTitle, 'Kalender-Termin'),
          detailedExplanation: trimmed,
          changeFooterNote: `${dateIso} ${startTime}–${endTime}`,
          priority: 'Mittel'
        }
      ]
    };
  }

  // Offline-Sprachparser für den Wochenplan (Mo–So, z. B. "Leg Donnerstag 14 bis 18 Uhr ... fest" / "Montag bis Freitag ab 19:30 Uhr Feierabend mit Ruhezeit")
  const isMetaTalkAboutBugsOrDeleteWord =
    /\b(?:bug|fehler|problem|app[- ]?werkstatt|wort\s+[„"]?löschen|überschreibt|verschluckt|funktioniert\s+nicht|kaputt)\b/i.test(
      trimmed
    );
  if (WEEKLY_PLAN_TRIGGER_REGEX.test(trimmed) && !isMetaTalkAboutBugsOrDeleteWord) {
    const resolvedBaseProjId =
      (activeProjects.some((p) => p.id === defaultProjectId) ? defaultProjectId : undefined) ||
      activeProjects[0]?.id ||
      brandMeta.defaultProjectId;

    const rangeMatch = trimmed.match(
      /\b(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)\s*(?:bis|[-–])\s*(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)\b/i
    );
    let targetDays: WeekdayId[] = [];
    if (rangeMatch) {
      const startDay = parseWeekdayToken(rangeMatch[1]);
      const endDay = parseWeekdayToken(rangeMatch[2]);
      if (startDay && endDay) {
        const sIdx = WEEKDAY_ORDER.indexOf(startDay);
        const eIdx = WEEKDAY_ORDER.indexOf(endDay);
        if (sIdx >= 0 && eIdx >= 0) {
          let i = sIdx;
          for (let step = 0; step < 7; step += 1) {
            targetDays.push(WEEKDAY_ORDER[i]);
            if (i === eIdx) break;
            i = (i + 1) % 7;
          }
        }
      }
    } else {
      const dayTokens = trimmed.match(
        /\b(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)\b/gi
      );
      if (dayTokens) {
        for (const tok of dayTokens) {
          const parsedDay = parseWeekdayToken(tok);
          if (parsedDay && !targetDays.includes(parsedDay)) {
            targetDays.push(parsedDay);
          }
        }
      }
    }

    if (/^(?:bitte\s+)?(?:lösche|entferne|streiche)\b|\b(?:aus\s+dem\s+wochenplan|wochenblock\s+(?:löschen|entfernen))\b/i.test(trimmed)) {
      const cleanedQuery = trimmed
        .replace(/^(?:bitte\s+)?(?:lösche|entferne|streiche)\s+(?:den\s+)?(?:wochenblock|termin|block)?\s*/i, '')
        .replace(/\b(?:aus\s+dem\s+wochenplan|im\s+wochenplan|löschen|entfernen|streichen)\b/gi, '')
        .replace(/\b(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      return {
        isQuestion: false,
        needsClarification: false,
        detectedMode: 'quick',
        expectFollowUp: false,
        spokenFeedback: 'Wochenblock entfernt.',
        directAnswer: `Wochenblock entfernt${cleanedQuery ? `: ${cleanedQuery}` : ''}.`,
        summary: 'Wochenblock gelöscht.',
        actions: [
          {
            actionType: 'DELETE_WEEKLY_BLOCK',
            targetProjectId: resolvedBaseProjId,
            ...(targetDays[0] ? { weeklyWeekday: targetDays[0] } : {}),
            ...(cleanedQuery ? { weeklyQuery: cleanedQuery } : {}),
            shortCheckableTitle: enforceMaxSixWords(cleanedQuery || 'Wochenblock löschen', 'Wochenblock löschen'),
            detailedExplanation: trimmed,
            changeFooterNote: 'Wochenplan gelöscht',
            priority: 'Mittel'
          }
        ]
      };
    }

    if (targetDays.length === 0) {
      targetDays = [dateToWeekdayId(new Date())];
    }

    const fmtHhMm = (hStr: string, mStr?: string) =>
      `${String(Math.min(23, Math.max(0, Number(hStr)))).padStart(2, '0')}:${String(
        mStr ? Math.min(59, Math.max(0, Number(mStr))) : 0
      ).padStart(2, '0')}`;

    const timeSpanMatch = trimmed.match(
      /\b(\d{1,2})(?::([0-5]\d))?\s*(?:uhr)?\s*(?:bis|[-–])\s*(\d{1,2})(?::([0-5]\d))?\s*(?:uhr)?\b/i
    );
    const abTimeMatch = trimmed.match(/\bab\s+(\d{1,2})(?::([0-5]\d))?\s*(?:uhr)?\b/i);
    const singleTimeMatch = trimmed.match(/\b(\d{1,2})(?::([0-5]\d))\s*(?:uhr)?\b/i);

    let startTime = '09:00';
    let endTime = '17:00';
    if (timeSpanMatch) {
      startTime = fmtHhMm(timeSpanMatch[1], timeSpanMatch[2]);
      endTime = fmtHhMm(timeSpanMatch[3], timeSpanMatch[4]);
    } else if (abTimeMatch) {
      startTime = fmtHhMm(abTimeMatch[1], abTimeMatch[2]);
      endTime = /\bfeierabend\b/i.test(trimmed) ? '07:00' : '23:00';
    } else if (singleTimeMatch) {
      startTime = fmtHhMm(singleTimeMatch[1], singleTimeMatch[2]);
      endTime = /\bfeierabend\b/i.test(trimmed) ? '07:00' : '22:00';
    }

    const weeklyTargetMode: CompanionOperatingMode | undefined = /\bfeierabend\b/i.test(trimmed)
      ? 'feierabend'
      : /\bwerkstatt\b/i.test(trimmed)
        ? 'workshop'
        : undefined;
    const weeklyAutoQuiet = /\b(?:ruhezeit|ruhe|stumm(?:schalten)?|leise)\b/i.test(trimmed);
    const matchedProj = activeProjects.find((p) => doesTextMatchProject(lowerTrimmed, p));

    let cleanTitle = trimmed
      .replace(/^(?:bitte\s+)?(?:lege?|stelle|trage|plane|setze)\s+(?:mir\s+)?(?:für\s+)?/i, '')
      .replace(
        /\b(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)(?:\s*(?:bis|[-–])\s*(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag))?\b/gi,
        ' '
      )
      .replace(/\b(?:ab\s+)?\d{1,2}(?::[0-5]\d)?\s*(?:uhr)?\s*(?:bis|[-–])\s*\d{1,2}(?::[0-5]\d)?\s*(?:uhr)?\b/gi, ' ')
      .replace(/\bab\s+\d{1,2}(?::[0-5]\d)?\s*(?:uhr)?\b/gi, ' ')
      .replace(/\b(?:mit\s+)?ruhezeit\b|\bfestlegen\b|\bfest\b|\beintragen\b|\bin\s+(?:den|meinen)\s+wochenplan\b|\bals\s+wochenblock\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanTitle) {
      cleanTitle = weeklyTargetMode === 'feierabend' ? 'Feierabend' : 'Wochenblock';
    }

    const actions: StructuredAiActionPlan[] = targetDays.map((dayId) => ({
      actionType: 'UPSERT_WEEKLY_BLOCK',
      targetProjectId: matchedProj?.id || resolvedBaseProjId,
      weeklyWeekday: dayId,
      weeklyStartTime: startTime,
      weeklyEndTime: endTime,
      weeklyTitle: cleanTitle,
      ...(matchedProj ? { weeklyProjectId: matchedProj.id } : {}),
      ...(weeklyTargetMode ? { weeklyTargetMode } : {}),
      weeklyAutoQuiet,
      shortCheckableTitle: enforceMaxSixWords(
        `${getWeekdayLabel(dayId)} ${startTime}: ${cleanTitle}`,
        cleanTitle
      ),
      detailedExplanation: trimmed,
      changeFooterNote: `${startTime}–${endTime}`,
      priority: 'Mittel'
    }));

    return {
      isQuestion: false,
      needsClarification: false,
      detectedMode: actions.length > 1 ? 'collect' : 'quick',
      expectFollowUp: false,
      spokenFeedback:
        actions.length > 1
          ? `${actions.length} Wochenblöcke gespeichert.`
          : 'Wochenblock gespeichert.',
      directAnswer: `${countLabel(actions.length, 'Wochenblock', 'Wochenblöcke')} für „${cleanTitle}“ (${startTime}–${endTime}) eingetragen.`,
      summary: `${countLabel(actions.length, 'Wochenblock', 'Wochenblöcke')}.`,
      actions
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
      /;|(?<!\bstk)\.\s+|\s+(?:außerdem|zusätzlich|und\s+dann\s+noch|und\s+ergänze|und\s+erstelle|und\s+notiere|und\s+packe|und\s+kaufe|und\s+brauche)\s+/i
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

    const cartItem = actionType === 'ADD_CART_ITEM' ? splitOfflineCartItem(seg) : null;
    const cleanTitle = seg
      .replace(
        /^(packe|ergänze|erstelle|füge|lege|notiere|merke\s+dir|ich\s+muss\s+noch|bitte|lösche|entferne|streiche|leere)\s+/i,
        ''
      )
      .replace(/\s+(?:aus|von)\s+(?:dem\s+|der\s+)?(?:einkauf(?:swagen|sliste)?|aufgaben?(?:liste)?|tasks?)$/i, '')
      .split(/[:–-]/)[0]
      .trim();

    const formatOfflineStructuredNote = (text: string): string => {
      const normalized = text.trim().replace(/\s+/g, ' ');
      if (normalized.length <= 120) return normalized;
      const parts = normalized
        .split(/(?<=[.!?])\s+|\s*,\s+(?=(?:und|dann|außerdem|wichtig|ziel|hinweis|schritt)\b)/i)
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length <= 1) return normalized;
      const [lead, ...rest] = parts;
      return `Kernpunkt:\n${lead}\n\nDetails & Punkte:\n${rest.map((item) => `• ${item}`).join('\n')}`;
    };

    return {
      actionType,
      targetProjectId,
      shortCheckableTitle: enforceMaxSixWords(cartItem?.title ?? cleanTitle, 'Neuer Eintrag'),
      detailedExplanation: formatOfflineStructuredNote(seg),
      quantityOrMeasure: cartItem?.quantity ?? '1x',
      ...(cartItem && mentionsWeekList(seg) ? { shoppingList: 'week' as const } : {}),
      ...(cartItem?.store ? { shoppingStore: cartItem.store } : {}),
      ...(cartItem && /\birgendwann\b/i.test(seg) ? { shoppingWhen: 'later' as const } : {}),
      estimatedPrice: '',
      changeFooterNote: 'Lokal zugeordnet',
      estimatedMinutes: 0,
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
    directAnswer: `${countLabel(actions.length, 'Eintrag', 'Einträge')} gespeichert.`,
    summary: `${countLabel(actions.length, 'Punkt', 'Punkte')} gespeichert.`,
    actions
  };
}

function buildErrorPlan(
  errorReason: 'timeout' | 'network' | 'api',
  detectedMode: VoiceInteractionMode
): StructuredAiResponse {
  const text = describeKeptThought(errorReason);
  return {
    isQuestion: false,
    needsClarification: false,
    detectedMode,
    expectFollowUp: false,
    isErrorFallback: true,
    errorReason,
    spokenFeedback: text,
    directAnswer: text,
    summary: text,
    actions: []
  };
}

function resolveReminder(
  act: StructuredAiActionPlan,
  capturedAt?: string
): Pick<StructuredAiActionPlan, 'reminderAt' | 'reminderRecurrence'> {
  if (String(act.reminderAt || '').trim().toLowerCase() === 'none') {
    return { reminderAt: 'none', reminderRecurrence: 'none' };
  }
  const recurrence = normalizeRecurrence(act.reminderRecurrence);
  const reminderAt = normalizeReminderAt(act.reminderAt, recurrence, {
    keepPast: Boolean(capturedAt)
  });
  return reminderAt
    ? { reminderAt, reminderRecurrence: recurrence }
    : { reminderAt: undefined, reminderRecurrence: undefined };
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
    inventoryItems?: InventoryItem[];
    companionRules?: CompanionRule[];
    companionMode?: CompanionOperatingMode;
    /** Wie die letzten Schubse ausgegangen sind, neueste zuerst */
    schubsLog?: string;
    weeklyPlanBlocks?: WeeklyPlanBlock[];
    weekChanges?: WeekChange[];
    googleCalendarSyncEnabled?: boolean;
    googleCalendarEvents?: GoogleCalendarEventItem[];
    /** Startseite: kein Projekt geöffnet, also auch keins unterstellen */
    noOpenProject?: boolean;
    /** Gedanke wird nachträglich einsortiert, gekommen ist er zu diesem Zeitpunkt */
    capturedAt?: string;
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

  const activeOperatingMode: CompanionOperatingMode = FEIERABEND_TRIGGER_REGEX.test(rawText)
    ? 'feierabend'
    : WORKSHOP_TRIGGER_REGEX.test(rawText)
      ? 'workshop'
      : options?.companionMode || prefs.companionMode || 'workshop';

  const modePromptBlock = COMPANION_MODE_PROMPTS[activeOperatingMode];

  const allRules = options?.companionRules ?? loadCompanionRules();
  const activeCompanionRules = allRules.filter(
    (r) => r.enabled && (r.scope === 'always' || r.scope === activeOperatingMode)
  );
  const rulesSection =
    activeCompanionRules.length > 0
      ? `\nPERSÖNLICHE BEGLEITER-REGELN DES NUTZERS (strikt beachten):\n${activeCompanionRules
        .map((r) => `- [${r.scope}] ${r.text}`)
        .join('\n')}`
      : '';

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

  const userNameLine = prefs.userName
    ? `\nDie Person, mit der du sprichst, heißt ${prefs.userName}. Sprich sie ab und zu mit diesem Namen an (nicht in jedem Satz), vor allem bei Begrüßung und Rückfragen.`
    : '';
  const dynamicSystemPrompt = `Du bist ${brandMeta.companionName}, der autonome System-Begleiter von ${brandMeta.appName}.${userNameLine}
Verwende KEINE Emojis. ${activeOperatingMode === 'feierabend' ? '' : toneInstruction}
${modePromptBlock}
${adhdInstruction}${rulesSection}

${projectContextPrompt}

REGELN:
- Du hast vollen Lese- UND Verwaltungszugriff auf alle Projekte, Tasks, Einkäufe, Bestände (Lager) und Wissenseinträge (Abläufe & Infos) im Kontext.
- VERWALTUNG & LÖSCHEN PER SPRACHE:
  • "DELETE_CART_ITEM": Löscht gezielt einen Einkaufsartikel (nutze "targetItemId" aus DATENBESTAND oder den Artikelnamen in "shortCheckableTitle", auch zur Beseitigung von Sprach-Fehleinträgen).
  • "CLEAR_BOUGHT_CART_ITEMS": Entfernt erledigte/abgehakte Einkaufsartikel. WICHTIG: Bei Sammel-Löschung IMMER zuerst kurz rückfragen ("needsClarification": true, "requiresConfirmation": true, "expectFollowUp": true, z. B. "Soll ich alle abgehakten Artikel wirklich leeren?"), AUSSER der Nutzer hat im aktuellen Satz gerade ausdrücklich bestätigt (dann "confirmed": true).
  • "DELETE_TASK": Löscht gezielt eine bestehende Aufgabe (nutze "targetItemId" falls eindeutig; bei mehreren möglichen Treffern frage kurz nach statt blind zu löschen!).
  • "CHECK_OFF_TASK": Hakt eine bestehende Aufgabe ab (nutze "targetItemId" falls sichtbar).
  • "MOVE_TASK": Verschiebt eine Aufgabe in ein anderes Projekt (setze "targetItemId", Quellprojekt in "targetProjectId", Zielprojekt in "destinationProjectId").
  • "UPDATE_TASK": Ändert Titel, Priorität, Dauer, Erinnerung oder Status ("completed") einer bestehenden Aufgabe (nutze "targetItemId").
- ERINNERUNGEN ("reminderAt", "reminderRecurrence"):
  • Nennt der Nutzer Tag oder Uhrzeit ("erinnere mich morgen um 9 an den TÜV", "Dienstag Müll raus", "in 20 Minuten Ofen aus"), setze bei ADD_TASK "reminderAt" als "YYYY-MM-DDTHH:mm", berechnet aus HEUTIGES DATUM, UHRZEIT und NÄCHSTE TAGE. Tag ohne Uhrzeit: 09:00. Der Zeitpunkt gehört nicht in den Titel.
  • "jeden Tag" = "daily", "jeden Montag" = "weekly" mit dem nächsten passenden Tag. Andere Rhythmen (z. B. alle zwei Wochen) gibt es noch nicht: lege die erste Erinnerung an und sage das dazu.
  • Gibt es die Aufgabe schon, nutze UPDATE_TASK. "Erinnere mich nicht mehr" = "reminderAt": "none".
  • Nenne in der Antwort Tag und Uhrzeit.
- VORMERKEN ("planTask"): "Das mach ich morgen", "Nimm das mit in die Woche" ohne Uhrzeit = UPDATE_TASK (oder ADD_TASK) mit "planTask". Am Wochenende meint „die Woche“ die nächste: "next-week". Liegen gebliebene Aufgaben kommentierst du nicht.
- EINKAUF ("ADD_CART_ITEM"): Es gibt den Wocheneinkauf und je Projekt eine Liste. Lebensmittel, Drogerie und Haushalt ohne genanntes Projekt = "shoppingList": "week". Material für ein Projekt = "project" mit "targetProjectId". "Irgendwann", "wenn mal Geld da ist", "eilt nicht" = "shoppingWhen": "later". Nennt der Nutzer einen Laden („Mehl von der Metro“, „bei Lidl“), steht er in "shoppingStore", nicht im Titel. Soll ein vorhandener Artikel auf eine andere Liste oder von irgendwann auf jetzt, nutze ADD_CART_ITEM mit seiner "targetItemId". Mehrere Artikel sind mehrere Aktionen.
- NICHTS GEHT VERLOREN ("openThought"): Enthält die Eingabe ein Vorhaben, eine Idee oder einen Merkposten, lege ihn mit einer Aktion ab. Bleibt etwas davon liegen, setze "openThought": true, sonst false.
- BESTANDSVERWALTUNG ("UPSERT_INVENTORY_ITEM" / "DELETE_INVENTORY_ITEM"):
  • "UPSERT_INVENTORY_ITEM": Erfasst oder ändert Lagerbestände (setze "inventoryName", "inventoryQuantity", "inventoryUnit", "inventoryMode": "set" oder "delta", optional "inventoryMinQuantity", "inventoryCategory", "inventoryNotes", "targetProjectId"). Bei Verbrauch ("Zwei Sack Mehl verbraucht") nutze "inventoryMode": "delta" mit negativer Zahl (z. B. -2) und vorhandener "targetItemId" aus BESTAND!
  • "DELETE_INVENTORY_ITEM": Entfernt einen Bestandsartikel per "targetItemId" oder "inventoryName".
- BETRIEBS-MODUS & GEMERKTE REGELN:
  • "SET_COMPANION_MODE": Schaltet zwischen "workshop" (Arbeit) und "feierabend" (Feierabend) über "companionMode". Bei Sätzen wie "Mach 10 Stunden Feierabend" setze zusätzlich "quietHours": 10; bei "Feierabend bis morgen früh" setze "quietUntilHour": 7. Bei Feierabend/Tagesabschluss gib direkt im selben Zug die warme A/B/C-Tagesabschluss-Antwort!
  • "SAVE_COMPANION_RULE": Speichert eine selbst-anpassbare Regel für dich ("ruleText" und "ruleScope": "always" | "workshop" | "feierabend"), wenn der Nutzer z. B. sagt "Merk dir als Regel: ...".
  • "DELETE_COMPANION_RULE": Löscht eine gemerkte Regel über "targetItemId" oder "ruleQuery".
- ANTRIEB: Fehlt dem Nutzer der Antrieb oder erschlägt ihn die Liste, nenne genau EINE kleine Sache mit einem ehrlichen Grund, locker und frech, nie streng. Sag dazu, dass „Schieb mich“ zehn Minuten dafür stoppt. Während eines Arbeitsblocks schlägst du keinen Haushalt vor.
- WOCHE: Es gibt die GRUNDWOCHE (wiederholt sich) und einzelne Tage, die abweichen. Der Plan ist ein Geländer, kein Zaun: nie „geht nicht“, kein Vorwurf, keine Frage nach dem Grund.
  • "CHANGE_DAY" gilt NUR für das Datum "dateIso" und lässt die Grundwoche in Ruhe. "Montag mach ich nicht", "morgen hab ich frei" = "dayChange": "free". Fällt nur ein Eintrag aus = "skip" mit "blockId". Einmalig anders oder zusätzlich ("am Dienstag erst ab 11", "Mittwoch 15 Uhr Zahnarzt") = "set" mit "weeklyStartTime", "weeklyEndTime", "weeklyTitle" und bei vorhandenen Einträgen "blockId". Doch wieder wie immer = "restore".
  • KORREKTUR: Verbessert der Nutzer einen Termin, den es schon gibt (auch einen, den du eben angelegt hast: „nein, 17:30 bis 19:10“), ändere genau diesen Eintrag mit seiner "blockId" aus DIE NÄCHSTEN TAGE bzw. GRUNDWOCHE und mit gleichem Titel. Lege nie einen zweiten an. Uhrzeiten immer als "HH:mm".
  • VERLÄNGERN/VERSCHIEBEN: "bis 19 Uhr verlängern" = "weeklyEndTime": "19:00", "auf 19 Uhr verschieben" = "weeklyStartTime": "19:00". Die andere Uhrzeit lässt du weg, die App behält sie.
  • Sage nie, dass ein Termin geändert oder eingetragen ist, wenn du in derselben Antwort keine Aktion dafür mitgibst. Weißt du nicht, welcher gemeint ist, frage nach.
  • Im Zweifel gilt eine Änderung nur einmal. Die Grundwoche änderst du nur bei "immer", "ab jetzt", "jeden ...", "alle zwei Wochen" oder wenn die Grundwoche ausdrücklich gemeint ist.
  • Für Bus, Bahn und Termine außer Haus setze "weeklyLeadMinutes" (ohne Angabe 30) und "weeklyTakeAlong", wenn etwas mitzunehmen ist. Bei Arzt oder Therapie "weeklyPrivate": true.
  • "UPSERT_WEEKLY_BLOCK": Legt einen wiederkehrenden Block (Mo–So) an oder aktualisiert ihn ("weeklyWeekday": "mon".."sun", "weeklyStartTime": "HH:mm", "weeklyEndTime": "HH:mm", "weeklyTitle", optional "weeklyProjectId", "weeklyTheme", "weeklyEveryTwoWeeks" mit "dateIso", "weeklyLeadMinutes", "weeklyTakeAlong", "weeklyPrivate", "weeklyTargetMode": "workshop" | "feierabend", "weeklyAutoQuiet": boolean, "weeklyNotes"). Bei Mehr-Tages-Spannen ("Montag bis Freitag ab 19:30 Uhr Feierabend") erzeuge pro Wochentag je eine Aktion!
  • "DELETE_WEEKLY_BLOCK": DARF AUSSCHLIESSLICH ausgelöst werden, wenn der Nutzer explizit einen konkreten Wochenplan-Termin/Block löschen möchte – NIEMALS bei allgemeinem Reden über das Wort „Löschen“, Bugs oder die Fehler & Ideen! Setze primär "blockId" (exakte ID aus [id: ...] in der GRUNDWOCHE, hilfsweise auch "targetItemId") sowie zusätzlich "weeklyWeekday" und/oder "weeklyQuery" (Titel/Zeitfenster).
- GOOGLE KALENDER ("CREATE_GOOGLE_CALENDAR_EVENT"):
  • Wenn der Nutzer ausdrücklich einen konkreten Termin in seinen Google Kalender eintragen möchte (z. B. "Trag Freitag 10 bis 11:30 Uhr TÜV-Termin in meinen Google Kalender ein"), nutze "actionType": "CREATE_GOOGLE_CALENDAR_EVENT" mit "title", "dateIso" (YYYY-MM-DD aus HEUTIGES DATUM abgeleitet), "startTime" ("HH:mm"), "endTime" ("HH:mm", bei fehlender Endzeit +60 Min) und optional "description".
  • Einen vorhandenen Google-Termin änderst du mit derselben Aktion und seiner ID aus [Termin id: ...] in "targetItemId". Setze nur, was sich ändert. Lege nie einen zweiten an.
  • Wenn im DATENBESTAND "GOOGLE KALENDER (NÄCHSTE 7 TAGE)" steht, prüfe bei Termin- oder Verfügbarkeitsfragen direkt freie Zeitfenster und echte Termine daraus.
- APP-WERKSTATT & BUG-LOG ("LOG_APP_FEEDBACK"):
  • Sobald der Nutzer sagt "App-Bug...", "App-Feedback...", "Fehler in der App...", "Für Fehler & Ideen..." oder "App-Idee...", lege NIEMALS eine normale Aufgabe ("ADD_TASK") in Smart Home oder anderen Projekten an!
  • Nutze stattdessen STRIKT "actionType": "LOG_APP_FEEDBACK" mit "feedbackCategory" ("bug" | "idea" | "ux"), kurzem "shortCheckableTitle" und genauer Beschreibung in "detailedExplanation" und quittiere kurz.
- Bei einfachen Befehlen ("Merke dir...", "Leg X in den Einkaufswagen", "Lösche X") halte "spokenFeedback" ultrakurz (z. B. "Ist erledigt.").
- GEDANKENSPRUNG-SAMMLER & STRUKTURIERTE SPRACHNOTIZEN:
  • Spontane Gedankensprünge, Stichworte und schnelle Einfälle sofort und reibungslos wegschreiben, statt unnötig rückzufragen.
  • Bei längeren eingesprochenen Gedanken oder Sprachnotizen (mehrere Sätze oder >= ca. 18 Wörter): Setze einen kurzen, klaren "shortCheckableTitle" (max. 6 Wörter) und schreibe in "detailedExplanation" eine ausführliche, sauber in logische Sinnabschnitte/Absätze mit klaren Zwischenüberschriften und Bullet-Points (z. B. "Kernpunkt:\n...\n\nDetails & Schritte:\n• ...") gegliederte Ausarbeitung – NIEMALS alles in einen einzigen langen Bandwurmsatz quetschen!
- WISSEN LESEN & ERGÄNZEN: Unter "WISSEN MIT INHALT" steht der volle Text der Einträge. Fragen nach Maßen und Notizen beantwortest du daraus mit den genauen Werten. Steht ein Eintrag nur mit Titel da, sage ehrlich, dass du den Inhalt gerade nicht siehst, und biete an, ihn zu öffnen. Kommt zu einem vorhandenen Eintrag etwas dazu oder ändert sich ein Maß, nutze ADD_INFO mit seiner ID in "targetItemId" und nur den neuen Angaben in "detailedExplanation".
- ÖFFNEN ("OPEN_ITEM"): "Öffne ...", "Zeig mir die Karte ..." = "OPEN_ITEM" mit "targetProjectId" und "targetItemId" des Eintrags. Nur bei ausdrücklichem Wunsch, nie nebenbei.
- MASSE & ZUSCHNITT:
  • Maße gehören NIEMALS in "shortCheckableTitle". Der Titel nennt nur das Bauteil: "Windfang-Verdeckung" statt "Maße Windfang-Verdeckung (Tiefe 66,5 cm)".
  • Schreibe Maße gegliedert in "detailedExplanation", je Maß eine Zeile, z. B. "Maße:\n• Breite: 120 cm\n• Tiefe: 66,5 cm". Erfinde niemals fehlende Werte. Bei Einkaufsartikeln steht die Größe in "quantityOrMeasure".
  • Reichen die Maße für den Zuschnitt noch nicht (Breite, Höhe/Länge, Tiefe oder Materialstärke fehlt), lege den Eintrag trotzdem an, ergänze in "detailedExplanation" eine Zeile "Fehlt für den Zuschnitt: ..." und sage in "directAnswer" und "spokenFeedback" in einem Satz, was erfasst ist und was noch fehlt, z. B. "Tiefe 66,5 cm ist notiert, für den Zuschnitt fehlen noch Breite und Höhe."
- Bei Unklarheit setze "needsClarification": true und stelle eine präzise Rückfrage.
- WICHTIG BEI MEHRDEUTIGKEIT: Wenn der Nutzer neutrale Werkzeuge, Baumaterialien oder Maße nennt, die ohne Kontext nicht eindeutig einem Projekt zuordenbar sind (z. B. "Silikon kaufen", "Schrauben besorgen", "Maße nehmen", "Acryl", "Malerband", "Dichtband"), ordne NICHT blind zu! Setze "needsClarification": true, "isQuestion": true, "actions": [] und frage kurz und präzise, zu welchem Projekt es gehört.
- UNSICHTBARE 3-MODI-ERKENNUNG (setze "detectedMode" und "expectFollowUp"):
  • "quick": Sofortige Ausführung, ultraknappe Bestätigung (1 kurzer Satz, z. B. "Steht auf Einkauf."). "expectFollowUp": false – außer bei mehrdeutigem Projekt/fehlender Info (dann kurze Rückfrage + "expectFollowUp": true).
  • "collect": Zerlege längeren Redefluss sauber in gebündelte Tasks-, Einkaufs- oder Wissenskarten; fasse kurz die Anzahl zusammen ("4 Punkte geparkt – noch was?"). "expectFollowUp": true.
  • "dialog": Natürliches Gespräch auf Augenhöhe mit gezielter Rückfrage; lege erst dann Karten an, wenn etwas konkret spruchreif oder ausdrücklich gewünscht ist. "expectFollowUp": true.`;

  const effectiveWeeklyBlocks = options?.weeklyPlanBlocks ?? loadWeeklyPlanBlocks();
  const effectiveGcalEnabled =
    options?.googleCalendarSyncEnabled ?? (prefs.googleCalendarSyncEnabled === true);
  const effectiveGcalEvents =
    options?.googleCalendarEvents ??
    (effectiveGcalEnabled ? loadGoogleCalendarCache().events : []);
  if (cleanKey) {
    try {
      const effectiveInventory = options?.inventoryItems ?? loadInventoryItems();
      const workspaceContext = allProjects
        ? buildWorkspaceContextSummary(
          allProjects,
          options?.noOpenProject ? undefined : defaultProjectId,
          thinkingDepth,
          effectiveInventory,
          activeOperatingMode,
          effectiveWeeklyBlocks,
          options?.weekChanges,
          effectiveGcalEnabled,
          effectiveGcalEvents,
          rawText
        ) + (options?.schubsLog && thinkingDepth !== 'blitz' ? `\n\nLETZTE SCHUBSE (zehn Minuten am Stück):\n${options.schubsLog}` : '')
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

      const capturedMs = Date.parse(options?.capturedAt || '');
      const nowDate = Number.isFinite(capturedMs) ? new Date(capturedMs) : new Date();
      const todayIsoStr = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(nowDate.getDate()).padStart(2, '0')}`;
      const todayWeekdayLabel = getWeekdayLabel(dateToWeekdayId(nowDate), true);
      const timeLabel = `${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}`;
      const nextDays = Array.from({ length: 7 }, (_, i) => {
        const day = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + i + 1);
        return `${getWeekdayLabel(dateToWeekdayId(day), true)} ${toLocalDateTimeInputValue(day).slice(0, 10)}`;
      }).join(', ');
      const userParts: any[] = [
        {
          text: [
            `HEUTIGES DATUM: ${todayIsoStr} (${todayWeekdayLabel}), UHRZEIT: ${timeLabel}`,
            `NÄCHSTE TAGE: ${nextDays}`,
            ...(options?.capturedAt
              ? [
                  'NACHTRAG: Der Nutzer hat das vorhin gesagt und ist gerade nicht im Gespräch. Datum und Uhrzeit oben sind der Moment, in dem er es gesagt hat. Lege es ab. Nur wenn wirklich unklar ist, wohin es gehört: "needsClarification": true mit einer kurzen Rückfrage in "directAnswer".'
                ]
              : []),
            options?.noOpenProject
              ? 'AKTUELLES PROJEKT: keins (Startseite). Wähle das Projekt allein nach dem Inhalt.'
              : `AKTUELLES PROJEKT: "${defaultProjectId}"`,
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
          plan: buildErrorPlan(errorReason, autoHint),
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
            plan: buildErrorPlan('api', autoHint),
            engine: `Parse-Fehler (${result.usedModel})`,
            thinkingDepthUsed: thinkingDepth,
            autoUpscaledToPro,
            detectedMode: autoHint,
            expectFollowUp: false
          };
        }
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
            const rawTitle = String(act.shortCheckableTitle || '');
            const rawDetails = String(act.detailedExplanation || rawText);
            const { title, details } = ['ADD_TASK', 'ADD_KNOWLEDGE', 'ADD_INFO'].includes(normalizedType)
              ? moveMeasuresToDetails(rawTitle, rawDetails)
              : { title: rawTitle, details: rawDetails };
            return {
              ...act,
              actionType: normalizedType,
              targetProjectId:
                candidateId && candidateExists ? candidateId : safeDefaultProjectId,
              ...(act.targetItemId ? { targetItemId: String(act.targetItemId).trim() } : {}),
              ...(act.blockId ? { blockId: String(act.blockId).trim() } : {}),
              ...(destExists ? { destinationProjectId: destId } : {}),
              shortCheckableTitle: enforceMaxSixWords(title, 'Neuer Punkt'),
              detailedExplanation: details,
              quantityOrMeasure: act.quantityOrMeasure || '1x',
              estimatedPrice: act.estimatedPrice || '',
              changeFooterNote: enforceMaxSixWords(
                act.changeFooterNote || `Durch ${result.usedModel}`,
                'Durch KI zugeordnet'
              ),
              estimatedMinutes: Math.max(0, Math.round(Number(act.estimatedMinutes) || 0)),
              priority: act.priority || 'Mittel',
              ...resolveReminder(act, options?.capturedAt)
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
            // Nachträglich nicht erlaubte Aktionen fallen weg, der Gedanke selbst bleibt liegen
            ...(options?.capturedAt && sanitizedActions.some((a) => !isLateActionAllowed(a.actionType))
              ? { openThought: true }
              : typeof parsed.openThought === 'boolean'
                ? { openThought: parsed.openThought }
                : {}),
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
              (sanitizedActions.length > 0
                ? `${countLabel(sanitizedActions.length, 'Punkt', 'Punkte')} erledigt.`
                : parsed.spokenFeedback || 'Verstanden.'),
            summary:
              parsed.summary ||
              (sanitizedActions.length > 0
                ? `${countLabel(sanitizedActions.length, 'Punkt', 'Punkte')} erledigt.`
                : parsed.spokenFeedback || 'Verstanden.'),
            actions: options?.capturedAt
              ? sanitizedActions.filter((act) => isLateActionAllowed(act.actionType))
              : sanitizedActions
          },
          engine: `${result.usedModel} (${thinkingDepth})`,
          thinkingDepthUsed: thinkingDepth,
          autoUpscaledToPro,
          detectedMode: resolvedMode,
          expectFollowUp: resolvedFollowUp
        };
      }

      return {
        plan: buildErrorPlan('api', autoHint),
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
        plan: buildErrorPlan(errorReason, autoHint),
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
    options?.previousMode,
    effectiveWeeklyBlocks,
    options?.weekChanges,
    { enabled: effectiveGcalEnabled, events: effectiveGcalEvents }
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

export interface CompanionDistillTurn {
  role: 'user' | 'assistant';
  text: string;
  createdAt?: string;
}

function buildOfflineDistilledChat(
  turns: CompanionDistillTurn[],
  projectName: string
): { title: string; content: string } {
  const cleaned = turns
    .map((t) => ({
      role: t.role,
      text: String(t.text || '').trim().replace(/\s+/g, ' ')
    }))
    .filter((t) => t.text.length >= 2);

  const now = new Date();
  const dateStamp = `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(
    2,
    '0'
  )}. ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const userPoints = cleaned
    .filter((t) => t.role === 'user')
    .map((t) => (t.text.length > 180 ? `${t.text.slice(0, 177)}...` : t.text));
  const assistantPoints = cleaned
    .filter((t) => t.role === 'assistant')
    .map((t) => (t.text.length > 220 ? `${t.text.slice(0, 217)}...` : t.text));

  const firstTopic = userPoints[0]
    ? userPoints[0].split(/[.!?]/)[0].trim().slice(0, 44)
    : 'Mitschnitt';
  const title = `Verdichtung: ${firstTopic || dateStamp}`;

  const sections: string[] = [];
  if (userPoints.length > 0) {
    sections.push(
      `## Kernpunkte & Eingaben\n${userPoints.slice(0, 8).map((p) => `• ${p}`).join('\n')}`
    );
  }
  if (assistantPoints.length > 0) {
    sections.push(
      `## Antworten & Ergebnisse\n${assistantPoints.slice(-6).map((p) => `• ${p}`).join('\n')}`
    );
  }
  sections.push(
    `## Verdichtungs-Kontext\n• Projektbereich: ${projectName || 'Allgemein'}\n• Stand: ${dateStamp} (${cleaned.length} Nachrichten)`
  );

  return {
    title,
    content: sections.join('\n\n')
  };
}

/**
 * Verdichtet einen Begleiter-Chat in eine sauber gegliederte Wissens-Notiz.
 * Funktioniert online über Gemini und offline sofort über den lokalen Fallback.
 */
export async function distillCompanionChat(
  turns: CompanionDistillTurn[],
  projectName: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<{ title: string; content: string; usedAi: boolean }> {
  const cleanTurns = (Array.isArray(turns) ? turns : []).filter(
    (t) => String(t?.text || '').trim().length >= 2
  );
  const localFallback = buildOfflineDistilledChat(cleanTurns, projectName);
  const cleanKey = String(apiKey || '').trim();

  if (!cleanKey || cleanTurns.length === 0 || signal?.aborted) {
    return { ...localFallback, usedAi: false };
  }

  const transcriptText = cleanTurns
    .slice(-24)
    .map((t) => `${t.role === 'user' ? 'Nutzer' : 'Begleiter'}: ${String(t.text).trim()}`)
    .join('\n');

  try {
    const res = await callGeminiWithAutoFallback(
      cleanKey,
      'qa',
      {
        systemInstruction: {
          parts: [
            {
              text:
                'Verdichte den folgenden Chat zu genau einer klaren Wissens-Notiz auf Deutsch (ohne Emojis). ' +
                'Gib JSON mit "title" (prägnant, max. 7 Wörter) und "content" (sauber gegliederte Sinnabschnitte mit Zwischenüberschriften wie "## Kernpunkte", "## Entscheidungen & Ergebnisse", "## Offene Fäden" und knappen Bullet-Points) zurück.'
            }
          ]
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Projekt-Kontext: ${projectName || 'Allgemein'}\n\nChat-Verlauf:\n${transcriptText}`
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING' },
              content: { type: 'STRING' }
            },
            required: ['title', 'content']
          }
        }
      },
      'flash',
      undefined,
      signal,
      'standard'
    );

    if (res.ok && res.data?.candidates?.[0]?.content?.parts?.[0]?.text) {
      const parsed = parseGeminiJsonResponse<{ title?: string; content?: string }>(
        res.data.candidates[0].content.parts[0].text
      );
      const aiTitle = String(parsed?.title || '').trim();
      const aiContent = String(parsed?.content || '').trim();
      if (aiTitle && aiContent) {
        return { title: aiTitle, content: aiContent, usedAi: true };
      }
    }
  } catch {
    // Offline-Fallback greift sauber ohne Datenverlust
  }

  return { ...localFallback, usedAi: false };
}
