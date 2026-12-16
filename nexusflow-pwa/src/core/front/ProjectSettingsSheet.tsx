import React, { useEffect } from 'react';
import {
  Camera,
  Download,
  Puzzle,
  X
} from 'lucide-react';
import { Project } from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { resolveProjectThemeColors } from '../../config/brandConfig';
import { PLUGIN_REGISTRY } from '../../plugins/registry';
import { downloadProjectJson } from '../../services/storage';
import { compressImageFile } from '../../services/aiRouter';
import { ProjectAvatar } from '../../components/RaccoonAvatar';
import { ZentraleToggleRow } from '../backoffice/ZentralePrimitives';
import { ProjectColorPicker } from './ProjectColorPicker';

interface ProjectSettingsFieldsProps {
  project: Project;
  onUpdateProject?: (projectId: string, patch: Partial<Project>) => void;
  onToggleTabForProject?: (
    projectId: string,
    tab: 'tasks' | 'cart' | 'knowledge' | 'extras'
  ) => void;
  onTogglePluginForProject?: (projectId: string, pluginId: string) => void;
  onUploadProjectLogo?: (projectId: string, file: File) => void;
  onResetProjectLogo?: (projectId: string) => void;
  onToggleArchiveProject: (projectId: string) => void;
  onNotify: (msg: string) => void;
}

