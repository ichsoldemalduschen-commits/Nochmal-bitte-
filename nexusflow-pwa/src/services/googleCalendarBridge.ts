import {
  CompanionOperatingMode,
  GoogleCalendarEventItem,
  Project,
  WeekdayId,
  WeeklyPlanBlock
} from '../types';
import { WEEKDAY_SHORT_LABELS } from './weeklyPlanManager';
import { dateToWeekdayId, firstOccurrence, parseTimeToMinutes, publicTitle } from './weekSchedule';
import { scopedKey } from '../config/previewScope';

const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const GOOGLE_CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';
const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const SESSION_TOKEN_KEY = scopedKey('banditos_gcal_oauth_token_v1');

interface StoredOAuthToken {
  accessToken: string;
  expiresAt: number;
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (resp: GoogleTokenResponse) => void;
    error_callback?: (err: { type?: string; message?: string }) => void;
  }) => GoogleTokenClient;
  revoke?: (token: string, done?: () => void) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

export class GoogleCalendarAuthError extends Error {
  needsReauth: boolean;
  constructor(message: string, needsReauth = true) {
    super(message);
    this.name = 'GoogleCalendarAuthError';
    this.needsReauth = needsReauth;
  }
}

const WEEKDAY_TO_BYDAY: Record<WeekdayId, string> = {
  mon: 'MO',
  tue: 'TU',
  wed: 'WE',
  thu: 'TH',
  fri: 'FR',
  sat: 'SA',
  sun: 'SU'
};

const WEEKDAY_TO_JS_DAY: Record<WeekdayId, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6
};

const MODE_LABELS: Record<CompanionOperatingMode, string> = {
  workshop: 'Arbeit',
  feierabend: 'Feierabend'
};

let memoryToken: StoredOAuthToken | null = null;
let gsiLoadPromise: Promise<void> | null = null;

