import type {
  Project,
  SchubsEntry,
  SchubsIdea,
  SchubsOutcome,
  SchubsRun,
  SchubsState,
  TaskItem,
  WeekChange,
  WeeklyPlanBlock
} from '../types';
import { isWorkBlock, workEndMin } from './rounds';
import {
  getActiveWeeklyBlock,
  getDayEntries,
  isDayOff,
  Nudge,
  parseTimeToMinutes,
  sameTheme,
  startOfWeek,
  toDateKey
} from './weekSchedule';

/**
 * „Schieb mich“: eine kleine Sache, zehn Minuten, danach die Frage, wie es lief.
 * Wählt aus, was wirklich daliegt, und dazu Kleinkram, der in keiner Liste steht.
 */

export const SCHUBS_MINUTES = 10;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Ein vergessener Timer fragt am nächsten Tag nicht mehr nach */
const FORGET_RUN_AFTER_MS = 12 * HOUR_MS;
const MAX_LOG = 60;
const OLD_TASK_DAYS = 14;
const HOME_SHARE = 0.35;
/** So lange bleibt nach der Arbeit erst einmal Ruhe */
const REST_AFTER_WORK_MIN = 30;
/** Kurz vor einem Termin fängt niemand etwas an */
const KEEP_FREE_BEFORE_MIN = 20;

interface HomeIdea {
  key: string;
  title: string;
  reason: string;
  /** Erledigt heißt: so viele Stunden kommt es nicht wieder */
  restHours: number;
}

export const HOME_IDEAS: HomeIdea[] = [
  { key: 'home:dishes', title: 'Geschirr wegräumen', reason: 'Wer morgen in die Küche kommt, wird dir danken. Also du.', restHours: 20 },
  { key: 'home:laundry', title: 'Eine Maschine Wäsche anwerfen', reason: 'Fünf Minuten du, zwei Stunden die Maschine. Bester Deal des Tages.', restHours: 44 },
  { key: 'home:trash', title: 'Müll rausbringen', reason: 'Er geht nicht von allein. Hat er noch nie gemacht.', restHours: 44 },
  { key: 'home:surface', title: 'Eine einzige Fläche freiräumen', reason: 'Nur die eine. Der Rest darf weiter frech gucken.', restHours: 20 },
  { key: 'home:floor', title: 'Einen Raum durchsaugen', reason: 'Ein Raum zählt. Krümel zahlen schließlich keine Miete.', restHours: 68 },
  { key: 'desk:mails', title: 'Drei Mails beantworten oder löschen', reason: 'Drei, nicht das ganze Postfach. Löschen gilt als Antwort.', restHours: 20 },
  { key: 'desk:receipts', title: 'Belege der Woche fotografieren', reason: 'Jetzt zehn Minuten, oder irgendwann drei Abende am Stück.', restHours: 92 },
  { key: 'desk:post', title: 'Post öffnen und sortieren', reason: 'Ungeöffnet wird der Brief auch nicht netter.', restHours: 92 }
];

export interface SchubsContext {
  schubs: SchubsState;
  blocks: WeeklyPlanBlock[];
  changes: WeekChange[];
  projects: Project[];
  now: Date;
}

const minutesOf = (now: Date) => now.getHours() * 60 + now.getMinutes();
const taskKey = (projectId: string, taskId: string) => `task:${projectId}/${taskId}`;

const firstOpenStep = (task: TaskItem) =>
  [...(task.subTasks || [])].sort((a, b) => a.order - b.order).find((s) => !s.completed);

/** „Erster 2-Minuten-Handgriff: …“ schreibt Gisela in die Beschreibung neuer Aufgaben */
function findFirstGrip(task: TaskItem): string {
  const text = [task.description, task.customMeta?.description].filter((v) => typeof v === 'string').join('\n');
  return text.match(/erster\s+(?:2|zwei)-minuten-handgriff:\s*([^\n]+)/i)?.[1]?.trim() || '';
}

const daysSince = (iso: string | undefined, now: Date) => {
  const at = Date.parse(iso || '');
  return Number.isFinite(at) ? Math.floor((now.getTime() - at) / DAY_MS) : 0;
};

