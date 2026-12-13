import React, { useMemo } from 'react';
import { ChevronRight, FolderPlus, Inbox, Menu, Settings } from 'lucide-react';
import {
  AppFeedbackEntry,
  BanditUserPreferences,
  DomainType,
  ForemanProposal,
  InventoryItem,
  Project,
  SmartHomeSwitchItem,
  WeeklyPlanBlock
} from '../../types';
import { getActiveBrandMeta, resolveProjectThemeColors } from '../../config/brandConfig';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { ProjectAvatar } from '../../components/RaccoonAvatar';
import {
  AppDeckMiniAppId,
  MiniAppGrid,
  buildMiniAppCards,
  useMiniAppCounts
} from './MiniAppGrid';

export interface HomeScreenViewProps {
  workProjects: Project[];
  privateProjects: Project[];
  allProjects: Project[];
  prefs: BanditUserPreferences;
  coldStartPulseActive?: boolean;
  appFeedbackLog: AppFeedbackEntry[];
  inventoryItems: InventoryItem[];
  weeklyPlanBlocks: WeeklyPlanBlock[];
  foremanProposals: ForemanProposal[];
  smartHomeSwitches: SmartHomeSwitchItem[];
  /** Gedanken, die noch keinen Platz haben */
  inboxCount?: number;
  onOpenInbox?: () => void;
  onSelectProject: (proj: Project) => void;
  onOpenMiniApp: (appId: AppDeckMiniAppId) => void;
  onOpenZentrale: () => void;
  onOpenDrawer: () => void;
  onOpenNewProjectModal?: (domain?: DomainType) => void;
}

/**
 * Zentraler Homescreen (Start-Base im Schiefer-Anthrazit- und Neptune-Look):
 * Zeigt Arbeit-/Privat-Projektkacheln, projektübergreifende Mini-Apps
 * sowie den optionalen 1× Kaltstart-Impuls am Marken-Symbol.
 */
export const HomeScreenView: React.FC<HomeScreenViewProps> = ({
  workProjects,
  privateProjects,
  allProjects,
  prefs,
  coldStartPulseActive = false,
  appFeedbackLog,
  inventoryItems,
  weeklyPlanBlocks,
  foremanProposals,
  smartHomeSwitches,
  inboxCount = 0,
  onOpenInbox,
  onSelectProject,
  onOpenMiniApp,
  onOpenZentrale,
  onOpenDrawer,
  onOpenNewProjectModal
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
        foremanProposals,
        smartHomeSwitches,
        receiptCount,
        dossierCount
      }),
    [
      allProjects,
      prefs,
      appFeedbackLog,
      inventoryItems,
      weeklyPlanBlocks,
      foremanProposals,
      smartHomeSwitches,
      receiptCount,
      dossierCount
    ]
  );

  const renderProjectGroup = (
    projects: Project[],
    domainKey: 'business' | 'private',
    label: string,
    sectionTestId: string
  ) => {
    if (projects.length === 0) return null;

    return (
      <section data-testid={sectionTestId} className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-bold uppercase tracking-widest text-[#94A3B8]">
            {label}
          </h2>
          {domainKey === 'business' && onOpenNewProjectModal && (
            <button
              type="button"
              data-testid="home-new-project-btn"
              onClick={() => onOpenNewProjectModal('business')}
              className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-[#3B8B9E] hover:text-white hover:bg-[#1C2028] flex items-center gap-1.5 transition cursor-pointer"
            >
              <FolderPlus className="w-4 h-4 shrink-0" />
              <span>Neu</span>
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {projects.map((proj) => {
            const pTheme = resolveProjectThemeColors(proj, domainKey);
            const openTasksCount = proj.tasks.filter((t) => !t.completed).length;

            return (
              <button
                key={proj.id}
                type="button"
                data-testid={`home-project-card-${proj.id}`}
                onClick={() => onSelectProject(proj)}
                className="w-full min-h-[64px] rounded-2xl border border-white/[0.07] bg-[#1C2028] hover:bg-[#252A34] relative overflow-hidden p-3.5 pl-4 flex items-center justify-between gap-3 text-left shadow-sm active:scale-[0.99] transition cursor-pointer"
              >
                <div
                  className="absolute left-0 top-0 bottom-0 w-[3px]"
                  style={{ backgroundColor: pTheme.primary }}
                  aria-hidden="true"
                />

                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <ProjectAvatar project={proj} sizeClass="w-9 h-9" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: pTheme.primary }}
                        aria-hidden="true"
                      />
                      <span className="text-base font-semibold text-[#F1F5F9] leading-snug break-words">
                        {proj.name}
                      </span>
                    </div>
                    {proj.subtitle && (
                      <div className="text-xs text-[#94A3B8] truncate mt-0.5">
                        {proj.subtitle}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-mono font-semibold text-[#CBD5E1] px-2.5 py-1 rounded-xl bg-[#14171D] border border-white/[0.07]">
                    {openTasksCount} offen
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div data-testid="home-screen-view" className="space-y-5 animate-fadeIn">
      {/* Ruhiger Homescreen-Kopf: Branding in Neptune + Einstellungen + Seitenmenü */}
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

      {/* Projekt-Kacheln (Arbeit & Privat) */}
      <div className="space-y-4">
        {renderProjectGroup(workProjects, 'business', 'ARBEIT', 'home-section-work')}
        {renderProjectGroup(privateProjects, 'private', 'PRIVAT', 'home-section-private')}
      </div>

      {/* Projektübergreifende Mini-App-Kacheln */}
      <section data-testid="home-apps-section" className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-widest text-[#94A3B8] px-1">
          Werkzeuge
        </h2>
        <MiniAppGrid
          cards={miniAppCards}
          onSelectApp={onOpenMiniApp}
          getTestId={(card) => `home-app-tile-${card.id}`}
        />
      </section>
    </div>
  );
};
