import React, { useEffect } from 'react';
import {
  Camera,
  Download,
  Puzzle,
  X
} from 'lucide-react';
import { Project } from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { PLUGIN_REGISTRY } from '../../plugins/registry';
import { downloadProjectJson } from '../../services/storage';
import { ProjectAvatar } from '../../components/RaccoonAvatar';
import { ZentraleToggleRow } from '../backoffice/ZentralePrimitives';

const PROJECT_COLOR_PRESETS = [
  { hex: DESIGN_TOKENS.projectPresets.pizzaBandit, label: 'Petrol' },
  { hex: DESIGN_TOKENS.projectPresets.backstube, label: 'Terrakotta' },
  { hex: DESIGN_TOKENS.projectPresets.privat, label: 'Rauch-Violett' },
  { hex: DESIGN_TOKENS.projectPresets.olive, label: 'Oliv-Moos' },
  { hex: DESIGN_TOKENS.projectPresets.sand, label: 'Kalk-Sand' }
];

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
  includePlugins?: boolean;
}

/**
 * Gemeinsam genutzte Projektdetail-Felder für Direkt-Sheet (Kopf-Zahnrad)
 * und Zentrale (Bereich 1), damit es nur eine einzige Einstellungs-Quelle gibt.
 */
export const ProjectSettingsFields: React.FC<ProjectSettingsFieldsProps> = ({
  project,
  onUpdateProject,
  onToggleTabForProject,
  onTogglePluginForProject,
  onUploadProjectLogo,
  onResetProjectLogo,
  onToggleArchiveProject,
  onNotify,
  includePlugins = true
}) => {
  const currentTabs = project.enabledTabs || ['tasks', 'cart', 'knowledge', 'extras'];
  const currentPlugins = project.enabledPlugins || [];
  const isPrivate = project.domain === 'private';
  const isPermanent = project.lifecycle !== 'project';

  const modules: Array<{
    id: 'tasks' | 'knowledge' | 'extras';
    label: string;
  }> = [
    { id: 'tasks', label: 'Tasks' },
    { id: 'knowledge', label: 'Wissen' },
    { id: 'extras', label: 'Extras' }
  ];
  const activeModuleCount = modules.filter((m) => currentTabs.includes(m.id)).length;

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

  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span
          className={`px-2 py-0.5 rounded font-semibold ${
            isPermanent
              ? 'bg-emerald-500/15 text-emerald-300'
              : 'bg-[#E5A93C]/15 text-[#E5A93C]'
          }`}
        >
          {isPermanent ? 'Dauerbegleiter' : 'Einzelprojekt'}
        </span>
        <span className="text-[#94A3B8]">•</span>
        <span
          className={`px-2 py-0.5 rounded font-semibold ${
            isPrivate
              ? 'bg-purple-500/15 text-purple-300'
              : 'bg-teal-500/15 text-teal-300'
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
          className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-2 active:scale-95 transition border border-white/10 bg-[#242930] hover:bg-[#2A3038] cursor-pointer"
        >
          <Camera className="w-4 h-4 text-[#14B8A6]" />
          <span>Bild ändern</span>
        </button>
        {onResetProjectLogo && (
          <button
            type="button"
            onClick={() => onResetProjectLogo(project.id)}
            className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold text-[#94A3B8] hover:text-white bg-[#242930] border border-white/5 active:scale-95 transition cursor-pointer"
          >
            Standard-Logo
          </button>
        )}
      </div>

      {/* Name bearbeiten */}
      <div className="space-y-1">
        <label className="text-[#94A3B8] font-medium block">Projekt-Name:</label>
        <input
          type="text"
          data-testid={`project-settings-name-${project.id}`}
          value={project.name}
          onChange={(e) => onUpdateProject?.(project.id, { name: e.target.value })}
          className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#181A1B] text-white border border-white/10 focus:outline-none focus:border-[#14B8A6]"
        />
      </div>

      {/* Farbe bearbeiten */}
      <div className="space-y-1">
        <label className="text-[#94A3B8] font-medium block">Akzentfarbe:</label>
        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="text"
            value={project.accentColor || '#14B8A6'}
            onChange={(e) =>
              onUpdateProject?.(project.id, { accentColor: e.target.value })
            }
            className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-mono bg-[#181A1B] text-white border border-white/10 focus:outline-none focus:border-[#14B8A6]"
          />
        </div>
        <div className="flex items-center gap-1.5 flex-wrap pt-1">
          {PROJECT_COLOR_PRESETS.map((c) => (
            <button
              type="button"
              key={c.hex}
              onClick={() => onUpdateProject?.(project.id, { accentColor: c.hex })}
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center bg-[#181A1B] border border-white/10 active:scale-95 transition cursor-pointer"
              title={`${c.label} ${c.hex}`}
              aria-label={`${c.label} ${c.hex}`}
            >
              <span
                className="w-5 h-5 rounded-full border border-white/30"
                style={{ backgroundColor: c.hex }}
              />
            </button>
          ))}
        </div>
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
                ? 'bg-[#0A9396] text-white border-[#14B8A6]'
                : 'bg-[#181A1B] text-[#94A3B8] border-white/10 hover:text-white'
            }`}
          >
            Dauerbegleiter
          </button>
          <button
            type="button"
            onClick={() => onUpdateProject?.(project.id, { lifecycle: 'project' })}
            className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
              !isPermanent
                ? 'bg-[#D97706] text-white border-[#F59E0B]'
                : 'bg-[#181A1B] text-[#94A3B8] border-white/10 hover:text-white'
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
                ? 'bg-[#0A9396] text-white border-[#14B8A6]'
                : 'bg-[#181A1B] text-[#94A3B8] border-white/10 hover:text-white'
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
                ? 'bg-[#4F46E5] text-white border-[#818CF8]'
                : 'bg-[#181A1B] text-[#94A3B8] border-white/10 hover:text-white'
            }`}
          >
            Privat (Persönlich)
          </button>
        </div>
      </div>

      {/* Aktive Module */}
      <div className="space-y-1">
        <label className="text-[#94A3B8] font-medium block">
          Aktive Modul-Bereiche ({activeModuleCount} / 3 aktiv):
        </label>
        <div className="grid grid-cols-3 gap-2">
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
                    ? 'bg-[#0A9396] text-white border-[#14B8A6]'
                    : 'bg-[#181A1B] text-[#94A3B8] border-white/10 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Gesamt-Übersicht */}
      <ZentraleToggleRow
        title="Gesamt-Übersicht"
        description={
          project.overviewEnabled !== false
            ? 'Im Menü aktiv (alle Bereiche gemeinsam)'
            : 'Ausgeblendet (nur gezielte Einzelbereiche)'
        }
        checked={project.overviewEnabled !== false}
        onToggle={() =>
          onUpdateProject?.(project.id, {
            overviewEnabled: !(project.overviewEnabled !== false)
          })
        }
        onLabel="Aktiviert"
        offLabel="Deaktiviert"
        ariaLabel="Gesamt-Übersicht für dieses Projekt umschalten"
        containerClassName="p-3 rounded-2xl bg-[#181A1B] border border-white/5"
      />

      {/* Vorschriften-Wächter */}
      <ZentraleToggleRow
        title="Vorschriften-Wächter (⚖️) im Fächer anzeigen"
        description={
          project.legalWatchEnabled !== false
            ? 'Im Daumen-Fächer aktiv'
            : 'Ausgeblendet (geschlossene Schublade)'
        }
        checked={project.legalWatchEnabled !== false}
        onToggle={() =>
          onUpdateProject?.(project.id, {
            legalWatchEnabled: !(project.legalWatchEnabled !== false)
          })
        }
        onLabel="An"
        offLabel="Aus"
        containerClassName="p-3 rounded-2xl bg-[#181A1B] border border-white/5"
      />

      {/* Projekt-Werkzeuge / Plugins */}
      {includePlugins && onTogglePluginForProject && (
        <div className="space-y-1.5">
          <label className="text-[#94A3B8] font-medium flex items-center gap-1.5">
            <Puzzle className="w-3.5 h-3.5 text-[#14B8A6]" />
            <span>Projekt-Werkzeuge / Plugins:</span>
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
                      ? 'bg-[#0A9396] text-white border-[#14B8A6]'
                      : 'bg-[#181A1B] text-[#94A3B8] border-white/10 hover:text-white'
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
          className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#242930] hover:bg-[#2A3038] text-white border border-white/10 flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
          title="Einzelnes Projekt als JSON sichern"
        >
          <Download className="w-3.5 h-3.5 text-[#14B8A6]" />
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
              ? 'bg-[#0A9396] text-white border-[#14B8A6]'
              : 'bg-[#242930] text-[#94A3B8] hover:text-white border-white/10'
          }`}
        >
          {project.archived ? 'Reaktivieren' : 'Archivieren'}
        </button>
      </div>
    </div>
  );
};