/** Eine Aufgabe als Schubs: der nächste kleine Schritt und ein Grund, der stimmt. */
export function toTaskIdea(
  project: Project,
  task: TaskItem,
  ctx: Pick<SchubsContext, 'schubs' | 'now'>,
  theme?: string
): SchubsIdea & { weight: number } {
  const { now, schubs } = ctx;
  const key = taskKey(project.id, task.id);
  const step = firstOpenStep(task);
  const grip = findFirstGrip(task);
  const overdue = Date.parse(task.reminderAt || '') <= now.getTime();
  const forToday =
    task.plannedDay === toDateKey(now) || task.plannedWeek === toDateKey(startOfWeek(now));
  const age = daysSince(task.capturedAt, now);
  const begun = (schubs.log || []).find((e) => e.key === key)?.outcome === 'started';

  let weight = 1;
  if (overdue) weight += 4;
  if (task.isHurdleTask) weight += 3;
  if (forToday) weight += 2;
  if (begun) weight += 2;
  if (age >= OLD_TASK_DAYS) weight += 2;
  if (theme && sameTheme(theme, task.assemblyGroup)) weight += 2;
  if (task.priority === 'Hoch') weight += 1;

  const reason = begun
    ? 'Angefangen hast du schon. Der schwere Teil ist also durch.'
    : overdue
      ? 'Daran wolltest du erinnert werden. Das bin ich: deine Erinnerung, nur frecher.'
      : task.isHurdleTask
        ? 'Dein Schweinehund liegt genau davor. Zehn Minuten, dann rückt er ein Stück.'
        : forToday
          ? 'Das hast du dir selbst vorgenommen. Ich petze nur.'
          : age >= OLD_TASK_DAYS
            ? `Liegt seit ${age} Tagen hier und winkt. Wink mal zurück.`
            : theme && sameTheme(theme, task.assemblyGroup)
              ? `Heute ist sowieso ${theme} dran. Ein Stück davon reicht.`
              : 'Fertig werden musst du nicht. Nur anfangen.';

  return {
    key,
    title: step?.title || task.title,
    reason,
    ...(grip && !step ? { firstStep: grip } : {}),
    ...(step ? { partOf: task.title, subTaskId: step.id } : {}),
    projectId: project.id,
    taskId: task.id,
    weight
  };
}

/** Zehn Minuten mit genau dieser Aufgabe */
export function ideaForTask(project: Project, task: TaskItem, schubs: SchubsState, now: Date): SchubsIdea {
  const { weight: _weight, ...idea } = toTaskIdea(project, task, { schubs, now });
  return idea;
}

function weighted<T extends { weight: number }>(items: T[], roll: number): T | undefined {
  let left = roll * items.reduce((sum, item) => sum + item.weight, 0);
  return items.find((item) => (left -= item.weight) < 0) || items[items.length - 1];
}

/**
 * Sucht genau eine Sache aus. Im Arbeitsblock nur Arbeit, Kleinkram von zu Hause erst danach.
 * `roll` liefert Zahlen von 0 bis 1 und ist für die Prüfungen austauschbar.
 */
export function pickSchubs(
  ctx: SchubsContext,
  skip: string[] = [],
  roll: () => number = Math.random
): SchubsIdea | null {
  const { projects, now, blocks, changes, schubs } = ctx;
  const active = getActiveWeeklyBlock(blocks, now, changes)?.block;
  const atWork = Boolean(active && isWorkBlock(active, projects));
  const theme =
    active?.theme ||
    getDayEntries(blocks, changes, now).find(({ block }) => block.theme)?.block.theme;
  const today = toDateKey(now);
  const log = schubs.log || [];
  const resting = (key: string, outcome: SchubsOutcome, hours: number) =>
    log.some((e) => e.key === key && e.outcome === outcome && now.getTime() - Date.parse(e.at) < hours * HOUR_MS);

  const tasks = projects
    .filter((p) => !p.archived && (!atWork || (active?.projectId ? p.id === active.projectId : p.domain === 'business')))
    .flatMap((p) =>
      p.tasks
        .filter(
          (t) =>
            !t.completed &&
            // Was erst später dran ist, hat seinen Termin
            !(Date.parse(t.reminderAt || '') > now.getTime()) &&
            !(t.plannedDay && t.plannedDay > today)
        )
        .map((t) => toTaskIdea(p, t, ctx, theme))
    )
    .filter((idea) => !skip.includes(idea.key));

  const workEnd = workEndMin(blocks, changes, projects, now, '');
  const homeAllowed = !atWork && (workEnd === null || minutesOf(now) >= workEnd);
  const home = homeAllowed
    ? HOME_IDEAS.filter(
        (idea) => !skip.includes(idea.key) && !resting(idea.key, 'done', idea.restHours) && !resting(idea.key, 'nope', 20)
      ).map(({ key, title, reason }) => ({ key, title, reason, weight: 1 }))
    : [];

  const fresh = tasks.filter((idea) => !resting(idea.key, 'nope', 20) && !resting(idea.key, 'started', 3));
  const pool = fresh.length > 0 ? fresh : home.length > 0 ? [] : tasks;
  const chosen = weighted(home.length > 0 && (pool.length === 0 || roll() < HOME_SHARE) ? home : pool, roll());
  if (!chosen) return null;
  const { weight: _weight, ...idea } = chosen as SchubsIdea & { weight: number };
  return idea;
}

