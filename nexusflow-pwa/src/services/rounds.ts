import { Project, RoundsState, TaskItem, WeekChange, WeeklyPlanBlock } from '../types';
import {
  addDays,
  getActiveWeeklyBlock,
  getDayEntries,
  isDayOff,
  Nudge,
  parseTimeToMinutes,
  sameTheme,
  startOfWeek,
  toDateKey,
  TodayTask
} from './weekSchedule';

/**
 * Sonntagsrunde und Tagesabschluss: wann sie dran sind und was darin vorkommt.
 * Beides ist ein Angebot. Was liegen bleibt, bleibt liegen, ohne Kommentar.
 */

/** Danach fragt heute niemand mehr nach einer Runde */
const LATEST_ROUND_MIN = 22 * 60;
/** Vormittags reicht ein Hinweis, dass abends die Runde ist */
const MORNING_FROM_MIN = 9 * 60;
const MORNING_UNTIL_MIN = 12 * 60;
/** Ab so vielen Aufgaben ohne Thema lohnt das Sortieren */
export const MIN_TASKS_TO_SORT = 3;
const MAX_OPEN_TODAY = 5;

const minutesOf = (now: Date) => now.getHours() * 60 + now.getMinutes();

/** Montag der Woche, um die es geht: am Wochenende schon die nächste. */
export function planningWeekStart(now: Date): Date {
  const monday = startOfWeek(now);
  return now.getDay() === 0 || now.getDay() === 6 ? addDays(monday, 7) : monday;
}

export function isWeekRoundDue(rounds: RoundsState, now: Date, roundTime: string): boolean {
  return (
    now.getDay() === 0 &&
    minutesOf(now) >= (parseTimeToMinutes(roundTime) ?? 18 * 60) &&
    rounds.weekDone !== toDateKey(planningWeekStart(now))
  );
}

export const isWorkBlock = (block: WeeklyPlanBlock, projects: Project[]) =>
  !block.isPrivate &&
  (block.targetMode === 'workshop' ||
    projects.some((p) => p.id === block.projectId && p.domain === 'business'));

/** Ende der Arbeit heute in Minuten, sonst die eingestellte Feierabend-Zeit, sonst nichts. */
export function workEndMin(
  blocks: WeeklyPlanBlock[],
  changes: WeekChange[],
  projects: Project[],
  now: Date,
  fallbackTime: string
): number | null {
  const ends = getDayEntries(blocks, changes, now)
    .filter(({ block }) => isWorkBlock(block, projects))
    .map(({ block }) => {
      const start = parseTimeToMinutes(block.startTime) ?? 0;
      const end = parseTimeToMinutes(block.endTime) ?? 0;
      return end > start ? end : 1440;
    });
  if (ends.length > 0) return Math.max(...ends);
  // Ohne Arbeit heute: freie Tage und Sonntage brauchen keinen Abschluss
  return now.getDay() === 0 || isDayOff(changes, toDateKey(now)) ? null : parseTimeToMinutes(fallbackTime);
}

export interface RoundContext {
  rounds: RoundsState;
  blocks: WeeklyPlanBlock[];
  changes: WeekChange[];
  projects: Project[];
  roundTime: string;
  feierabendTime: string;
}

export function isDayCloseDue(ctx: RoundContext, now: Date): boolean {
  const end = workEndMin(ctx.blocks, ctx.changes, ctx.projects, now, ctx.feierabendTime);
  return end !== null && minutesOf(now) >= end && ctx.rounds.dayClosed !== toDateKey(now);
}

export function getDueRoundNudges(ctx: RoundContext, now: Date): Nudge[] {
  const today = toDateKey(now);
  const minute = minutesOf(now);
  // Mitten in einem Termin will niemand etwas besprechen
  if (minute >= LATEST_ROUND_MIN || getActiveWeeklyBlock(ctx.blocks, now, ctx.changes)) return [];
  if (isWeekRoundDue(ctx.rounds, now, ctx.roundTime)) {
    return [
      {
        key: `week-round:${today}`,
        title: 'Zeit für die Sonntagsrunde',
        text: 'Zehn Minuten, dann steht die Woche.',
        target: 'week-round'
      }
    ];
  }
  if (
    now.getDay() === 0 &&
    minute >= MORNING_FROM_MIN &&
    minute < MORNING_UNTIL_MIN &&
    ctx.rounds.weekDone !== toDateKey(planningWeekStart(now))
  ) {
    return [
      {
        key: `week-round-morning:${today}`,
        title: 'Heute ist Sonntagsrunde',
        text: `Ab ${ctx.roundTime} Uhr schauen wir zusammen auf die Woche. Jetzt erst mal in Ruhe Sonntag.`
      }
    ];
  }
  if (isDayCloseDue(ctx, now)) {
    return [
      {
        key: `day-close:${today}`,
        title: 'Feierabend?',
        text: 'Zwei Minuten Abschluss, dann ist der Kopf frei.',
        target: 'day-close'
      }
    ];
  }
  return [];
}

// ── Inhalt der Runden ────────────────────────────────────────────────────────

export interface WeekPickGroup {
  id: string;
  title: string;
  /** Tage, an denen das Thema dran ist */
  days: string;
  tasks: TodayTask[];
}

const DAY_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

/**
 * Offene Aufgaben für die kommende Woche: erst passend zu den Blöcken der Woche, dann je
 * Projekt der Rest. Jede Aufgabe steht genau einmal da.
 */
