/** „Öffne die Aufgabe Kabel ziehen“, „Zeig mir die Maße vom Auszugtisch“: was soll aufgehen? */
export type OeffnenArt = 'aufgabe' | 'wissen' | 'bestand' | 'einkauf' | 'projekt';

export interface OeffnenWunsch {
  art?: OeffnenArt;
  name: string;
}

export interface OeffnenZiel {
  art: OeffnenArt;
  projektId: string;
  id: string;
  titel: string;
}

const START = /^(?:bitte\s+)?(?:öffne|oeffne|zeige?|geh(?:e)?\s+zu[rm]?|starte|ruf(?:e)?)\s+(?:mir,?\s+)?(?:bitte\s+)?(?:mal,?\s+)?/i;
const MACH_AUF = /^(?:bitte\s+)?mach(?:e)?\s+(?:mir\s+)?(?:mal\s+)?(?:auf\s+)?/i;
const ARTIKEL = /^(?:de[rnms]|die|das|ein(?:e[nmr]?)?|mein(?:e[nmr]?)?|vo[nm]|für|zu[rm]?)\s+/i;
const ARTEN: Array<[RegExp, OeffnenArt]> = [
  [/^(?:aufgabe|task|karte\s+aufgabe)n?\s+/i, 'aufgabe'],
  [/^(?:wissenskarte|wissenseintrag|wissen|ablauf|info|notiz|maße?|kenndaten)\s+/i, 'wissen'],
  [/^(?:bestand|lagerartikel)\s+/i, 'bestand'],
  [/^(?:einkaufsartikel)\s+/i, 'einkauf'],
  [/^projekt\s+/i, 'projekt']
];

export function leseOeffnenWunsch(text: string): OeffnenWunsch | null {
  const clean = text.trim().replace(/[.!?]+$/, '').trim();
  let rest: string;
  if (START.test(clean)) rest = clean.replace(START, '').replace(/\s+(?:an|auf)$/i, '');
  else if (MACH_AUF.test(clean) && /(?:^|\s)auf(?:\s|$)/i.test(clean)) rest = clean.replace(MACH_AUF, '').replace(/\s+auf$/i, '');
  else return null;
  rest = rest.replace(ARTIKEL, '').replace(/^(?:karte|eintrag)\s+/i, '');
  let art: OeffnenArt | undefined;
  for (const [regel, wert] of ARTEN) {
    if (!regel.test(rest)) continue;
    rest = rest.replace(regel, '');
    art = wert;
    break;
  }
  const name = rest.replace(ARTIKEL, '').replace(ARTIKEL, '').trim().toLowerCase();
  // „Zeig mir, was morgen ansteht“ ist eine Frage, kein Name
  if (name.length < 3 || /^,|^(?:was|wie|wo|wer|wann|welche|ob|alle)\b/.test(name)) return null;
  return { ...(art ? { art } : {}), name };
}

/** Nur ein eindeutiger Treffer zählt; sonst fragt oder sucht Gisela selbst. */
export function findeZiel(wunsch: OeffnenWunsch, ziele: OeffnenZiel[]): OeffnenZiel | null {
  const passend = ziele.filter((z) => !wunsch.art || z.art === wunsch.art);
  const titel = (z: OeffnenZiel) => z.titel.trim().toLowerCase();
  const stufen = [
    (z: OeffnenZiel) => titel(z) === wunsch.name,
    (z: OeffnenZiel) => titel(z).includes(wunsch.name),
    (z: OeffnenZiel) => titel(z).length >= 4 && wunsch.name.includes(titel(z))
  ];
  for (const stufe of stufen) {
    const treffer = passend.filter(stufe);
    if (treffer.length === 1) return treffer[0];
    if (treffer.length > 1) return null;
  }
  return null;
}