function readSessionToken(): StoredOAuthToken | null {
  if (memoryToken && memoryToken.accessToken && memoryToken.expiresAt > Date.now() + 5_000) {
    return memoryToken;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage?.getItem(SESSION_TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredOAuthToken>;
    if (
      typeof parsed.accessToken === 'string' &&
      parsed.accessToken &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > Date.now() + 5_000
    ) {
      memoryToken = {
        accessToken: parsed.accessToken,
        expiresAt: parsed.expiresAt
      };
      return memoryToken;
    }
  } catch {
    // sessionStorage unavailable
  }
  return null;
}

function writeSessionToken(token: StoredOAuthToken | null): void {
  memoryToken = token;
  if (typeof window === 'undefined') return;
  try {
    if (!token) {
      window.sessionStorage?.removeItem(SESSION_TOKEN_KEY);
    } else {
      window.sessionStorage?.setItem(SESSION_TOKEN_KEY, JSON.stringify(token));
    }
  } catch {
    // sessionStorage unavailable
  }
}

export function getGoogleCalendarAccessToken(): string | null {
  return readSessionToken()?.accessToken ?? null;
}

export function hasValidGoogleCalendarToken(): boolean {
  return Boolean(readSessionToken());
}

/**
 * Lädt das Google Identity Services Script on-demand (respektiert bereits gemocktes window.google.accounts.oauth2).
 */
export async function loadGoogleIdentityServices(timeoutMs = 10_000): Promise<void> {
  if (typeof window === 'undefined') {
    throw new Error('Google-Anmeldung ist nur im Browser verfügbar.');
  }
  if (window.google?.accounts?.oauth2?.initTokenClient) {
    return;
  }
  if (gsiLoadPromise) {
    return gsiLoadPromise;
  }

  gsiLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GSI_SCRIPT_SRC}"]`
    );
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      gsiLoadPromise = null;
      reject(new Error('Google-Anmelde-Skript hat nicht rechtzeitig geantwortet.'));
    }, timeoutMs);

    const finishOk = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (window.google?.accounts?.oauth2?.initTokenClient) {
        resolve();
      } else {
        gsiLoadPromise = null;
        reject(new Error('Google Identity Services wurde geladen, ist aber nicht bereit.'));
      }
    };

    const finishErr = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      gsiLoadPromise = null;
      reject(new Error('Google Identity Services konnte nicht geladen werden (Offline?).'));
    };

    if (existing) {
      existing.addEventListener('load', finishOk, { once: true });
      existing.addEventListener('error', finishErr, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = finishOk;
    script.onerror = finishErr;
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
}

/**
 * Fordert ein clientseitiges OAuth2-Access-Token für den Scope calendar.events an.
 */
export async function requestGoogleCalendarToken(
  clientId: string,
  prompt: '' | 'consent' | 'select_account' = ''
): Promise<{ accessToken: string; expiresAt: number }> {
  const cleanClientId = String(clientId || '').trim();
  if (!cleanClientId) {
    throw new Error('Bitte zuerst eine gültige Google OAuth Client-ID eintragen.');
  }

  await loadGoogleIdentityServices();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2?.initTokenClient) {
    throw new Error('Google OAuth2-Client im Browser nicht verfügbar.');
  }

  return new Promise<{ accessToken: string; expiresAt: number }>((resolve, reject) => {
    let settled = false;
    const safetyTimer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('Google-Anmeldung wurde abgebrochen oder hat zu lange gedauert.'));
    }, 120_000);

    try {
      const tokenClient = oauth2.initTokenClient({
        client_id: cleanClientId,
        scope: GOOGLE_CALENDAR_SCOPE,
        callback: (resp: GoogleTokenResponse) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(safetyTimer);
          if (resp?.error || !resp?.access_token) {
            reject(
              new GoogleCalendarAuthError(
                resp?.error_description || resp?.error || 'Kein Google-Zugriffstoken erhalten.'
              )
            );
            return;
          }
          const expiresInSec = Math.max(60, Number(resp.expires_in) || 3599);
          const stored: StoredOAuthToken = {
            accessToken: resp.access_token,
            expiresAt: Date.now() + expiresInSec * 1000
          };
          writeSessionToken(stored);
          resolve(stored);
        },
        error_callback: (err) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(safetyTimer);
          const msg =
            err?.type === 'popup_closed'
              ? 'Google-Anmeldefenster wurde geschlossen.'
              : err?.type === 'popup_failed_to_open'
                ? 'Popup wurde vom Browser blockiert – bitte Popups für diese Seite erlauben.'
                : err?.message || 'Google-Anmeldung fehlgeschlagen.';
          reject(new GoogleCalendarAuthError(msg));
        }
      });

      tokenClient.requestAccessToken(prompt ? { prompt } : { prompt: '' });
    } catch (err: any) {
      if (!settled) {
        settled = true;
        window.clearTimeout(safetyTimer);
        reject(new Error(err?.message || 'Google-Anmeldung konnte nicht gestartet werden.'));
      }
    }
  });
}

/**
 * Löscht das lokale Token und widerruft es best-effort über Google Identity Services.
 */
export async function revokeGoogleCalendarToken(): Promise<void> {
  const current = readSessionToken();
  writeSessionToken(null);
  if (!current?.accessToken || typeof window === 'undefined') return;
  const revokeFn = window.google?.accounts?.oauth2?.revoke;
  if (typeof revokeFn !== 'function') return;

  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    const timer = window.setTimeout(finish, 1500);
    try {
      revokeFn(current.accessToken, () => {
        window.clearTimeout(timer);
        finish();
      });
    } catch {
      window.clearTimeout(timer);
      finish();
    }
  });
}

function getLocalTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin';
  } catch {
    return 'Europe/Berlin';
  }
}

function formatOffsetSuffix(date: Date): string {
  const offsetMin = -date.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const absMin = Math.abs(offsetMin);
  const hh = String(Math.floor(absMin / 60)).padStart(2, '0');
  const mm = String(absMin % 60).padStart(2, '0');
  return `${sign}${hh}:${mm}`;
}

