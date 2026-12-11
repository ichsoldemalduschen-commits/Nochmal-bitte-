import React from 'react';
import { Mic } from 'lucide-react';
import { Project, TaskItem, THEME } from '../types';
import { DESIGN_TOKENS } from '../config/designTokens';
import { ProjectAvatar } from '../components/RaccoonAvatar';

interface Flip7Props {
  activeProject?: Project;
  fallbackProjectName?: string;
  topTasks: Array<{ projectId: string; projectName: string; task: TaskItem }>;
  onToggleTask: (projectId: string, taskId: string) => void;
  onOpenVoice: () => void;
  onExitCoverMode: () => void;
}

export const Flip7CoverView: React.FC<Flip7Props> = ({
  activeProject,
  fallbackProjectName,
  topTasks,
  onToggleTask,
  onOpenVoice,
  onExitCoverMode
}) => {
  const resolvedProjectName =
    activeProject?.name || topTasks[0]?.projectName || fallbackProjectName || 'Mein Projekt';
  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center p-4 select-none"
      style={{ backgroundColor: DESIGN_TOKENS.canvas, color: THEME.textMain }}
    >
      <div
        className="w-full max-w-[356px] rounded-[34px] p-4 border-2 shadow-2xl flex flex-col justify-between gap-3"
        style={{
          backgroundColor: THEME.bgMain,
          borderColor: THEME.accentPrimary,
          minHeight: '348px',
          boxShadow: '0 20px 60px rgba(15, 76, 92, 0.32)'
        }}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <div className="flex items-center gap-2 min-w-0">
            <ProjectAvatar project={activeProject} sizeClass="w-7 h-7" />
            <div className="min-w-0">
              <span className="text-xs uppercase tracking-wider text-[#3B8B9E] font-bold block">
                Flip 7 Cover-Modus
              </span>
              <span className="text-xs font-bold text-white truncate block">
                {resolvedProjectName}
              </span>
            </div>
          </div>
          <button
            onClick={onExitCoverMode}
            className="min-h-[44px] px-3.5 rounded-full text-xs font-semibold bg-[#252A34] text-[#CBD5E1] hover:text-white border border-white/10 shrink-0 active:scale-95 transition"
          >
            Aufklappen
          </button>
        </div>

        <button
          onClick={onOpenVoice}
          className="w-full min-h-[44px] py-4 rounded-2xl flex items-center justify-center gap-3 text-white font-bold text-sm shadow-lg transition active:scale-95 border"
          style={{
            background: `linear-gradient(135deg, ${DESIGN_TOKENS.companionPetrol}, ${DESIGN_TOKENS.neptune.base})`,
            borderColor: DESIGN_TOKENS.companionHighlight
          }}
        >
          <div className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center">
            <Mic className="w-5 h-5 text-white" />
          </div>
          <div className="text-left">
            <span className="block text-sm font-bold leading-tight">Sprachbefehl / Notiz</span>
            <span className="block text-xs text-[#E5E7EB]/80 font-normal">
              Antippen oder Alt + S
            </span>
          </div>
        </button>

        <div className="space-y-1.5">
          <span className="text-xs font-bold uppercase tracking-wide text-[#94A3B8] block">
            Top 3 offene Punkte (Sofort abhaken):
          </span>
          {topTasks.length === 0 ? (
            <div className="p-2.5 rounded-2xl bg-[#252A34] text-center text-xs text-[#3B8B9E]">
              Alle aktuellen Tasks erledigt!
            </div>
          ) : (
            topTasks.map(({ projectId, projectName, task }) => (
              <button
                type="button"
                key={task.id}
                onClick={() => onToggleTask(projectId, task.id)}
                className="w-full min-h-[44px] p-2.5 rounded-2xl bg-[#252A34] border border-white/10 hover:border-[#3B8B9E] flex items-center gap-2.5 cursor-pointer transition text-left"
              >
                <div
                  className="w-4 h-4 rounded border shrink-0"
                  style={{ borderColor: THEME.accentHighlight }}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-white truncate">{task.title}</p>
                  <span className="text-xs text-[#3B8B9E] truncate block">{projectName}</span>
                </div>
                {task.aiTouched && (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: THEME.aiRedDot }}
                  />
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};