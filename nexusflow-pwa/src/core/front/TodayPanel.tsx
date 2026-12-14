import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronDown, ChevronRight, Zap } from 'lucide-react';
import { GoogleCalendarEventItem, Project, SchubsRun, TaskItem, WeekChange, WeeklyPlanBlock } from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { resolveProjectThemeColors } from '../../config/brandConfig';
import { CHECK_GLOW_MS } from '../../config/runtimeConfig';
import { triggerHapticFeedback } from '../../services/storage';
import { formatReminderBadge } from '../../services/cloudSyncAndPush';
import {
  addDays,
  buildDayTimeline,
  DayEntry,
  formatDayLabel,
  getActiveWeeklyBlock,
  getDayEntries,
  isDayOff,
  parseTimeToMinutes,
  pickTodayTasks,
  TimelineItem,
  toDateKey,
  TodayTask
} from '../../services/weekSchedule';
import { isDayCloseDue, isWeekRoundDue, RoundContext } from '../../services/rounds';

/** Wie viele Aufgaben „Heute“ zeigt, ohne dass man aufklappt */
const TASKS_AT_A_GLANCE = 3;
/** Ab dann lohnt der Blick auf morgen */
const TOMORROW_FROM_HOUR = 16;

interface TodayPanelProps {
  projects: Project[];
  blocks: WeeklyPlanBlock[];
  changes: WeekChange[];
  googleEvents: GoogleCalendarEventItem[];
  onToggleTask: (projectId: string, taskId: string) => void;
  onOpenTask: (project: Project, task: TaskItem) => void;
  onOpenWeek: () => void;
  /** Fehlt, wenn Sonntagsrunde und Tagesabschluss ausgeschaltet sind */
  roundSettings?: Pick<RoundContext, 'rounds' | 'roundTime' | 'feierabendTime'>;
  onOpenRound: (round: 'week-round' | 'day-close') => void;
  schubsRun?: SchubsRun | null;
  onOpenSchubs: () => void;
  onRegisterUndo: (action: { message: string; undo: () => void }) => void;
}

