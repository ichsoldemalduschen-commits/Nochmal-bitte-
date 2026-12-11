import React from 'react';
import {
  ChevronRight,
  FolderPlus,
  LayoutGrid,
  Moon,
  Puzzle,
  Settings,
  X
} from 'lucide-react';
import {
  CompanionOperatingMode,
  DomainType,
  Project,
  ProjectTabId,
  WeeklyPlanBlock
} from '../../types';
import { BRAND_CONFIG, getActiveBrandMeta, resolveProjectThemeColors } from '../../config/brandConfig';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { loadUserPrefs } from '../../services/storage';
import { getActiveWeeklyBlock } from '../../services/weeklyPlanManager';
import { ProjectAvatar } from '../../components/RaccoonAvatar';
import type { ZentraleSectionId } from '../BackofficeWorkspace';
import { ThemeColors } from './FrontHeader';

interface NavigationDrawerProps {
  drawerOpen: boolean;
  drawerDragX: number;
  themeColors: ThemeColors;
  workProjects: Project[];
  privateProjects: Project[];
  activeProject?: Project;
  viewAllSections: boolean;
  activeTab: ProjectTabId;
  isAppDeckOpen?: boolean;
  starterProfile?: 'bandit' | 'neutral';
  companionMode?: CompanionOperatingMode;
  quietUntilIso?: string;
  weeklyPlanBlocks?: WeeklyPlanBlock[];
  onChangeCompanionMode?: (mode: CompanionOperatingMode) => void;
  onSetQuietUntilIso?: (iso: string) => void;
  onSelectProjectAndSection: (proj: Project, tab: ProjectTabId | 'ALL') => void;
  onOpenAppDeck?: () => void;
  onClose: () => void;
  onOpenNewProjectModal: () => void;
  onOpenAddonsBackoffice: (section?: ZentraleSectionId) => void;
  isTabEnabled: (proj: Project | undefined, tab: 'tasks' | 'cart' | 'knowledge' | 'extras') => boolean;
}

