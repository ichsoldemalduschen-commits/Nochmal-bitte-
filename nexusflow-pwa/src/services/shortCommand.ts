const CREATE_START_REGEX =
  /^(?:bitte\s+)?(?:notiere?|merke?\s+dir|kaufe?|bestelle?|besorge?|packe?|setze?|schreibe?|lege?|neue\s+aufgabe|aufgabe|erinnere?\s+mich)(?=[\s:,])/i;

const CREATE_END_REGEX =
  /(?:\s(?:kaufen|bestellen|besorgen|notieren)|\sauf\s+(?:den|die)\s+einkauf\S*)[.!\s]*$/i;

// Braucht Zusammenhänge, vorhandene Einträge oder Sorgfalt: bleibt bei „Standard“
const NEEDS_CONTEXT_REGEX =
  /\?|;|lösch|entfern|streich|verschieb|änder|erledigt|abhak|hake|analys|vergleich|erklär|warum|wieso|wochenplan|wochenblock|kalender|termin|bestand|lager|regel|modus|feierabend|app[- ]|maß|außerdem|und dann|danach/i;

const MEASURE_REGEX = /\d\s*(?:mm|cm|m|meter|zoll)(?![a-zäöüß])/i;

/**
 * Kurzer, eindeutiger Befehl, der nur etwas Neues anlegt („Kaufe 2x Backpapier“).
 * Solche Befehle brauchen kein Nachdenken und laufen über „Blitz“.
 */
export function isShortClearCommand(rawText: string): boolean {
  const text = String(rawText || '').trim().replace(/\s+/g, ' ');
  const wordCount = text ? text.split(' ').length : 0;
  if (wordCount < 2 || wordCount > 10) return false;
  if (NEEDS_CONTEXT_REGEX.test(text) || MEASURE_REGEX.test(text)) return false;
  return CREATE_START_REGEX.test(text) || CREATE_END_REGEX.test(text);
}

const BIG = /^(?:bitte\s+)?(?:(?:mach(?:e)?|zeig(?:e)?|öffne)\s+)?(?:(?:das|den|die|dich|mir|es|mal)\s+)*(?:(?:fenster|chat|gespräch|verlauf)\s+)?(?:(?:ganz|wieder)\s+)*(?:groß|größer|vollbild|volle\s+ansicht|große\s+ansicht|großes\s+fenster|ganze[rns]?\s+(?:chat|gespräch|verlauf))(?:\s+(?:machen|zeigen|öffnen))?[.!]?$/i;
const SMALL = /^(?:bitte\s+)?(?:mach(?:e)?\s+)?(?:(?:das|den|dich|es|mal)\s+)*(?:(?:fenster|chat|gespräch)\s+)?(?:wieder\s+)?(?:klein|kleiner|kleine\s+ansicht|kleines\s+fenster)(?:\s+machen)?[.!]?$/i;

/** „Mach groß“, „Zeig den ganzen Chat“, „Fenster klein“ */
export function parseStageWish(text: string): 1 | 2 | null {
  if (text.split(/\s+/).length > 7) return null;
  if (BIG.test(text)) return 2;
  return SMALL.test(text) ? 1 : null;
}
