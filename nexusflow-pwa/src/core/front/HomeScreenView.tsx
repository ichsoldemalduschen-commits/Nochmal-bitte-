import React, { useMemo } from 'react';
import { ChevronRight, Inbox, Menu, Settings } from 'lucide-react';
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
import { getActiveBrandMeta } from '../../config/brandConfig';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { TodayPanel } from './TodayPanel';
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
  onRegisterUndo: (action: { message: string; undo: () => void }) => void;
  onOpenMiniApp: (appId: AppDeckMiniAppId) => void;
  schubsRun?: SchubsRun | null;
  onOpenSchubs: () => void;
  onOpenZentrale: () => void;
  onOpenDrawer: () => void;
}

/** Startseite: Heute, darunter Einkauf, Projekte, Woche und die eingeschalteten Werkzeuge. */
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
  onRegisterUndo,
  onOpenMiniApp,
  schubsRun,
  onOpenSchubs,
  onOpenZentrale,
  onOpenDrawer
}) => {
  const brandMeta = getActiveBrandMeta(prefs.starterProfile);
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
      <header
        className="p-4 rounded-2xl border flex items-center justify-between gap-3 shadow-lg"
        style={{
          backgroundColor: DESIGN_TOKENS.surface,
          borderColor: DESIGN_TOKENS.borderSubtle
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            data-testid="home-brand-emblem"
            data-cold-pulse={coldStartPulseActive ? 'active' : 'settled'}
            className={`w-10 h-10 rounded-2xl bg-[#163A44] border border-[#3B8B9E]/45 flex items-center justify-center shrink-0 pointer-events-none ${
              coldStartPulseActive ? 'nf-cold-start-emblem' : ''
            }`}
            aria-hidden="true"
          >
            <svg viewBox="0 0 36 36" className="w-6 h-6" fill="none">
              <path
                d="M18 3 L31 10.5 L31 25.5 L18 33 L5 25.5 L5 10.5 Z"
                fill="#14171D"
                stroke="#3B8B9E"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path
                d="M18 10.5 L24.5 18 L18 25.5 L11.5 18 Z"
                fill="#14B8A6"
                fillOpacity="0.22"
                stroke="#2DD4BF"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <h1 className="text-base sm:text-lg font-extrabold tracking-wider text-[#3B8B9E] leading-tight">
            {brandMeta.appName}
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="home-zentrale-btn"
            aria-label="Zu den Einstellungen"
            onClick={onOpenZentrale}
            className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-2xl text-white border border-[#3B8B9E]/40 flex items-center justify-center shadow-sm active:scale-95 transition cursor-pointer"
            style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
          >
            <Settings className="w-5 h-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenDrawer}
            aria-label="Navigation öffnen"
            className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-2xl bg-[#14171D] hover:bg-[#252A34] text-[#3B8B9E] border border-white/[0.07] flex items-center justify-center active:scale-95 transition cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </header>

      <TodayPanel
        projects={allProjects}
        blocks={weeklyPlanBlocks}
        changes={weekChanges}
        googleEvents={googleEvents}
        onToggleTask={onToggleTask}
        onOpenTask={onOpenTask}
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

      {inboxCount > 0 && (
        <button
          type="button"
          data-testid="home-inbox-btn"
          onClick={onOpenInbox}
          className="w-full min-h-[52px] px-4 rounded-2xl border border-[#E5A93C]/30 bg-[#1C2028] flex items-center gap-3 text-left active:scale-[0.99] transition cursor-pointer"
        >
          <Inbox className="w-5 h-5 text-[#E5A93C] shrink-0" aria-hidden="true" />
          <span className="text-sm font-semibold text-[#F1F5F9] flex-1">Eingang · {inboxCount}</span>
          <ChevronRight className="w-4 h-4 text-[#94A3B8]" aria-hidden="true" />
        </button>
      )}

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