const Timeline: React.FC<{ items: TimelineItem[]; testId: string; title: string }> = ({
  items,
  testId,
  title
}) => (
  <div data-testid={testId} className="space-y-2">
    <h3 className="text-sm font-semibold text-[#94A3B8]">{title}</h3>
    {items.map((item) => (
      <div key={`${item.id}-${item.time}`} className="flex gap-3 min-w-0">
        <span className="w-[104px] whitespace-nowrap shrink-0 text-sm font-mono text-[#E5A93C] pt-px">{item.time}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium text-[#F1F5F9] leading-snug break-words">
            {item.title}
          </span>
          {item.hint && <span className="block text-sm text-[#CBD5E1] break-words">{item.hint}</span>}
        </span>
      </div>
    ))}
  </div>
);

/** Heute: was läuft, höchstens drei Aufgaben dazu und was noch kommt. */
export const TodayPanel: React.FC<TodayPanelProps> = ({
  projects,
  blocks,
  changes,
  googleEvents,
  onToggleTask,
  onOpenTask,
  onOpenWeek,
  roundSettings,
  onOpenRound,
  schubsRun,
  onOpenSchubs,
  onRegisterUndo
}) => {
  const [now, setNow] = useState(() => new Date());
  const [showAll, setShowAll] = useState(false);
  const [glowId, setGlowId] = useState<string | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const dayOff = isDayOff(changes, toDateKey(now));
  const active = getActiveWeeklyBlock(blocks, now, changes)?.block || null;
  const entries: DayEntry[] = getDayEntries(blocks, changes, now);
  const next =
    entries.find(({ block }) => (parseTimeToMinutes(block.startTime) ?? 0) > nowMin)?.block || null;

  const tasks = useMemo(
    () => pickTodayTasks(projects, active || next, now),
    [projects, active, next, now]
  );
  const dueCount = tasks.filter(({ task }) => task.reminderAt?.trim()).length;
  const glance = dayOff ? Math.min(dueCount, TASKS_AT_A_GLANCE) : TASKS_AT_A_GLANCE;
  const visibleTasks = showAll ? tasks : tasks.slice(0, glance);
  const restCount = tasks.length - glance;

  const later = buildDayTimeline(entries, googleEvents, now).filter(
    (item) => item.endMin > nowMin && item.id !== active?.id
  );
  const tomorrow = addDays(now, 1);
  const tomorrowItems =
    now.getHours() >= TOMORROW_FROM_HOUR
      ? buildDayTimeline(getDayEntries(blocks, changes, tomorrow), googleEvents, tomorrow)
      : [];

  const complete = ({ project, task }: TodayTask) => {
    if (glowId) return;
    triggerHapticFeedback([15, 40, 20]);
    setGlowId(task.id);
    window.setTimeout(() => {
      setGlowId(null);
      onToggleTask(project.id, task.id);
      onRegisterUndo({
        message: `„${task.title}“ erledigt`,
        undo: () => onToggleTask(project.id, task.id)
      });
    }, CHECK_GLOW_MS);
  };

  const dueRound = !roundSettings
    ? null
    : isWeekRoundDue(roundSettings.rounds, now, roundSettings.roundTime)
      ? 'week-round'
      : isDayCloseDue({ ...roundSettings, blocks, changes, projects }, now)
        ? 'day-close'
        : null;

  const headline = active
    ? active.title
    : dayOff
      ? 'Heute ist frei'
      : next
        ? `${next.startTime} ${next.title}`
        : entries.length > 0
          ? 'Nichts Festes mehr heute'
          : 'Heute nichts Festes';
  const subline = active
    ? [`bis ${active.endTime} Uhr`, active.theme && `Thema ${active.theme}`].filter(Boolean).join(' · ')
    : next
      ? ['kommt als Nächstes', next.theme && `Thema ${next.theme}`].filter(Boolean).join(' · ')
      : dayOff
        ? 'Alles andere wartet, bis du wieder magst.'
        : '';

  const runLeft = schubsRun ? Math.ceil((Date.parse(schubsRun.endsAt) - now.getTime()) / 60_000) : 0;

  return (
    <section
      data-testid="today-panel"
      className="rounded-3xl border p-4 space-y-4 shadow-lg"
      style={{ backgroundColor: DESIGN_TOKENS.surface, borderColor: DESIGN_TOKENS.borderSubtle }}
    >
      <button
        type="button"
        data-testid="today-now"
        onClick={onOpenWeek}
        className="w-full min-h-[44px] flex items-center gap-3 text-left active:scale-[0.99] transition cursor-pointer"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-[#94A3B8]">{formatDayLabel(now)}</span>
          <span className="block text-[22px] font-bold text-[#F1F5F9] leading-tight break-words mt-0.5">
            {headline}
          </span>
          {subline && (
            <span
              className={`block text-[15px] mt-1 break-words ${active ? 'text-[#E5A93C] font-semibold' : 'text-[#CBD5E1]'}`}
            >
              {subline}
            </span>
          )}
        </span>
        <ChevronRight className="w-5 h-5 text-[#94A3B8] shrink-0" aria-hidden="true" />
      </button>

      {dueRound && (
        <button
          type="button"
          data-testid={`today-${dueRound}`}
          onClick={() => onOpenRound(dueRound)}
          className="w-full min-h-[48px] px-4 rounded-2xl text-[15px] font-bold text-white border border-[#3B8B9E]/40 active:scale-[0.98] transition cursor-pointer"
          style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
        >
          {dueRound === 'week-round' ? 'Sonntagsrunde starten' : 'Tag abschließen'}
        </button>
      )}

      {blocks.length === 0 && googleEvents.length === 0 && (
        <button
          type="button"
          data-testid="today-setup-week"
          onClick={onOpenWeek}
          className="w-full min-h-[48px] px-4 rounded-2xl bg-[#14171D] border border-white/10 flex items-center gap-3 text-left active:scale-[0.99] transition cursor-pointer"
        >
          <CalendarDays className="w-5 h-5 text-[#3B8B9E] shrink-0" aria-hidden="true" />
          <span className="text-sm font-medium text-[#F1F5F9]">Deine Grundwoche einrichten</span>
        </button>
      )}

      {visibleTasks.length > 0 && (
        <div data-testid="today-tasks" className="space-y-1">
          {visibleTasks.map((item) => {
            const { project, task } = item;
            const color = resolveProjectThemeColors(project, project.domain).primary;
            const details = [
              task.reminderAt ? formatReminderBadge(task.reminderAt) : '',
              project.id === active?.projectId ? '' : project.name,
              active?.theme && task.assemblyGroup === active.theme ? '' : task.assemblyGroup || ''
            ].filter(Boolean);
            return (
              <div key={task.id} data-testid={`today-task-${task.id}`} className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={`„${task.title}“ abhaken`}
                  onClick={() => complete(item)}
                  className="w-11 h-11 -ml-2 shrink-0 flex items-center justify-center cursor-pointer"
                >
                  <span
                    className="w-6 h-6 rounded-lg border flex items-center justify-center transition"
                    style={{
                      borderColor: color,
                      backgroundColor: glowId === task.id ? color : 'transparent'
                    }}
                  >
                    {glowId === task.id && <Check className="w-4 h-4 text-white stroke-[3]" />}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenTask(project, task)}
                  className="min-w-0 flex-1 min-h-[48px] py-1.5 text-left cursor-pointer"
                >
                  <span className="block text-[17px] font-semibold text-[#F1F5F9] leading-snug break-words">
                    {task.title}
                  </span>
                  {details.length > 0 && (
                    <span className="block text-sm text-[#94A3B8] truncate">{details.join(' · ')}</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {(restCount > 0 || showAll) && (
        <button
          type="button"
          data-testid="today-more"
          aria-expanded={showAll}
          onClick={() => setShowAll((v) => !v)}
          className="min-h-[44px] px-3 -mx-1 rounded-xl text-sm font-semibold text-[#3B8B9E] flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${showAll ? 'rotate-180' : ''}`} />
          {showAll ? 'Weniger' : `${restCount} mehr`}
        </button>
      )}

      {later.length > 0 && <Timeline items={later} testId="today-timeline" title="Heute noch" />}
      {tomorrowItems.length > 0 && (
        <Timeline items={tomorrowItems} testId="today-tomorrow" title="Morgen" />
      )}

      <button
        type="button"
        data-testid="today-schubs"
        onClick={onOpenSchubs}
        className="w-full min-h-[48px] px-4 rounded-2xl bg-[#14171D] border border-white/10 flex items-center gap-3 text-left active:scale-[0.99] transition cursor-pointer"
      >
        <Zap className="w-5 h-5 text-[#E5A93C] shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[#F1F5F9]">
          {schubsRun ? schubsRun.title : 'Schubs mich'}
        </span>
        {schubsRun && (
          <span className="shrink-0 text-sm text-[#E5A93C]">{runLeft > 0 ? `noch ${runLeft} Min.` : 'Wie lief’s?'}</span>
        )}
      </button>
    </section>
  );
};
