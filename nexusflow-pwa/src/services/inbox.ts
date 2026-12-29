import { Attachment, InboxItem } from '../types';

/** Was mit einem gespeicherten Gedanken passiert, nachdem er bearbeitet wurde. */
export type ThoughtOutcome =
  /** einsortiert oder beantwortet */
  | 'done'
  /** kein Gedanke, kann weg */
  | 'dropped'
  /** wird später von selbst einsortiert */
  | 'waiting'
  /** braucht eine Entscheidung */
  | 'unclear';

/** Befehle an die App. Sie sind kein Gedanke, der im Eingang aufgehoben werden müsste. */
const COMMAND_ACTIONS = new Set([
  'DELETE_CART_ITEM',
  'CLEAR_BOUGHT_CART_ITEMS',
  'DELETE_TASK',
  'DELETE_INVENTORY_ITEM',
  'SET_COMPANION_MODE',
  'DELETE_COMPANION_RULE',
  'DELETE_WEEKLY_BLOCK',
  'OPEN_ITEM'
]);

/** Nur das darf nachträglich im Hintergrund passieren: nichts löschen, nichts umschalten. */
const LATE_ACTIONS = new Set([
  'ADD_TASK',
  'ADD_CART_ITEM',
  'ADD_KNOWLEDGE',
  'ADD_INFO',
  'UPDATE_TASK',
  'UPDATE_EXPLANATION',
  'CHECK_OFF_TASK',
  'LOG_APP_FEEDBACK',
  'UPSERT_INVENTORY_ITEM',
  'SAVE_COMPANION_RULE',
  'CREATE_GOOGLE_CALENDAR_EVENT',
  'CHANGE_DAY'
]);

const CLOSING_PHRASE = /^(?:ok(?:ay)?|danke|reicht|fertig|stopp?|schluss|pause|bis\s+später|abbrechen|[\s,.!])+$/i;

export function isLateActionAllowed(actionType: unknown): boolean {
  return LATE_ACTIONS.has(String(actionType || '').trim().toUpperCase());
}

/** „Danke, reicht“ und leere Eingaben sind keine Gedanken. */
export function isThoughtWorthKeeping(text: string): boolean {
  const clean = text.trim();
  return clean.length > 1 && !CLOSING_PHRASE.test(clean);
}

export interface ThoughtPlan {
  isErrorFallback?: boolean;
  isQuestion?: boolean;
  needsClarification?: boolean;
  /** Angabe der KI: Die Eingabe enthält etwas, das noch nirgends abgelegt ist */
  openThought?: boolean;
  actions?: Array<{ actionType?: unknown }>;
}

/** „Liegt im Eingang“, „lege ich in den Eingang“ – nicht aber „Im Eingang liegen drei Gedanken“ */
const KEPT_IN_INBOX =
  /\b(?:liegt|lege|legt|abgelegt|gespeichert|landet|parke|geparkt|kommt)\b[^.!?]{0,30}\beingang\b|\beingang\b[^.!?]{0,20}\b(?:gespeichert|abgelegt|geparkt)\b|\bin\s+den\s+eingang\b/i;

/** Im Zweifel bleibt ein Gedanke im Eingang: ein Eintrag zu viel ist besser als ein verlorener. */
export function decideThoughtOutcome(
  plan: ThoughtPlan,
  executedCount: number,
  answerText = ''
): ThoughtOutcome {
  if (plan.isErrorFallback) return 'waiting';
  // Sagt Gisela „liegt im Eingang“, muss er dort auch liegen
  if (executedCount === 0 && KEPT_IN_INBOX.test(answerText)) return 'unclear';
  const actions = plan.actions || [];
  const onlyCommands =
    actions.length > 0 &&
    actions.every((a) => COMMAND_ACTIONS.has(String(a.actionType || '').trim().toUpperCase()));
  if (onlyCommands) return 'done';
  if (plan.needsClarification) return 'unclear';
  if (executedCount > 0) return plan.openThought === true ? 'unclear' : 'done';
  if (plan.openThought === true) return 'unclear';
  if (plan.isQuestion) return 'done';
  return plan.openThought === false ? 'dropped' : 'unclear';
}

const DATE_WISH =
  /verschieb|verleg|verläng|verkürz|änder|korrigier|umplan|früher|später|termin|trag\b|eintrag/i;
