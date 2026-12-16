import React, { useEffect, useRef, useState } from 'react';
import {
  MoreVertical,
  Plus,
  RotateCcw,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  X
} from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { Project } from '../../types';
import { ProjectAvatar } from '../../components/RaccoonAvatar';

export interface ThemeColors {
  primary: string;
  highlight: string;
  label: string;
  glow?: string;
  readableText?: string;
}

interface FrontHeaderProps {
  activeProject: Project;
  themeColors: ThemeColors;
  showSearch?: boolean;
  searchQuery?: string;
  foremanCount?: number;
  showForemanButton?: boolean;
  hasCompletedTasks?: boolean;
  onToggleSearch?: () => void;
  onSetSearchQuery?: (q: string) => void;
  onOpenDrawer: () => void;
  onOpenForeman?: () => void;
  onOpenProjectSettings?: () => void;
  onResetChecklist?: () => void;
  onRequestAddTask?: () => void;
  /** Aufgaben-Einstellungen und ADHS-Hilfen */
  onOpenTaskSettings?: () => void;
  onUploadProjectLogo?: (projectId: string, file: File) => void;
}

export const FrontHeader: React.FC<FrontHeaderProps> = ({
  activeProject,
  themeColors,
  showSearch = false,
  searchQuery = '',
  foremanCount = 0,
  showForemanButton = false,
  hasCompletedTasks = false,
  onToggleSearch,
  onSetSearchQuery,
  onOpenDrawer,
  onOpenForeman,
  onOpenProjectSettings,
  onResetChecklist,
  onRequestAddTask,
  onOpenTaskSettings,
  onUploadProjectLogo: _onUploadProjectLogo
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  return (
    <>
      {/* SCHLANKER PROJEKT-HEADER: Links Logo (Seitenleiste), Mitte Name, Rechts max. Vorarbeiter + ⋮ */}
      <header
        className="p-3.5 rounded-2xl border flex items-center justify-between gap-2.5 shadow-lg transition-colors duration-500 relative"
        style={{
          backgroundColor: DESIGN_TOKENS.surface,
          borderColor: DESIGN_TOKENS.borderSubtle
        }}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            data-testid="header-drawer-logo-btn"
            onClick={onOpenDrawer}
            aria-label="Navigation öffnen"
            title="Navigation öffnen"
            className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-2xl bg-[#14171D] hover:bg-[#252A34] border border-white/[0.07] shrink-0 flex items-center justify-center active:scale-95 transition shadow-sm cursor-pointer"
          >
            <ProjectAvatar project={activeProject} sizeClass="w-9 h-9" />
          </button>

          <div className="min-w-0 flex-1 cursor-pointer" onClick={onOpenDrawer}>
            <h1
              className="text-base sm:text-lg font-bold leading-snug break-words transition-colors"
              style={{ color: themeColors.readableText || themeColors.highlight }}
            >
              {activeProject.name}
            </h1>
          </div>
        </div>

        <div ref={menuRef} className="relative flex items-center gap-1.5 shrink-0">
          {showForemanButton && onOpenForeman && (
            <button
              type="button"
              data-testid="header-foreman-btn"
              onClick={onOpenForeman}
              aria-label={`Vorschläge (${foremanCount})`}
              title="Vorschläge öffnen"
              className="min-h-[44px] px-2.5 rounded-2xl border flex items-center gap-1.5 active:scale-95 transition cursor-pointer relative"
              style={{
                backgroundColor: 'rgba(20, 184, 166, 0.14)',
                borderColor: 'rgba(45, 212, 191, 0.45)',
                color: DESIGN_TOKENS.companionHighlight
              }}
            >
              <Sparkles className="w-4 h-4 shrink-0" style={{ color: DESIGN_TOKENS.companionHighlight }} />
              {foremanCount > 0 && (
                <>
                  <span
                    data-testid="header-foreman-notif-dot"
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: DESIGN_TOKENS.companionPetrol }}
                    aria-hidden="true"
                  />
                  <span
                    data-testid="header-foreman-count"
                    className="text-xs font-mono font-bold text-[#F1F5F9]"
                  >
                    {foremanCount}
                  </span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            data-testid="header-more-menu-btn"
            aria-label="Projekt-Menü"
            aria-expanded={menuOpen}
            title="Projekt-Aktionen"
            onClick={() => setMenuOpen((prev) => !prev)}
            className={`w-11 h-11 min-h-[44px] min-w-[44px] rounded-2xl border shrink-0 flex items-center justify-center active:scale-95 transition cursor-pointer ${
              menuOpen
                ? 'bg-[#252A34] text-white border-[#3B8B9E]/50'
                : 'bg-[#14171D] hover:bg-[#252A34] text-[#94A3B8] hover:text-[#F1F5F9] border-white/[0.07]'
            }`}
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              data-testid="header-more-menu"
              aria-label="Projekt-Menü"
              className="absolute right-0 top-12 z-40 w-60 p-1.5 rounded-2xl bg-[#1C2028] border border-white/10 shadow-2xl space-y-1 animate-fadeIn"
            >
              {onOpenProjectSettings && (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="project-settings-btn"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenProjectSettings();
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-semibold text-left flex items-center gap-2.5 hover:bg-[#252A34] text-[#F1F5F9] active:scale-95 transition cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-[#3B8B9E] shrink-0" />
                  <span>Projekt-Einstellungen</span>
                </button>
              )}

              {onResetChecklist && (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="header-menu-reset-checklist"
                  disabled={!hasCompletedTasks}
                  onClick={() => {
                    setMenuOpen(false);
                    onResetChecklist();
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-semibold text-left flex items-center gap-2.5 hover:bg-[#252A34] text-[#F1F5F9] disabled:opacity-40 disabled:pointer-events-none active:scale-95 transition cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-[#3B8B9E] shrink-0" />
                  <span>Checkliste zurücksetzen</span>
                </button>
              )}

              {onToggleSearch && (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="header-menu-search"
                  onClick={() => {
                    setMenuOpen(false);
                    onToggleSearch();
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-semibold text-left flex items-center gap-2.5 hover:bg-[#252A34] text-[#F1F5F9] active:scale-95 transition cursor-pointer"
                >
                  <Search className="w-4 h-4 text-[#3B8B9E] shrink-0" />
                  <span>{showSearch ? 'Suche ausblenden' : 'Suchen / Filtern'}</span>
                </button>
              )}

              {onRequestAddTask && (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="header-menu-add-task"
                  onClick={() => {
                    setMenuOpen(false);
                    onRequestAddTask();
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-semibold text-left flex items-center gap-2.5 hover:bg-[#252A34] text-[#F1F5F9] active:scale-95 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#3B8B9E] shrink-0" />
                  <span>Neue Aufgabe</span>
                </button>
              )}

              {onOpenTaskSettings && (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="header-menu-task-settings"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenTaskSettings();
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-semibold text-left flex items-center gap-2.5 hover:bg-[#252A34] text-[#F1F5F9] active:scale-95 transition cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4 text-[#3B8B9E] shrink-0" />
                  <span>Aufgaben-Einstellungen &amp; ADHS</span>
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* SUCHE (falls aktiv) */}
      {showSearch && onSetSearchQuery && (
        <div
          data-testid="header-search-bar"
          className="px-4 py-3 rounded-2xl border border-white/[0.07] bg-[#1C2028] flex items-center gap-2.5 shadow-md"
        >
          <Search className="w-4 h-4 text-[#94A3B8] shrink-0" />
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => onSetSearchQuery(e.target.value)}
            placeholder={`In ${activeProject.name} filtern...`}
            className="flex-1 bg-transparent text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSetSearchQuery('')}
              aria-label="Suche leeren"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#94A3B8] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}
    </>
  );
};