interface ProjectSettingsSheetProps extends Omit<ProjectSettingsFieldsProps, 'project' | 'includePlugins'> {
  isOpen: boolean;
  project?: Project;
  onClose: () => void;
}

/**
 * Sauberes Bottom-Sheet / Modal für alle projektspezifischen Einstellungen
 * direkt über das Projekt-Zahnrad (⚙) im Projektkopf oder aus Zentrale Bereich 1.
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
      className="fixed inset-0 z-[58] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Projekt-Einstellungen: ${project.name}`}
        data-testid="project-settings-sheet"
        className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#191C22] border border-white/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 bg-[#111317]/60 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <ProjectAvatar project={project} sizeClass="w-9 h-9" />
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#F1F5F9] break-words">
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
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl bg-[#22262F] text-[#94A3B8] hover:text-white border border-white/10 flex items-center justify-center active:scale-95 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <ProjectSettingsFields project={project} includePlugins {...fieldProps} />
        </div>

        <div className="px-4 py-3 border-t border-white/5 bg-[#111317]/40 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-xl text-xs font-bold text-[#111317] active:scale-95 transition cursor-pointer"
            style={{ backgroundColor: DESIGN_TOKENS.accentHoney }}
          >
            Fertig
          </button>
        </div>
      </div>
    </div>
  );
};
