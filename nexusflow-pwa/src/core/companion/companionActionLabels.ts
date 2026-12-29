import { AiActionType, AiExecutedAction } from '../../types';

const AREA_LABELS: Record<AiExecutedAction['targetSubTab'], string> = {
  tasks: 'Aufgaben',
  cart: 'Einkauf',
  knowledge: 'Wissen',
  explanations: 'Wissen',
  infos: 'Wissen',
  feedback: 'Fehler & Ideen',
  inventory: 'Bestand',
  companion: 'Regel',
  'weekly-plan': 'Woche'
};

const DONE_LABELS: Record<AiActionType, string> = {
  ADD_TASK: 'Aufgabe angelegt',
  ADD_CART_ITEM: 'Auf den Einkauf gesetzt',
  ADD_KNOWLEDGE: 'Wissen gespeichert',
  UPDATE_EXPLANATION: 'Wissen aktualisiert',
  ADD_INFO: 'Wissen gespeichert',
  CHECK_OFF_TASK: 'Aufgabe abgehakt',
  DELETE_CART_ITEM: 'Vom Einkauf gelöscht',
  CLEAR_BOUGHT_CART_ITEMS: 'Einkauf aufgeräumt',
  DELETE_TASK: 'Aufgabe gelöscht',
  MOVE_TASK: 'Aufgabe verschoben',
  UPDATE_TASK: 'Aufgabe geändert',
  LOG_APP_FEEDBACK: 'Rückmeldung notiert',
  UPSERT_INVENTORY_ITEM: 'Bestand gespeichert',
  DELETE_INVENTORY_ITEM: 'Aus dem Bestand gelöscht',
  SET_COMPANION_MODE: 'Modus umgestellt',
  SAVE_COMPANION_RULE: 'Regel gemerkt',
  DELETE_COMPANION_RULE: 'Regel gelöscht',
  UPSERT_WEEKLY_BLOCK: 'Grundwoche gespeichert',
  DELETE_WEEKLY_BLOCK: 'Aus der Grundwoche gelöscht',
  CHANGE_DAY: 'Tag geändert',
  CREATE_GOOGLE_CALENDAR_EVENT: 'Termin eingetragen',
  OPEN_ITEM: 'Geöffnet'
};

const ACTIONS_WITH_DETAILS = new Set<AiActionType>([
  'ADD_TASK',
  'ADD_KNOWLEDGE',
  'ADD_INFO',
  'UPDATE_EXPLANATION',
  'UPDATE_TASK',
  'LOG_APP_FEEDBACK',
  'SAVE_COMPANION_RULE'
]);

/** Was passiert ist, in Alltagsworten („Aufgabe angelegt“). */
export function getActionDoneLabel(act: AiExecutedAction): string {
  return act.confirmationPending ? 'Bitte bestätigen' : DONE_LABELS[act.actionType] || 'Erledigt';
}

/** Wo der Eintrag liegt, in Alltagsworten („Pizza Bandit · Einkauf“). */
export function getActionPlaceLabel(act: AiExecutedAction): string {
  const area = AREA_LABELS[act.targetSubTab] || '';
  const place = (act.targetProjectName || '').trim();
  return Array.from(new Set([place, area].filter(Boolean))).join(' · ');
}

/** Menge bzw. Uhrzeit; das nichtssagende „1x“ nur beim Einkauf. */
export function getActionQuantityLabel(act: AiExecutedAction): string {
  const quantity = (act.quantityOrMeasure || '').trim();
  return quantity === '1x' && act.targetSubTab !== 'cart' ? '' : quantity;
}

/** Zusatztext, sofern er mehr sagt als der Titel. */
export function getActionDetailText(act: AiExecutedAction): string {
  if (!ACTIONS_WITH_DETAILS.has(act.actionType)) return '';
  const detail = (act.detailedExplanation || '').trim();
  const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  return normalize(detail) === normalize(act.shortCheckableTitle) ? '' : detail;
}
