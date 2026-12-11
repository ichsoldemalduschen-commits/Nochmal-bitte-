import React from 'react';
import {
  Menu,
  Search,
  Settings,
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
  viewAllSections?: boolean;
  showSearch?: boolean;
  searchQuery?: string;
  onToggleViewAll?: () => void;
  onToggleSearch?: () => void;
  onSetSearchQuery?: (q: string) => void;
  onOpenDrawer: () => void;
  onOpenProjectSettings?: () => void;
  onUploadProjectLogo?: (projectId: string, file: File) => void;
}

export const FrontHeader: React.FC<FrontHeaderProps> = ({
  activeProject,
  themeColors,
  viewAllSections: _viewAllSections,
  showSearch = false,
  searchQuery = '',
  onToggleViewAll: _onToggleViewAll,
  onToggleSearch: _onToggleSearch,
  onSetSearchQuery,
  onOpenDrawer,
  onOpenProjectSettings,
  onUploadProjectLogo: _onUploadProjectLogo
}) => {
  return (
    <>
      {/* RUHIGE PROJEKT-KOPFZEILE */}
      <div
        className="p-4 rounded-2xl border flex items-center justify-between gap-3 shadow-lg transition-colors duration-500"
        style={{
          backgroundColor: DESIGN_TOKENS.surface,
          borderColor: DESIGN_TOKENS.borderSubtle
        }}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpenDrawer}
            className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-2xl text-white border border-[#3B8B9E]/40 shrink-0 flex items-center justify-center active:scale-95 transition shadow-sm cursor-pointer"
            style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
            aria-label="Navigation öffnen"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="shrink-0 cursor-pointer" onClick={onOpenDrawer}>
            <ProjectAvatar project={activeProject} sizeClass="w-9 h-9" />
          </div>

          <div className="min-w-0 flex-1 cursor-pointer" onClick={onOpenDrawer}>
            <h1
              className="text-base sm:text-lg font-bold leading-snug break-words transition-colors"
              style={{ color: themeColors.readableText || themeColors.highlight }}
            >
              {activeProject.name}
            </h1>
          </div>
        </div>

        {onOpenProjectSettings && (
          <button
            type="button"
            data-testid="project-settings-btn"
            onClick={onOpenProjectSettings}
            aria-label={`Projekt-Einstellungen für ${activeProject.name}`}
            title="Projekt-Einstellungen"
            className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-2xl bg-[#14171D] hover:bg-[#252A34] text-[#94A3B8] hover:text-[#F1F5F9] border border-white/10 shrink-0 flex items-center justify-center active:scale-95 transition cursor-pointer"
          >
            <Settings className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* SUCHE (falls aktiv) */}
      {showSearch && onSetSearchQuery && (
        <div className="px-4 py-3 rounded-2xl border border-white/[0.07] bg-[#1C2028] flex items-center gap-2.5 shadow-md">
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
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#94A3B8] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}
    </>
  );
};
