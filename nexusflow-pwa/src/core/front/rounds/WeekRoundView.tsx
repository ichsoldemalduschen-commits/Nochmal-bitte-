import React, { useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown } from 'lucide-react';
import { DESIGN_TOKENS } from '../../../config/designTokens';
import {
  buildWeekPicks,
  countTasksWithoutTheme,
  MIN_TASKS_TO_SORT,
  planningWeekStart,
  WeekPickGroup
} from '../../../services/rounds';
import { formatDayLabel, toDateKey } from '../../../services/weekSchedule';
import { countLabel } from '../../../services/germanCount';
import { InboxList } from '../InboxSheet';
import { NextDaysView } from '../NextDaysView';
import { ThemeSorter } from './ThemeSorter';
import { PickRow, RoundCard, roundPrimaryClass, roundQuietClass } from './RoundParts';
import type { RoundViewProps } from './roundTypes';

type StepId = 'inbox' | 'themes' | 'days' | 'tasks';
const TASKS_PER_GROUP = 5;

const STEP_TEXT: Record<StepId, { title: string; text: string }> = {
  inbox: { title: 'Erst mal Kopf leeren', text: 'Was noch herumliegt, bekommt jetzt einen Platz. Der Rest darf liegen bleiben.' },
  themes: { title: 'Aufgaben sortieren', text: 'Mit Themen kannst du an einem Tag bei einer Sache bleiben.' },
  days: { title: 'So läuft die Woche', text: 'Fällt etwas aus oder kommt etwas dazu? Es gilt nur für den einen Tag.' },
  tasks: { title: 'Was soll diese Woche drankommen?', text: 'Such dir aus, was wirklich zählt. Lieber wenig.' }
};

