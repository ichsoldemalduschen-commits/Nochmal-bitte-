import {
  CompanionOperatingMode,
  Project,
  WeekdayId,
  WeeklyPlanBlock
} from '../types';
import { formatIcsLocalDateTime } from './exportBridge';
import { getActiveExportPrefix } from './storage';

export const WEEKDAY_ORDER: WeekdayId[] = [
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
  'sun'
];

export const WEEKDAY_SHORT_LABELS: Record<WeekdayId, string> = {
  mon: 'Mo',
  tue: 'Di',
  wed: 'Mi',
  thu: 'Do',
  fri: 'Fr',
  sat: 'Sa',
  sun: 'So'
};

export const WEEKDAY_FULL_LABELS: Record<WeekdayId, string> = {
  mon: 'Montag',
  tue: 'Dienstag',
  wed: 'Mittwoch',
  thu: 'Donnerstag',
  fri: 'Freitag',
  sat: 'Samstag',
  sun: 'Sonntag'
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

const JS_DAY_TO_WEEKDAY: WeekdayId[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

const WEEKDAY_TO_ICS_BYDAY: Record<WeekdayId, string> = {
  mon: 'MO',
  tue: 'TU',
  wed: 'WE',
  thu: 'TH',
  fri: 'FR',
  sat: 'SA',
  sun: 'SU'
};

const MODE_LABELS: Record<CompanionOperatingMode, string> = {
  workshop: 'Werkstatt',
  drive: 'Antrieb',
  feierabend: 'Feierabend'
};

/**
 * Liefert das deutsche Wochentag-Kürzel (Mo–So) oder den vollen Namen.
 */
export function getWeekdayLabel(id: WeekdayId, full = false): string {
  return full ? WEEKDAY_FULL_LABELS[id] || 'Montag' : WEEKDAY_SHORT_LABELS[id] || 'Mo';
}

/**
 * Wandelt ein JS-Date-Objekt in die passende WeekdayId um.
 */
export function dateToWeekdayId(date: Date): WeekdayId {
  return JS_DAY_TO_WEEKDAY[date.getDay()] || 'mon';
}

/**
 * Normalisiert deutsche/englische Wochentagsangaben zu einer WeekdayId.
 */
export function parseWeekdayToken(token: string): WeekdayId | null {
  const clean = String(token || '').trim().toLowerCase();
  if (!clean) return null;
  if (clean === 'mon' || /^mo(?:ntag)?$/.test(clean)) return 'mon';
  if (clean === 'tue' || /^di(?:enstag)?$/.test(clean)) return 'tue';
  if (clean === 'wed' || /^mi(?:ttwoch)?$/.test(clean)) return 'wed';
  if (clean === 'thu' || /^do(?:nnerstag)?$/.test(clean)) return 'thu';
  if (clean === 'fri' || /^fr(?:eitag)?$/.test(clean)) return 'fri';
  if (clean === 'sat' || /^sa(?:mstag)?$|^sonnabend$/.test(clean)) return 'sat';
  if (clean === 'sun' || /^so(?:nntag)?$/.test(clean)) return 'sun';
  return null;
}

/**
 * Parst HH:mm in Minuten seit Mitternacht (0–1439) oder null bei ungültiger Zeit.
 */
export function parseTimeToMinutes(hhmm: string): number | null {
  const match = String(hhmm || '').trim().match(/^(\d{1,2}):([0-5]\d)$/);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isInteger(hh) || hh < 0 || hh > 23) return null;
  return hh * 60 + mm;
}

/**
 * Formatiert HH:mm zero-padded mit Fallback.
 */
function normalizeClockTime(hhmm: string, fallback = '09:00'): string {
  const mins = parseTimeToMinutes(hhmm);
  if (mins === null) return fallback;
  const hh = String(Math.floor(mins / 60)).padStart(2, '0');
  const mm = String(mins % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function getLocalDateKey(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export interface ActiveWeeklyBlockMatch {
  block: WeeklyPlanBlock;
  endsAtIso: string;
  blockKey: string;
}

/**
 * Findet den zum Zeitpunkt `now` aktuell laufenden aktiven Wochenplan-Block
 * inkl. Über-Mitternacht-Fenstern (z. B. 20:00–07:00) und berechnet das Endzeit-ISO.
 */
export function getActiveWeeklyBlock(
  blocks: WeeklyPlanBlock[],
  now: Date = new Date()
): ActiveWeeklyBlockMatch | null {
  if (!Array.isArray(blocks) || blocks.length === 0) return null;

  const todayId = dateToWeekdayId(now);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12, 0, 0, 0);
  const yesterdayId = dateToWeekdayId(yesterday);
  const nowMin = now.getHours() * 60 + now.getMinutes();

  const matches: Array<{
    priority: number;
    startMin: number;
    match: ActiveWeeklyBlockMatch;
  }> = [];

  for (const block of blocks) {
    if (!block || block.enabled === false) continue;
    const startMin = parseTimeToMinutes(block.startTime);
    const endMin = parseTimeToMinutes(block.endTime);
    if (startMin === null || endMin === null || startMin === endMin) continue;

    const isOvernight = endMin < startMin;

    // 1. Block startet heute
    if (block.weekday === todayId) {
      if (!isOvernight) {
        if (nowMin >= startMin && nowMin < endMin) {
          const endDate = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate(),
            Math.floor(endMin / 60),
            endMin % 60,
            0,
            0
          );
          const dateKey = getLocalDateKey(now);
          matches.push({
            priority: 1,
            startMin,
            match: {
              block,
              endsAtIso: endDate.toISOString(),
              blockKey: `${block.id}:${dateKey}`
            }
          });
        }
      } else if (nowMin >= startMin) {
        const endDate = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() + 1,
          Math.floor(endMin / 60),
          endMin % 60,
          0,
          0
        );
        const dateKey = getLocalDateKey(now);
        matches.push({
          priority: 1,
          startMin,
          match: {
            block,
            endsAtIso: endDate.toISOString(),
            blockKey: `${block.id}:${dateKey}`
          }
        });
      }
    }

    // 2. Gestriger Über-Mitternacht-Block läuft noch in den heutigen Morgen hinein
    if (isOvernight && endMin > 0 && block.weekday === yesterdayId && nowMin < endMin) {
      const endDate = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        Math.floor(endMin / 60),
        endMin % 60,
        0,
        0
      );
      const yesterdayKey = getLocalDateKey(yesterday);
      matches.push({
        priority: 0,
        startMin,
        match: {
          block,
          endsAtIso: endDate.toISOString(),
          blockKey: `${block.id}:${yesterdayKey}`
        }
      });
    }
  }

  if (matches.length === 0) return null;

  matches.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.startMin - a.startMin;
  });

  return matches[0].match;
}

