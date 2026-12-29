import { scopedKey } from '../../config/previewScope';

/** So lange Ruhe nach dem Sprechen beendet die Aufnahme über Kopfhörer */
export const HEADSET_PAUSE_MS = 2500;

const DRAFT_KEY = scopedKey('banditos_voice_draft_v1');

/** Räumt das Handy die App im Hintergrund weg, ist der angefangene Satz beim nächsten Start noch da. */
export function writeVoiceDraft(text: string): void {
  try {
    if (text.trim()) window.localStorage.setItem(DRAFT_KEY, text.trim());
    else window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Ohne Zwischenspeicher bleibt der Text nur im offenen Fenster
  }
}

export function takeVoiceDraft(): string {
  try {
    const text = window.localStorage.getItem(DRAFT_KEY) || '';
    window.localStorage.removeItem(DRAFT_KEY);
    return text;
  } catch {
    return '';
  }
}