const ProjectSettingsFields: React.FC<ProjectSettingsFieldsProps> = ({
  project,
  onUpdateProject,
  onToggleTabForProject,
  onTogglePluginForProject,
  onUploadProjectLogo,
  onResetProjectLogo,
  onToggleArchiveProject,
  onNotify
}) => {
  const currentTabs = project.enabledTabs || ['tasks', 'cart', 'knowledge', 'extras'];
  const currentPlugins = project.enabledPlugins || [];
  const isPrivate = project.domain === 'private';
  const isPermanent = project.lifecycle !== 'project';

  const modules: Array<{
    id: 'tasks' | 'cart' | 'knowledge' | 'extras';
    label: string;
  }> = [
    { id: 'tasks', label: 'Aufgaben' },
    { id: 'cart', label: 'Einkauf' },
    { id: 'knowledge', label: 'Wissen' },
    { id: 'extras', label: 'Extras' }
  ];

  const handleProjectLogoUpload = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e: Event) => {
      const target = e.target as HTMLInputElement | null;
      const file = target?.files?.[0];
      if (file && onUploadProjectLogo) {
        onUploadProjectLogo(project.id, file);
      }
    };
    input.click();
  };

  const handleBannerPick = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e: Event) => {
      const file = (e.target as HTMLInputElement | null)?.files?.[0];
      if (!file) return;
      const { dataUrl } = await compressImageFile(file);
      if (!dataUrl.startsWith('data:image/')) {
        onNotify('Das Bild ließ sich nicht lesen.');
        return;
      }
      onUpdateProject?.(project.id, { bannerUrl: dataUrl });
      onNotify('Banner gespeichert.');
    };
    input.click();
  };

  const resolvedProjectTheme = resolveProjectThemeColors(project, project.domain);

  return (
    <div className="space-y-3.5 text-xs">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span
          className={`px-2 py-0.5 rounded font-semibold ${
            isPermanent
              ? 'bg-[#2E9E6B]/15 text-[#34D399]'
              : 'bg-[#E5A93C]/15 text-[#E5A93C]'
          }`}
        >
          {isPermanent ? 'Dauerbegleiter' : 'Einzelprojekt'}
        </span>
        <span className="text-[#94A3B8]">•</span>
        <span
          className={`px-2 py-0.5 rounded font-semibold ${
            isPrivate
              ? 'bg-[#8B7EC8]/20 text-[#C4B5FD]'
              : 'bg-[#163A44] text-[#3B8B9E]'
          }`}
        >
          {isPrivate ? 'Privat' : 'Business'}
        </span>
      </div>

      {/* Bild tauschen */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={handleProjectLogoUpload}
          className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold text-[#F1F5F9] flex items-center gap-2 active:scale-95 transition border border-white/10 bg-[#252A34] hover:bg-[#2C3340] cursor-pointer"
        >
          <Camera className="w-4 h-4 text-[#3B8B9E]" />
          <span>Bild ändern</span>
        </button>
        {onResetProjectLogo && (
          <button
            type="button"
            onClick={() => onResetProjectLogo(project.id)}
            className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold text-[#94A3B8] hover:text-white bg-[#252A34] border border-white/[0.07] active:scale-95 transition cursor-pointer"
          >
            Standard-Logo
          </button>
        )}
      </div>

      {/* Banner: macht die Karte in der Projektliste zur Bildkarte. Das Bild bleibt auf dem Gerät. */}
      <div className="space-y-1.5">
        <label className="text-[#94A3B8] font-medium block">Banner in der Projektliste:</label>
        {project.bannerUrl && (
          <img
            data-testid="project-banner-preview"
            src={project.bannerUrl}
            alt=""
            className="block w-full h-auto max-h-[160px] object-contain rounded-2xl border border-white/10"
          />
        )}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            data-testid="project-banner-pick"
            onClick={handleBannerPick}
            className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold text-[#F1F5F9] flex items-center gap-2 active:scale-95 transition border border-white/10 bg-[#252A34] hover:bg-[#2C3340] cursor-pointer"
          >
            <Camera className="w-4 h-4 text-[#3B8B9E]" />
            <span>{project.bannerUrl ? 'Banner ändern' : 'Banner wählen'}</span>
          </button>
          {project.bannerUrl && (
            <button
              type="button"
              data-testid="project-banner-remove"
              onClick={() => onUpdateProject?.(project.id, { bannerUrl: undefined })}
              className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold text-[#94A3B8] hover:text-white bg-[#252A34] border border-white/[0.07] active:scale-95 transition cursor-pointer"
            >
              Banner entfernen
            </button>
          )}
        </div>
      </div>

      {/* Name bearbeiten */}
      <div className="space-y-1">
        <label className="text-[#94A3B8] font-medium block">Projekt-Name:</label>
        <input
          type="text"
          data-testid={`project-settings-name-${project.id}`}
          value={project.name}
          onChange={(e) => onUpdateProject?.(project.id, { name: e.target.value })}
          className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-semibold bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
        />
      </div>

      {/* Farbe bearbeiten über echten visuellen Farbkreis */}
      <div className="space-y-1.5">
        <label className="text-[#94A3B8] font-medium block">Akzentfarbe:</label>
        <ProjectColorPicker
          value={resolvedProjectTheme.primary}
          projectName={project.name}
          onChange={(nextHex) => onUpdateProject?.(project.id, { accentColor: nextHex })}
        />
      </div>

      {/* Lifecycle */}
      <div className="space-y-1">
        <label className="text-[#94A3B8] font-medium block">
          Lebenszyklus:
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onUpdateProject?.(project.id, { lifecycle: 'permanent' })}
            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
              isPermanent
                ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                : 'bg-[#14171D] text-[#94A3B8] border-white/10 hover:text-white'
            }`}
          >
            Dauerbegleiter
          </button>
          <button
            type="button"
            onClick={() => onUpdateProject?.(project.id, { lifecycle: 'project' })}
            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
              !isPermanent
                ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                : 'bg-[#14171D] text-[#94A3B8] border-white/10 hover:text-white'
            }`}
          >
            Einzelprojekt
          </button>
        </div>
      </div>

      {/* Domain */}
      <div className="space-y-1">
        <label className="text-[#94A3B8] font-medium block">
          Bereich (Geschäftlich vs. Privat):
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              onUpdateProject?.(project.id, {
                domain: 'business',
                businessDomain: 'business'
              })
            }
            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
              !isPrivate
                ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                : 'bg-[#14171D] text-[#94A3B8] border-white/10 hover:text-white'
            }`}
          >
            Business (Gewerblich)
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateProject?.(project.id, {
                domain: 'private',
                businessDomain: 'private'
              })
            }
            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
              isPrivate
                ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                : 'bg-[#14171D] text-[#94A3B8] border-white/10 hover:text-white'
            }`}
          >
            Privat (Persönlich)
          </button>
        </div>
      </div>

      {/* Aktive Module */}
      <div className="space-y-1">
        <label className="text-[#94A3B8] font-medium block">
          Bereiche in diesem Projekt:
        </label>
        <div className="grid grid-cols-2 gap-2">
          {modules.map((m) => {
            const isEnabled = currentTabs.includes(m.id);
            return (
              <button
                type="button"
                key={m.id}
                data-testid={`project-module-toggle-${m.id}`}
                aria-pressed={isEnabled}
                onClick={() => onToggleTabForProject?.(project.id, m.id)}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border flex items-center justify-center transition active:scale-95 cursor-pointer ${
                  isEnabled
                    ? 'bg-[#2E9E6B] text-white border-[#34D399]/60'
                    : 'bg-[#2C3340] text-[#94A3B8] border-white/10 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            );
          })}
          <button
            type="button"
            data-testid="project-module-toggle-worktime"
            aria-pressed={Boolean(project.workTimeEnabled)}
            onClick={() => onUpdateProject?.(project.id, { workTimeEnabled: !project.workTimeEnabled })}
            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border flex items-center justify-center transition active:scale-95 cursor-pointer ${
              project.workTimeEnabled
                ? 'bg-[#2E9E6B] text-white border-[#34D399]/60'
                : 'bg-[#2C3340] text-[#94A3B8] border-white/10 hover:text-white'
            }`}
          >
            Arbeitszeit
          </button>
        </div>
      </div>

      {/* Extras (Plugins) */}
      {onTogglePluginForProject && (
        <div className="space-y-1.5">
          <label className="text-[#94A3B8] font-medium flex items-center gap-1.5">
            <Puzzle className="w-4 h-4 text-[#3B8B9E]" />
            <span>Extras in diesem Projekt</span>
          </label>
          <div className="flex flex-wrap gap-2">
            {PLUGIN_REGISTRY.map((plugin) => {
              const isPluginActive = currentPlugins.includes(plugin.id);
              return (
                <button
                  type="button"
                  key={plugin.id}
                  data-testid={`project-plugin-toggle-${plugin.id}`}
                  onClick={() => onTogglePluginForProject(project.id, plugin.id)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
                    isPluginActive
                      ? 'bg-[#2E9E6B] text-white border-[#34D399]/60'
                      : 'bg-[#2C3340] text-[#94A3B8] border-white/10 hover:text-white'
                  }`}
                >
                  {plugin.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Einzel-JSON-Export & Archivieren */}
      <div className="flex gap-2 flex-wrap pt-1">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            downloadProjectJson(project);
            onNotify(`Projekt "${project.name}" als JSON heruntergeladen.`);
          }}
          className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#252A34] hover:bg-[#2C3340] text-[#F1F5F9] border border-white/10 flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
          title="Einzelnes Projekt als JSON sichern"
        >
          <Download className="w-4 h-4 text-[#3B8B9E]" />
          <span>JSON</span>
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleArchiveProject(project.id);
          }}
          className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold border active:scale-95 transition cursor-pointer ${
            project.archived
              ? 'bg-[#163A44] text-white border-[#3B8B9E]'
              : 'bg-[#252A34] text-[#94A3B8] hover:text-white border-white/10'
          }`}
        >
          {project.archived ? 'Reaktivieren' : 'Archivieren'}
        </button>
      </div>
    </div>
  );
};

interface ProjectSettingsSheetProps extends Omit<ProjectSettingsFieldsProps, 'project'> {
  isOpen: boolean;
  project?: Project;
  onClose: () => void;
}

/**
 * Sauberes Bottom-Sheet / Modal für alle projektspezifischen Einstellungen
 * direkt über das Projekt-Zahnrad (⚙) im Projektkopf.
 */
export const ProjectSettingsSheet: React.FC<ProjectSettingsSheetProps> = ({
  isOpen,
  project,
  onClose,
  ...fieldProps
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || !project) return null;

  return (
    <div
      className="fixed inset-0 z-[58] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 bandit-overlay"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Projekt-Einstellungen: ${project.name}`}
        data-testid="project-settings-sheet"
        className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[#1C2028] border border-white/[0.07] shadow-2xl overflow-hidden bandit-panel bandit-safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-white/[0.07] flex items-center justify-between gap-3 bg-[#14171D]/75 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <ProjectAvatar project={project} sizeClass="w-9 h-9" />
            <div className="min-w-0">
              <div className="text-[15px] font-semibold text-[#F1F5F9] break-words">
                {project.name}
              </div>
              <div className="text-xs text-[#94A3B8]">Projekt-Einstellungen</div>
            </div>
          </div>
          <button
            type="button"
            data-testid="project-settings-close-btn"
            onClick={onClose}
            aria-label="Projekt-Einstellungen schließen"
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl bg-[#252A34] text-[#94A3B8] hover:text-white border border-white/10 flex items-center justify-center active:scale-95 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <ProjectSettingsFields project={project} {...fieldProps} />
        </div>

        <div className="px-4 py-3 border-t border-white/[0.07] bg-[#14171D]/60 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-xl text-xs font-bold text-white border border-[#3B8B9E]/40 active:scale-95 transition cursor-pointer"
            style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
          >
            Fertig
          </button>
        </div>
      </div>
    </div>
  );
};
