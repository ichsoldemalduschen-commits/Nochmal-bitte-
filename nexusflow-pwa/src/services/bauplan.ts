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

export interface BauplanDaten {
  version: 1;
  raum: BauplanRaum;
  teile: BauplanTeil[];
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
  return { version: 1, raum: { quelle: 'geschaetzt' }, teile: [], geaendertAm: '' };
}

export function neueTeilId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `teil-${Date.now().toString(36)}-${rand}`;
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
  if (!Array.isArray(innerObj.teile) && !innerObj.raum) return null;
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

function rechteck(t: BauplanTeil) {
  return { x: t.xMm!, y: t.yMm!, w: t.breiteMm!, h: t.laengeMm! };
}

/** Platzierte Teile, die sich von oben gesehen mit diesem Teil überschneiden. */
export function ueberlappendeTeile(teil: BauplanTeil, alle: BauplanTeil[]): BauplanTeil[] {
  if (!istPlatziert(teil)) return [];
  const a = rechteck(teil);
  return alle.filter((t) => {
    if (t.id === teil.id || !istPlatziert(t)) return false;
    const b = rechteck(t);
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  });
}

/**
 * Wo der Name eines Teils stehen kann, ohne unter einem darüberliegenden Teil zu verschwinden:
 * Mitte, sonst oben, sonst unten. `null`, wenn kein Platz frei ist.
 */
export function namensPunkt(
  teil: BauplanTeil,
  darueber: BauplanTeil[],
  schriftMm: number
): { x: number; y: number } | null {
  if (!istPlatziert(teil)) return null;
  const r = rechteck(teil);
  if (r.h < schriftMm * 1.5) return null;
  const x = r.x + r.w / 2;
  const kandidaten = [r.y + r.h / 2, r.y + schriftMm * 1.1, r.y + r.h - schriftMm * 1.1];
  const verdeckt = (y: number) =>
    darueber.some((t) => {
      if (!istPlatziert(t)) return false;
      const b = rechteck(t);
      return x >= b.x && x <= b.x + b.w && y + schriftMm / 2 >= b.y && y - schriftMm / 2 <= b.y + b.h;
    });
  const y = kandidaten.find((k) => !verdeckt(k));
  return y === undefined ? null : { x, y };
}