/**
 * Liefert alle nach Startzeit sortierten Blöcke für einen Wochentag.
 */
export function getBlocksForWeekday(
  blocks: WeeklyPlanBlock[],
  weekday: WeekdayId
): WeeklyPlanBlock[] {
  return [...blocks]
    .filter((b) => b.weekday === weekday)
    .sort((a, b) => {
      const minA = parseTimeToMinutes(a.startTime) ?? 0;
      const minB = parseTimeToMinutes(b.startTime) ?? 0;
      if (minA !== minB) return minA - minB;
      return a.title.localeCompare(b.title, 'de');
    });
}

/**
 * Erstellt eine kompakte Text-Zusammenfassung für Heute und die Woche (für aiRouter.ts).
 */
export function formatWeeklyPlanCompactSummary(
  blocks: WeeklyPlanBlock[],
  projects: Project[],
  now: Date = new Date()
): string {
  const activeBlocks = (blocks || []).filter((b) => b.enabled !== false);
  if (activeBlocks.length === 0) return '';

  const projMap = new Map<string, string>();
  for (const p of projects || []) {
    projMap.set(p.id, p.name);
  }

  const todayId = dateToWeekdayId(now);
  const currentMatch = getActiveWeeklyBlock(activeBlocks, now);
  const formatLine = (b: WeeklyPlanBlock): string => {
    const projName = b.projectId ? projMap.get(b.projectId) : undefined;
    const extras: string[] = [];
    if (projName) extras.push(`Projekt: ${projName}`);
    if (b.targetMode) extras.push(`Modus: ${MODE_LABELS[b.targetMode]}`);
    if (b.autoQuiet) extras.push('Ruhezeit');
    return `${b.startTime}–${b.endTime} ${b.title}${extras.length ? ` (${extras.join(', ')})` : ''}`;
  };

  const lines: string[] = [];
  if (currentMatch) {
    lines.push(
      `JETZT AKTIV (${getWeekdayLabel(todayId, true)}): ${formatLine(currentMatch.block)}`
    );
  }

  for (const day of WEEKDAY_ORDER) {
    const dayBlocks = getBlocksForWeekday(activeBlocks, day);
    if (dayBlocks.length === 0) continue;
    const prefix = day === todayId ? `${getWeekdayLabel(day)} (Heute)` : getWeekdayLabel(day);
    lines.push(`- ${prefix}: ${dayBlocks.map(formatLine).join(' | ')}`);
  }

  return lines.join('\n');
}

