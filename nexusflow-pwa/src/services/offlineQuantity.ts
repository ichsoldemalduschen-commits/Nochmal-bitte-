/**
 * Mengenerkennung für gesprochene/getippte Einkäufe ohne KI-Schlüssel:
 * „Kaufe 2x Backpapier“ -> Titel „Backpapier“, Menge „2x“.
 */
const GERMAN_NUMBER_WORDS: Record<string, number> = {
  ein: 1,
  eine: 1,
  einen: 1,
  eins: 1,
  zwei: 2,
  drei: 3,
  vier: 4,
  fünf: 5,
  fuenf: 5,
  sechs: 6,
  sieben: 7,
  acht: 8,
  neun: 9,
  zehn: 10,
  elf: 11,
  zwölf: 12,
  zwoelf: 12
};

export function parseOfflineNumberToken(token: string): number | null {
  const clean = token.trim().toLowerCase();
  if (clean in GERMAN_NUMBER_WORDS) return GERMAN_NUMBER_WORDS[clean];
  const parsed = Number(clean.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

const NUMBER = `\\d+(?:[.,]\\d+)?|${Object.keys(GERMAN_NUMBER_WORDS).join('|')}`;
const COUNT_UNIT = 'x|mal|stk\\.?|stück|stueck';
const PACK_UNIT =
  'kg|kilo|gramm|g|liter|ml|l|meter|m|sack|säcke|saecke|rollen?|pakete?|packungen|packung|packs?|kartons?|kisten?|box(?:en)?|flaschen?|dosen?|beutel|tüten?|eimer|kanister|kartuschen?|tuben?|sets?|paar|bund';
/** Maßangaben wie „10 mm Schrauben“ oder „230 Volt Kabel“ sind keine Stückzahl. */
const MEASURE_WORD = /^(?:mm|cm|zoll|volt|watt|ampere|grad|prozent|euro|uhr|minuten?|stunden?)(?![a-zäöüß])/i;
/** „3 Kisten mit Deckel“: hier ist „Kisten“ der Artikel, nicht die Packungsart. */
const CONNECTOR = /^(?:mit|ohne|für|fuer|aus|von|zum|zur|und|oder|in)(?=\s)/i;

const ORDER_PREFIX =
  /^(?:(?:bitte|ich|wir|du|noch|mal|mir|uns|muss|müssen|musst|will|wollen|kaufen?|kauf|besorgen?|besorg|bestellen?|bestell|brauchen?|brauch|holen?|hol|packen?|pack|ergänzen?|notieren?|füge|lege|leg|schreibe?|setze?|merke?|dir|einkaufen|einkauf)(?:\s*:\s*|\s+))+/i;
const ORDER_SUFFIX =
  /\s+(?:(?:noch\s+)?(?:ein)?(?:kaufen|besorgen|bestellen|holen)|(?:auf|in|zu|zum|zur)\s+(?:(?:die|den|der|dem|meine|meinen|meiner)\s+)?(?:wochen)?einkauf(?:swagen|sliste|szettel)?(?:\s+hinzu(?:fügen)?)?)\s*[.!]?$/i;

/** Trennt einen Einkaufs-Satz in Artikel und Menge. Ohne erkennbare Menge gilt „1x“. */
export function splitOfflineCartItem(text: string): { title: string; quantity: string } {
  const rest = text.trim().replace(/\s+/g, ' ').replace(/\birgendwann\b\s*/i, '').replace(ORDER_PREFIX, '').replace(ORDER_SUFFIX, '').trim();
  const fallback = { title: rest || text.trim(), quantity: '1x' };

  const few = rest.match(/^ein paar\s+(.+)$/);
  if (few) return { title: few[1], quantity: 'ein paar' };

  // „2x Backpapier“, „3 Stück Winkel“; „4 x 80 mm Schrauben“ bleibt ein Maß
  const counted = rest.match(new RegExp(`^(${NUMBER})\\s*(?:${COUNT_UNIT})\\s+(.+)$`, 'i'));
  if (counted) {
    const isDimension = /^(?!\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l|liter)(?![a-zäöüß]))\d/i.test(counted[2]);
    return isDimension ? fallback : { title: counted[2], quantity: `${toNumberText(counted[1])}x` };
  }

  // „3 Rollen Klebeband“, „50 kg Mehl“
  const packed = rest.match(new RegExp(`^(${NUMBER})\\s*(${PACK_UNIT})\\s+(.+)$`, 'i'));
  if (packed && !CONNECTOR.test(packed[3])) {
    return { title: packed[3], quantity: `${toNumberText(packed[1])} ${packed[2]}` };
  }

  // „zwei Besen“, „10 Schrauben“
  const plain = rest.match(new RegExp(`^(${NUMBER})\\s+([a-zäöüß].*)$`, 'i'));
  if (plain && !/[.,]/.test(plain[1]) && !MEASURE_WORD.test(plain[2])) {
    return { title: plain[2], quantity: `${toNumberText(plain[1])}x` };
  }

  // „Backpapier 2x“, „Winkel (4 Stück)“
  const trailing = rest.match(new RegExp(`^(.+?),?\\s+\\(?(${NUMBER})\\s*(?:${COUNT_UNIT})\\)?$`, 'i'));
  if (trailing) return { title: trailing[1], quantity: `${toNumberText(trailing[2])}x` };

  return fallback;
}

function toNumberText(token: string): string {
  return GERMAN_NUMBER_WORDS[token.toLowerCase()]?.toString() ?? token;
}