export function buildLocalRfc3339(dateObj: Date, hhmm: string): string {
  const mins = parseTimeToMinutes(hhmm) ?? 9 * 60;
  const localDt = new Date(
    dateObj.getFullYear(),
    dateObj.getMonth(),
    dateObj.getDate(),
    Math.floor(mins / 60),
    mins % 60,
    0,
    0
  );
  const yyyy = localDt.getFullYear();
  const mm = String(localDt.getMonth() + 1).padStart(2, '0');
  const dd = String(localDt.getDate()).padStart(2, '0');
  const hh = String(localDt.getHours()).padStart(2, '0');
  const min = String(localDt.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}:00${formatOffsetSuffix(localDt)}`;
}

export function normalizeGoogleEventFromApi(raw: any): GoogleCalendarEventItem {
  const allDay = Boolean(raw?.start?.date && !raw?.start?.dateTime);
  const startIso = String(raw?.start?.dateTime || raw?.start?.date || '').trim();
  const endIso = String(raw?.end?.dateTime || raw?.end?.date || startIso).trim();
  const banditBlockId =
    typeof raw?.extendedProperties?.private?.banditBlockId === 'string' &&
    raw.extendedProperties.private.banditBlockId.trim()
      ? raw.extendedProperties.private.banditBlockId.trim()
      : undefined;
  return {
    id: String(raw?.id || `gcal-${Date.now()}`),
    summary: String(raw?.summary || 'Termin').trim() || 'Termin',
    startIso,
    endIso,
    allDay,
    ...(typeof raw?.location === 'string' && raw.location.trim()
      ? { location: raw.location.trim() }
      : {}),
    ...(typeof raw?.description === 'string' && raw.description.trim()
      ? { description: raw.description.trim() }
      : {}),
    ...(typeof raw?.htmlLink === 'string' && raw.htmlLink.trim()
      ? { htmlLink: raw.htmlLink.trim() }
      : {}),
    ...(banditBlockId ? { banditBlockId } : {}),
    ...(typeof raw?.recurringEventId === 'string' && raw.recurringEventId.trim()
      ? { recurringEventId: raw.recurringEventId.trim() }
      : {})
  };
}

function parseGoogleEventStartMs(ev: GoogleCalendarEventItem): number {
  if (!ev.startIso) return Number.MAX_SAFE_INTEGER;
  if (ev.allDay && /^\d{4}-\d{2}-\d{2}$/.test(ev.startIso)) {
    const [y, m, d] = ev.startIso.split('-').map(Number);
    return new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
  }
  const ts = Date.parse(ev.startIso);
  return Number.isFinite(ts) ? ts : Number.MAX_SAFE_INTEGER;
}

/**
 * Weg 1: Lädt Termine von heute 00:00 bis +14 Tage aus Google Calendar v3.
 */
export async function fetchUpcomingGoogleEvents(
  calendarId = 'primary',
  accessToken?: string,
  now: Date = new Date()
): Promise<{ events: GoogleCalendarEventItem[]; accountEmail?: string; syncedAt: string }> {
  const token = accessToken || getGoogleCalendarAccessToken();
  if (!token) {
    throw new GoogleCalendarAuthError(
      'Keine aktive Google-Verbindung – bitte kurz mit Google verbinden.'
    );
  }

  const calId = (calendarId || 'primary').trim() || 'primary';
  const timeMin = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  ).toISOString();
  const timeMax = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 14,
    23,
    59,
    59,
    999
  ).toISOString();

  const url =
    `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(calId)}/events` +
    `?singleEvents=true&orderBy=startTime&maxResults=60` +
    `&timeMin=${encodeURIComponent(timeMin)}` +
    `&timeMax=${encodeURIComponent(timeMax)}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (res.status === 401 || res.status === 403) {
    if (res.status === 401) writeSessionToken(null);
    throw new GoogleCalendarAuthError(
      'Google-Sitzung oder Berechtigung abgelaufen – bitte kurz neu verbinden.'
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data?.error?.message || `Google Kalender Abruf fehlgeschlagen (HTTP ${res.status}).`
    );
  }

  const rawItems: any[] = Array.isArray(data?.items) ? data.items : [];
  const events = rawItems
    .filter((item) => item && item.status !== 'cancelled')
    .map(normalizeGoogleEventFromApi)
    .filter((ev) => ev.startIso.length > 0)
    .sort((a, b) => parseGoogleEventStartMs(a) - parseGoogleEventStartMs(b));

  const accountEmail =
    typeof data?.summary === 'string' && data.summary.includes('@')
      ? data.summary.trim()
      : undefined;

  return {
    events,
    ...(accountEmail ? { accountEmail } : {}),
    syncedAt: new Date().toISOString()
  };
}

