import { ReminderRecurrence } from '../types';
import { parseReminderDate, toLocalDateTimeInputValue } from './reminderTime';

export const DEFAULT_REMINDER_HOUR = 9;

const NUMBER_WORDS: Record<string, number> = {
  ein: 1,
  eins: 1,
  einem: 1,
  einer: 1,
  zwei: 2,
  drei: 3,
  vier: 4,
  fünf: 5,
  sechs: 6,
  sieben: 7,
  acht: 8,
  neun: 9,
  zehn: 10,
  elf: 11,
  zwölf: 12,
  fünfzehn: 15,
  zwanzig: 20,
  dreißig: 30
};
const NUMBER = `\\d{1,3}|${Object.keys(NUMBER_WORDS).join('|')}`;
const WEEKDAYS = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];
const WEEKDAY = `${WEEKDAYS.join('|')}|sonnabend`;
// \b kennt keine Umlaute, deshalb eigene Wortgrenzen
const START = '(?<![a-zäöüß0-9])';
const END = '(?![a-zäöüß0-9])';

const rx = (source: string) => new RegExp(`${START}(?:${source})${END}`, 'i');

const REMINDER_COMMAND = /^(?:bitte\s+)?(?:kannst\s+du\s+mich\s+(?:bitte\s+)?|erinner(?:e|n)?\s+mich\s+(?:bitte\s+)?)/i;
const RELATIVE = rx(`in\\s+(${NUMBER}|einer\\s+halben)\\s*(minuten?|min|stunden?|std|tagen?|wochen?)`);
const DAILY = rx('täglich|jeden\\s+tag');
const DAILY_PART = rx('jeden\\s+(morgen|mittag|abend)');
const WEEKLY = rx(`(?:jeden|immer)\\s+(${WEEKDAY})|(${WEEKDAY})s`);
const WEEKLY_PLAIN = rx('jede\\s+woche|wöchentlich');
const DAY_AFTER_TOMORROW = rx('übermorgen');
const TOMORROW = rx('morgen');
const TODAY = rx('heute');
const ON_WEEKDAY = rx(`(?:(?:am|nächsten|kommenden|diesen)\\s+){0,2}(${WEEKDAY})`);
const CLOCK = rx(`(?:um|gegen|ab)?\\s*(\\d{1,2})(?:[:.](\\d{2}))?\\s*uhr(?:\\s+(\\d{1,2}))?`);
const CLOCK_SHORT = rx('(?:um|gegen)\\s+(\\d{1,2})(?:[:.](\\d{2}))?');
const CLOCK_PLAIN = rx('(\\d{1,2}):(\\d{2})');
const HALF_PAST = rx(`(?:um\\s+)?halb\\s+(${NUMBER})`);
const CLOCK_WORD = rx(`um\\s+(${Object.keys(NUMBER_WORDS).join('|')})(?:\\s+uhr)?`);
const DAY_PART = rx('(?:am\\s+)?(früh|morgens|vormittags?|mittags?|nachmittags?|abends?)');

const DAY_PART_HOURS: Array<[RegExp, number]> = [
  [/^nachmittag/i, 15],
  [/^vormittag/i, 10],
  [/^mittag/i, 12],
  [/^abend/i, 19],
  [/^(?:früh|morgen)/i, 8]
];

const toNumber = (raw: string) => NUMBER_WORDS[raw.toLowerCase()] ?? Number(raw);
const dayPartHour = (word: string) =>
  DAY_PART_HOURS.find(([pattern]) => pattern.test(word))?.[1] ?? DEFAULT_REMINDER_HOUR;

function weekdayIndex(word: string): number {
  const clean = word.toLowerCase();
  return clean === 'sonnabend' ? 6 : WEEKDAYS.indexOf(clean);
}

export interface SpokenReminder {
  title: string;
  reminderAt: string;
  recurrence: ReminderRecurrence;
}

/**
 * Liest „erinnere mich morgen um 9 an den TÜV“ ohne KI, damit Erinnerungen auch im
 * Funkloch pünktlich kommen. `null`: kein eindeutiger Zeitpunkt, der Gedanke bleibt im Eingang.
 */
