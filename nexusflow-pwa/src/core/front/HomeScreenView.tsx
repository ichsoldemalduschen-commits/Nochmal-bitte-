import React from 'react';
import { Mail, Moon, Settings } from 'lucide-react';
import {
  BanditUserPreferences,
  CompanionOperatingMode,
  GoogleCalendarEventItem,
  Project,
  SchubsRun,
  RoundsState,
  TaskItem,
  WeekChange,
  WeeklyPlanBlock
} from '../../types';
import { formatDayLabel } from '../../services/weekSchedule';
import { TodayDeck } from './TodayDeck';
import type { AppDeckMiniAppId } from './MiniAppGrid';
import { PageHeader } from './PageHeader';
import { WorkTimeHint } from './WorkTimeHint';

export interface HomeScreenViewProps {
  allProjects: Project[];
  prefs: BanditUserPreferences;
  coldStartPulseActive?: boolean;
  weeklyPlanBlocks: WeeklyPlanBlock[];
  weekChanges: WeekChange[];
  onUpdateWeekChanges?: (changes: WeekChange[]) => void;
  onNotify: (msg: string) => void;
  googleEvents: GoogleCalendarEventItem[];
  /** Gedanken, die noch keinen Platz haben */
  inboxCount?: number;
  onOpenInbox?: () => void;
  rounds?: RoundsState;
  onToggleTask: (projectId: string, taskId: string) => void;
  onOpenTask: (project: Project, task: TaskItem) => void;
  onOpenProject: (project: Project) => void;
  /** Foto, Notiz, Einkauf, Beleg auf der Heute-Karte */
  onRegisterUndo: (action: { message: string; undo: () => void }) => void;
  onOpenMiniApp: (appId: AppDeckMiniAppId) => void;
  schubsRun?: SchubsRun | null;
  onOpenSchubs: () => void;
  onOpenZentrale: () => void;
  /** Feierabend und Ruhe beenden oder verlängern; der Hinweis steht nur, solange einer davon läuft */
  onChangeCompanionMode?: (mode: CompanionOperatingMode) => void;
  onSetQuietUntilIso?: (iso: string) => void;
}

const QUIET_CHIP =
  'min-h-[44px] px-3 rounded-xl text-sm font-semibold bg-[#14171D] text-[#F1F5F9] border border-white/10 active:scale-95 transition cursor-pointer';