export interface UpsertGoogleEventPayload {
  summary: string;
  startIso: string;
  endIso: string;
  allDay?: boolean;
  description?: string;
  location?: string;
  recurrence?: string[];
  banditBlockId?: string;
  timeZone?: string;
}

/**
 * Hilfsfunktion für Spracheingaben: baut aus Datum (YYYY-MM-DD) & Start-/Endzeit (HH:mm) ein Payload.
 */
export function buildGoogleEventPayloadFromDateAndTime(input: {
  title: string;
  dateIso?: string;
  startTime?: string;
  endTime?: string;
  description?: string;
  location?: string;
}): UpsertGoogleEventPayload {
  const now = new Date();
  const cleanDate =
    input.dateIso && /^\d{4}-\d{2}-\d{2}$/.test(input.dateIso.trim())
      ? input.dateIso.trim()
      : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
          now.getDate()
        ).padStart(2, '0')}`;
  const [y, m, d] = cleanDate.split('-').map(Number);
  const startDate = new Date(y, m - 1, d, 0, 0, 0, 0);

  const startMin = parseTimeToMinutes(input.startTime || '') ?? 9 * 60;
  let endMin = parseTimeToMinutes(input.endTime || '');
  if (endMin === null) {
    endMin = (startMin + 60) % (24 * 60);
  }
  const isOvernight = endMin <= startMin;
  const endDate = new Date(
    startDate.getFullYear(),
    startDate.getMonth(),
    startDate.getDate() + (isOvernight ? 1 : 0),
    0,
    0,
    0,
    0
  );

  const fmtMin = (mins: number) =>
    `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

  return {
    summary: String(input.title || 'Termin').trim() || 'Termin',
    startIso: buildLocalRfc3339(startDate, fmtMin(startMin)),
    endIso: buildLocalRfc3339(endDate, fmtMin(endMin)),
    allDay: false,
    ...(input.description?.trim() ? { description: input.description.trim() } : {}),
    ...(input.location?.trim() ? { location: input.location.trim() } : {})
  };
}

/**
 * Weg 2: Legt einen Termin via POST an oder aktualisiert ein bestehendes Event per PATCH (über banditBlockId).
 */