/** Sonntagsrunde: in wenigen Schritten durch Eingang, Themen, Tage und Aufgaben. Alles freiwillig. */
export const WeekRoundView: React.FC<RoundViewProps> = ({
  projects,
  blocks,
  changes,
  onUpdateChanges,
  googleCalendarCache,
  onSyncGoogleEvents,
  onRegisterUndo,
  onNotify,
  onLeave,
  actions
}) => {
  const [now] = useState(() => new Date());
  const monday = planningWeekStart(now);
  const weekKey = toDateKey(monday);
  // Die Schritte stehen beim Start fest, damit beim Erledigen nichts wegspringt
  const [steps] = useState<StepId[]>(() => [
    ...(actions.inbox.items.length + actions.inbox.memos.length > 0 ? (['inbox'] as StepId[]) : []),
    ...(countTasksWithoutTheme(projects) >= MIN_TASKS_TO_SORT ? (['themes'] as StepId[]) : []),
    'days',
    'tasks'
  ]);
  const [index, setIndex] = useState(0);
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const [showRest, setShowRest] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [index]);

  const step = steps[index];
  const picks = buildWeekPicks(projects, blocks, changes, monday);
  const pickedCount = projects.flatMap((p) => p.tasks).filter((t) => !t.completed && t.plannedWeek === weekKey).length;

  const refreshGoogle = async () => {
    setIsRefreshing(true);
    try {
      await onSyncGoogleEvents?.();
    } catch {
      onNotify('Google Kalender konnte nicht abgerufen werden.');
    } finally {
      setIsRefreshing(false);
    }
  };

  const renderGroup = (group: WeekPickGroup) => {
    const isOpen = openGroups.has(group.id);
    const visible = isOpen ? group.tasks : group.tasks.slice(0, TASKS_PER_GROUP);
    const hidden = group.tasks.length - visible.length;
    return (
      <RoundCard key={group.id} testId="week-pick-group" title={group.title} hint={group.days}>
        {visible.map((item) => {
          const picked = item.task.plannedWeek === weekKey;
          return (
            <PickRow
              key={item.task.id}
              testId={`week-pick-${item.task.id}`}
              item={item}
              picked={picked}
              onToggle={() =>
                actions.onPatchTasks([
                  {
                    projectId: item.project.id,
                    taskId: item.task.id,
                    patch: { plannedWeek: picked ? undefined : weekKey }
                  }
                ])
              }
            />
          );
        })}
        {hidden > 0 && (
          <button
            type="button"
            onClick={() => setOpenGroups((prev) => new Set(prev).add(group.id))}
            className={`${roundQuietClass} -ml-3 flex items-center gap-1.5`}
          >
            <ChevronDown className="w-4 h-4" /> {hidden} mehr
          </button>
        )}
      </RoundCard>
    );
  };

  const isLast = index === steps.length - 1;

  return (
    <div data-testid="week-round-view" className="space-y-4">
      <header className="px-1 space-y-1">
        <p className="text-sm text-[#94A3B8]">
          Schritt {index + 1} von {steps.length} · Woche ab {formatDayLabel(monday)}
        </p>
        <h2 data-testid="week-round-title" className="text-[22px] font-bold text-[#F1F5F9] leading-tight">
          {STEP_TEXT[step].title}
        </h2>
        <p className="text-[15px] text-[#CBD5E1]">{STEP_TEXT[step].text}</p>
      </header>

      {step === 'inbox' && <InboxList {...actions.inbox} />}

      {step === 'themes' &&
        (countTasksWithoutTheme(projects) > 0 ? (
          <ThemeSorter
            projects={projects}
            blocks={blocks}
            userApiKey={actions.userApiKey}
            onApply={actions.onApplyThemes}
          />
        ) : (
          <p className="text-[15px] text-[#CBD5E1] px-1">Alles hat ein Thema.</p>
        ))}

      {step === 'days' && (
        <NextDaysView
          projects={projects}
          blocks={blocks}
          changes={changes}
          onUpdateChanges={onUpdateChanges}
          now={now}
          firstDay={toDateKey(monday) > toDateKey(now) ? monday : undefined}
          googleCalendarCache={googleCalendarCache}
          isRefreshing={isRefreshing}
          onRefreshGoogle={() => void refreshGoogle()}
          onRegisterUndo={onRegisterUndo}
          onNotify={onNotify}
        />
      )}

      {step === 'tasks' && (
        <div className="space-y-3">
          {picks.planned.map(renderGroup)}
          {picks.rest.length > 0 && picks.planned.length > 0 && (
            <button
              type="button"
              data-testid="week-pick-rest"
              aria-expanded={showRest}
              onClick={() => setShowRest((v) => !v)}
              className={`${roundQuietClass} flex items-center gap-1.5`}
            >
              <ChevronDown className={`w-4 h-4 transition-transform ${showRest ? 'rotate-180' : ''}`} />
              Alles andere
            </button>
          )}
          {(showRest || picks.planned.length === 0) && picks.rest.map(renderGroup)}
          {picks.planned.length + picks.rest.length === 0 && (
            <p className="text-[15px] text-[#CBD5E1] px-1">Keine offenen Aufgaben. Schöne Woche!</p>
          )}
          {pickedCount > 0 && (
            <p role="status" data-testid="week-pick-count" className="text-sm text-[#94A3B8] px-1">
              {countLabel(pickedCount, 'Aufgabe', 'Aufgaben')} für die Woche. Sie stehen unter „Heute“ ganz vorn.
            </p>
          )}
        </div>
      )}

      <div className="space-y-1 pt-1">
        <button
          type="button"
          data-testid="week-round-next"
          onClick={() => {
            if (!isLast) {
              setIndex(index + 1);
              return;
            }
            actions.onFinishWeek(weekKey);
            onLeave();
          }}
          className={roundPrimaryClass}
          style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
        >
          {isLast ? 'Fertig, Woche steht' : 'Weiter'}
        </button>
        {index > 0 && (
          <button
            type="button"
            data-testid="week-round-back"
            onClick={() => setIndex(index - 1)}
            className={`${roundQuietClass} flex items-center gap-1.5`}
          >
            <ArrowLeft className="w-4 h-4" /> Zurück
          </button>
        )}
      </div>
    </div>
  );
};

