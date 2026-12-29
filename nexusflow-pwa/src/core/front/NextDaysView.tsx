import React, { useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { GoogleCalendarCacheState, Project, WeekChange, WeeklyPlanBlock } from '../../types';
import { resolveProjectThemeColors } from '../../config/brandConfig';
import {
  addDays,
  buildDayTimeline,
  clearDay,
  DayEntry,
  dateToWeekdayId,
  formatDayLabel,
  getDayEntries,
  isDayOff,
  restoreDay,
  setEntryForDay,
  skipEntry,
  toDateKey
} from '../../services/weekSchedule';
import { WeekBlockDraft, WeekBlockForm } from './WeekBlockForm';

interface NextDaysViewProps {
  projects: Project[];
  blocks: WeeklyPlanBlock[];
  changes: WeekChange[];
  onUpdateChanges: (changes: WeekChange[]) => void;
  now: Date;
  /** Erster gezeigter Tag, sonst heute */
  firstDay?: Date;
  /** Fehlt, wenn der Google Kalender nicht eingeschaltet ist */
  googleCalendarCache?: GoogleCalendarCacheState;
  isRefreshing?: boolean;
  onRefreshGoogle?: () => void;
  onRegisterUndo?: (action: { message: string; undo: () => void }) => void;
  onNotify: (msg: string) => void;
  /** Feste Zahl an Tagen ohne Nachladen, etwa ein einzelner Tag auf der Startseite */
  days?: number;
}

const MAX_DAYS = 28;
const buttonClass =
  'min-h-[44px] px-3 rounded-xl text-sm font-semibold bg-[#14171D] text-[#CBD5E1] border border-white/10 active:scale-95 transition cursor-pointer';

/** Die kommenden Tage, wie sie wirklich laufen. Änderungen hier gelten nur für den einen Tag. */
export const NextDaysView: React.FC<NextDaysViewProps> = ({
  projects,
  blocks,
  changes,
  onUpdateChanges,
  now,
  firstDay = now,
  googleCalendarCache,
  isRefreshing,
  onRefreshGoogle,
  onRegisterUndo,
  onNotify,
  days
}) => {
  const [dayCount, setDayCount] = useState(days ?? 7);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [form, setForm] = useState<{ dateKey: string; entry?: DayEntry } | null>(null);

  const change = (next: WeekChange[], message: string) => {
    const before = changes;
    onUpdateChanges(next);
    onRegisterUndo?.({ message, undo: () => onUpdateChanges(before) });
  };

  const save = (dateKey: string, draft: WeekBlockDraft, entry?: DayEntry) => {
    if (!draft.title) {
      onNotify('Wie soll der Eintrag heißen?');
      return;
    }
    const block: WeeklyPlanBlock = {
      id: entry?.block.id ?? `wonce-${Date.now()}`,
      weekday: draft.weekday,
      startTime: draft.startTime,
      endTime: draft.endTime,
      title: draft.title,
      projectId: draft.projectId || undefined,
      theme: draft.theme.trim() || undefined,
      leadMinutes: draft.leadMinutes || undefined,
      takeAlong: draft.takeAlong.trim() || undefined,
      isPrivate: draft.isPrivate || undefined,
      targetMode: draft.targetMode || undefined,
      autoQuiet: draft.autoQuiet,
      notes: draft.notes.trim() || undefined,
      enabled: true,
      updatedAt: new Date().toISOString()
    };
    change(setEntryForDay(changes, dateKey, block, blocks), `„${draft.title}“ gilt nur für diesen Tag`);
    setForm(null);
    setOpenKey(null);
  };

  const renderDay = (date: Date) => {
    const dateKey = toDateKey(date);
    const isToday = dateKey === toDateKey(now);
    const label = formatDayLabel(date);
    const entries = getDayEntries(blocks, changes, date);
    const items = buildDayTimeline(entries, googleCalendarCache?.events || [], date);
    const isChanged = changes.some((c) => c.date === dateKey);

    return (
      <section
        key={dateKey}
        data-testid={`week-day-${dateKey}`}
        className={`p-4 rounded-2xl bg-[#1C2028] border space-y-1 ${
          isToday ? 'border-[#E5A93C]/40' : 'border-white/[0.07]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <h4 className="min-w-0 text-[17px] font-bold text-[#F1F5F9] break-words">
            {isToday ? `Heute, ${label}` : dateKey === toDateKey(addDays(now, 1)) ? `Morgen, ${label}` : label}
          </h4>
          <button
            type="button"
            aria-label={`Nur am ${label} etwas eintragen`}
            data-testid={`week-day-add-${dateKey}`}
            onClick={() => setForm({ dateKey })}
            className="w-11 h-11 shrink-0 rounded-2xl bg-[#14171D] text-[#3B8B9E] border border-white/10 flex items-center justify-center active:scale-95 transition cursor-pointer"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>

        {items.length === 0 && (
          <p className="text-[15px] text-[#94A3B8]">
            {isDayOff(changes, dateKey) ? 'Frei' : 'Nichts Festes'}
          </p>
        )}

        {items.map((item) => {
          const entry = entries.find((e) => e.block.id === item.id);
          const project = projects.find((p) => p.id === entry?.block.projectId);
          const rowKey = `${dateKey}:${item.id}`;
          const isOpen = openKey === rowKey;
          const content = (
            <>
              <span className="w-[104px] whitespace-nowrap shrink-0 text-sm tabular-nums text-[#E5A93C] pt-0.5">
                {item.time}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium text-[#F1F5F9] leading-snug break-words">
                  {item.title}
                </span>
                {project && (
                  <span
                    className="block text-sm break-words text-[#CBD5E1] border-l-2 pl-2 mt-0.5"
                    style={{ borderColor: resolveProjectThemeColors(project, project.domain).primary }}
                  >
                    {project.name}
                  </span>
                )}
                {item.hint && <span className="block text-sm text-[#CBD5E1] break-words">{item.hint}</span>}
                {entry?.once && <span className="block text-sm text-[#94A3B8]">nur dieses Mal</span>}
              </span>
            </>
          );
          if (!entry) {
            return (
              <div key={item.id} data-testid="weekly-plan-gcal-event-item" className="flex gap-3 py-2.5">
                {content}
              </div>
            );
          }
          return (
            <div key={item.id}>
              <button
                type="button"
                data-testid="week-day-entry"
                aria-expanded={isOpen}
                onClick={() => setOpenKey(isOpen ? null : rowKey)}
                className="w-full min-h-[44px] py-2.5 flex gap-3 text-left cursor-pointer"
              >
                {content}
              </button>
              {isOpen && (
                <div className="flex gap-2 pb-2">
                  <button
                    type="button"
                    data-testid="week-entry-edit"
                    onClick={() => setForm({ dateKey, entry })}
                    className={buttonClass}
                  >
                    Ändern
                  </button>
                  <button
                    type="button"
                    data-testid="week-entry-skip"
                    onClick={() => {
                      change(skipEntry(changes, dateKey, entry), `„${entry.block.title}“ fällt aus`);
                      setOpenKey(null);
                    }}
                    className={buttonClass}
                  >
                    Fällt aus
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {form?.dateKey === dateKey ? (
          <WeekBlockForm
            key={form.entry?.block.id ?? 'new'}
            heading={`Nur am ${label}`}
            saveLabel="Nur für diesen Tag"
            block={form.entry?.block}
            defaultWeekday={dateToWeekdayId(date)}
            singleDay
            projects={projects}
            now={now}
            onSave={(draft) => save(dateKey, draft, form.entry)}
            onCancel={() => setForm(null)}
          />
        ) : (
          (entries.length > 0 || isChanged) && (
            <div className="flex flex-wrap gap-2 pt-2">
              {entries.length > 0 && (
                <button
                  type="button"
                  data-testid={`week-day-free-${dateKey}`}
                  onClick={() => change(clearDay(changes, dateKey), `${label} ist frei`)}
                  className={buttonClass}
                >
                  Tag frei machen
                </button>
              )}
              {isChanged && (
                <button
                  type="button"
                  data-testid={`week-day-restore-${dateKey}`}
                  onClick={() => change(restoreDay(changes, dateKey), `${label} läuft wieder wie immer`)}
                  className={buttonClass}
                >
                  Wieder wie immer
                </button>
              )}
            </div>
          )
        )}
      </section>
    );
  };

  return (
    <div data-testid="next-days-view" className="space-y-3">
      {Array.from({ length: dayCount }, (_, i) => addDays(firstDay, i)).map(renderDay)}

      {!days && dayCount < MAX_DAYS && (
        <button
          type="button"
          data-testid="week-more-days"
          onClick={() => setDayCount((n) => n + 7)}
          className={`${buttonClass} w-full min-h-[48px]`}
        >
          Noch eine Woche
        </button>
      )}

      {!days && googleCalendarCache && (
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-sm text-[#94A3B8] min-w-0">
            Google Kalender
            {googleCalendarCache.lastSyncedAt
              ? `, Stand ${new Date(googleCalendarCache.lastSyncedAt).toLocaleTimeString('de-DE', {
                  hour: '2-digit',
                  minute: '2-digit'
                })}`
              : ', noch nicht geladen'}
          </span>
          <button
            type="button"
            data-testid="weekly-plan-gcal-refresh-btn"
            disabled={isRefreshing}
            onClick={onRefreshGoogle}
            className={`${buttonClass} flex items-center gap-1.5 shrink-0 disabled:opacity-50`}
          >
            <RefreshCw className={`w-4 h-4 text-[#3B8B9E] ${isRefreshing ? 'animate-spin' : ''}`} />
            Aktualisieren
          </button>
        </div>
      )}
    </div>
  );
};