export async function createOrUpdateGoogleCalendarEvent(
  calendarId: string,
  payload: UpsertGoogleEventPayload,
  options?: {
    existingEvents?: GoogleCalendarEventItem[];
    accessToken?: string;
    /** Genau diesen Termin ändern statt einen neuen anzulegen */
    targetEventId?: string;
    /** War der Termin bisher ganztägig? Wechselt das, muss die alte Angabe bei Google ausdrücklich weg */
    wasAllDay?: boolean;
  }
): Promise<{ item: GoogleCalendarEventItem; action: 'created' | 'updated' }> {
  const token = options?.accessToken || getGoogleCalendarAccessToken();
  if (!token) {
    throw new GoogleCalendarAuthError(
      'Google Kalender-Sitzung abgelaufen – bitte kurz neu verbinden.'
    );
  }

  const calId = (calendarId || 'primary').trim() || 'primary';
  const timeZone = payload.timeZone || getLocalTimeZone();

  const existingMatch =
    payload.banditBlockId && Array.isArray(options?.existingEvents)
      ? options!.existingEvents.find((ev) => ev.banditBlockId === payload.banditBlockId)
      : undefined;

  const switches = options?.wasAllDay !== undefined && options.wasAllDay !== Boolean(payload.allDay);
  const when = (iso: string) =>
    payload.allDay
      ? { date: iso.slice(0, 10), ...(switches ? { dateTime: null, timeZone: null } : {}) }
      : { dateTime: iso, timeZone, ...(switches ? { date: null } : {}) };
  const body: Record<string, unknown> = {
    summary: payload.summary,
    start: when(payload.startIso),
    end: when(payload.endIso),
    ...(payload.description ? { description: payload.description } : {}),
    ...(payload.location ? { location: payload.location } : {}),
    ...(payload.recurrence && payload.recurrence.length > 0
      ? { recurrence: payload.recurrence }
      : {}),
    ...(payload.banditBlockId
      ? {
          extendedProperties: {
            private: {
              banditBlockId: payload.banditBlockId
            }
          }
        }
      : {})
  };

  const targetEventId =
    options?.targetEventId || (existingMatch ? existingMatch.recurringEventId || existingMatch.id : null);
  const endpoint = targetEventId
    ? `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(
        targetEventId
      )}`
    : `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(calId)}/events`;

  const res = await fetch(endpoint, {
    method: targetEventId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (res.status === 401 || res.status === 403) {
    if (res.status === 401) writeSessionToken(null);
    throw new GoogleCalendarAuthError(
      'Google-Sitzung oder Berechtigung abgelaufen – bitte kurz neu verbinden.'
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data?.error?.message || `Google Kalender Speichern fehlgeschlagen (HTTP ${res.status}).`
    );
  }

  const normalized = normalizeGoogleEventFromApi({
    ...data,
    summary: data?.summary || payload.summary,
    start: data?.start || body.start,
    end: data?.end || body.end,
    extendedProperties:
      data?.extendedProperties ||
      (payload.banditBlockId ? { private: { banditBlockId: payload.banditBlockId } } : undefined)
  });

  return {
    item: normalized,
    action: targetEventId ? 'updated' : 'created'
  };
}

/**
 * Löscht ein einzelnes Google-Kalender-Event (z. B. für Rückgängig bei Sprach-Anlage).
 */
export async function deleteGoogleCalendarEvent(
  calendarId: string,
  eventId: string,
  accessToken?: string
): Promise<void> {
  const token = accessToken || getGoogleCalendarAccessToken();
  if (!token || !eventId) return;
  const calId = (calendarId || 'primary').trim() || 'primary';
  const res = await fetch(
    `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(
      eventId
    )}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  );
  if (res.status === 401) {
    writeSessionToken(null);
  }
}

/**
 * Überträgt alle aktiven WeeklyPlanBlock-Einträge als wiederkehrende Termine in Google Kalender.
 */
export async function syncWeeklyPlanToGoogleCalendar(
  calendarId: string,
  blocks: WeeklyPlanBlock[],
  projects: Project[],
  existingEvents: GoogleCalendarEventItem[] = [],
  accessToken?: string,
  now: Date = new Date()
): Promise<{ created: number; updated: number; syncedEvents: GoogleCalendarEventItem[] }> {
  const token = accessToken || getGoogleCalendarAccessToken();
  if (!token) {
    throw new GoogleCalendarAuthError(
      'Bitte zuerst in den Einstellungen (Werkzeuge & Erinnerungen) mit Google verbinden.'
    );
  }

  const activeBlocks = (blocks || []).filter((b) => b.enabled !== false);
  const projMap = new Map<string, string>();
  for (const p of projects || []) {
    projMap.set(p.id, p.name);
  }

  let created = 0;
  let updated = 0;
  const workingExisting = [...existingEvents];
  const syncedEvents: GoogleCalendarEventItem[] = [];

  for (const block of activeBlocks) {
    const startMin = parseTimeToMinutes(block.startTime);
    const endMin = parseTimeToMinutes(block.endTime);
    if (startMin === null || endMin === null) continue;

    const startDate = firstOccurrence(block, now);
    const isOvernight = endMin <= startMin;
    const endDate = new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate() + (isOvernight ? 1 : 0),
      0,
      0,
      0,
      0
    );

    const projName = block.projectId ? projMap.get(block.projectId) : undefined;
    const title = publicTitle(block);
    const summary = projName ? `${title} (${projName})` : title;
    const descParts: string[] = [];
    if (projName) descParts.push(`Projekt: ${projName}`);
    if (block.targetMode) descParts.push(`Betriebs-Modus: ${MODE_LABELS[block.targetMode]}`);
    if (block.autoQuiet) descParts.push('Ruhezeit: Erinnerungen während Block stumm');
    if (block.notes && !block.isPrivate) descParts.push(`Notiz: ${block.notes}`);

    const payload: UpsertGoogleEventPayload = {
      summary,
      startIso: buildLocalRfc3339(startDate, block.startTime),
      endIso: buildLocalRfc3339(endDate, block.endTime),
      allDay: false,
      description: descParts.join('\n') || undefined,
      recurrence: [
        `RRULE:FREQ=WEEKLY;${block.everyTwoWeeks ? 'INTERVAL=2;' : ''}BYDAY=${WEEKDAY_TO_BYDAY[block.weekday] || 'MO'}`
      ],
      banditBlockId: block.id
    };

    const res = await createOrUpdateGoogleCalendarEvent(calendarId, payload, {
      existingEvents: workingExisting,
      accessToken: token
    });
    if (res.action === 'updated') updated += 1;
    else created += 1;

    syncedEvents.push(res.item);
    const prevIdx = workingExisting.findIndex((ev) => ev.banditBlockId === block.id);
    if (prevIdx >= 0) workingExisting[prevIdx] = res.item;
    else workingExisting.push(res.item);
  }

  return { created, updated, syncedEvents };
}

/**
 * Filtert und formatiert Termine für heute + 7 Tage kompakt für Gisela & Wochenplan.
 */
export function getGoogleEventsNextSevenDays(
  events: GoogleCalendarEventItem[],
  now: Date = new Date()
): GoogleCalendarEventItem[] {
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  ).getTime();
  const endOfWindow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 7,
    23,
    59,
    59,
    999
  ).getTime();

  return [...(events || [])]
    .filter((ev) => {
      const ts = parseGoogleEventStartMs(ev);
      return ts >= startOfToday && ts <= endOfWindow;
    })
    .sort((a, b) => parseGoogleEventStartMs(a) - parseGoogleEventStartMs(b));
}

/**
 * Kompakt-Formatierer für KI-Kontext (heute + 7 Tage).
 */
export function formatGoogleEventsCompactSummary(
  events: GoogleCalendarEventItem[],
  now: Date = new Date(),
  /** Mit IDs, damit die KI genau diesen Termin ändern kann */
  forAi = false
): string {
  const upcoming = getGoogleEventsNextSevenDays(events, now).slice(0, 25);
  if (upcoming.length === 0) return '';

  return upcoming
    .map((ev) => {
      let startDt: Date;
      if (ev.allDay && /^\d{4}-\d{2}-\d{2}$/.test(ev.startIso)) {
        const [y, m, d] = ev.startIso.split('-').map(Number);
        startDt = new Date(y, m - 1, d, 0, 0, 0, 0);
      } else {
        startDt = new Date(ev.startIso);
      }
      if (Number.isNaN(startDt.getTime())) {
        return `- ${ev.startIso}: ${ev.summary}`;
      }
      const weekdayShort = WEEKDAY_SHORT_LABELS[dateToWeekdayId(startDt)] || 'Mo';
      const dateStr = `${String(startDt.getDate()).padStart(2, '0')}.${String(
        startDt.getMonth() + 1
      ).padStart(2, '0')}.`;

      let timeStr = 'Ganztägig';
      if (!ev.allDay) {
        const startHHMM = startDt.toLocaleTimeString('de-DE', {
          hour: '2-digit',
          minute: '2-digit'
        });
        const endDt = new Date(ev.endIso);
        const endHHMM = !Number.isNaN(endDt.getTime())
          ? endDt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
          : '';
        timeStr = endHHMM ? `${startHHMM}–${endHHMM}` : startHHMM;
      }

      const loc = ev.location ? ` [${ev.location}]` : '';
      return `- ${forAi ? `[Termin id: ${ev.id}] ` : ''}${weekdayShort}, ${dateStr} ${timeStr}: ${ev.summary}${loc}`;
    })
    .join('\n');
}