export interface UpsertWeeklyBlockInput {
  id?: string;
  weekday: WeekdayId;
  startTime: string;
  endTime: string;
  title: string;
  projectId?: string;
  targetMode?: CompanionOperatingMode;
  autoQuiet?: boolean;
  notes?: string;
  enabled?: boolean;
}

/**
 * Erstellt einen Wochenblock neu oder aktualisiert einen bestehenden passenden Block.
 */
export function upsertWeeklyBlock(
  blocks: WeeklyPlanBlock[],
  incoming: UpsertWeeklyBlockInput
): {
  nextBlocks: WeeklyPlanBlock[];
  block: WeeklyPlanBlock;
  action: 'created' | 'updated';
  previousBlock?: WeeklyPlanBlock;
} {
  const nowIso = new Date().toISOString();
  const cleanTitle = String(incoming.title || '').trim() || 'Wochenblock';
  const normStart = normalizeClockTime(incoming.startTime, '09:00');
  const normEnd = normalizeClockTime(incoming.endTime, '17:00');
  const normalizedNameKey = cleanTitle.toLowerCase();

  let existingIdx = incoming.id
    ? blocks.findIndex((b) => b.id === incoming.id)
    : -1;
  if (existingIdx < 0) {
    existingIdx = blocks.findIndex(
      (b) =>
        b.weekday === incoming.weekday &&
        b.startTime === normStart &&
        b.title.trim().toLowerCase() === normalizedNameKey
    );
  }
  if (existingIdx < 0) {
    existingIdx = blocks.findIndex(
      (b) =>
        b.weekday === incoming.weekday &&
        b.title.trim().toLowerCase() === normalizedNameKey
    );
  }

  if (existingIdx >= 0) {
    const prev = blocks[existingIdx];
    const updated: WeeklyPlanBlock = {
      ...prev,
      weekday: incoming.weekday,
      startTime: normStart,
      endTime: normEnd,
      title: cleanTitle,
      projectId: incoming.projectId || undefined,
      targetMode: incoming.targetMode || undefined,
      autoQuiet: Boolean(incoming.autoQuiet),
      notes: incoming.notes?.trim() ? incoming.notes.trim() : undefined,
      enabled: typeof incoming.enabled === 'boolean' ? incoming.enabled : prev.enabled,
      updatedAt: nowIso
    };
    const nextBlocks = [...blocks];
    nextBlocks[existingIdx] = updated;
    return {
      nextBlocks,
      block: updated,
      action: 'updated',
      previousBlock: prev
    };
  }

  const created: WeeklyPlanBlock = {
    id:
      incoming.id ||
      `wblock-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    weekday: incoming.weekday,
    startTime: normStart,
    endTime: normEnd,
    title: cleanTitle,
    ...(incoming.projectId ? { projectId: incoming.projectId } : {}),
    ...(incoming.targetMode ? { targetMode: incoming.targetMode } : {}),
    autoQuiet: Boolean(incoming.autoQuiet),
    ...(incoming.notes?.trim() ? { notes: incoming.notes.trim() } : {}),
    enabled: typeof incoming.enabled === 'boolean' ? incoming.enabled : true,
    updatedAt: nowIso
  };

  return {
    nextBlocks: [...blocks, created],
    block: created,
    action: 'created'
  };
}

/**
 * Entfernt einen Wochenblock über ID oder Wochentag + Suchbegriff.
 */
export interface DeleteWeeklyBlockCriteria {
  id?: string;
  blockId?: string;
  weekday?: WeekdayId;
  startTime?: string;
  endTime?: string;
  query?: string;
}

function normalizeWeeklyMatchTokenText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/\[?\s*id\s*[:=]\s*[^\]\s]+\]?/gi, ' ')
    .replace(/[–—−]/g, '-')
    .replace(/[^a-z0-9äöüß:\-\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const WEEKLY_QUERY_STOP_WORDS = new Set([
  'uhr',
  'bis',
  'von',
  'ab',
  'um',
  'am',
  'im',
  'in',
  'an',
  'der',
  'die',
  'das',
  'den',
  'dem',
  'ein',
  'eine',
  'einen',
  'aus',
  'block',
  'wochenblock',
  'wochenplan',
  'termin',
  'bitte',
  'lösche',
  'loesche',
  'löschen',
  'loeschen',
  'entferne',
  'entfernen',
  'streiche',
  'streichen',
  'mit',
  'und',
  'für',
  'fuer'
]);

/**
 * Löscht einen Wochenplan-Block primär anhand der exakten Block-ID oder
 * fehlertolerant per Wochentag, Zeitfenster und/oder Titel-/Notiz-Abgleich.
 */
export function deleteWeeklyBlock(
  blocks: WeeklyPlanBlock[],
  idOrQuery: string | DeleteWeeklyBlockCriteria
): { nextBlocks: WeeklyPlanBlock[]; removed: WeeklyPlanBlock | null } {
  const opts: DeleteWeeklyBlockCriteria =
    typeof idOrQuery === 'string' ? { id: idOrQuery } : idOrQuery;
  const rawId = String(opts.blockId || opts.id || '').trim();
  const cleanId = rawId
    .replace(/^\[?\s*id\s*[:=]\s*/i, '')
    .replace(/\]$/, '')
    .trim();

  let targetIdx = cleanId
    ? blocks.findIndex(
        (b) => b.id === cleanId || b.id.toLowerCase() === cleanId.toLowerCase()
      )
    : -1;

  if (targetIdx < 0) {
    const rawQuery = String(opts.query || '').trim();
    const normQuery = normalizeWeeklyMatchTokenText(rawQuery);

    let effectiveWeekday: WeekdayId | undefined = opts.weekday;
    if (!effectiveWeekday && normQuery) {
      const weekdayMatches = normQuery.match(
        /\b(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag|mon|tue|wed|thu|fri|sat|sun|mo|di|mi|do|fr|sa|so)\b/gi
      );
      if (weekdayMatches) {
        for (const tok of weekdayMatches) {
          const parsed = parseWeekdayToken(tok);
          if (parsed) {
            effectiveWeekday = parsed;
            break;
          }
        }
      }
    }

    let queryStart = opts.startTime ? normalizeClockTime(opts.startTime, '') : '';
    let queryEnd = opts.endTime ? normalizeClockTime(opts.endTime, '') : '';
    if ((!queryStart || !queryEnd) && normQuery) {
      const spanMatch = normQuery.match(
        /\b(\d{1,2})(?::([0-5]\d))?\s*(?:uhr)?\s*(?:-|bis)\s*(\d{1,2})(?::([0-5]\d))?\s*(?:uhr)?\b/i
      );
      if (spanMatch) {
        if (!queryStart) {
          queryStart = normalizeClockTime(`${spanMatch[1]}:${spanMatch[2] || '00'}`, '');
        }
        if (!queryEnd) {
          queryEnd = normalizeClockTime(`${spanMatch[3]}:${spanMatch[4] || '00'}`, '');
        }
      } else if (!queryStart) {
        const singleClock =
          normQuery.match(/\b(\d{1,2}):([0-5]\d)\b/) ||
          normQuery.match(/\b(\d{1,2})\s*uhr\b/i);
        if (singleClock) {
          queryStart = normalizeClockTime(
            `${singleClock[1]}:${singleClock[2] || '00'}`,
            ''
          );
        }
      }
    }

    const strippedQueryForText = normQuery
      .replace(
        /\b\d{1,2}(?::[0-5]\d)?\s*(?:uhr)?\s*(?:-|bis)\s*\d{1,2}(?::[0-5]\d)?\s*(?:uhr)?\b/gi,
        ' '
      )
      .replace(/\b\d{1,2}:[0-5]\d\b/g, ' ')
      .replace(/\b\d{1,2}\s*uhr\b/gi, ' ')
      .replace(
        /\b(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag|mon|tue|wed|thu|fri|sat|sun|mo|di|mi|do|fr|sa|so)\b/gi,
        ' '
      )
      .replace(/-/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const queryTokens = strippedQueryForText
      .split(/\s+/)
      .filter((tok) => tok.length >= 2 && !WEEKLY_QUERY_STOP_WORDS.has(tok));

    let bestScore = 0;
    let bestIdx = -1;

    blocks.forEach((b, idx) => {
      if (effectiveWeekday && b.weekday !== effectiveWeekday) {
        return;
      }

      let score = effectiveWeekday && b.weekday === effectiveWeekday ? 20 : 0;
      const bStart = normalizeClockTime(b.startTime, b.startTime);
      const bEnd = normalizeClockTime(b.endTime, b.endTime);

      let matchedTime = false;
      if (queryStart && bStart === queryStart) {
        score += 35;
        matchedTime = true;
      }
      if (queryEnd && bEnd === queryEnd) {
        score += 25;
        matchedTime = true;
      }

      const normTitle = normalizeWeeklyMatchTokenText(b.title).replace(/-/g, ' ').trim();
      const normNotes = normalizeWeeklyMatchTokenText(b.notes || '').replace(/-/g, ' ').trim();
      const combinedBlockText = `${normTitle} ${normNotes}`.trim();
      const fullWindowText = `${getWeekdayLabel(b.weekday)} ${getWeekdayLabel(b.weekday, true)} ${bStart}-${bEnd} ${combinedBlockText}`
        .toLowerCase()
        .replace(/[–—−]/g, '-');

      let matchedText = false;
      if (strippedQueryForText && normTitle) {
        if (normTitle === strippedQueryForText) {
          score += 70;
          matchedText = true;
        } else if (
          normTitle.includes(strippedQueryForText) ||
          (normTitle.length >= 3 && strippedQueryForText.includes(normTitle))
        ) {
          score += 45;
          matchedText = true;
        } else if (fullWindowText.includes(normQuery) && normQuery.length >= 4) {
          score += 40;
          matchedText = true;
        }
      }

      if (queryTokens.length > 0 && combinedBlockText) {
        const blockTokens = combinedBlockText.split(/\s+/).filter((t) => t.length >= 2);
        for (const qTok of queryTokens) {
          if (blockTokens.includes(qTok)) {
            score += 20;
            matchedText = true;
          } else if (
            qTok.length >= 3 &&
            blockTokens.some((bt) => bt.includes(qTok) || qTok.includes(bt))
          ) {
            score += 12;
            matchedText = true;
          }
        }
      }

      // Nur reiner Wochentag ohne Text/Zeit wird nur akzeptiert, wenn weekday explizit gesetzt wurde und keine Query existiert.
      const pureWeekdayOnly =
        Boolean(opts.weekday) && !rawQuery && !queryStart && !queryEnd;
      if (matchedTime || matchedText || pureWeekdayOnly) {
        if (score > bestScore) {
          bestScore = score;
          bestIdx = idx;
        }
      }
    });

    targetIdx = bestIdx;
  }

  if (targetIdx < 0) {
    return { nextBlocks: blocks, removed: null };
  }

  const removed = blocks[targetIdx];
  return {
    nextBlocks: blocks.filter((_, idx) => idx !== targetIdx),
    removed
  };
}

function escapeIcsText(val: string): string {
  return String(val || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatIcsUtcStamp(date: Date): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const min = String(date.getUTCMinutes()).padStart(2, '0');
  const sec = String(date.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}${mm}${dd}T${hh}${min}${sec}Z`;
}

/**
 * Erzeugt eine RFC-5545-konforme .ics-Kalenderdatei mit wöchentlichen Serienterminen
 * (RRULE:FREQ=WEEKLY;BYDAY=MO..SU) für Google Kalender / Samsung Kalender.
 */
function exportWeeklyPlanToIcs(
  blocks: WeeklyPlanBlock[],
  projects: Project[],
  now: Date = new Date()
): string {
  const projMap = new Map<string, string>();
  for (const p of projects || []) {
    projMap.set(p.id, p.name);
  }

  const activeBlocks = (blocks || []).filter((b) => b.enabled !== false);
  const dtStamp = formatIcsUtcStamp(now);
  const todayJsDay = now.getDay();

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NexusFlow//Wochenplan//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Wochenplan'
  ];

  for (const block of activeBlocks) {
    const startMin = parseTimeToMinutes(block.startTime);
    const endMin = parseTimeToMinutes(block.endTime);
    if (startMin === null || endMin === null) continue;

    const targetJsDay = WEEKDAY_TO_JS_DAY[block.weekday];
    const dayOffset = (targetJsDay - todayJsDay + 7) % 7;
    const startDate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + dayOffset,
      0,
      0,
      0,
      0
    );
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

    const byDay = WEEKDAY_TO_ICS_BYDAY[block.weekday] || 'MO';
    const projName = block.projectId ? projMap.get(block.projectId) : undefined;
    const summaryText = projName ? `${block.title} (${projName})` : block.title;

    const descParts: string[] = [];
    if (projName) descParts.push(`Projekt: ${projName}`);
    if (block.targetMode) descParts.push(`Betriebs-Modus: ${MODE_LABELS[block.targetMode]}`);
    if (block.autoQuiet) descParts.push('Ruhezeit: Erinnerungen während Block stumm');
    if (block.notes) descParts.push(`Notiz: ${block.notes}`);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:weekly-${block.id}@nexusflow.local`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART:${formatIcsLocalDateTime(startDate, startMin)}`);
    lines.push(`DTEND:${formatIcsLocalDateTime(endDate, endMin)}`);
    lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${byDay}`);
    lines.push(`SUMMARY:${escapeIcsText(summaryText)}`);
    if (descParts.length > 0) {
      lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

/**
 * Startet den Browser-Download von <exportPrefix>-wochenplan.ics.
 */
export function downloadWeeklyPlanIcs(
  blocks: WeeklyPlanBlock[],
  projects: Project[],
  now: Date = new Date(),
  exportPrefix?: string
): { filename: string; count: number; icsContent: string } {
  const activeCount = (blocks || []).filter((b) => b.enabled !== false).length;
  const icsContent = exportWeeklyPlanToIcs(blocks, projects, now);
  const slug = (exportPrefix || getActiveExportPrefix()).trim() || 'focusos';
  const filename = `${slug}-wochenplan.ics`;

  if (typeof document !== 'undefined') {
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return { filename, count: activeCount, icsContent };
}