export function buildWeekPicks(
  projects: Project[],
  blocks: WeeklyPlanBlock[],
  changes: WeekChange[],
  monday: Date
): { planned: WeekPickGroup[]; rest: WeekPickGroup[] } {
  const open = projects.filter((p) => !p.archived);
  const used = new Set<string>();
  const planned: WeekPickGroup[] = [];
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const take = (project: Project, fits: (task: TaskItem) => boolean) =>
    project.tasks
      .filter((t) => !t.completed && !used.has(t.id) && fits(t))
      .map((task) => {
        used.add(task.id);
        return { project, task };
      });

  const slots = days.flatMap((date) =>
    getDayEntries(blocks, changes, date).map(({ block }) => ({ date, block }))
  );
  // Blöcke mit Thema zuerst, sonst schnappt ihnen der allgemeine Block alles weg
  slots.sort((a, b) => Number(!a.block.theme) - Number(!b.block.theme));
  for (const { date, block } of slots) {
    const project = open.find((p) => p.id === block.projectId);
    if (!project) continue;
    const id = `${project.id}:${(block.theme || '').trim().toLowerCase()}`;
    const existing = planned.find((g) => g.id === id);
    const day = DAY_SHORT[date.getDay()];
    if (existing) {
      if (!existing.days.split(', ').includes(day)) existing.days += `, ${day}`;
      continue;
    }
    const tasks = take(project, (t) => !block.theme || sameTheme(t.assemblyGroup, block.theme));
    if (tasks.length > 0) {
      planned.push({
        id,
        title: block.theme ? `${project.name} · ${block.theme}` : project.name,
        days: day,
        tasks
      });
    }
  }
  const rest = open
    .map((project) => ({ id: `rest:${project.id}`, title: project.name, days: '', tasks: take(project, () => true) }))
    .filter((g) => g.tasks.length > 0);
  return { planned, rest };
}

export function countTasksWithoutTheme(projects: Project[]): number {
  return projects
    .filter((p) => !p.archived)
    .reduce((n, p) => n + p.tasks.filter((t) => !t.completed && !t.assemblyGroup?.trim()).length, 0);
}

/** Alle Themen eines Projekts: aus seinen Aufgaben und aus der Grundwoche. */
export function listThemes(project: Project, blocks: WeeklyPlanBlock[]): string[] {
  const themes: string[] = [];
  const add = (theme?: string) => {
    const clean = theme?.trim();
    if (clean && !themes.some((t) => sameTheme(t, clean))) themes.push(clean);
  };
  blocks.filter((b) => b.projectId === project.id).forEach((b) => add(b.theme));
  project.tasks.forEach((t) => add(t.assemblyGroup));
  return themes.sort((a, b) => a.localeCompare(b, 'de'));
}

/** Heute geschafft, nach dem Zeitpunkt des Abhakens. */
export function listDoneToday(projects: Project[], now: Date): TodayTask[] {
  const today = toDateKey(now);
  return projects.flatMap((project) =>
    project.tasks
      .filter((t) => {
        const done = new Date(t.completedAt || '');
        return t.completed && !Number.isNaN(done.getTime()) && toDateKey(done) === today;
      })
      .map((task) => ({ project, task }))
  );
}

export type TaskPlan = 'today' | 'tomorrow' | 'this-week' | 'next-week' | 'none';

/** „Nimm das mit in die Woche“, „mach ich morgen“ */
export function resolveTaskPlan(plan: TaskPlan, now: Date): Pick<TaskItem, 'plannedWeek' | 'plannedDay'> {
  const monday = startOfWeek(now);
  if (plan === 'none') return { plannedWeek: undefined, plannedDay: undefined };
  if (plan === 'today') return { plannedDay: toDateKey(now) };
  if (plan === 'tomorrow') return { plannedDay: toDateKey(addDays(now, 1)) };
  return { plannedWeek: toDateKey(plan === 'next-week' ? addDays(monday, 7) : monday) };
}

export function normalizeRounds(raw: unknown): RoundsState {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const key = (value: unknown) =>
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
  return {
    ...(key(src.weekDone) ? { weekDone: key(src.weekDone) } : {}),
    ...(key(src.dayClosed) ? { dayClosed: key(src.dayClosed) } : {}),
    ...(key(src.feierabendSince) ? { feierabendSince: key(src.feierabendSince) } : {})
  };
}

/** Was heute gedacht war und noch offen ist. Höchstens eine Handvoll. */
export function listOpenToday(
  projects: Project[],
  blocks: WeeklyPlanBlock[],
  changes: WeekChange[],
  now: Date
): TodayTask[] {
  const today = toDateKey(now);
  const week = toDateKey(startOfWeek(now));
  const entries = getDayEntries(blocks, changes, now);
  return projects
    .filter((p) => !p.archived)
    .flatMap((project) => project.tasks.filter((t) => !t.completed).map((task) => ({ project, task })))
    .filter(
      ({ project, task }) =>
        task.plannedDay === today ||
        task.reminderAt?.slice(0, 10) === today ||
        (task.plannedWeek === week &&
          entries.some(
            ({ block }) =>
              block.projectId === project.id &&
              (!block.theme || sameTheme(block.theme, task.assemblyGroup))
          ))
    )
    .slice(0, MAX_OPEN_TODAY);
}