export const NavigationDrawer: React.FC<NavigationDrawerProps> = ({
  drawerOpen,
  drawerDragX,
  themeColors,
  workProjects,
  privateProjects,
  activeProject,
  viewAllSections,
  activeTab,
  isAppDeckOpen = false,
  starterProfile,
  companionMode = 'workshop',
  quietUntilIso = '',
  weeklyPlanBlocks = [],
  onChangeCompanionMode,
  onSetQuietUntilIso,
  onSelectProjectAndSection,
  onOpenAppDeck,
  onClose,
  onOpenNewProjectModal,
  onOpenAddonsBackoffice,
  isTabEnabled
}) => {
  const renderProjectList = (projects: Project[], domainColorKey: 'business' | 'private') => {
    const getFirstActiveTab = (p: Project): ProjectTabId => {
      const tabs = p.enabledTabs || ['tasks', 'cart', 'knowledge', 'extras'];
      if (tabs.includes('tasks')) return 'tasks';
      if (tabs.includes('knowledge')) return 'knowledge';
      if (tabs.includes('extras')) return 'extras';
      return 'tasks';
    };

    return projects.map((proj) => {
      const isActive = activeProject?.id === proj.id;
      const pColor = resolveProjectThemeColors(proj, domainColorKey).primary;
      return (
        <div
          key={proj.id}
          className="rounded-2xl border overflow-hidden transition-all shadow-sm"
          style={{
            backgroundColor: DESIGN_TOKENS.surface,
            borderColor: isActive ? `${pColor}88` : DESIGN_TOKENS.borderSubtle
          }}
        >
          <button
            type="button"
            onClick={() =>
              onSelectProjectAndSection(
                proj,
                proj.overviewEnabled !== false ? 'ALL' : getFirstActiveTab(proj)
              )
            }
            className="w-full min-h-[50px] p-3.5 flex items-center justify-between text-left active:bg-white/5 transition"
            style={isActive ? { backgroundColor: `${pColor}22` } : {}}
          >
            <div className="flex items-center gap-3 min-w-0">
              <ProjectAvatar project={proj} sizeClass="w-7 h-7" />
              <span className="text-sm font-bold text-[#F1F5F9] truncate">
                {proj.name}
              </span>
            </div>
            <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
          </button>

          {isActive && (
            <div className="p-2.5 pt-1.5 grid grid-cols-2 gap-2 border-t border-white/[0.06] bg-[#14171D]/85">
              {proj.overviewEnabled !== false && (
                <button
                  type="button"
                  onClick={() => onSelectProjectAndSection(proj, 'ALL')}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold text-left flex items-center justify-between ${viewAllSections
                    ? 'text-white'
                    : 'bg-[#252A34] text-[#94A3B8] hover:text-white'
                    }`}
                  style={viewAllSections ? { backgroundColor: pColor } : {}}
                >
                  <span>Gesamt</span>
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
              )}
              {isTabEnabled(proj, 'tasks') && (
                <button
                  type="button"
                  onClick={() => onSelectProjectAndSection(proj, 'tasks')}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold text-left flex items-center justify-between ${!viewAllSections && activeTab === 'tasks'
                    ? 'text-white'
                    : 'bg-[#252A34] text-[#94A3B8] hover:text-white'
                    }`}
                  style={
                    !viewAllSections && activeTab === 'tasks'
                      ? { backgroundColor: pColor }
                      : {}
                  }
                >
                  <span>Tasks</span>
                  <span className="font-mono text-xs px-1.5 py-0.5 rounded-md bg-black/30">
                    {proj.tasks.filter((t) => !t.completed).length}
                  </span>
                </button>
              )}
              {isTabEnabled(proj, 'knowledge') && (
                <button
                  type="button"
                  onClick={() => onSelectProjectAndSection(proj, 'knowledge')}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold text-left flex items-center justify-between ${!viewAllSections &&
                    activeTab === 'knowledge'
                    ? 'text-white'
                    : 'bg-[#252A34] text-[#94A3B8] hover:text-white'
                    }`}
                  style={
                    !viewAllSections && activeTab === 'knowledge'
                      ? { backgroundColor: pColor }
                      : {}
                  }
                >
                  <span>Wissen</span>
                  <span className="font-mono text-xs px-1.5 py-0.5 rounded-md bg-black/30">
                    {(proj.knowledge || []).length}
                  </span>
                </button>
              )}
              {isTabEnabled(proj, 'extras') && (
                <button
                  type="button"
                  onClick={() => onSelectProjectAndSection(proj, 'extras')}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between ${!viewAllSections && activeTab === 'extras'
                    ? 'text-white'
                    : 'bg-[#252A34] text-[#94A3B8] hover:text-white'
                    }`}
                  style={
                    !viewAllSections && activeTab === 'extras'
                      ? { backgroundColor: pColor }
                      : {}
                  }
                >
                  <span>Werkzeuge</span>
                  <Puzzle className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      );
    });
  };

  const totalOpenCartCount = [...workProjects, ...privateProjects]
    .flatMap((p) => p.cart || [])
    .filter((c) => !c.completed).length;

  const parsedQuietMs = quietUntilIso ? Date.parse(quietUntilIso) : NaN;
  const isQuietActive = Number.isFinite(parsedQuietMs) && Date.now() < parsedQuietMs;
  const quietTimeLabel = isQuietActive
    ? new Date(parsedQuietMs).toLocaleTimeString('de-DE', {
        hour: '2-digit',
        minute: '2-digit'
      })
    : '';

  const handleSetQuiet10h = () => {
    const nextIso = new Date(Date.now() + 10 * 60 * 60 * 1000).toISOString();
    onSetQuietUntilIso?.(nextIso);
  };

  const handleSetQuietTomorrow7 = () => {
    const target = new Date();
    if (target.getHours() >= 7) {
      target.setDate(target.getDate() + 1);
    }
    target.setHours(7, 0, 0, 0);
    onSetQuietUntilIso?.(target.toISOString());
  };

  return (
    <div
      className={`fixed inset-0 z-[55] flex transition-opacity duration-300 ${drawerOpen ? 'opacity-100 pointer-events-auto' : drawerDragX > 0 ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      style={drawerDragX > 0 ? { opacity: drawerDragX / (window.innerWidth * 0.85) } : undefined}
    >
      <div
        className={`w-[85vw] max-w-sm h-full border-r border-white/10 flex flex-col justify-between overflow-y-auto shadow-2xl ${drawerDragX === 0 ? 'transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]' : ''
          }`}
        style={{
          backgroundColor: DESIGN_TOKENS.canvas,
          transform: drawerOpen
            ? drawerDragX < 0
              ? `translateX(${drawerDragX}px)`
              : 'translateX(0)'
            : drawerDragX > 0
              ? `translateX(calc(-100% + ${drawerDragX}px))`
              : 'translateX(-100%)'
        }}
      >
        <div className="p-4 space-y-5">
          <div className="flex items-center justify-between border-b border-white/[0.07] pb-3.5">
            <div>
              <div className="text-sm font-extrabold uppercase tracking-wider text-[#3B8B9E]">
                {getActiveBrandMeta(starterProfile ?? loadUserPrefs().starterProfile).navigationTitle}
              </div>
              <div className="text-xs text-[#94A3B8]">
                Projekt &amp; Arbeitsbereich wählen
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-2xl text-[#94A3B8] hover:text-white bg-[#252A34] flex items-center justify-center border border-white/[0.07] active:scale-95 transition cursor-pointer"
              aria-label="Navigation schließen"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* UNAUFFÄLLIGE BETRIEBS-MODUS-PILLE (Werkstatt · Antrieb · Feierabend) */}
          {onChangeCompanionMode && (
            <div className="space-y-2">
              <div
                data-testid="drawer-mode-switcher"
                role="group"
                aria-label="Betriebs-Modus"
                className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#1C2028] border border-white/[0.07]"
              >
                {(
                  [
                    { id: 'workshop', label: 'Werkstatt' },
                    { id: 'drive', label: 'Antrieb' },
                    { id: 'feierabend', label: 'Feierabend' }
                  ] as Array<{ id: CompanionOperatingMode; label: string }>
                ).map((modeOpt) => {
                  const isSelected = companionMode === modeOpt.id;
                  const isFeierabendSelected = isSelected && modeOpt.id === 'feierabend';
                  return (
                    <button
                      key={modeOpt.id}
                      type="button"
                      data-testid={`drawer-mode-${modeOpt.id}`}
                      aria-pressed={isSelected}
                      onClick={() => onChangeCompanionMode(modeOpt.id)}
                      className={`min-h-[44px] px-2 py-1.5 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
                        isFeierabendSelected
                          ? 'text-[#111317] border-transparent shadow-sm'
                          : isSelected
                            ? 'text-white border-[#3B8B9E] shadow-sm'
                            : 'text-[#94A3B8] border-transparent hover:text-white'
                      }`}
                      style={
                        isFeierabendSelected
                          ? { backgroundColor: DESIGN_TOKENS.accentHoney }
                          : isSelected
                            ? { backgroundColor: DESIGN_TOKENS.neptune.surface }
                            : undefined
                      }
                    >
                      {modeOpt.label}
                    </button>
                  );
                })}
              </div>

              {(() => {
                const activeWeeklyMatch = getActiveWeeklyBlock(weeklyPlanBlocks, new Date());
                if (!activeWeeklyMatch) return null;
                return (
                  <div
                    data-testid="drawer-active-weekly-block"
                    className="px-2.5 py-1 text-xs text-[#94A3B8] truncate"
                  >
                    Wochenplan:{' '}
                    <span className="font-mono text-[#E5A93C]">
                      {activeWeeklyMatch.block.startTime}–{activeWeeklyMatch.block.endTime}
                    </span>{' '}
                    · {activeWeeklyMatch.block.title}
                  </div>
                );
              })()}

              {companionMode === 'feierabend' && onSetQuietUntilIso && (
                <div
                  data-testid="drawer-quiet-controls"
                  className="p-2.5 rounded-2xl bg-[#1C2028] border border-[#E5A93C]/25 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#94A3B8] flex items-center gap-1.5">
                      <Moon className="w-3.5 h-3.5 text-[#E5A93C] shrink-0" />
                      <span>Ruhezeit</span>
                    </span>
                    {isQuietActive && (
                      <span
                        data-testid="quiet-status-label"
                        className="text-xs font-mono font-bold text-[#E5A93C]"
                      >
                        Ruhe bis {quietTimeLabel}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      data-testid="quiet-10h-btn"
                      onClick={handleSetQuiet10h}
                      className="min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[#14171D] hover:bg-[#252A34] text-[#F1F5F9] border border-white/10 active:scale-95 transition cursor-pointer"
                    >
                      10 Std. Ruhe
                    </button>
                    <button
                      type="button"
                      data-testid="quiet-tomorrow-btn"
                      onClick={handleSetQuietTomorrow7}
                      className="min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[#14171D] hover:bg-[#252A34] text-[#F1F5F9] border border-white/10 active:scale-95 transition cursor-pointer"
                    >
                      Bis morgen 07:00
                    </button>
                    <button
                      type="button"
                      data-testid="quiet-end-btn"
                      disabled={!isQuietActive}
                      onClick={() => onSetQuietUntilIso('')}
                      className="min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[#14171D] hover:bg-[#252A34] text-[#E5A93C] border border-[#E5A93C]/30 disabled:opacity-40 active:scale-95 transition cursor-pointer"
                    >
                      Ruhe beenden
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PROJEKTÜBERGREIFENDES APP-DECK */}
          {onOpenAppDeck && (
            <button
              type="button"
              data-testid="drawer-apps-btn"
              onClick={() => {
                onOpenAppDeck();
                onClose();
              }}
              className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 active:scale-95 transition cursor-pointer ${
                isAppDeckOpen
                  ? 'bg-[#163A44] border-[#3B8B9E] text-[#F1F5F9]'
                  : 'bg-[#1C2028] hover:bg-[#252A34] text-[#F1F5F9] border-white/[0.07]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <LayoutGrid className="w-[18px] h-[18px] text-[#3B8B9E] shrink-0" />
                <div className="text-left min-w-0">
                  <div className="text-[15px] font-semibold leading-snug">Apps</div>
                  <div className="text-xs text-[#94A3B8] truncate">
                    Einkauf · Beleg-Scan · Research · Werkstatt
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {totalOpenCartCount > 0 && (
                  <span className="text-xs font-mono px-2 py-0.5 rounded-lg bg-[#14171D] text-[#3B8B9E] border border-white/[0.07]">
                    {totalOpenCartCount}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
              </div>
            </button>
          )}

          {/* ARBEIT */}
          <div className="space-y-3">
            <div className="text-xs font-bold uppercase tracking-widest text-[#94A3B8] px-1">
              ARBEIT
            </div>
            {renderProjectList(workProjects, 'business')}
          </div>

          {/* PRIVAT */}
          <div className="space-y-3">
            <div className="text-xs font-bold uppercase tracking-widest text-[#94A3B8] px-1">
              PRIVAT
            </div>
            {renderProjectList(privateProjects, 'private')}
          </div>
        </div>

        <div className="p-4 border-t border-white/[0.07] space-y-2 bg-[#1C2028]">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenNewProjectModal();
            }}
            className="w-full min-h-[48px] py-2.5 px-4 rounded-2xl text-xs font-semibold bg-[#252A34] text-[#F1F5F9] border border-white/[0.07] flex items-center gap-2.5 hover:bg-[#2E3440] active:scale-95 transition cursor-pointer"
          >
            <FolderPlus className="w-4 h-4 text-[#3B8B9E]" />
            <span>Neues Projekt anlegen</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAddonsBackoffice();
            }}
            className="w-full min-h-[48px] py-2.5 px-4 rounded-2xl text-xs font-bold text-white border border-[#3B8B9E]/40 flex items-center gap-2.5 shadow-lg active:scale-95 transition cursor-pointer"
            style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
          >
            <Settings className="w-4 h-4" />
            <span>Zentrale</span>
          </button>
        </div>
      </div>

      <div
        className="flex-1 bg-black/60 backdrop-blur-xs"
        onClick={onClose}
      />
    </div>
  );
};
