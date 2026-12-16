import React, { useMemo } from 'react';
import { Mail, Menu, Settings } from 'lucide-react';
import {
  AppFeedbackEntry,
  BanditUserPreferences,
  ForemanProposal,
  GoogleCalendarEventItem,
  InventoryItem,
  Project,
  SchubsRun,
  RoundsState,
  SmartHomeSwitchItem,
  TaskItem,
  WeekChange,
  WeeklyPlanBlock
} from '../../types';
import { formatDayLabel } from '../../services/weekSchedule';
import { TodayDeck, TodayTool } from './TodayDeck';
import {
  AppDeckMiniAppId,
  MiniAppGrid,
  buildMiniAppCards,
  useMiniAppCounts
} from './MiniAppGrid';

export interface HomeScreenViewProps {
  allProjects: Project[];
  prefs: BanditUserPreferences;
  coldStartPulseActive?: boolean;
  appFeedbackLog: AppFeedbackEntry[];
  inventoryItems: InventoryItem[];
  weeklyPlanBlocks: WeeklyPlanBlock[];
  weekChanges: WeekChange[];
  googleEvents: GoogleCalendarEventItem[];
  foremanProposals: ForemanProposal[];
  smartHomeSwitches: SmartHomeSwitchItem[];
  /** Gedanken, die noch keinen Platz haben */
  inboxCount?: number;
  onOpenInbox?: () => void;
  rounds?: RoundsState;
  onToggleTask: (projectId: string, taskId: string) => void;
  onOpenTask: (project: Project, task: TaskItem) => void;
  onOpenProject: (project: Project) => void;
  /** Foto, Notiz, Einkauf, Beleg auf der Heute-Karte */
  onTodayTool: (tool: TodayTool, project?: Project, photo?: File) => void;
  onRegisterUndo: (action: { message: string; undo: () => void }) => void;
  onOpenMiniApp: (appId: AppDeckMiniAppId) => void;
  schubsRun?: SchubsRun | null;
  onOpenSchubs: () => void;
  onOpenZentrale: () => void;
  onOpenDrawer: () => void;
}

/** Startseite: Heute als Kartenstapel, darunter Einkauf, Projekte, Woche und die eingeschalteten Werkzeuge. */
export const HomeScreenView: React.FC<HomeScreenViewProps> = ({
  allProjects,
  prefs,
  coldStartPulseActive = false,
  appFeedbackLog,
  inventoryItems,
  weeklyPlanBlocks,
  weekChanges,
  googleEvents,
  foremanProposals,
  smartHomeSwitches,
  inboxCount = 0,
  onOpenInbox,
  rounds,
  onToggleTask,
  onOpenTask,
  onOpenProject,
  onTodayTool,
  onRegisterUndo,
  onOpenMiniApp,
  schubsRun,
  onOpenSchubs,
  onOpenZentrale,
  onOpenDrawer
}) => {
  const { receiptCount, dossierCount } = useMiniAppCounts();

  const miniAppCards = useMemo(
    () =>
      buildMiniAppCards({
        allProjects,
        prefs,
        appFeedbackLog,
        inventoryItems,
        weeklyPlanBlocks,
        weekChanges,
        foremanProposals,
        smartHomeSwitches,
        receiptCount,
        dossierCount
      }).filter((card) => !prefs.hiddenTools?.includes(card.id)),
    [
      allProjects,
      prefs,
      appFeedbackLog,
      inventoryItems,
      weeklyPlanBlocks,
      weekChanges,
      foremanProposals,
      smartHomeSwitches,
      receiptCount,
      dossierCount
    ]
  );

  return (
    <div data-testid="home-screen-view" className="space-y-5 animate-fadeIn">
      <header className="flex items-center justify-between gap-3 px-1">
        <h1
          data-testid="home-title"
          data-cold-pulse={coldStartPulseActive ? 'active' : 'settled'}
          className={`min-w-0 flex items-baseline gap-2 ${coldStartPulseActive ? 'nf-cold-start-emblem' : ''}`}
        >
          <span className="text-[28px] font-extrabold text-[#F1F5F9] leading-none">Heute</span>
          <span className="text-base font-medium text-[#94A3B8] truncate">{formatDayLabel(new Date()).split(',')[0]}</span>
        </h1>

        <div className="flex items-center gap-1 shrink-0">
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
          <button
            type="button"
            onClick={onOpenDrawer}
            aria-label="Navigation öffnen"
            className="w-11 h-11 rounded-2xl text-[#CBD5E1] hover:bg-white/5 flex items-center justify-center active:scale-95 transition cursor-pointer"
          >
            <Menu className="w-6 h-6" aria-hidden="true" />
          </button>
        </div>
      </header>

      <TodayDeck
        projects={allProjects}
        blocks={weeklyPlanBlocks}
        changes={weekChanges}
        googleEvents={googleEvents}
        onToggleTask={onToggleTask}
        onOpenTask={onOpenTask}
        onOpenProject={onOpenProject}
        onOpenWeek={() => onOpenMiniApp('weekly-plan')}
        onTool={onTodayTool}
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

      <section data-testid="home-apps-section">
        <MiniAppGrid
          cards={miniAppCards}
          onSelectApp={onOpenMiniApp}
          getTestId={(card) => `home-app-tile-${card.id}`}
        />
      </section>
    </div>
  );
};
