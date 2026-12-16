import React, { useState } from 'react';
import {
  Plus,
  RefreshCw,
  Settings
} from 'lucide-react';
import { DomainType, Project } from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { resolveProjectThemeColors } from '../../config/brandConfig';
import { ZentraleAccordion, ZentraleAdvanced } from './ZentralePrimitives';
import { FloatingWindow } from '../front/FloatingWindow';

interface ProjectsSectionProps {
  isOpen: boolean;
  onToggle: () => void;
  projects: Project[];
  onToggleArchiveProject: (projectId: string) => void;
  onOpenProjectSettings: (projectId: string) => void;
  onCreateProject?: (input: { name: string; subtitle?: string; domain: DomainType }) => void;
  onResetProjectStructure?: () => void;
}

/**
 * Bereich 1 der Zentrale: übersichtliche Projektliste (+ Neues Projekt, Direkt-Editor
 * über das gemeinsame ProjectSettingsFields-Modul) & sicheres Stammdaten-Reset.
 */
export const ProjectsSection: React.FC<ProjectsSectionProps> = ({
  isOpen,
  onToggle,
  projects,
  onToggleArchiveProject,
  onOpenProjectSettings,
  onCreateProject,
  onResetProjectStructure
}) => {
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newDomain, setNewDomain] = useState<DomainType>('business');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const activeProjects = projects.filter((p) => !p.archived);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean || !onCreateProject) return;
    onCreateProject({
      name: clean,
      subtitle: newSubtitle.trim() || undefined,
      domain: newDomain
    });
    setNewName('');
    setNewSubtitle('');
    setNewDomain('business');
    setCreateOpen(false);
  };

  return (
    <ZentraleAccordion
      id="projects"
      title="Projekte"
      subtitle="Anlegen, einstellen, zurückholen"
      statusText={`${activeProjects.length} aktiv`}
      icon={<Settings className="w-[18px] h-[18px] text-[#3B8B9E]" />}
      isOpen={isOpen}
      onToggle={onToggle}
    >
      {/* ── Neues Projekt anlegen (aufklappbar) ── */}
      {onCreateProject && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setCreateOpen((v) => !v)}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl text-xs font-bold text-[#F1F5F9] bg-[#252A34] hover:bg-[#2C3340] border border-white/10 flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#3B8B9E]" />
            <span>Neues Projekt</span>
          </button>

          <FloatingWindow
            open={createOpen}
            title="Neues Projekt"
            icon={<Plus className="w-5 h-5 text-[#3B8B9E]" />}
            testId="project-add-window"
            onClose={() => setCreateOpen(false)}
          >
            <form onSubmit={handleCreateSubmit} className="space-y-2.5">
              <input
                type="text"
                autoFocus
                data-testid="project-add-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Projektname..."
                className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-sm bg-[#1C2028] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
              />
              <input
                type="text"
                value={newSubtitle}
                onChange={(e) => setNewSubtitle(e.target.value)}
                placeholder="Kurzbeschreibung (optional)..."
                className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-sm bg-[#1C2028] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewDomain('business')}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    newDomain === 'business'
                      ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                      : 'bg-[#1C2028] text-[#94A3B8] border-white/10'
                  }`}
                >
                  Business
                </button>
                <button
                  type="button"
                  onClick={() => setNewDomain('private')}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    newDomain === 'private'
                      ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                      : 'bg-[#1C2028] text-[#94A3B8] border-white/10'
                  }`}
                >
                  Privat
                </button>
              </div>
              <div className="flex flex-wrap gap-2 justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold text-[#94A3B8] bg-[#1C2028] border border-white/10 cursor-pointer"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={!newName.trim()}
                  className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-white border border-[#3B8B9E]/40 disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
                >
                  Anlegen
                </button>
              </div>
            </form>
          </FloatingWindow>
        </div>
      )}

      {/* ── Verschlankte Projektliste mit Direkt-Editor (shared ProjectSettingsFields + Farbkreis) ── */}
      <div className="space-y-3">
        {projects.map((proj) => {
          const isPrivate = proj.domain === 'private';
          const resolvedColor = resolveProjectThemeColors(proj, proj.domain).primary;

          return (
            <div
              key={proj.id}
              className={`rounded-2xl border transition-all overflow-hidden ${
                proj.archived
                  ? 'bg-[#14171D]/70 border-white/[0.05] opacity-85'
                  : 'bg-[#14171D] border-white/[0.07]'
              }`}
            >
              <button
                type="button"
                data-testid={`settings-project-${proj.id}`}
                onClick={() =>
                  proj.archived ? onToggleArchiveProject(proj.id) : onOpenProjectSettings(proj.id)
                }
                className="w-full min-h-[52px] p-3.5 flex items-center justify-between gap-2.5 text-left active:bg-white/5 transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/25"
                    style={{ backgroundColor: resolvedColor }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-semibold text-[#F1F5F9] break-words">
                      {proj.name}
                      {proj.archived && (
                        <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-[#E5A93C]/20 text-[#E5A93C] font-semibold border border-[#E5A93C]/30">
                          Archiviert
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#94A3B8]">
                      {isPrivate ? 'Privat' : 'Business'} ·{' '}
                      {proj.lifecycle === 'project' ? 'Einzelprojekt' : 'Dauerbegleiter'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#252A34] text-[#CBD5E1] border border-white/[0.07]">
                    {proj.archived ? 'Zurückholen' : 'Einstellen'}
                  </span>
                </div>
              </button>
            </div>
          );
        })}
      </div>

      {/* ── 2-Stufen-Datenverlust-Schutz für Projekt-Stammdaten aktualisieren ── */}
      {onResetProjectStructure && (
        <ZentraleAdvanced id="projects">
        <div className="space-y-2 pt-1">
          {!confirmResetOpen ? (
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="w-full min-h-[44px] py-2 px-3 rounded-xl text-xs font-bold bg-[#252A34] text-[#CBD5E1] border border-white/10 flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 shrink-0" />
              <span>Alle Projekte durch Beispieldaten ersetzen</span>
            </button>
          ) : (
            <div
              role="alert"
              className="p-3.5 rounded-2xl border border-[#E5A93C]/40 bg-[#E5A93C]/10 space-y-3 animate-fadeIn"
            >
              <div className="text-xs font-semibold text-[#E5A93C] leading-snug">
                Alle deine Projekte, Aufgaben und Einkäufe werden durch Beispieldaten ersetzt. Vorher wird eine Kopie auf diesem Gerät abgelegt.
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(false)}
                  className="flex-1 min-w-[110px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold bg-[#14171D] text-[#F1F5F9] border border-white/15 active:scale-95 transition cursor-pointer"
                >
                  Abbrechen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResetOpen(false);
                    onResetProjectStructure();
                  }}
                  className="flex-1 min-w-[130px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold bg-[#E5A93C] text-[#14171D] active:scale-95 transition cursor-pointer"
                >
                  Ja, ersetzen
                </button>
              </div>
            </div>
          )}
        </div>
        </ZentraleAdvanced>
      )}
    </ZentraleAccordion>
  );
};
