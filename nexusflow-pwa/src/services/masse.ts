/**
 * Maße und Kenndaten in Wissenseinträgen: je Zeile „Breite: 120 cm“. Der Text bleibt die einzige
 * Quelle, die Bibliothek liest ihn nur. So sieht Gisela dieselben Werte wie der Nutzer.
 */
import type { KnowledgeItem, Project } from '../types';
import { formatCm, readBauplan } from './bauplan';

export interface MassZeile {
  label: string;
  wert: string;
}

export interface BibliothekEintrag {
  key: string;
  projektId: string;
  projektName: string;
  name: string;
  masse: MassZeile[];
  notiz: string;
  /** Fehlt bei Teilen aus dem Bauplan; die werden dort geändert */
  wissenId?: string;
  aiTouched?: boolean;
}

const EINHEIT =
  '(?:mm|cm|dm|m|km|m²|m2|qm|m³|m3|cbm|zoll|"|″|g|kg|t|ml|l|liter|w|kw|kwh|v|volt|a|ampere|bar|mbar|°c|grad|°|%|stk\\.?|stück|x)';
const WERT = new RegExp(`\\d[\\d.,]*\\s*${EINHEIT}(?![a-zäöüß0-9])`, 'i');
/** „3. Ofen: 300 °C vorheizen“ ist ein Schritt im Ablauf, kein Maß: der bleibt an seinem Platz */
const ZEILE = /^(?!\s*\d+[.)]\s)\s*(?:[-–•*]\s*)?([^:\n]{2,40}):\s+(.{1,80})$/;
const UEBERSCHRIFT = /^\s*(?:maße?|kenndaten|technische daten|abmessungen)\s*:?\s*$/i;

/** Zerlegt einen Text in Maße und den übrigen Text. */
export function leseMasse(text: string): { masse: MassZeile[]; rest: string } {
  const masse: MassZeile[] = [];
  const rest: string[] = [];
  for (const zeile of String(text || '').split(/\r?\n/)) {
    if (UEBERSCHRIFT.test(zeile)) continue;
    const treffer = zeile.match(ZEILE);
    if (treffer && WERT.test(treffer[2]) && !/^(?:fehlt|noch offen)/i.test(treffer[1].trim())) {
      masse.push({ label: treffer[1].trim(), wert: treffer[2].trim() });
    } else {
      rest.push(zeile);
    }
  }
  return { masse, rest: rest.join('\n').replace(/\n{3,}/g, '\n\n').trim() };
}

/** Gegenstück zu `leseMasse`: so steht es im Wissenseintrag. */
export function schreibeMasse(masse: MassZeile[], notiz: string): string {
  const zeilen = masse
    .map((m) => ({ label: m.label.replace(/[:\n]/g, ' ').trim(), wert: m.wert.replace(/\n/g, ' ').trim() }))
    .filter((m) => m.label && m.wert)
    .map((m) => `• ${m.label}: ${m.wert}`);
  return [zeilen.length > 0 ? `Maße:\n${zeilen.join('\n')}` : '', notiz.trim()].filter(Boolean).join('\n\n');
}

/** „120“ ohne Einheit wäre später nicht mehr lesbar: dann gilt Zentimeter. */
export function mitEinheit(wert: string): string {
  const clean = wert.trim();
  return /^\d[\d.,\sx×]*$/.test(clean) ? `${clean} cm` : clean;
}

const eintragAus = (projekt: Project, item: KnowledgeItem, auchOhneMass: boolean): BibliothekEintrag | null => {
  const { masse, rest } = leseMasse(item.content || item.stepsText || '');
  if (masse.length === 0 && !auchOhneMass) return null;
  return {
    key: `w:${item.id}`,
    projektId: projekt.id,
    projektName: projekt.name,
    name: item.title,
    masse,
    notiz: rest,
    wissenId: item.id,
    aiTouched: item.aiTouched
  };
};

