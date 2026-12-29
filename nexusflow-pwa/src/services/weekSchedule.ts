import { GoogleCalendarEventItem, Project, SchubsIdea, TaskItem, WeekChange, WeekdayId, WeeklyPlanBlock } from '../types';

/**
 * Was an einem bestimmten Tag wirklich ansteht: die Grundwoche plus alles, was nur
 * dieses eine Mal anders ist. Reine Funktionen ohne Speicher- oder Browserzugriff.
 */

const DAY_MS = 24 * 60 * 60_000;
const JS_DAY_TO_WEEKDAY: WeekdayId[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** Wochentag eines Datums als WeekdayId. */
export function dateToWeekdayId(date: Date): WeekdayId {
  return JS_DAY_TO_WEEKDAY[date.getDay()] || 'mon';
}

/** HH:mm in Minuten seit Mitternacht (0–1439), null bei ungültiger Zeit. */
export function parseTimeToMinutes(hhmm: string): number | null {
  const match = String(hhmm || '').trim().match(/^(\d{1,2}):([0-5]\d)$/);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isInteger(hh) || hh < 0 || hh > 23) return null;
  return hh * 60 + mm;
}

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

/** Datum aus „2026-12-14“, null bei Unsinn wie „2026-02-31“. */
export function parseDateKey(key: unknown): Date | null {
  const match = String(key || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return toDateKey(date) === match[0] ? date : null;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function startOfWeek(date: Date): Date {
  return addDays(date, -((date.getDay() + 6) % 7));
}

/** Nächster Tag mit diesem Wochentag, der heutige zählt mit. */
export function nextDateForWeekday(weekday: WeekdayId, from: Date): Date {
  return addDays(from, (JS_DAY_TO_WEEKDAY.indexOf(weekday) - from.getDay() + 7) % 7);
}

/** Läuft der Block der Grundwoche an diesem Datum? */
export function runsOnDate(
  block: Pick<WeeklyPlanBlock, 'weekday' | 'everyTwoWeeks' | 'rhythmStart'>,
  date: Date
): boolean {
  if (block.weekday !== dateToWeekdayId(date)) return false;
  if (!block.everyTwoWeeks) return true;
  const first = parseDateKey(block.rhythmStart);
  if (!first) return true;
  const weeks = Math.round((startOfWeek(date).getTime() - startOfWeek(first).getTime()) / (7 * DAY_MS));
  return weeks % 2 === 0;
}

/** Erster Termin eines Blocks ab heute, für Kalender-Serien. */
export function firstOccurrence(block: WeeklyPlanBlock, from: Date): Date {
  const next = nextDateForWeekday(block.weekday, from);
  return runsOnDate(block, next) ? next : addDays(next, 7);
}

export interface DayEntry {
  block: WeeklyPlanBlock;
  /** Nur dieses eine Mal so: geändert oder zusätzlich */
  once?: 'changed' | 'extra';
}

const byStart = (a: DayEntry, b: DayEntry) =>
  (parseTimeToMinutes(a.block.startTime) ?? 0) - (parseTimeToMinutes(b.block.startTime) ?? 0) ||
  a.block.title.localeCompare(b.block.title, 'de');

export function isDayOff(changes: WeekChange[], dateKey: string): boolean {
  return changes.some((c) => c.date === dateKey && c.kind === 'day-off');
}

/** Alles, was an diesem Tag ansteht, nach Uhrzeit sortiert. */
export function getDayEntries(
  blocks: WeeklyPlanBlock[],
  changes: WeekChange[],
  date: Date
): DayEntry[] {
  const today = changes.filter((c) => c.date === toDateKey(date));
  const entries: DayEntry[] = [];
  if (!today.some((c) => c.kind === 'day-off')) {
    for (const block of blocks) {
      if (block.enabled === false || !runsOnDate(block, date)) continue;
      const change = today.find((c) => c.blockId === block.id);
      if (change?.kind === 'skip') continue;
      entries.push(
        change?.kind === 'change' && change.block ? { block: change.block, once: 'changed' } : { block }
      );
    }
  }
  for (const change of today) {
    if (change.kind === 'extra' && change.block) entries.push({ block: change.block, once: 'extra' });
  }
  return entries.sort(byStart);
}

let changeCounter = 0;
const newId = (prefix: string) => `${prefix}-${Date.now()}-${(changeCounter += 1)}`;

/** Räumt einen Tag frei. Was nur für diesen Tag eingetragen war, fällt mit weg. */
export function clearDay(changes: WeekChange[], dateKey: string): WeekChange[] {
  return [
    ...changes.filter((c) => c.date !== dateKey),
    { id: newId('wday'), date: dateKey, kind: 'day-off', updatedAt: new Date().toISOString() }
  ];
}

/** Stellt für diesen Tag wieder die Grundwoche her. */
export function restoreDay(changes: WeekChange[], dateKey: string): WeekChange[] {
  return changes.filter((c) => c.date !== dateKey);
}

/** Lässt einen Eintrag nur an diesem Tag ausfallen. */
export function skipEntry(changes: WeekChange[], dateKey: string, entry: DayEntry): WeekChange[] {
  if (entry.once === 'extra') {
    return changes.filter((c) => !(c.date === dateKey && c.block?.id === entry.block.id));
  }
  return [
    ...changes.filter((c) => !(c.date === dateKey && c.blockId === entry.block.id)),
    {
      id: newId('wskip'),
      date: dateKey,
      kind: 'skip',
      blockId: entry.block.id,
      updatedAt: new Date().toISOString()
    }
  ];
}

/** Trägt etwas nur für diesen Tag ein: als Änderung eines Blocks der Grundwoche oder zusätzlich. */
export function setEntryForDay(
  changes: WeekChange[],
  dateKey: string,
  block: WeeklyPlanBlock,
  baseBlocks: WeeklyPlanBlock[]
): WeekChange[] {
  const date = parseDateKey(dateKey);
  if (!date) return changes;
  const nowIso = new Date().toISOString();
  const onDay = { ...block, weekday: dateToWeekdayId(date), enabled: true, updatedAt: nowIso };
  const base = baseBlocks.find((b) => b.id === block.id);
  const replaces =
    Boolean(base) && runsOnDate(base!, date) && base!.enabled !== false && !isDayOff(changes, dateKey);
  if (replaces) {
    return [
      ...changes.filter((c) => !(c.date === dateKey && c.blockId === block.id)),
      { id: newId('wchg'), date: dateKey, kind: 'change', blockId: block.id, block: onDay, updatedAt: nowIso }
    ];
  }
  const extra = base ? { ...onDay, id: newId('wonce') } : onDay;
  return [
    ...changes.filter((c) => !(c.date === dateKey && c.kind === 'extra' && c.block?.id === extra.id)),
    { id: newId('wext'), date: dateKey, kind: 'extra', block: extra, updatedAt: nowIso }
  ];
}

export interface ActiveWeeklyBlockMatch {
  block: WeeklyPlanBlock;
  endsAtIso: string;
  blockKey: string;
}

/** Der gerade laufende Block, auch über Mitternacht (z. B. 20:00–07:00). */
export function getActiveWeeklyBlock(
  blocks: WeeklyPlanBlock[],
  now: Date = new Date(),
  changes: WeekChange[] = []
): ActiveWeeklyBlockMatch | null {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const yesterday = addDays(now, -1);

  const find = (day: Date, isToday: boolean): ActiveWeeklyBlockMatch | null => {
    // Bei Überschneidungen gilt, was zuletzt angefangen hat
    for (const { block } of getDayEntries(blocks, changes, day).reverse()) {
      const start = parseTimeToMinutes(block.startTime);
      const end = parseTimeToMinutes(block.endTime);
      if (start === null || end === null || start === end) continue;
      const overnight = end < start;
      const running = isToday
        ? nowMin >= start && (overnight || nowMin < end)
        : overnight && nowMin < end;
      if (!running) continue;
      const endDay = isToday && overnight ? addDays(now, 1) : now;
      return {
        block,
        endsAtIso: new Date(
          endDay.getFullYear(),
          endDay.getMonth(),
          endDay.getDate(),
          Math.floor(end / 60),
          end % 60
        ).toISOString(),
        blockKey: `${block.id}:${toDateKey(day)}`
      };
    }
    return null;
  };

  return find(now, true) || find(yesterday, false);
}

/** In Meldungen und gegenüber der KI steht bei Privatem nur „Termin“. */
export function publicTitle(block: WeeklyPlanBlock): string {
  return block.isPrivate ? 'Termin' : block.title;
}

// ── Heute ────────────────────────────────────────────────────────────────────

export interface TodayTask {
  project: Project;
  task: TaskItem;
}

const PRIORITY_RANK: Record<string, number> = { Hoch: 0, Mittel: 1, Niedrig: 2 };

export function sameTheme(a?: string, b?: string): boolean {
  return Boolean(a?.trim()) && a!.trim().toLowerCase() === (b || '').trim().toLowerCase();
}

/**
 * Ist eine Erinnerung heute fällig oder liegen geblieben? Eine reine Uhrzeit ohne Datum
 * (alte Beispieldaten) gilt nicht als „jeden Tag heute“.
 */
function isDueByTonight(task: TaskItem, now: Date): boolean {
  const raw = task.reminderAt?.trim();
  if (!raw || !/^\d{4}-\d{2}-\d{2}/.test(raw)) return false;
  return raw.slice(0, 10) <= toDateKey(now);
}

/** Sortierschlüssel nach Uhrzeit: Überfälliges und Frühes zuerst, ohne Zeit ans Ende. */
function reminderSortKey(task: TaskItem): string {
  const raw = task.reminderAt?.trim() || '';
  return /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw : '~';
}

const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Aufgaben für jetzt: erst was heute dran ist (Erinnerung heute, liegen geblieben oder für heute
 * vorgemerkt), nach Uhrzeit. Läuft oder kommt ein Block mit Projekt oder Thema, folgen dessen
 * Aufgaben; was in der Sonntagsrunde ausgesucht wurde, steht dabei vorn. Ohne Block bleibt es
 * bei dem, was heute dran ist. Privates taucht während eines Arbeitsblocks nicht auf.
 */
export function pickTodayTasks(
  projects: Project[],
  focus: WeeklyPlanBlock | null,
  now: Date
): TodayTask[] {
  const active = projects.filter((p) => !p.archived);
  const focusProject = active.find((p) => p.id === focus?.projectId);
  const all = active.flatMap((project) =>
    project.tasks.filter((t) => !t.completed).map((task) => ({ project, task }))
  );
  const today = toDateKey(now);
  const thisWeek = toDateKey(startOfWeek(now));
  const rank = ({ project, task }: TodayTask): number => {
    if (isDueByTonight(task, now) || task.plannedDay === today) return 0;
    // Ohne Block nur, was heute dran ist; ein Block ohne Projekt holt nur sein Thema dazu
    if (focusProject && project.id !== focusProject.id) return 9;
    if (focus?.isPrivate && !focusProject) return 9;
    const picked = task.plannedWeek === thisWeek ? 0 : 1;
    if (focus?.theme && sameTheme(task.assemblyGroup, focus.theme)) return 1 + picked;
    return focusProject ? 3 + picked : 9;
  };
  return all
    .filter((item) => rank(item) < 9)
    .map((item, index) => ({ item, index, rank: rank(item) }))
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        (a.rank === 0
          ? compareText(reminderSortKey(a.item.task), reminderSortKey(b.item.task))
          : 0) ||
        (PRIORITY_RANK[a.item.task.priority] ?? 1) - (PRIORITY_RANK[b.item.task.priority] ?? 1) ||
        a.index - b.index
    )
    .map(({ item }) => item);
}

export interface TimelineItem {
  id: string;
  /** Minuten seit Mitternacht, ganztägig = -1 */
  startMin: number;
  endMin: number;
  time: string;
  title: string;
  hint?: string;
}

/** Alle Punkte eines Tages mit Uhrzeit: Blöcke, Termine aus dem Google Kalender. */
export function buildDayTimeline(
  entries: DayEntry[],
  googleEvents: GoogleCalendarEventItem[],
  date: Date
): TimelineItem[] {
  const key = toDateKey(date);
  const items: TimelineItem[] = entries.map(({ block }) => {
    const startMin = parseTimeToMinutes(block.startTime) ?? 0;
    const endMin = parseTimeToMinutes(block.endTime) ?? 0;
    return {
      id: block.id,
      startMin,
      endMin: endMin > startMin ? endMin : 1440,
      time: `${block.startTime}–${block.endTime}`,
      title: block.theme ? `${block.title} · ${block.theme}` : block.title,
      ...(block.takeAlong ? { hint: `Mitnehmen: ${block.takeAlong}` } : {})
    };
  });
  for (const event of googleEvents) {
    // Eigene Wochenblöcke stehen schon da
    if (event.banditBlockId) continue;
    if (event.allDay) {
      const lastDay = event.endIso.slice(0, 10);
      const start = event.startIso.slice(0, 10);
      if (key === start || (key > start && key < lastDay)) {
        items.push({ id: event.id, startMin: -1, endMin: 1440, time: 'Ganztägig', title: event.summary });
      }
      continue;
    }
    const start = new Date(event.startIso);
    if (Number.isNaN(start.getTime()) || toDateKey(start) !== key) continue;
    const end = new Date(event.endIso);
    const clock = (d: Date) =>
      `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    items.push({
      id: event.id,
      startMin: start.getHours() * 60 + start.getMinutes(),
      endMin: toDateKey(end) === key ? end.getHours() * 60 + end.getMinutes() : 1440,
      time: Number.isNaN(end.getTime()) ? clock(start) : `${clock(start)}–${clock(end)}`,
      title: event.summary,
      ...(event.location ? { hint: event.location } : {})
    });
  }
  return items.sort((a, b) => a.startMin - b.startMin);
}


// ── Heute-Karten ─────────────────────────────────────────────────────────────

export type TodayCardState = 'past' | 'now' | 'next' | 'later' | 'loose';

/** Eine Karte auf der Startseite: ein Block des Tages oder alles ohne feste Zeit. */
export interface TodayCard {
  key: string;
  block: WeeklyPlanBlock | null;
  state: TodayCardState;
  tasks: TodayTask[];
}

export interface TodayCards {
  cards: TodayCard[];
  /** Die Karte, die beim Öffnen vorne liegt */
  currentIndex: number;
  dayOff: boolean;
  entries: DayEntry[];
}

/** Gehört die Aufgabe zu diesem Block (Projekt oder Thema)? */
function belongsToBlock({ project, task }: TodayTask, block: WeeklyPlanBlock): boolean {
  if (block.projectId) return project.id === block.projectId;
  return Boolean(block.theme) && sameTheme(task.assemblyGroup, block.theme);
}

/**
 * Der Tag als Kartenstapel: je Block eine Karte mit seinen Aufgaben, dazu eine Karte
 * für Fälliges ohne Block. Jede Aufgabe steht nur auf einer Karte.
 */
export function buildTodayCards(
  projects: Project[],
  blocks: WeeklyPlanBlock[],
  changes: WeekChange[],
  now: Date
): TodayCards {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const dayOff = isDayOff(changes, toDateKey(now));
  const entries = getDayEntries(blocks, changes, now);
  const activeId = getActiveWeeklyBlock(blocks, now, changes)?.block.id;
  const nextId = activeId
    ? undefined
    : entries.find(({ block }) => (parseTimeToMinutes(block.startTime) ?? 0) > nowMin)?.block.id;

  const shown = new Set<string>();
  const cards: TodayCard[] = entries.map(({ block }) => {
    const start = parseTimeToMinutes(block.startTime) ?? 0;
    const state: TodayCardState =
      block.id === activeId ? 'now' : block.id === nextId ? 'next' : start > nowMin ? 'later' : 'past';
    const tasks = pickTodayTasks(projects, block, now).filter(
      (item) => belongsToBlock(item, block) && !shown.has(item.task.id)
    );
    tasks.forEach(({ task }) => shown.add(task.id));
    return { key: `${block.id}-${block.startTime}`, block, state, tasks };
  });

  const loose = pickTodayTasks(projects, null, now).filter(
    ({ task }) => !shown.has(task.id) && (!dayOff || Boolean(task.reminderAt?.trim()))
  );
  const hasCurrent = cards.some((c) => c.state === 'now' || c.state === 'next');
  if (cards.length === 0 || loose.length > 0 || !hasCurrent) {
    cards.push({ key: 'loose', block: null, state: 'loose', tasks: loose });
  }
  // Läuft gerade nichts, liegt Fälliges vor dem nächsten Block
  const running = cards.findIndex((c) => c.state === 'now');
  const looseIndex = cards.findIndex((c) => c.state === 'loose' && c.tasks.length > 0);
  const upcoming = cards.findIndex((c) => c.state === 'next');
  const current = [running, looseIndex, upcoming].find((i) => i >= 0);
  return {
    cards,
    currentIndex: current ?? cards.length - 1,
    dayOff,
    entries
  };
}

// ── Anstupser ────────────────────────────────────────────────────────────────

/** So oft meldet sich die App am Tag höchstens von sich aus. Selbst gestellte Erinnerungen zählen nicht. */
export const MAX_NUDGES_PER_DAY = 5;

export interface NudgeLog {
  date: string;
  fired: string[];
}

export interface Nudge {
  key: string;
  title: string;
  text: string;
  /** Ansicht, die der Knopf im Hinweis öffnet */
  target?: 'week-round' | 'day-close' | 'schubs';
  /** Der Vorschlag hinter einem Schubs */
  idea?: SchubsIdea;
  /** Kommt auch, wenn das Tageslimit erreicht ist (z. B. vor dem Bus) */
  urgent?: boolean;
}

export function mayNudge(log: NudgeLog, nudge: Nudge, today: string): boolean {
  if (log.date !== today) return true;
  if (log.fired.includes(nudge.key)) return false;
  return Boolean(nudge.urgent) || log.fired.length < MAX_NUDGES_PER_DAY;
}

export function logNudge(log: NudgeLog, key: string, today: string): NudgeLog {
  return log.date === today ? { date: today, fired: [...log.fired, key] } : { date: today, fired: [key] };
}

/** Anstupser mit Vorlauf: fällig ab „Beginn minus Vorlauf“ bis zum Beginn. */
export function getDueLeadNudges(
  blocks: WeeklyPlanBlock[],
  changes: WeekChange[],
  now: Date
): Nudge[] {
  return [now, addDays(now, 1)].flatMap((day) =>
    getDayEntries(blocks, changes, day).flatMap(({ block }) => {
      const start = parseTimeToMinutes(block.startTime);
      if (!block.leadMinutes || start === null) return [];
      const startsAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, start).getTime();
      const left = (startsAt - now.getTime()) / 60_000;
      if (left <= 0 || left > block.leadMinutes) return [];
      return [
        {
          key: `lead:${block.id}:${toDateKey(day)}`,
          title: `In ${Math.ceil(left)} Min.: ${publicTitle(block)}`,
          text: !block.takeAlong
            ? 'Zeit, dich fertig zu machen.'
            : block.isPrivate
              ? 'Was du mitnehmen wolltest, steht unter Heute.'
              : `Mitnehmen: ${block.takeAlong}`,
          urgent: true
        }
      ];
    })
  );
}

// ── Gisela: Woche beschreiben und einzelne Tage ändern ────────────────────────

const WEEKDAY_NAMES = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

/** „Montag, 14.12.“ */
export function formatDayLabel(date: Date): string {
  return `${WEEKDAY_NAMES[date.getDay()]}, ${date.getDate()}.${date.getMonth() + 1}.`;
}

/** „heute“, „morgen“ oder „Montag, 14.12.“ */
export function describeDay(date: Date, now: Date): string {
  const key = toDateKey(date);
  if (key === toDateKey(now)) return 'heute';
  return key === toDateKey(addDays(now, 1)) ? 'morgen' : formatDayLabel(date);
}

/** Die nächsten sieben Tage, so wie sie wirklich laufen. Mit `forAi` ohne private Titel und mit IDs. */
export function describeNextDays(
  blocks: WeeklyPlanBlock[],
  changes: WeekChange[],
  projects: Project[],
  now: Date,
  forAi = false
): string {
  if (blocks.length === 0 && changes.length === 0) return '';
  return Array.from({ length: 7 }, (_, i) => addDays(now, i))
    .map((date) => {
      const entries = getDayEntries(blocks, changes, date).map(({ block }) => {
        const project = projects.find((p) => p.id === block.projectId)?.name;
        const extras = [
          project,
          block.theme ? `Thema ${block.theme}` : '',
          block.takeAlong && !(forAi && block.isPrivate) ? `mitnehmen: ${block.takeAlong}` : ''
        ].filter(Boolean);
        return (
          `${forAi ? `[id: ${block.id}] ` : ''}${block.startTime}–${block.endTime} ` +
          `${forAi ? publicTitle(block) : block.title}${extras.length ? ` (${extras.join(', ')})` : ''}`
        );
      });
      const day = forAi ? `${WEEKDAY_NAMES[date.getDay()]} ${toDateKey(date)}` : formatDayLabel(date);
      const empty = isDayOff(changes, toDateKey(date)) ? 'freigeräumt' : 'nichts Festes';
      return `- ${day}: ${entries.join(' | ') || empty}`;
    })
    .join('\n');
}

/** Die Grundwoche mit IDs, damit die KI einzelne Blöcke ändern kann. */
export function describeBaseWeek(blocks: WeeklyPlanBlock[], projects: Project[]): string {
  const order = (b: WeeklyPlanBlock) => (JS_DAY_TO_WEEKDAY.indexOf(b.weekday) + 6) % 7;
  return [...blocks]
    .sort((a, b) => order(a) - order(b) || a.startTime.localeCompare(b.startTime))
    .map((b) => {
      const notes = [
        projects.find((p) => p.id === b.projectId)?.name,
        b.theme && `Thema ${b.theme}`,
        b.everyTwoWeeks && `alle 2 Wochen ab ${b.rhythmStart}`,
        b.leadMinutes && `meldet sich ${b.leadMinutes} Min. vorher`,
        b.targetMode && `Modus ${b.targetMode}`,
        b.autoQuiet && 'Erinnerungen stumm',
        b.isPrivate && 'privat',
        b.enabled === false && 'pausiert'
      ].filter(Boolean);
      const day = WEEKDAY_NAMES[JS_DAY_TO_WEEKDAY.indexOf(b.weekday)];
      return `- [id: ${b.id}] ${day} ${b.startTime}-${b.endTime} – ${publicTitle(b)}${notes.length ? ` (${notes.join(', ')})` : ''}`;
    })
    .join('\n');
}

export interface DayChangeRequest {
  dateIso?: string;
  kind?: string;
  blockId?: string;
  /** Titel oder Teil davon, falls die ID fehlt */
  query?: string;
  startTime?: string;
  endTime?: string;
  title?: string;
  projectId?: string;
  theme?: string;
  leadMinutes?: number;
  takeAlong?: string;
  isPrivate?: boolean;
}

/** Uhrzeit aus „17:30“, „17.30“, „17 Uhr 30“, „19:10 Uhr“ oder „17“ als HH:mm; sonst unverändert */
export function cleanClockTime(raw?: string): string | undefined {
  if (raw === undefined) return undefined;
  const m = String(raw)
    .trim()
    .toLowerCase()
    .match(/^(\d{1,2})(?:\s*(?::|\.|h|uhr)\s*([0-5]\d)?)?\s*(?:uhr)?$/);
  if (!m || Number(m[1]) > 23) return raw;
  return `${m[1].padStart(2, '0')}:${m[2] ?? '00'}`;
}

/** Bis hierhin ist es ein Termin (rückt als Ganzes), darüber ein Arbeitsblock (fängt nur später an) */
const APPOINTMENT_MAX_MIN = 120;

/**
 * Neues Ende, wenn nur der Beginn genannt wird. Ein Termin bleibt so lang wie vorher; bei „erst ab 11“
 * bleibt das Ende eines langen Blocks stehen.
 */
export function shiftEnd(oldStart: string, oldEnd: string, newStart: string): string {
  const from = parseTimeToMinutes(oldStart);
  const to = parseTimeToMinutes(oldEnd);
  const start = parseTimeToMinutes(newStart);
  if (from === null || to === null || start === null) return oldEnd;
  const length = (to - from + 1440) % 1440;
  if (length > APPOINTMENT_MAX_MIN && (start - from + 1440) % 1440 < length) return oldEnd;
  if (length > APPOINTMENT_MAX_MIN && start < from) return oldEnd;
  const end = (start + length) % 1440;
  return `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
}

const TITLE_FILLER = /^(?:termin|beim?|zum|zur|de[rnm]|die|das|meine?n?|dr\.?)$/;
const titleWords = (title: string): string[] =>
  title.trim().toLowerCase().split(/[\s-]+/).filter((word) => word && !TITLE_FILLER.test(word));

/**
 * Meint der gesprochene Titel diesen Eintrag? „Physio“ und „Termin Physio“ passen zu „Physiotherapie“,
 * „Werkstatt aufräumen“ aber nicht zu „Werkstatt“: das ist etwas Neues.
 */
function titleFits(block: WeeklyPlanBlock, wanted: string): boolean {
  if (block.isPrivate && wanted === 'termin') return true;
  const mine = titleWords(block.title);
  const other = titleWords(wanted);
  return (
    mine.length > 0 &&
    mine.length === other.length &&
    mine.every((word, i) => {
      const [short, long] = word.length < other[i].length ? [word, other[i]] : [other[i], word];
      return short === long || (short.length >= 4 && long.startsWith(short));
    })
  );
}

/** Der einzige passende Eintrag; bei mehreren lieber keiner als der falsche */
function onlyFit(entries: DayEntry[], wanted: string): DayEntry | undefined {
  if (!wanted) return undefined;
  const exact = entries.filter((e) => e.block.title.trim().toLowerCase() === wanted);
  const fits = exact.length > 0 ? exact : entries.filter((e) => titleFits(e.block, wanted));
  return fits.length === 1 ? fits[0] : undefined;
}

/** Ändert einen einzelnen Tag. Die Grundwoche bleibt dabei immer unangetastet. */
export function applyDayChange(
  blocks: WeeklyPlanBlock[],
  changes: WeekChange[],
  rawRequest: DayChangeRequest,
  now: Date
): { changes: WeekChange[]; message: string; dateKey: string } | null {
  const request: DayChangeRequest = {
    ...rawRequest,
    startTime: cleanClockTime(rawRequest.startTime),
    endTime: cleanClockTime(rawRequest.endTime)
  };
  // Fehlt der Tag, zählt der nächste, an dem genau dieser Eintrag steht
  const date =
    parseDateKey(request.dateIso) ||
    (request.blockId
      ? Array.from({ length: 14 }, (_, i) => addDays(now, i)).find((day) =>
          getDayEntries(blocks, changes, day).some((e) => e.block.id === request.blockId)
        )
      : undefined);
  if (!date) return null;
  const key = toDateKey(date);
  const day = describeDay(date, now);
  const Day = day.charAt(0).toUpperCase() + day.slice(1);
  if (request.kind === 'free') return { changes: clearDay(changes, key), message: `${Day} ist frei.`, dateKey: key };
  if (request.kind === 'restore') {
    return { changes: restoreDay(changes, key), message: `${Day} läuft wieder wie in der Grundwoche.`, dateKey: key };
  }

  const entries = getDayEntries(blocks, changes, date);
  const wanted = (request.query || request.title || '').trim().toLowerCase();
  const sameTitle = (request.title || '').trim().toLowerCase();
  const entry =
    entries.find((e) => e.block.id === request.blockId) ||
    // Korrektur ohne ID: derselbe Titel am selben Tag wird geändert statt doppelt angelegt
    (request.kind === 'set' ? onlyFit(entries, sameTitle) || onlyFit(entries, (request.query || '').trim().toLowerCase()) : undefined) ||
    (request.kind === 'skip' && wanted
      ? entries.find((e) => {
          const title = e.block.title.toLowerCase();
          return title.includes(wanted) || wanted.includes(title);
        })
      : undefined);

  if (request.kind === 'skip') {
    return entry
      ? { changes: skipEntry(changes, key, entry), message: `${Day} ohne „${entry.block.title}“.`, dateKey: key }
      : null;
  }
  if (request.kind !== 'set') return null;

  const start = parseTimeToMinutes(request.startTime || '') === null ? entry?.block.startTime : request.startTime;
  // Nur anders geschrieben („physio“): der vorhandene Titel bleibt
  const title =
    entry && sameTitle && titleFits(entry.block, sameTitle)
      ? entry.block.title
      : request.title?.trim() || entry?.block.title;
  if (!start || !title) return null;
  const startMin = parseTimeToMinutes(start) ?? 0;
  const inOneHour = `${String(Math.floor(((startMin + 60) % 1440) / 60)).padStart(2, '0')}:${String(startMin % 60).padStart(2, '0')}`;
  const end =
    parseTimeToMinutes(request.endTime || '') !== null
      ? request.endTime!
      : entry
        ? shiftEnd(entry.block.startTime, entry.block.endTime, start)
        : inOneHour;
  const block: WeeklyPlanBlock = {
    ...(entry?.block ?? { id: newId('wonce'), weekday: dateToWeekdayId(date), enabled: true, updatedAt: '' }),
    startTime: start.padStart(5, '0'),
    endTime: end.padStart(5, '0'),
    title,
    ...(request.projectId ? { projectId: request.projectId } : {}),
    ...(request.theme ? { theme: request.theme.trim() } : {}),
    ...(request.leadMinutes ? { leadMinutes: request.leadMinutes } : {}),
    ...(request.takeAlong ? { takeAlong: request.takeAlong.trim() } : {}),
    ...(request.isPrivate ? { isPrivate: true } : {})
  };
  return {
    changes: setEntryForDay(changes, key, block, blocks),
    message: `${Day} ${block.startTime}–${block.endTime}: ${title}.`,
    dateKey: key
  };
}

const DAY_WORD =
  '(heute|morgen|übermorgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)';
// „Montag mach ich nicht so viel“ und Fragen sind nicht gemeint
const SENTENCE_END = '(?:\\s+bitte)?(?:,.*|[\\s.!]*)$';
const FREE_BEFORE = new RegExp(
  `^(?:(?:ach|also|ne|nee|nein|den|am|diesen|kommenden|nächsten)[\\s,]+)*${DAY_WORD}\\s+` +
    '(?:mach(?:e)?\\s+ich\\s+(?:nicht|nichts|frei)|(?:fällt|fallen)\\s+(?:aus|weg)|' +
    '(?:nehm(?:e)?|hab(?:e)?)\\s+ich\\s+(?:mir\\s+)?frei|(?:ist|bleibt)\\s+frei|' +
    'kann\\s+ich\\s+nicht|(?:bitte\\s+)?frei\\s*(?:räumen|machen|halten))' +
    SENTENCE_END,
  'i'
);
const FREE_AFTER = new RegExp(
  `^(?:bitte\\s+)?(?:räum(?:e)?|mach(?:e)?|halt(?:e)?|ich\\s+(?:nehm(?:e)?|mach(?:e)?))\\s+(?:(?:mir|den|am|diesen|kommenden|nächsten)\\s+)*${DAY_WORD}\\s+frei${SENTENCE_END}`,
  'i'
);

/** „Montag mach ich nicht“, „Räum mir morgen frei“: versteht die App auch ohne Netz. */
export function parseFreeDay(text: string, now: Date): string | null {
  const clean = text.trim();
  if (clean.split(/\s+/).length > 9) return null;
  const word = (clean.match(FREE_BEFORE) || clean.match(FREE_AFTER))?.[1]?.toLowerCase();
  if (!word) return null;
  const fixed = ['heute', 'morgen', 'übermorgen'].indexOf(word);
  if (fixed >= 0) return toDateKey(addDays(now, fixed));
  const weekday = WEEKDAY_NAMES.findIndex((name) => name.toLowerCase() === (word === 'sonnabend' ? 'samstag' : word));
  return toDateKey(nextDateForWeekday(JS_DAY_TO_WEEKDAY[weekday], now));
}