// ── Laufen und Ergebnis ──────────────────────────────────────────────────────

export function startRun(idea: SchubsIdea, now: Date): SchubsRun {
  return {
    ...idea,
    startedAt: now.toISOString(),
    endsAt: new Date(now.getTime() + SCHUBS_MINUTES * 60_000).toISOString()
  };
}

export function getRun(schubs: SchubsState, now: Date): SchubsRun | null {
  const run = schubs.run;
  return run && now.getTime() - Date.parse(run.endsAt) < FORGET_RUN_AFTER_MS ? run : null;
}

export function logOutcome(schubs: SchubsState, idea: SchubsIdea, outcome: SchubsOutcome, now: Date): SchubsState {
  return {
    log: [{ at: now.toISOString(), key: idea.key, title: idea.title, outcome }, ...(schubs.log || [])].slice(0, MAX_LOG)
  };
}

/** Was nach dem Ergebnis kurz erscheint. Kein Vorwurf, egal was es war. */
export function outcomeText(schubs: SchubsState, outcome: SchubsOutcome, now: Date): string {
  if (outcome === 'started') return 'Angefangen zählt. Ist notiert.';
  if (outcome === 'nope') return 'Auch gut. Der Versuch zählt, morgen ist ein neuer Tag.';
  const monday = startOfWeek(now).getTime();
  const count = (schubs.log || []).filter((e) => e.outcome === 'done' && Date.parse(e.at) >= monday).length;
  return count > 1 ? `Stark. Nummer ${count} diese Woche.` : 'Stark. Siehst du, ging doch.';
}

/** Antwort per Stimme auf „Wie lief’s?“. Nur kurze Sätze, die sonst nichts meinen können. */
export function parseOutcome(text: string): SchubsOutcome | null {
  const said = text.trim().toLowerCase().replace(/[.!?,]+/g, '').replace(/\s+/g, ' ');
  const lead = "(?:(?:ja|jo|so|alles|ich|bin|hab|habe|habs|hab's|hat|ist|es) )*";
  if (new RegExp(`^${lead}(?:geschafft|fertig|erledigt|geklappt)$`).test(said)) return 'done';
  if (new RegExp(`^${lead}(?:angefangen|halb fertig|fast fertig|noch nicht fertig|nicht ganz fertig)$`).test(said)) return 'started';
  if (new RegExp(`^(?:(?:nein|nee|nö) )?${lead}(?:nicht geschafft|nichts geworden|nicht geklappt)$`).test(said)) return 'nope';
  return null;
}

/** „Schieb mich“, „motivier mich“, „gib mir Antrieb“ … */
export const SCHUBS_WISH_REGEX =
  /^(?:(?:hey|bitte|komm|los|kannst du|mal) )*(?:schubs(?:e)?(?: mich)?(?: mal)?(?: an)?|schieb(?:e)? mich(?: mal)?(?: an)?|gib mir (?:einen )?(?:schubs|antrieb|anschub)|motivier(?:e)? mich(?: mal)?|ich brauch(?:e)? (?:einen )?(?:schubs|antrieb|anschub|motivation)|ich (?:hab|habe) (?:gerade )?(?:keinen antrieb|keine motivation)|antriebs?[-\s]?modus)(?: bitte)?[.!?]*$/i;

const OUTCOME_LABELS: Record<SchubsOutcome, string> = {
  done: 'geschafft',
  started: 'angefangen',
  nope: 'nicht geworden'
};