const DATE_CLAIM = /verschoben|verlegt|geändert|angepasst|verlängert|verkürzt|eingetragen|aktualisiert|korrigiert|umgeplant/i;
const DATE_OPEN = /\?|\bnicht\b|\bkein|\bsoll ich\b|\bmöchtest du\b/i;

/** Gisela behauptet eine Terminänderung, hat aber keine Aktion mitgegeben. */
export function claimsUnsavedDate(
  text: string,
  plan: ThoughtPlan & { directAnswer?: string; spokenFeedback?: string }
): boolean {
  if (plan.isErrorFallback || plan.needsClarification || (plan.actions || []).length > 0) return false;
  const answer = `${plan.spokenFeedback || ''} ${plan.directAnswer || ''}`;
  return DATE_WISH.test(text) && !text.trim().endsWith('?') && DATE_CLAIM.test(answer) && !DATE_OPEN.test(answer);
}

export function createInboxItem(
  text: string,
  options: {
    source: InboxItem['source'];
    status?: InboxItem['status'];
    createdAt?: string;
    projectId?: string;
    note?: string;
    attachment?: Attachment | null;
  }
): InboxItem {
  return {
    id: `in-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text: text.trim(),
    createdAt: options.createdAt || new Date().toISOString(),
    source: options.source,
    status: options.status || 'waiting',
    ...(options.projectId ? { projectId: options.projectId } : {}),
    ...(options.note ? { note: options.note } : {}),
    ...(options.attachment ? { attachment: options.attachment } : {})
  };
}

/** Die Antwort auf eine Rückfrage gehört zum ursprünglichen Gedanken, nicht in einen zweiten Eintrag. */
export function mergeThoughts(items: InboxItem[], originalId: string, answerId: string): InboxItem[] {
  const original = items.find((i) => i.id === originalId);
  const answer = items.find((i) => i.id === answerId);
  if (!original || !answer || original === answer) return items;
  return items
    .filter((i) => i.id !== answerId)
    .map((i) =>
      i.id === originalId
        ? {
            ...i,
            text: `${i.text}\n${answer.text}`,
            ...(answer.attachment && !i.attachment ? { attachment: answer.attachment } : {})
          }
        : i
    );
}

export function normalizeInbox(raw: unknown): InboxItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (entry) =>
        entry &&
        typeof entry === 'object' &&
        ((typeof entry.text === 'string' && entry.text.trim()) || entry.attachment)
    )
    .map((entry: any, idx): InboxItem => ({
      ...entry,
      id: String(entry.id || `in-alt-${idx}`),
      text: typeof entry.text === 'string' ? entry.text : '',
      createdAt:
        typeof entry.createdAt === 'string' && !Number.isNaN(Date.parse(entry.createdAt))
          ? entry.createdAt
          : new Date().toISOString(),
      source: entry.source === 'voice' ? 'voice' : 'typed',
      status: entry.status === 'unclear' ? 'unclear' : 'waiting'
    }));
}

/** Antwort, wenn die KI nicht erreichbar war: erst beruhigen, dann erklären. */
export function describeKeptThought(reason?: 'timeout' | 'network' | 'api'): string {
  if (reason === 'network') {
    return 'Liegt sicher im Eingang. Ich habe gerade kein Netz und sortiere es später ein.';
  }
  if (reason === 'timeout') {
    return 'Liegt sicher im Eingang. Die Verbindung war zu langsam, ich versuche es gleich nochmal.';
  }
  return 'Liegt sicher im Eingang. Die KI antwortet gerade nicht richtig, ich versuche es später nochmal.';
}

/** „Aufgabe: Reifendruck prüfen“ und „Milch kaufen“ ohne das Befehlswort. */
export function stripThoughtCommand(text: string): string {
  const clean = text
    .trim()
    .split('\n')[0]
    .replace(/^(?:neue\s+)?(?:aufgabe|notiz|idee|info|wissen|einkauf|todo|to-do)\s*[:–-]\s*/i, '')
    .replace(/^(?:ich\s+muss\s+(?:noch\s+)?|wir\s+müssen\s+(?:noch\s+)?|bitte\s+)/i, '')
    .trim();
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : text.trim();
}
