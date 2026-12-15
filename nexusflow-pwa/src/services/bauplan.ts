/**
 * Bauplan: Teile eines Raums (Anhänger, Werkstatt, Küche) mit Maßen und Platz.
 * Die Daten liegen im Projekt unter `customMeta.bauplan`, nur auf dem Gerät.
 * Alle Maße in Millimetern. Blick von hinten: x = Abstand von der linken Wand,
 * y = Abstand von vorne, z = Höhe über dem Boden.
 */
import type { CustomMeta, TaskItem } from '../types';

export const BAUPLAN_META_KEY = 'bauplan';

export type BauplanQuelle = 'gemessen' | 'geschaetzt' | 'hersteller';
export type BauplanStand = 'fertig' | 'im-bau' | 'fehlt';

export const BAUPLAN_QUELLEN: Array<{ id: BauplanQuelle; label: string }> = [
  { id: 'gemessen', label: 'Gemessen' },
  { id: 'geschaetzt', label: 'Geschätzt' },
  { id: 'hersteller', label: 'Herstellerangabe' }
];

export const BAUPLAN_STAENDE: Array<{ id: BauplanStand; label: string }> = [
  { id: 'fertig', label: 'Fertig' },
  { id: 'im-bau', label: 'Im Bau' },
  { id: 'fehlt', label: 'Fehlt noch' }
];

export interface BauplanTeil {
  id: string;
  name: string;
  bereich: string;
  /** Von vorne nach hinten */
  laengeMm?: number;
  /** Von links nach rechts */
  breiteMm?: number;
  hoeheMm?: number;
  xMm?: number;
  yMm?: number;
  zMm?: number;
  quelle: BauplanQuelle;
  stand: BauplanStand;
  notiz: string;
  geaendertAm: string;
}

export interface BauplanRaum {
  laengeMm?: number;
  breiteMm?: number;
  hoeheMm?: number;
  quelle: BauplanQuelle;
}

export interface BauplanPackteil {
  id: string;
  text: string;
  gepackt: boolean;
}

export interface BauplanBox {
  id: string;
  name: string;
  /** Wofür die Box da ist, z. B. Servicebereich */
  zweck: string;
  /** Wo sie steht oder transportiert wird */
  ort: string;
  inhalt: BauplanPackteil[];
  /** Aufbau-Schritte für die Person, die die Box ausräumt */
  aufbau: string[];
  notiz: string;
  geaendertAm: string;
}

export interface BauplanDaten {
  version: 1;
  raum: BauplanRaum;
  teile: BauplanTeil[];
  boxen: BauplanBox[];
  geaendertAm: string;
}

const QUELLEN_IDS = BAUPLAN_QUELLEN.map((q) => q.id);
const STAND_IDS = BAUPLAN_STAENDE.map((s) => s.id);

function mm(value: unknown): number | undefined {
  const num = typeof value === 'string' ? Number(value) : value;
  if (typeof num !== 'number' || !Number.isFinite(num) || num < 0 || num > 100000) return undefined;
  return Math.round(num);
}

function text(value: unknown, max = 2000): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function quelle(value: unknown): BauplanQuelle {
  return QUELLEN_IDS.includes(value as BauplanQuelle) ? (value as BauplanQuelle) : 'geschaetzt';
}

function stand(value: unknown): BauplanStand {
  return STAND_IDS.includes(value as BauplanStand) ? (value as BauplanStand) : 'im-bau';
}

export function leererBauplan(): BauplanDaten {
  return { version: 1, raum: { quelle: 'geschaetzt' }, teile: [], boxen: [], geaendertAm: '' };
}

export function neueId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function neueTeilId(): string {
  return neueId('teil');
}

function normalizeBoxen(raw: unknown): BauplanBox[] {
  const seen = new Set<string>();
  const out: BauplanBox[] = [];
  for (const entry of Array.isArray(raw) ? raw : []) {
    if (!entry || typeof entry !== 'object') continue;
    const b = entry as Record<string, unknown>;
    const name = text(b.name, 120);
    if (!name) continue;
    let id = text(b.id, 80) || neueId('box');
    if (seen.has(id)) id = neueId('box');
    seen.add(id);
    const inhalt: BauplanPackteil[] = [];
    for (const item of Array.isArray(b.inhalt) ? b.inhalt : []) {
      const i: Record<string, unknown> = item && typeof item === 'object' ? (item as Record<string, unknown>) : { text: item };
      const t = text(i.text, 200);
      if (!t) continue;
      inhalt.push({ id: text(i.id, 80) || neueId('pack'), text: t, gepackt: i.gepackt === true });
    }
    out.push({
      id,
      name,
      zweck: text(b.zweck, 120),
      ort: text(b.ort, 120),
      inhalt,
      aufbau: (Array.isArray(b.aufbau) ? b.aufbau : []).map((x) => text(x, 300)).filter(Boolean),
      notiz: text(b.notiz),
      geaendertAm: text(b.geaendertAm, 40)
    });
  }
  return out;
}