export function describeSchubsLog(schubs: SchubsState, limit = 5): string {
  return (schubs.log || [])
    .slice(0, limit)
    .map((e) => `- ${toDateKey(new Date(e.at))}: ${e.title}, ${OUTCOME_LABELS[e.outcome]}`)
    .join('\n');
}

// ── Von selbst melden ────────────────────────────────────────────────────────

/** Gleicher Tag, gleiche Zahl: so springt die Uhrzeit nicht bei jeder Prüfung. */
function dailyRoll(seed: string): number {
  let hash = 2166136261;
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
}

/** Höchstens einmal am Tag, zu einer wechselnden Uhrzeit im erlaubten Fenster. */
export function getDueSchubsNudges(
  ctx: SchubsContext,
  window: { from: string; until: string }
): Nudge[] {
  const { now, blocks, changes, projects, schubs } = ctx;
  const today = toDateKey(now);
  const minute = minutesOf(now);
  const workEnd = workEndMin(blocks, changes, projects, now, '');
  const from = Math.max(
    parseTimeToMinutes(window.from) ?? 600,
    workEnd === null ? 0 : workEnd + REST_AFTER_WORK_MIN
  );
  const until = parseTimeToMinutes(window.until) ?? 1200;
  // Ohne Grundwoche weiß die App nicht, wann gearbeitet wird
  if (!blocks.some((b) => b.enabled)) return [];
  if (until - from < 30 || minute < from || minute >= until) return [];
  if (isDayOff(changes, today) || getRun(schubs, now)) return [];
  if ((schubs.log || []).some((e) => toDateKey(new Date(e.at)) === today)) return [];
  if (minute < from + dailyRoll(`zeit ${today}`) * (until - from) * 0.75) return [];
  if (getActiveWeeklyBlock(blocks, now, changes)) return [];
  const soon = new Date(now.getTime() + KEEP_FREE_BEFORE_MIN * 60_000);
  if (getActiveWeeklyBlock(blocks, soon, changes)) return [];

  let n = 0;
  const idea = pickSchubs(ctx, [], () => dailyRoll(`idee ${today} ${n++}`));
  if (!idea) return [];
  return [
    {
      key: `schubs:${today}`,
      title: 'Na, zehn Minuten?',
      text: `${idea.title}. ${idea.reason}`,
      target: 'schubs',
      idea
    }
  ];
}

/** Die zehn Minuten sind um. Darum wurde gebeten, also zählt es nicht als Störung. */
export function getFinishedRunNudges(schubs: SchubsState, now: Date): Nudge[] {
  const run = getRun(schubs, now);
  if (!run || Date.parse(run.endsAt) > now.getTime()) return [];
  return [
    {
      key: `schubs-ende:${run.endsAt}`,
      title: 'Zehn Minuten sind um',
      text: `„${run.title}“: Wie lief’s?`,
      target: 'schubs',
      urgent: true
    }
  ];
}

// ── Speichern ────────────────────────────────────────────────────────────────

const readText = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const isDate = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));

export function normalizeSchubs(raw: unknown): SchubsState {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, any>) : {};
  const run = src.run;
  const log: SchubsEntry[] = (Array.isArray(src.log) ? src.log : [])
    .filter((e: any) => e && isDate(e.at) && readText(e.title) && e.outcome in OUTCOME_LABELS)
    .map((e: any) => ({ at: e.at, key: readText(e.key), title: readText(e.title), outcome: e.outcome }))
    .slice(0, MAX_LOG);
  const optional = (name: 'firstStep' | 'partOf' | 'projectId' | 'taskId' | 'subTaskId') =>
    readText(run?.[name]) ? { [name]: readText(run[name]) } : {};
  return {
    ...(run && readText(run.key) && readText(run.title) && isDate(run.startedAt) && isDate(run.endsAt)
      ? {
          run: {
            key: readText(run.key),
            title: readText(run.title),
            reason: readText(run.reason),
            ...optional('firstStep'),
            ...optional('partOf'),
            ...optional('projectId'),
            ...optional('taskId'),
            ...optional('subTaskId'),
            startedAt: run.startedAt,
            endsAt: run.endsAt
          }
        }
      : {}),
    ...(log.length > 0 ? { log } : {})
  };
}
