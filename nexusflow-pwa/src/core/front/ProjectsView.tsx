import React from 'react';
import { ChevronRight, FolderPlus } from 'lucide-react';
import { DomainType, Project } from '../../types';
import { resolveProjectThemeColors } from '../../config/brandConfig';
import { ProjectAvatar } from '../../components/RaccoonAvatar';

interface ProjectsViewProps {
  projects: Project[];
  onSelectProject: (project: Project) => void;
  onOpenNewProjectModal?: (domain?: DomainType) => void;
}

/** Alle Projekte, nach Arbeit und Privat getrennt. */
export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  onSelectProject,
  onOpenNewProjectModal
}) => {
  const groups = (['business', 'private'] as const).map((domain) => ({
    domain,
    label: domain === 'business' ? 'Arbeit' : 'Privat',
    testId: domain === 'business' ? 'home-section-work' : 'home-section-private',
    projects: projects.filter((p) => !p.archived && (p.domain === 'private') === (domain === 'private'))
  }));

  return (
    <div data-testid="projects-view" className="space-y-5">
      {groups.map((group) =>
        group.projects.length === 0 ? null : (
          <section key={group.domain} data-testid={group.testId} className="space-y-2.5">
            <h2 className="text-sm font-semibold text-[#94A3B8] px-1">{group.label}</h2>
            {group.projects.map((project) => {
              const color = resolveProjectThemeColors(project, group.domain).primary;
              const openCount = project.tasks.filter((t) => !t.completed).length;
              if (project.bannerUrl) {
                return (
                  <button
                    key={project.id}
                    type="button"
                    data-testid={`home-project-card-${project.id}`}
                    data-banner="true"
                    aria-label={project.name}
                    onClick={() => onSelectProject(project)}
                    className="block w-full min-h-[64px] rounded-[22px] border border-white/[0.07] overflow-hidden relative shadow-sm active:scale-[0.99] transition cursor-pointer"
                    style={{ backgroundColor: color }}
                  >
                    {/* Ganzes Bild in seinem eigenen Seitenverhältnis, nichts abgeschnitten */}
                    <img src={project.bannerUrl} alt="" className="block w-full h-auto max-h-[220px] object-contain" />
                    <span className="sr-only">{project.name}</span>
                  </button>
                );
              }
              return (
                <button
                  key={project.id}
                  type="button"
                  data-testid={`home-project-card-${project.id}`}
                  onClick={() => onSelectProject(project)}
                  className="w-full min-h-[68px] rounded-2xl border border-white/[0.07] bg-[#1C2028] hover:bg-[#252A34] relative overflow-hidden p-3.5 pl-4 flex items-center gap-3 text-left shadow-sm active:scale-[0.99] transition cursor-pointer"
                >
                  <span
                    className="absolute left-0 top-0 bottom-0 w-[3px]"
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />
                  <ProjectAvatar project={project} sizeClass="w-10 h-10" />
                  <span className="min-w-0 flex-1 text-[17px] font-semibold text-[#F1F5F9] leading-snug break-words">
                    {project.name}
                  </span>
                  <span className="text-sm font-mono text-[#CBD5E1] shrink-0">{openCount} offen</span>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" aria-hidden="true" />
                </button>
              );
            })}
          </section>
        )
      )}
      {onOpenNewProjectModal && (
        <button
          type="button"
          data-testid="home-new-project-btn"
          onClick={() => onOpenNewProjectModal('business')}
          className="w-full min-h-[48px] px-4 rounded-2xl text-sm font-semibold text-[#F1F5F9] bg-[#1C2028] border border-white/[0.07] flex items-center gap-2.5 active:scale-[0.99] transition cursor-pointer"
        >
          <FolderPlus className="w-5 h-5 text-[#3B8B9E] shrink-0" aria-hidden="true" />
          Neues Projekt
        </button>
      )}
    </div>
  );
};