/** Eine Zeile je Eintrag; leere Zeilen und führende Striche oder Nummern fallen weg. */
export function zeilenListe(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((z) => z.replace(/^\s*(?:[-–•*]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
}

/** Neue Packliste aus Zeilen; der Haken bleibt bei gleichem Text erhalten. */
export function packlisteAusZeilen(zeilen: string[], alt: BauplanPackteil[]): BauplanPackteil[] {
  const frei = [...alt];
  return zeilen.map((t) => {
    const i = frei.findIndex((p) => p.text === t);
    if (i >= 0) return frei.splice(i, 1)[0];
    return { id: neueId('pack'), text: t, gepackt: false };
  });
}

/** Packliste und Aufbau als Text zum Teilen, z. B. per Messenger an eine Aushilfe. */
export function boxAlsText(box: BauplanBox): string {
  const teile = [box.name];
  if (box.zweck) teile.push(`Wofür: ${box.zweck}`);
  if (box.ort) teile.push(`Wo: ${box.ort}`);
  if (box.inhalt.length) teile.push('', 'Inhalt:', ...box.inhalt.map((i) => `- ${i.text}`));
  if (box.aufbau.length) teile.push('', 'Aufbau:', ...box.aufbau.map((a, n) => `${n + 1}. ${a}`));
  if (box.notiz) teile.push('', box.notiz);
  return teile.join('\n');
}

/** Macht aus beliebigen gespeicherten oder geladenen Daten einen gültigen Bauplan. */
export function normalizeBauplan(raw: unknown): BauplanDaten {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawRaum = src.raum && typeof src.raum === 'object' ? (src.raum as Record<string, unknown>) : {};
  const seen = new Set<string>();
  const teile: BauplanTeil[] = [];
  for (const entry of Array.isArray(src.teile) ? src.teile : []) {
    if (!entry || typeof entry !== 'object') continue;
    const t = entry as Record<string, unknown>;
    const name = text(t.name, 120);
    if (!name) continue;
    let id = text(t.id, 80) || neueTeilId();
    if (seen.has(id)) id = neueTeilId();
    seen.add(id);
    teile.push({
      id,
      name,
      bereich: text(t.bereich, 80),
      laengeMm: mm(t.laengeMm),
      breiteMm: mm(t.breiteMm),
      hoeheMm: mm(t.hoeheMm),
      xMm: mm(t.xMm),
      yMm: mm(t.yMm),
      zMm: mm(t.zMm),
      quelle: quelle(t.quelle),
      stand: stand(t.stand),
      notiz: text(t.notiz),
      geaendertAm: text(t.geaendertAm, 40)
    });
  }
  return {
    version: 1,
    raum: {
      laengeMm: mm(rawRaum.laengeMm),
      breiteMm: mm(rawRaum.breiteMm),
      hoeheMm: mm(rawRaum.hoeheMm),
      quelle: quelle(rawRaum.quelle)
    },
    teile,
    boxen: normalizeBoxen(src.boxen),
    geaendertAm: text(src.geaendertAm, 40)
  };
}

export function readBauplan(meta: CustomMeta | undefined): BauplanDaten {
  return normalizeBauplan(meta?.[BAUPLAN_META_KEY]);
}

/** Liest eine geladene Datei: entweder ein Bauplan oder ein Objekt mit Feld `bauplan`. */
export function parseBauplanImport(jsonText: string): BauplanDaten | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  const inner = obj.bauplan && typeof obj.bauplan === 'object' ? obj.bauplan : obj;
  const innerObj = inner as Record<string, unknown>;
  if (!Array.isArray(innerObj.teile) && !Array.isArray(innerObj.boxen) && !innerObj.raum) return null;
  return normalizeBauplan(inner);
}

/** Zentimeter-Eingabe ("1,8" oder "150") in Millimeter. Leer oder ungültig = undefined. */
export function parseCmInput(raw: string): number | undefined {
  const clean = raw.trim().replace(',', '.');
  if (!clean) return undefined;
  const num = Number(clean);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return mm(num * 10);
}

/** Millimeter als Zentimeter-Text ("150", "1,8"), leer wenn unbekannt. */
export function formatCm(valueMm?: number): string {
  if (valueMm === undefined) return '';
  const cm = valueMm / 10;
  return (Number.isInteger(cm) ? String(cm) : cm.toFixed(1)).replace('.', ',');
}

/** "150 × 60 × 22 cm", fehlende Werte als "?". */
export function formatMasse(teil: Pick<BauplanTeil, 'laengeMm' | 'breiteMm' | 'hoeheMm'>): string {
  const parts = [teil.laengeMm, teil.breiteMm, teil.hoeheMm];
  if (parts.every((p) => p === undefined)) return 'Maße fehlen';
  return `${parts.map((p) => (p === undefined ? '?' : formatCm(p))).join(' × ')} cm`;
}

/** Hat das Teil alles, um von oben gezeichnet zu werden? */
export function istPlatziert(teil: BauplanTeil): boolean {
  return (
    teil.laengeMm !== undefined &&
    teil.breiteMm !== undefined &&
    teil.xMm !== undefined &&
    teil.yMm !== undefined &&
    teil.laengeMm > 0 &&
    teil.breiteMm > 0
  );
}

function taskThema(task: TaskItem): string {
  return (task.assemblyGroup?.trim() || task.title.match(/^\[(.*?)\]/)?.[1]?.trim() || '').toLowerCase();
}

/** Offene Aufgaben, deren Thema zum Bereich des Teils passt. */
export function offeneAufgabenFuerBereich(tasks: TaskItem[], bereich: string): TaskItem[] {
  const key = bereich.trim().toLowerCase();
  if (!key) return [];
  return tasks.filter((t) => !t.completed && taskThema(t) === key);
}

/** Alle bekannten Bereiche: aus den Teilen und aus den Aufgaben-Themen. */
export function bekannteBereiche(daten: BauplanDaten, tasks: TaskItem[]): string[] {
  const out = new Map<string, string>();
  const add = (value: string) => {
    const clean = value.trim();
    if (clean && !out.has(clean.toLowerCase())) out.set(clean.toLowerCase(), clean);
  };
  daten.teile.forEach((t) => add(t.bereich));
  tasks.forEach((t) => add(t.assemblyGroup?.trim() || t.title.match(/^\[(.*?)\]/)?.[1]?.trim() || ''));
  return Array.from(out.values()).sort((a, b) => a.localeCompare(b, 'de'));
}

export type BauplanAnsicht = 'oben' | 'seite';
export type BauplanSeite = 'alle' | 'links' | 'rechts';

export interface Rechteck {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Rechteck eines Teils in einer Ansicht.
 * Oben: x = von links, y = von vorne. Seite (Blick von links): x = von vorne, y = von der Decke abwärts.
 */
export function projektion(teil: BauplanTeil, ansicht: BauplanAnsicht, raumHoeheMm?: number): Rechteck | null {
  if (ansicht === 'oben') {
    return istPlatziert(teil) ? { x: teil.xMm!, y: teil.yMm!, w: teil.breiteMm!, h: teil.laengeMm! } : null;
  }
  if (
    raumHoeheMm === undefined ||
    teil.yMm === undefined ||
    !teil.laengeMm ||
    !teil.hoeheMm
  ) {
    return null;
  }
  const z = teil.zMm ?? 0;
  return { x: teil.yMm, y: raumHoeheMm - z - teil.hoeheMm, w: teil.laengeMm, h: teil.hoeheMm };
}

/** Gehört das Teil zur gewählten Seite? Maßgeblich ist seine Mitte. */
export function aufSeite(teil: BauplanTeil, seite: BauplanSeite, raumBreiteMm?: number): boolean {
  if (seite === 'alle') return true;
  if (teil.xMm === undefined || teil.breiteMm === undefined || raumBreiteMm === undefined) return false;
  const mitte = teil.xMm + teil.breiteMm / 2;
  return seite === 'links' ? mitte <= raumBreiteMm / 2 : mitte > raumBreiteMm / 2;
}

function schneiden(a: Rechteck, b: Rechteck): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Teile, die sich in der Ansicht mit diesem Teil überschneiden. */
export function ueberlappendeTeile(
  teil: BauplanTeil,
  alle: BauplanTeil[],
  ansicht: BauplanAnsicht = 'oben',
  raumHoeheMm?: number
): BauplanTeil[] {
  const a = projektion(teil, ansicht, raumHoeheMm);
  if (!a) return [];
  return alle.filter((t) => {
    if (t.id === teil.id) return false;
    const b = projektion(t, ansicht, raumHoeheMm);
    return b !== null && schneiden(a, b);
  });
}

/** Mitte, sonst oben, sonst unten im Rechteck, aber nie unter einem der darüberliegenden Rechtecke. */
export function namensPunktRechteck(
  r: Rechteck,
  darueber: Rechteck[],
  schriftMm: number
): { x: number; y: number } | null {
  if (r.h < schriftMm * 1.5) return null;
  const x = r.x + r.w / 2;
  const kandidaten = [r.y + r.h / 2, r.y + schriftMm * 1.1, r.y + r.h - schriftMm * 1.1];
  const verdeckt = (y: number) =>
    darueber.some((b) => x >= b.x && x <= b.x + b.w && y + schriftMm / 2 >= b.y && y - schriftMm / 2 <= b.y + b.h);
  const y = kandidaten.find((k) => !verdeckt(k));
  return y === undefined ? null : { x, y };
}

/** Wo der Name eines Teils von oben gesehen stehen kann. */
export function namensPunkt(
  teil: BauplanTeil,
  darueber: BauplanTeil[],
  schriftMm: number
): { x: number; y: number } | null {
  const r = projektion(teil, 'oben');
  if (!r) return null;
  const andere = darueber.map((t) => projektion(t, 'oben')).filter((x): x is Rechteck => x !== null);
  return namensPunktRechteck(r, andere, schriftMm);
}
