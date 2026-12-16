import React from 'react';
import { Clock } from 'lucide-react';
import { Project, WeekChange, WeeklyPlanBlock } from '../../types';
import { getActiveWeeklyBlock } from '../../services/weekSchedule';
import {
  formatClock,
  formatHours,
  getRunningEntry,
  localDayKey,
  startWork,
  stopWork,
  useTickingNow,
  useWorkTimes,
  workedMinutes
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
 * Kleiner Hinweis auf Heute: zeigt eine laufende Arbeitszeit mit „Gehen“.
 * Läuft keine, aber laut Woche gerade ein Projekt, für das schon Zeiten erfasst wurden,
 * bietet er „Kommen“ an. Sonst bleibt er weg.
 */
export const WorkTimeHint: React.FC<WorkTimeHintProps> = ({ projects, blocks, changes, onOpen, onNotify }) => {
  const [entries, saveEntries] = useWorkTimes();
  const running = getRunningEntry(entries);
  const now = useTickingNow(Boolean(running));
  const nameOf = (id: string) => projects.find((p) => p.id === id)?.name || 'Arbeit';

  let suggestProjectId: string | null = null;
  if (!running) {
    const projectId = getActiveWeeklyBlock(blocks, new Date(), changes)?.block.projectId;
    const today = localDayKey(new Date().toISOString());
    const trackedBefore = projectId ? entries.some((e) => e.projectId === projectId) : false;
    const doneToday = entries.some((e) => e.projectId === projectId && localDayKey(e.start) === today);
    if (projectId && trackedBefore && !doneToday && projects.some((p) => p.id === projectId && !p.archived)) {
      suggestProjectId = projectId;
    }
  }

  if (!running && !suggestProjectId) return null;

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
            {running ? nameOf(running.projectId) : `${nameOf(suggestProjectId!)} laut Woche`}
          </span>
          <span data-testid="home-worktime-label" className="block text-sm text-[#94A3B8] truncate">
            {running
              ? `${running.pauseStartedAt ? 'Pause' : 'seit'} ${formatClock(running.start)} · ${formatHours(workedMinutes(running, now))}`
              : 'Zeit noch nicht gestartet'}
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