/** Alles mit Maßen aus allen Projekten, nach Namen sortiert; auf Wunsch auch Wissen ohne Maße. */
export function sammleBibliothek(projects: Project[], auchOhneMass = false): BibliothekEintrag[] {
  return projects
    .filter((p) => !p.archived)
    .flatMap((projekt) => {
      const wissen = (projekt.knowledge || [])
        .map((item) => eintragAus(projekt, item, auchOhneMass))
        .filter((e): e is BibliothekEintrag => Boolean(e));
      const teile = readBauplan(projekt.customMeta)
        .teile.map((teil): BibliothekEintrag => {
          const paare: Array<[string, number | undefined]> = [
            ['Länge', teil.laengeMm],
            ['Breite', teil.breiteMm],
            ['Höhe', teil.hoeheMm]
          ];
          return {
            key: `b:${projekt.id}:${teil.id}`,
            projektId: projekt.id,
            projektName: projekt.name,
            name: teil.name,
            masse: paare.flatMap(([label, wert]) => (wert === undefined ? [] : [{ label, wert: `${formatCm(wert)} cm` }])),
            notiz: teil.quelle === 'geschaetzt' ? 'Geschätzt, noch nicht nachgemessen.' : ''
          };
        })
        .filter((e) => e.masse.length > 0);
      return [...wissen, ...teile];
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

export function sucheBibliothek(eintraege: BibliothekEintrag[], suche: string): BibliothekEintrag[] {
  const worte = suche.toLowerCase().split(/\s+/).filter(Boolean);
  return eintraege.filter((e) => {
    const text = [e.name, e.projektName, e.notiz, ...e.masse.map((m) => `${m.label} ${m.wert}`)].join(' ').toLowerCase();
    return worte.every((w) => text.includes(w));
  });
}

// ── Was Gisela davon zu lesen bekommt ────────────────────────────────────────

const FUELLWORT = new Set(
  ('der die das den dem des ein eine einen einem einer und oder mit für von vom zum zur auf aus bei ist sind war wie was wer wo ' +
    'welche welcher welches hat habe haben ich du mir mich dir bitte mal noch auch nur nicht nochmal sag zeig lies vor gib über ' +
    'steht stand viel groß lang breit hoch maß maße info infos wissen eintrag projekt').split(' ')
);

const suchworte = (text: string): string[] => [
  ...new Set(
    text
      .toLowerCase()
      .split(/[^a-zäöüß0-9]+/)
      .filter((w) => w.length >= 3 && !FUELLWORT.has(w))
  )
];

const TIEFE = {
  blitz: { gesamt: 1600, je: 700, titel: 0 },
  standard: { gesamt: 6000, je: 1500, titel: 12 },
  deep: { gesamt: 16000, je: 4000, titel: 24 }
} as const;

/**
 * Wissen mit Inhalt für den Begleiter. Zuerst kommt, was zur Frage passt (aus allen Projekten), dann
 * das offene Projekt. Was nicht mehr hineinpasst, steht nur mit Titel da, und das wird dazugesagt.
 */
export function beschreibeWissen(
  projects: Project[],
  offenesProjektId: string,
  frage: string,
  tiefe: keyof typeof TIEFE = 'standard'
): string {
  const grenze = TIEFE[tiefe];
  const worte = suchworte(frage);
  const kandidaten = projects
    .filter((p) => !p.archived)
    .flatMap((projekt) => [
      ...(projekt.knowledge || []).map((item) => ({
        projekt,
        id: item.id,
        titel: String(item.title || '').trim(),
        text: String(item.content || item.stepsText || '').trim()
      })),
      ...sammleBibliothek([{ ...projekt, knowledge: [] }]).map((teil) => ({
        projekt,
        id: '',
        titel: `${teil.name} (Bauplan)`,
        text: [...teil.masse.map((m) => `${m.label}: ${m.wert}`), teil.notiz].filter(Boolean).join('\n')
      }))
    ])
    .map((k, index) => {
      const titel = k.titel.toLowerCase();
      const text = k.text.toLowerCase();
      const punkte = worte.reduce((sum, w) => sum + (titel.includes(w) ? 5 : 0) + (text.includes(w) ? 1 : 0), 0);
      return { ...k, index, punkte, offen: k.projekt.id === offenesProjektId };
    })
    .sort((a, b) => b.punkte - a.punkte || Number(b.offen) - Number(a.offen) || a.index - b.index);

  let frei: number = grenze.gesamt;
  const voll: string[] = [];
  const nurTitel: string[] = [];
  for (const k of kandidaten) {
    const kopf = `- ${k.id ? `[Wissen id="${k.id}"] ` : ''}${k.titel.slice(0, 80)} (${k.projekt.name})`;
    const passt = k.punkte > 0 || (k.offen && tiefe !== 'blitz');
    const text = k.text.length > grenze.je ? `${k.text.slice(0, grenze.je)} … (gekürzt)` : k.text;
    if (passt && text && frei >= text.length) {
      frei -= text.length;
      voll.push(`${kopf}:\n${text.replace(/^/gm, '    ')}`);
    } else if (nurTitel.length < grenze.titel) {
      nurTitel.push(kopf);
    }
  }
  return [
    voll.length > 0 ? `WISSEN MIT INHALT:\n${voll.join('\n')}` : '',
    nurTitel.length > 0 ? `WEITERES WISSEN (hier nur der Titel, Inhalt nicht mitgeschickt):\n${nurTitel.join('\n')}` : ''
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Neue Angaben in einen vorhandenen Eintrag übernehmen: ein gleiches Maß wird an seinem Platz ersetzt,
 * neue kommen dazu, alles andere bleibt Zeile für Zeile stehen. Steht ein Name mehrmals da (zwei Teile
 * mit „Breite“), ist unklar, welches gemeint ist: dann kommt das neue Maß dazu, statt das falsche zu ändern.
 */
export function ergaenzeWissen(alt: string, neu: string): string {
  const n = leseMasse(neu);
  const name = (m: MassZeile) => m.label.trim().toLowerCase();
  const zeilen = alt.trim() ? alt.trimEnd().split(/\r?\n/) : [];
  const masseJeZeile = zeilen.map((zeile) => leseMasse(zeile).masse[0]);
  const dazu: MassZeile[] = [];
  for (const m of n.masse) {
    const stellen = masseJeZeile.flatMap((x, i) => (x && name(x) === name(m) ? [i] : []));
    if (stellen.length === 1) {
      const zeile = zeilen[stellen[0]];
      zeilen[stellen[0]] = `${zeile.slice(0, zeile.indexOf(':') + 1)} ${m.wert}`;
    } else dazu.push(m);
  }
  if (dazu.length > 0) {
    const letzte = masseJeZeile.reduce((last, x, i) => (x ? i : last), -1);
    const neueMasse = dazu.map((m) => `• ${m.label}: ${m.wert}`);
    if (letzte >= 0) zeilen.splice(letzte + 1, 0, ...neueMasse);
    else zeilen.unshift('Maße:', ...neueMasse, ...(zeilen.length > 0 ? [''] : []));
  }
  const vorhanden = alt.toLowerCase();
  const neueZeilen = n.rest
    .split('\n')
    .filter((z) => !z.trim() || !vorhanden.includes(z.trim().toLowerCase()))
    .join('\n')
    .trim();
  return [zeilen.join('\n'), neueZeilen].filter(Boolean).join('\n\n');
}
