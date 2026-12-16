import React from 'react';
import { Clock } from 'lucide-react';
import { Project, WeekChange, WeeklyPlanBlock } from '../../types';
import { getActiveWeeklyBlock } from '../../services/weekSchedule';
import {
  formatClock,
  formatHours,
  formatTimer,
  getRunningEntry,
  localDayKey,
  startWork,
  stopWork,
  useTickingNow,
  useWorkTimes,
  workedMinutes,
  workTimeProjects
} from '../../services/workTime';

interface WorkTimeHintProps {
  projects: Project[];
  blocks: WeeklyPlanBlock[];
  changes: WeekChange[];
  onOpen: () => void;
  onNotify?: (msg: string) => void;
}

const ACTION_BTN =
  'min-h-[44px] px-3.5 rounded-xl text-sm font-bold text-white border border-[#3B8B9E]/50 bg-[#163A44] active:scale-95 transition cursor-pointer shrink-0';

/**
 * Schneller Knopf auf Heute: „Kommen“ und „Gehen“, sobald ein Projekt Arbeitszeit eingeschaltet hat.
 * Welches Projekt: das laut Woche gerade dran ist, sonst das zuletzt benutzte, sonst das erste.
 */
export const WorkTimeHint: React.FC<WorkTimeHintProps> = ({ projects, blocks, changes, onOpen, onNotify }) => {
  const [entries, saveEntries] = useWorkTimes();
  const running = getRunningEntry(entries);
  const now = useTickingNow(Boolean(running), 1000);
  const nameOf = (id: string) => projects.find((p) => p.id === id)?.name || 'Arbeit';
  const enabled = workTimeProjects(projects);
  const isEnabled = (id?: string | null) => Boolean(id && enabled.some((p) => p.id === id));

  let suggestProjectId: string | null = null;
  if (!running) {
    const weekProjectId = getActiveWeeklyBlock(blocks, new Date(), changes)?.block.projectId;
    const lastUsed = [...entries].reverse().find((e) => isEnabled(e.projectId))?.projectId;
    suggestProjectId = isEnabled(weekProjectId) ? weekProjectId! : lastUsed || enabled[0]?.id || null;
  }

  if (!running && !suggestProjectId) return null;
  const todayKey = localDayKey(new Date().toISOString());
  const todayMinutes = entries
    .filter((e) => e.end && localDayKey(e.start) === todayKey)
    .reduce((sum, e) => sum + workedMinutes(e), 0);

  return (
    <section
      data-testid="home-worktime"
      className="px-4 py-3 rounded-2xl bg-[#1C2028] border border-white/[0.07] flex items-center justify-between gap-3"
    >
      <button
        type="button"
        onClick={onOpen}
        className="min-w-0 min-h-[44px] flex items-center gap-2 text-left cursor-pointer"
        aria-label="Arbeitszeit öffnen"
      >
        <Clock className={`w-4 h-4 shrink-0 ${running ? 'text-[#E5A93C]' : 'text-[#3B8B9E]'}`} aria-hidden="true" />
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold text-[#F1F5F9] truncate">
            {running ? nameOf(running.projectId) : `Arbeitszeit · ${nameOf(suggestProjectId!)}`}
          </span>
          <span data-testid="home-worktime-label" className="block text-sm text-[#94A3B8] truncate">
            {running
              ? `${running.pauseStartedAt ? 'Pause' : 'seit'} ${formatClock(running.start)} · ${formatTimer(running, now)}`
              : todayMinutes > 0
                ? `Heute schon ${formatHours(todayMinutes)}`
                : 'Noch nicht gestartet'}
          </span>
        </span>
      </button>
      {running ? (
        <button
          type="button"
          data-testid="home-worktime-stop"
          onClick={() => {
            saveEntries(stopWork(entries));
            onNotify?.(`Gehen gespeichert: ${formatHours(workedMinutes(running))}`);
          }}
          className={ACTION_BTN}
        >
          Gehen
        </button>
      ) : (
        <button
          type="button"
          data-testid="home-worktime-start"
          onClick={() => saveEntries(startWork(entries, suggestProjectId!))}
          className={ACTION_BTN}
        >
          Kommen
        </button>
      )}
    </section>
  );
};
