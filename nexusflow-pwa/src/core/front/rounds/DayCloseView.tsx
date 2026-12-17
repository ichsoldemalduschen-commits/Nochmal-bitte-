import React, { useState } from 'react';
import { DESIGN_TOKENS } from '../../../config/designTokens';
import { listDoneToday, listOpenToday } from '../../../services/rounds';
import {
  addDays,
  buildDayTimeline,
  getDayEntries,
  isDayOff,
  toDateKey,
  TodayTask
} from '../../../services/weekSchedule';
import { PickRow, RoundCard, roundPrimaryClass, roundQuietClass } from './RoundParts';
import type { RoundViewProps } from './roundTypes';

/** Tagesabschluss: würdigen, einen Blick auf morgen, Kopf leeren, Feierabend. */
export const DayCloseView: React.FC<RoundViewProps> = ({
  projects,
  blocks,
  changes,
  googleCalendarCache,
  onLeave,
  actions
}) => {
  const [now] = useState(() => new Date());
  const tomorrow = addDays(now, 1);
  const tomorrowKey = toDateKey(tomorrow);
  // Die Liste bleibt stehen, auch wenn unterwegs etwas abgehakt wird
  const [openIds] = useState(() =>
    listOpenToday(projects, blocks, changes, now).map(({ project, task }) => `${project.id}/${task.id}`)
  );
  const [thought, setThought] = useState('');
  const [savedThoughts, setSavedThoughts] = useState(0);
  const [quiet, setQuiet] = useState(false);

  const openToday: TodayTask[] = projects.flatMap((project) =>
    project.tasks.filter((t) => openIds.includes(`${project.id}/${t.id}`)).map((task) => ({ project, task }))
  );
  const done = listDoneToday(projects, now).filter(
    ({ project, task }) => !openIds.includes(`${project.id}/${task.id}`)
  );
  const tomorrowItems = buildDayTimeline(
    getDayEntries(blocks, changes, tomorrow),
    googleCalendarCache?.events || [],
    tomorrow
  );

  const saveThought = () => {
    if (!thought.trim()) return;
    actions.onCaptureThought(thought.trim());
    setThought('');
    setSavedThoughts((n) => n + 1);
  };

  return (
    <div data-testid="day-close-view" className="space-y-4">
      <header className="px-1 space-y-1">
        <h2 className="text-[22px] font-bold text-[#F1F5F9] leading-tight">Feierabend</h2>
        <p className="text-[15px] text-[#CBD5E1]">Kurz sortieren, dann ist Schluss für heute.</p>
      </header>

      <RoundCard testId="day-close-done" title="Geschafft" hint={done.length > 0 ? String(done.length) : ''}>
        {done.length > 0 ? (
          <ul className="space-y-1.5">
            {done.map(({ project, task }) => (
              <li key={`${project.id}/${task.id}`} className="text-[15px] text-[#CBD5E1] break-words">
                {task.title}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[15px] text-[#CBD5E1]">Nicht alles, was zählt, hat einen Haken.</p>
        )}
      </RoundCard>

      {openToday.length > 0 && (
        <RoundCard testId="day-close-open" title="Heute noch offen">
          <p className="text-sm text-[#94A3B8]">Doch erledigt? Antippen. Der Rest bleibt einfach liegen.</p>
          {openToday.map((item) => {
            const { project, task } = item;
            const forTomorrow = task.plannedDay === tomorrowKey;
            return (
              <div key={`${project.id}/${task.id}`} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <PickRow
                    testId={`day-close-task-${task.id}`}
                    item={item}
                    picked={task.completed}
                    faded={task.completed}
                    detail={project.name}
                    onToggle={() => actions.onToggleTask(project.id, task.id)}
                  />
                </div>
                {!task.completed && (
                  <button
                    type="button"
                    data-testid={`day-close-tomorrow-${task.id}`}
                    aria-pressed={forTomorrow}
                    onClick={() =>
                      actions.onPatchTasks([
                        {
                          projectId: project.id,
                          taskId: task.id,
                          patch: { plannedDay: forTomorrow ? undefined : tomorrowKey }
                        }
                      ])
                    }
                    className={`min-h-[44px] px-3 shrink-0 rounded-xl text-sm font-semibold border active:scale-95 transition cursor-pointer ${
                      forTomorrow
                        ? 'text-[#F1F5F9] border-[#E5A93C]/60 bg-[#252A34]'
                        : 'text-[#CBD5E1] border-white/10 bg-[#14171D]'
                    }`}
                  >
                    Morgen
                  </button>
                )}
              </div>
            );
          })}
        </RoundCard>
      )}

      <RoundCard testId="day-close-tomorrow" title="Morgen">
        {tomorrowItems.length > 0 ? (
          tomorrowItems.map((item) => (
            <div key={`${item.id}-${item.time}`} className="flex gap-3 min-w-0">
              <span className="w-[104px] whitespace-nowrap shrink-0 text-sm tabular-nums text-[#E5A93C] pt-px">
                {item.time}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium text-[#F1F5F9] break-words">{item.title}</span>
                {item.hint && <span className="block text-sm text-[#CBD5E1] break-words">{item.hint}</span>}
              </span>
            </div>
          ))
        ) : (
          <p className="text-[15px] text-[#CBD5E1]">{isDayOff(changes, tomorrowKey) ? 'Frei' : 'Nichts Festes'}</p>
        )}
      </RoundCard>

      <RoundCard title="Noch was im Kopf?">
        <textarea
          aria-label="Gedanke für den Eingang"
          data-testid="day-close-thought"
          value={thought}
          rows={2}
          onChange={(e) => setThought(e.target.value)}
          placeholder="Hier ablegen, morgen sieht es anders aus"
          className="w-full min-h-[64px] px-3 py-2.5 rounded-xl bg-[#14171D] border border-white/10 text-[#F1F5F9] text-[15px]"
        />
        {(thought.trim() || savedThoughts > 0) && (
          <div className="flex items-center justify-between gap-2">
            <span role="status" className="text-sm text-[#94A3B8]">
              {savedThoughts > 0 && !thought.trim() ? 'Liegt im Eingang.' : ''}
            </span>
            {thought.trim() && (
              <button type="button" data-testid="day-close-thought-save" onClick={saveThought} className={roundQuietClass}>
                In den Eingang
              </button>
            )}
          </div>
        )}
      </RoundCard>

      <label className="min-h-[44px] px-1 flex items-center gap-3 text-[15px] text-[#CBD5E1] cursor-pointer">
        <input
          type="checkbox"
          data-testid="day-close-quiet"
          checked={quiet}
          onChange={(e) => setQuiet(e.target.checked)}
          className="w-5 h-5 accent-[#3B8B9E] [color-scheme:dark]"
        />
        Bis morgen 7 Uhr nichts mehr melden
      </label>

      <div className="space-y-1">
        <button
          type="button"
          data-testid="day-close-finish"
          onClick={() => {
            saveThought();
            actions.onCloseDay(quiet);
            onLeave();
          }}
          className={roundPrimaryClass}
          style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
        >
          Feierabend
        </button>
      </div>
    </div>
  );
};
