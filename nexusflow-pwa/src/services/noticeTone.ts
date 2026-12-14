/**
 * Unterscheidet Erfolgsmeldungen von Hinweisen und Fehlern, damit das Häkchen
 * nur erscheint, wenn wirklich etwas geklappt hat.
 */
const PROBLEM_REGEX =
  /fehler\b|fehlgeschlagen|\bfailed\b|\berror\b|ungültig|abgelaufen|nicht (?:gespeichert|verbunden|verfügbar|gelesen|übernommen|abgerufen|aktualisiert|gefunden|möglich|erlaubt)|konnten? .*nicht|neu verbinden|zu lange gedauert/i;

const HINT_REGEX =
  /^(?:bitte\b|keine?\b|noch keine?\b|offline\s+[–-]|cloud-sync wartet)|\bbitte\b.*\b(?:prüfen|erlauben|verbinden|angeben|auswählen)\b|ist aktuell ausgeschaltet|\?$/i;

export type NoticeTone = 'success' | 'hint';

export function resolveNoticeTone(message: string): NoticeTone {
  const text = String(message || '').trim();
  return PROBLEM_REGEX.test(text) || HINT_REGEX.test(text) ? 'hint' : 'success';
}

/** Hinweise und lange Texte bleiben länger stehen. */
export function resolveNoticeDurationMs(message: string): number {
  return resolveNoticeTone(message) === 'hint' || message.length > 60 ? 5500 : 3200;
}