export function parseSpokenReminder(text: string, now: Date = new Date()): SpokenReminder | null {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!REMINDER_COMMAND.test(clean)) return null;
  let rest = clean.replace(REMINDER_COMMAND, ' ');
  if (/^(?:bitte\s+)?kannst/i.test(clean) && !/erinnern/i.test(clean)) return null;
  rest = rest.replace(/(?<![a-zäöüß])erinnern(?![a-zäöüß])/i, ' ').replace(/\?+\s*$/, ' ');

  const take = (pattern: RegExp): RegExpMatchArray | null => {
    const match = rest.match(pattern);
    if (match) rest = rest.replace(pattern, ' ');
    return match;
  };

  const due = new Date(now.getTime());
  let recurrence: ReminderRecurrence = 'none';

  const relative = take(RELATIVE);
  if (relative) {
    const amount = /halben/i.test(relative[1]) ? 0.5 : toNumber(relative[1]);
    const unit = relative[2].toLowerCase();
    const minutes = unit.startsWith('min')
      ? amount
      : unit.startsWith('st')
        ? amount * 60
        : unit.startsWith('tag')
          ? amount * 1440
          : amount * 10080;
    due.setTime(due.getTime() + minutes * 60_000);
  } else {
    let dayOffset: number | null = null;
    let weekday: number | null = null;
    let partHour: number | null = null;

    const dailyPart = take(DAILY_PART);
    const weekly = take(WEEKLY);
    if (dailyPart) {
      recurrence = 'daily';
      partHour = dayPartHour(dailyPart[1]);
    } else if (take(DAILY)) {
      recurrence = 'daily';
    }
    if (weekly) {
      recurrence = 'weekly';
      weekday = weekdayIndex(weekly[1] || weekly[2]);
    } else if (take(WEEKLY_PLAIN)) {
      recurrence = 'weekly';
    }

    if (take(DAY_AFTER_TOMORROW)) dayOffset = 2;
    else if (take(TOMORROW)) dayOffset = 1;
    else if (take(TODAY)) dayOffset = 0;
    if (dayOffset === null && weekday === null) {
      const onDay = take(ON_WEEKDAY);
      if (onDay) weekday = weekdayIndex(onDay[1]);
    }

    let hour: number | null = null;
    let minute = 0;
    const half = take(HALF_PAST);
    if (half) {
      hour = toNumber(half[1]) - 1;
      minute = 30;
    } else {
      const clock = take(CLOCK) || take(CLOCK_SHORT) || take(CLOCK_PLAIN);
      if (clock) {
        hour = Number(clock[1]);
        minute = Number(clock[2] || clock[3] || 0);
      } else {
        const word = take(CLOCK_WORD);
        if (word) hour = toNumber(word[1]);
      }
    }
    const part = take(DAY_PART);
    if (part) partHour = dayPartHour(part[1]);

    const hasDay = dayOffset !== null || weekday !== null || recurrence !== 'none';
    if (hour === null && partHour === null && !hasDay) return null;
    if (hour === null) hour = partHour ?? DEFAULT_REMINDER_HOUR;
    else if (partHour !== null && partHour >= 15 && hour < 12) hour += 12;
    if (hour === 24) hour = 0;
    if (hour < 0 || hour > 23 || minute > 59) return null;

    due.setHours(hour, minute, 0, 0);
    if (dayOffset !== null) {
      due.setDate(due.getDate() + dayOffset);
      if (due.getTime() <= now.getTime()) return null;
    } else if (weekday !== null) {
      due.setDate(due.getDate() + ((weekday - due.getDay() + 7) % 7));
      if (due.getTime() <= now.getTime()) due.setDate(due.getDate() + 7);
    } else if (due.getTime() <= now.getTime()) {
      due.setDate(due.getDate() + 1);
    }
  }

  const title = rest
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[,:–-]+\s*/, '')
    .replace(/^(?:daran,?\s*)?(?:dass\s+ich|an|zu)\s+/i, '')
    .replace(/^(?:den|die|das|dem|der|einen|eine|ein)\s+/i, '')
    .replace(/[\s,.!]+$/, '')
    .replace(/\s+(?:an|zu)$/i, '')
    .trim();
  return {
    title: title ? title.charAt(0).toUpperCase() + title.slice(1) : 'Erinnerung',
    reminderAt: toLocalDateTimeInputValue(due),
    recurrence
  };
}

/**
 * Bringt eine Zeitangabe der KI in das Format der App („2026-12-14T09:00“).
 * Vergangenes rutscht auf den nächsten Tag, außer der Gedanke wird nachträglich einsortiert:
 * Dann meldet sich die verpasste Erinnerung sofort.
 */
export function normalizeReminderAt(
  raw: unknown,
  recurrence: ReminderRecurrence,
  options: { now?: Date; keepPast?: boolean } = {}
): string {
  const text = typeof raw === 'string' ? raw.trim() : '';
  const now = options.now ?? new Date();
  const dateTime = text.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s](\d{2}:\d{2}))?/);
  const timeOnly = text.match(/^(\d{1,2}):(\d{2})$/);
  let due: Date | null = null;
  if (dateTime) {
    due = parseReminderDate(
      `${dateTime[1]}T${dateTime[2] || `${String(DEFAULT_REMINDER_HOUR).padStart(2, '0')}:00`}`,
      now
    );
  } else if (timeOnly) {
    due = new Date(now.getTime());
    due.setHours(Number(timeOnly[1]), Number(timeOnly[2]), 0, 0);
  }
  if (!due || Number.isNaN(due.getTime())) return '';
  if (!options.keepPast && due.getTime() <= now.getTime()) {
    const step = recurrence === 'weekly' ? 7 : 1;
    if (recurrence === 'none' && now.getTime() - due.getTime() > 86_400_000) return '';
    while (due.getTime() <= now.getTime()) due.setDate(due.getDate() + step);
  }
  return toLocalDateTimeInputValue(due);
}

export function normalizeRecurrence(raw: unknown): ReminderRecurrence {
  return raw === 'daily' || raw === 'weekly' ? raw : 'none';
}

/** „Mo, 14.12. um 09:00“ bzw. „jeden Montag um 09:00“ */
export function formatReminderSpoken(reminderAt: string, recurrence: ReminderRecurrence = 'none'): string {
  const due = parseReminderDate(reminderAt);
  if (!due) return '';
  const time = `${String(due.getHours()).padStart(2, '0')}:${String(due.getMinutes()).padStart(2, '0')}`;
  if (recurrence === 'daily') return `jeden Tag um ${time}`;
  if (recurrence === 'weekly') {
    return `jeden ${due.toLocaleDateString('de-DE', { weekday: 'long' })} um ${time}`;
  }
  const day = due.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
  return `${day} um ${time}`;
}

/** Zeigt die Erinnerung auf der Bestätigungskachel. */
export function describeReminder(
  reminderAt?: string,
  recurrence?: ReminderRecurrence
): { quantityOrMeasure?: string } {
  if (!reminderAt) return {};
  return {
    quantityOrMeasure:
      reminderAt === 'none' ? 'Erinnerung entfernt' : `Erinnerung ${formatReminderSpoken(reminderAt, recurrence)}`
  };
}
