import type { NotizblockState, NotizReiter } from '../types';

/** Ein langes, freies Blatt je Reiter. Kein Titel, keine Liste, nichts zum Einsortieren. */
export const LEERER_NOTIZBLOCK: NotizblockState = { arbeit: '', privat: '' };

export function normalizeNotizblock(raw: unknown): NotizblockState {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const text = (wert: unknown) => (typeof wert === 'string' ? wert : '');
  return { arbeit: text(src.arbeit), privat: text(src.privat) };
}

/** Neues kommt als eigene Zeile unten dran. */
export function haengeAn(text: string, neu: string): string {
  const clean = neu.trim();
  if (!clean) return text;
  const satz = clean.charAt(0).toUpperCase() + clean.slice(1);
  return text.trim() ? `${text.trimEnd()}\n${satz}` : satz;
}

const AUF_DEN_BLOCK =
  /^(?:bitte\s+)?(?:(?:schreib(?:e)?|notier(?:e)?|setz(?:e)?|pack(?:e)?)\s+(?:mir\s+)?(?:bitte\s+)?(?:mal\s+)?(?:das\s+)?(?:auf|in)\s+(?:den|meinen)\s+(privaten\s+)?notizblock|(privater\s+)?notizblock)\s*[:,]?\s+(.+)$/is;

/** „Schreib auf den Notizblock: …“ und „Notizblock: …“ gehen ohne KI. */
export function leseNotizWunsch(text: string): { reiter: NotizReiter; text: string } | null {
  const treffer = text.trim().match(AUF_DEN_BLOCK);
  if (!treffer || /^(?:öffnen|zeigen|auf|leeren|löschen)[.!]?$/i.test(treffer[3].trim())) return null;
  return { reiter: treffer[1] || treffer[2] ? 'privat' : 'arbeit', text: treffer[3].trim() };
}
