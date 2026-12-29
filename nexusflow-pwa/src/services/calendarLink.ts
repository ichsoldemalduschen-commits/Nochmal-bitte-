import type { GoogleCalendarEventItem } from '../types';
import type { UpsertGoogleEventPayload } from './googleCalendarBridge';
import { parseReminderDate, toLocalDateTimeInputValue } from './reminderTime';

/** Ausgefüllter Kalendereintrag zum Antippen: klappt auch, wenn die Google-Verbindung abgelaufen ist. */
export function buildCalendarEventUrl(event: {
  title: string;
  dateIso?: string;
  startTime?: string;
  endTime?: string;
  description?: string;
}): string {
  const now = new Date();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(event.dateIso || '')
    ? (event.dateIso as string)
    : toLocalDateTimeInputValue(now).slice(0, 10);
  const compact = (value: string) => value.replace(/[-:]/g, '');
  const start = parseReminderDate(`${day}T${event.startTime || ''}`);
  let dates: string;
  if (/^\d{2}:\d{2}$/.test(event.startTime || '') && start) {
    const explicitEnd = /^\d{2}:\d{2}$/.test(event.endTime || '')
      ? parseReminderDate(`${day}T${event.endTime}`)
      : null;
    const end =
      explicitEnd && explicitEnd > start ? explicitEnd : new Date(start.getTime() + 60 * 60_000);
    dates = [start, end].map((d) => `${compact(toLocalDateTimeInputValue(d))}00`).join('/');
  } else {
    const next = new Date(`${day}T12:00:00`);
    next.setDate(next.getDate() + 1);
    dates = `${compact(day)}/${compact(toLocalDateTimeInputValue(next).slice(0, 10))}`;
  }
  const params = new URLSearchParams({ action: 'TEMPLATE', text: event.title, dates });
  if (event.description && event.description !== event.title) params.set('details', event.description);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** Ein ganztägiger Termin ohne Uhrzeit bleibt ganztägig und so viele Tage lang wie vorher. */
export function moveAllDayEvent(
  known: Pick<GoogleCalendarEventItem, 'startIso' | 'endIso'>,
  title: string,
  dateIso?: string
): UpsertGoogleEventPayload {
  const day = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  const wanted = dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso.trim()) ? dateIso.trim() : known.startIso.slice(0, 10);
  const length = Math.max(86_400_000, day(known.endIso) - day(known.startIso) || 0);
  return {
    summary: title,
    startIso: wanted,
    endIso: new Date(day(wanted) + length).toISOString().slice(0, 10),
    allDay: true
  };
}