/** Startseite: Heute als Kartenstapel. Einkauf, Projekte und Werkzeuge liegen in der Leiste unten. */
export const HomeScreenView: React.FC<HomeScreenViewProps> = ({
  allProjects,
  prefs,
  coldStartPulseActive = false,
  weeklyPlanBlocks,
  weekChanges,
  onUpdateWeekChanges,
  onNotify,
  googleEvents,
  inboxCount = 0,
  onOpenInbox,
  rounds,
  onToggleTask,
  onOpenTask,
  onOpenProject,
  onRegisterUndo,
  onOpenMiniApp,
  schubsRun,
  onOpenSchubs,
  onOpenZentrale,
  onChangeCompanionMode,
  onSetQuietUntilIso
}) => {
  const isFeierabend = prefs.companionMode === 'feierabend';
  const quietMs = prefs.quietUntilIso ? Date.parse(prefs.quietUntilIso) : NaN;
  const isQuiet = Number.isFinite(quietMs) && Date.now() < quietMs;
  const quietLabel = isQuiet
    ? new Date(quietMs).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
    : '';
  const setQuietHours = (hours: number) =>
    onSetQuietUntilIso?.(new Date(Date.now() + hours * 60 * 60 * 1000).toISOString());
  const setQuietTomorrow = () => {
    const target = new Date();
    if (target.getHours() >= 7) target.setDate(target.getDate() + 1);
    target.setHours(7, 0, 0, 0);
    onSetQuietUntilIso?.(target.toISOString());
  };

  return (
    <div data-testid="home-screen-view" className="space-y-5 animate-fadeIn">
      <PageHeader
        titleTestId="home-title"
        titleAttributes={{ 'data-cold-pulse': coldStartPulseActive ? 'active' : 'settled' }}
        titleClassName={coldStartPulseActive ? 'nf-cold-start-emblem' : ''}
        title={
          <>
            <span>Heist</span>
            <span data-testid="home-date" className="text-base font-medium text-[#94A3B8] truncate">
              {formatDayLabel(new Date()).split(',')[0]},{' '}
              {new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}
            </span>
          </>
        }
        actions={
          <>
            <button
              type="button"
              data-testid="home-inbox-btn"
              aria-label={inboxCount > 0 ? `Eingang, ${inboxCount} offen` : 'Eingang'}
              onClick={onOpenInbox}
              className="relative w-11 h-11 rounded-2xl text-[#CBD5E1] hover:bg-white/5 flex items-center justify-center active:scale-95 transition cursor-pointer"
            >
              <Mail className="w-6 h-6" aria-hidden="true" />
              {inboxCount > 0 && (
                <span className="absolute top-1.5 right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-[#E5A93C] text-xs font-bold text-[#14171D] flex items-center justify-center">
                  <span className="sr-only">Eingang · </span>
                  {inboxCount}
                </span>
              )}
            </button>
            <button
              type="button"
              data-testid="home-zentrale-btn"
              aria-label="Zu den Einstellungen"
              onClick={onOpenZentrale}
              className="w-11 h-11 rounded-2xl text-[#CBD5E1] hover:bg-white/5 flex items-center justify-center active:scale-95 transition cursor-pointer"
            >
              <Settings className="w-6 h-6" aria-hidden="true" />
            </button>
          </>
        }
      />

      {(isFeierabend || isQuiet) && (
        <section
          data-testid="quiet-controls"
          className="px-4 py-3 rounded-2xl bg-[#1C2028] border border-white/[0.07] space-y-2.5"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="flex flex-wrap items-center gap-x-2 text-[15px] font-semibold text-[#F1F5F9]">
              <Moon className="w-4 h-4 text-[#3B8B9E] shrink-0" aria-hidden="true" />
              {isFeierabend ? 'Feierabend' : 'Ruhe'}
              {isQuiet && (
                <span data-testid="quiet-status-label" className="text-sm font-medium text-[#94A3B8]">
                  Ruhe bis {quietLabel}
                </span>
              )}
            </span>
            {isFeierabend && onChangeCompanionMode && (
              <button
                type="button"
                data-testid="feierabend-end-btn"
                onClick={() => onChangeCompanionMode('workshop')}
                className="min-h-[44px] px-3.5 rounded-xl text-sm font-bold text-white border border-[#3B8B9E]/50 bg-[#163A44] active:scale-95 transition cursor-pointer shrink-0"
              >
                Beenden
              </button>
            )}
          </div>
          {onSetQuietUntilIso && (
            <div className="flex flex-wrap gap-2">
              {isQuiet ? (
                <button type="button" data-testid="quiet-end-btn" onClick={() => onSetQuietUntilIso('')} className={QUIET_CHIP}>
                  Ruhe beenden
                </button>
              ) : (
                <>
                  <button type="button" data-testid="quiet-10h-btn" onClick={() => setQuietHours(10)} className={QUIET_CHIP}>
                    10 Std. Ruhe
                  </button>
                  <button type="button" data-testid="quiet-tomorrow-btn" onClick={setQuietTomorrow} className={QUIET_CHIP}>
                    Bis morgen 07:00
                  </button>
                </>
              )}
            </div>
          )}
        </section>
      )}

      <WorkTimeHint
        projects={allProjects}
        blocks={weeklyPlanBlocks}
        changes={weekChanges}
        onOpen={() => onOpenMiniApp('worktime')}
      />

      <TodayDeck
        projects={allProjects}
        blocks={weeklyPlanBlocks}
        changes={weekChanges}
        onUpdateChanges={onUpdateWeekChanges}
        onNotify={onNotify}
        googleEvents={googleEvents}
        onToggleTask={onToggleTask}
        onOpenTask={onOpenTask}
        onOpenProject={onOpenProject}
        onOpenWeek={() => onOpenMiniApp('weekly-plan')}
        roundSettings={
          rounds && prefs.roundsEnabled !== false
            ? {
                rounds,
                roundTime: prefs.weekRoundTime || '18:00',
                feierabendTime: prefs.feierabendAutoTime || ''
              }
            : undefined
        }
        onOpenRound={onOpenMiniApp}
        schubsRun={schubsRun}
        onOpenSchubs={onOpenSchubs}
        onRegisterUndo={onRegisterUndo}
      />
    </div>
  );
};
