import React, { useMemo, useRef, useState } from 'react';
import { CalendarDays, Check, CheckCircle2, ChevronDown, Maximize2, Mic, ShoppingCart, Sun, FolderOpen } from 'lucide-react';
import { Project, TaskItem } from '../types';
import { DESIGN_TOKENS } from '../config/designTokens';
import { resolveProjectThemeColors } from '../config/brandConfig';
import { ProjectAvatar } from '../components/RaccoonAvatar';
import { buildShoppingLists } from '../services/shopping';
import { AiTouchedDot } from './front/AiTouchedDot';

export interface FlipTimelineItem {
  id: string;
  time: string;
  title: string;
  startMin: number;
  endMin: number;
}

interface Flip7Props {
  projects: Project[];
  /** Was heute eine Uhrzeit hat, Privates nur als „Termin“ */
  timeline: FlipTimelineItem[];
  /** Projekt des laufenden Blocks, dessen Aufgaben stehen vorne */
  focusProjectId?: string | null;
  companionName: string;
  notice: string | null;
  onDismissNotice: () => void;
  onToggleTask: (projectId: string, taskId: string) => void;
  onToggleCartItem: (projectId: string, cartId: string) => void;
  onOpenVoice: () => void;
  onExitCoverMode: () => void;
}

type FlipTab = 'today' | 'projects' | 'cart';

const TABS: Array<{ id: FlipTab; label: string; icon: typeof Sun }> = [
  { id: 'today', label: 'Heute', icon: Sun },
  { id: 'projects', label: 'Projekte', icon: FolderOpen },
  { id: 'cart', label: 'Einkauf', icon: ShoppingCart }
];

const cleanTitle = (title: string) => title.replace(/^\[(.*?)\]\s*/, '');

/** Eine Zeile zum Abhaken: Aufgabe oder Artikel */
const CheckRow: React.FC<{
  title: string;
  sub?: string;
  color: string;
  aiTouched?: boolean;
  testId: string;
  onToggle: () => void;
}> = ({ title, sub, color, aiTouched, testId, onToggle }) => (
  <button
    type="button"
    data-testid={testId}
    onClick={onToggle}
    className="w-full min-h-[48px] px-3 py-2 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex items-center gap-3 text-left active:scale-[0.99] transition cursor-pointer"
  >
    <span className="w-6 h-6 rounded-lg border-2 shrink-0" style={{ borderColor: color }} aria-hidden="true" />
    <span className="min-w-0 flex-1">
      <span className="flex items-center gap-2 text-[15px] font-semibold text-[#F1F5F9] leading-snug">
        <span className="min-w-0 truncate">{title}</span>
        {aiTouched && <AiTouchedDot />}
      </span>
      {sub && <span className="block text-xs text-[#94A3B8] truncate">{sub}</span>}
    </span>
  </button>
);

/**
 * Außendisplay (Galaxy Z Flip 7): füllt den ganzen kleinen Bildschirm, gleiche Optik wie die App.
 * Oben Heute, Projekte und Einkauf zum Umschalten, unten Gisela wie gewohnt.
 */
export const Flip7CoverView: React.FC<Flip7Props> = ({
  projects,
  timeline,
  focusProjectId,
  companionName,
  notice,
  onDismissNotice,
  onToggleTask,
  onToggleCartItem,
  onOpenVoice,
  onExitCoverMode
}) => {
  const [tab, setTab] = useState<FlipTab>('today');
  const [openProjectId, setOpenProjectId] = useState<string | null>(null);
  const [dragX, setDragX] = useState(0);
  const dragStart = useRef<number | null>(null);

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const dateLabel = now.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
  const active = projects.filter((p) => !p.archived);
  const colorOf = (p?: Project) => (p ? resolveProjectThemeColors(p, p.domain).primary : DESIGN_TOKENS.neptune.highlight);

  /** Offene Aufgaben, Projekt des laufenden Blocks zuerst */
  const nextTasks = useMemo(() => {
    const ordered = [...active].sort((a, b) => Number(b.id === focusProjectId) - Number(a.id === focusProjectId));
    const list: Array<{ project: Project; task: TaskItem }> = [];
    for (const project of ordered) {
      for (const task of project.tasks) {
        if (!task.completed) list.push({ project, task });
        if (list.length >= 4) return list;
      }
    }
    return list;
  }, [active, focusProjectId]);

  const weekList = useMemo(() => buildShoppingLists(active)[0], [active]);
  const weekOpen = (weekList?.entries || []).filter((e) => !e.item.completed && !e.item.later);

  const timed = timeline.filter((t) => t.startMin >= 0 && t.endMin > nowMin).slice(0, 4);

  return (
    <div
      data-testid="flip-cover"
      className="h-[100dvh] flex flex-col select-none bandit-safe overflow-hidden"
      style={{ backgroundColor: DESIGN_TOKENS.canvas, color: '#F1F5F9' }}
    >
      <header className="px-3 pt-2 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <span className="block text-lg font-extrabold leading-tight">Heist</span>
          <span data-testid="flip-date" className="block text-xs text-[#94A3B8]">
            {dateLabel}
          </span>
        </div>
        <button
          type="button"
          data-testid="flip-exit"
          aria-label="Aufklappen"
          onClick={onExitCoverMode}
          className="w-11 h-11 rounded-2xl flex items-center justify-center text-[#CBD5E1] bg-white/[0.05] border border-white/[0.07] active:scale-95 transition cursor-pointer"
        >
          <Maximize2 className="w-5 h-5" />
        </button>
      </header>

      <div role="tablist" aria-label="Ansicht" className="mx-3 mt-2 grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#101318] border border-white/[0.05] shrink-0">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            data-testid={`flip-tab-${id}`}
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`min-h-[40px] rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              tab === id ? 'text-white' : 'text-[#94A3B8]'
            }`}
            style={tab === id ? { backgroundColor: DESIGN_TOKENS.neptune.base } : undefined}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      <main className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-2">
        {tab === 'today' && (
          <>
            {timed.length > 0 ? (
              <div data-testid="flip-timeline" className="space-y-1.5">
                {timed.map((item) => {
                  const isNow = item.startMin <= nowMin && nowMin < item.endMin;
                  return (
                    <div
                      key={`${item.id}-${item.startMin}`}
                      className="px-3 py-2 rounded-2xl border flex items-center gap-3"
                      style={{
                        backgroundColor: isNow ? 'rgba(229,169,60,0.10)' : DESIGN_TOKENS.surface,
                        borderColor: isNow ? 'rgba(229,169,60,0.45)' : DESIGN_TOKENS.borderSubtle
                      }}
                    >
                      <span className="text-sm font-semibold tabular-nums shrink-0" style={{ color: isNow ? '#E5A93C' : '#CBD5E1' }}>
                        {isNow ? 'Jetzt' : item.time.split('–')[0]}
                      </span>
                      <span className="min-w-0 truncate text-[15px] font-semibold">{item.title}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="px-1 flex items-center gap-2 text-sm text-[#94A3B8]">
                <CalendarDays className="w-4 h-4" aria-hidden="true" />
                Heute nichts Festes mehr
              </p>
            )}
            <h2 className="px-1 pt-1 text-xs font-semibold text-[#94A3B8]">Als Nächstes</h2>
            {nextTasks.length === 0 ? (
              <p className="px-1 text-sm text-[#94A3B8]">Alles erledigt.</p>
            ) : (
              nextTasks.map(({ project, task }) => (
                <CheckRow
                  key={task.id}
                  testId="flip-task"
                  title={cleanTitle(task.title)}
                  sub={project.name}
                  color={colorOf(project)}
                  aiTouched={task.aiTouched}
                  onToggle={() => onToggleTask(project.id, task.id)}
                />
              ))
            )}
          </>
        )}

        {tab === 'projects' &&
          active.map((project) => {
            const open = project.tasks.filter((t) => !t.completed);
            const isOpen = openProjectId === project.id;
            const color = colorOf(project);
            return (
              <div
                key={project.id}
                className="rounded-2xl border overflow-hidden"
                style={{ borderColor: `${color}55`, background: `linear-gradient(180deg, ${color}26 0%, ${DESIGN_TOKENS.surface} 80%)` }}
              >
                <button
                  type="button"
                  data-testid={`flip-project-${project.id}`}
                  aria-expanded={isOpen}
                  onClick={() => setOpenProjectId(isOpen ? null : project.id)}
                  className="w-full min-h-[52px] px-3 flex items-center gap-3 text-left cursor-pointer"
                >
                  <ProjectAvatar project={project} sizeClass="w-8 h-8" />
                  <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{project.name}</span>
                  <span className="text-xs font-semibold text-[#CBD5E1] shrink-0">{open.length} offen</span>
                  <ChevronDown className={`w-4 h-4 text-[#94A3B8] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="px-2 pb-2 space-y-1.5">
                    {open.length === 0 ? (
                      <p className="px-2 py-1 text-sm text-[#94A3B8]">Nichts offen.</p>
                    ) : (
                      open.slice(0, 6).map((task) => (
                        <CheckRow
                          key={task.id}
                          testId="flip-project-task"
                          title={cleanTitle(task.title)}
                          color={color}
                          aiTouched={task.aiTouched}
                          onToggle={() => onToggleTask(project.id, task.id)}
                        />
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}

        {tab === 'cart' &&
          (weekOpen.length === 0 ? (
            <p className="px-1 text-sm text-[#94A3B8]">Im Wocheneinkauf ist nichts offen.</p>
          ) : (
            weekOpen.map(({ item, projectId }) => (
              <CheckRow
                key={item.id}
                testId="flip-cart-item"
                title={item.title}
                sub={[item.quantity !== '1x' ? item.quantity : '', item.store || ''].filter(Boolean).join(' · ') || undefined}
                color="#3B8B9E"
                onToggle={() => onToggleCartItem(projectId, item.id)}
              />
            ))
          ))}
      </main>

      {notice && (
        <div className="px-3 pb-2 shrink-0">
          <div
            role="status"
            data-testid="flip-notice"
            className="px-3 py-2 rounded-2xl border flex items-center gap-2.5 touch-pan-y"
            style={{
              backgroundColor: DESIGN_TOKENS.notice.background,
              borderColor: DESIGN_TOKENS.notice.border,
              boxShadow: DESIGN_TOKENS.notice.shadow,
              transform: `translateX(${dragX}px)`,
              opacity: 1 - Math.min(Math.abs(dragX) / 160, 0.7),
              transition: dragStart.current === null ? 'transform 200ms, opacity 200ms' : 'none'
            }}
            onPointerDown={(e) => {
              dragStart.current = e.clientX;
            }}
            onPointerMove={(e) => {
              if (dragStart.current !== null) setDragX(e.clientX - dragStart.current);
            }}
            onPointerUp={() => {
              const far = Math.abs(dragX) > 80;
              dragStart.current = null;
              setDragX(0);
              if (far) onDismissNotice();
            }}
            onPointerCancel={() => {
              dragStart.current = null;
              setDragX(0);
            }}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#C5E4EA]" aria-hidden="true" />
            <span className="min-w-0 flex-1 text-sm font-semibold leading-snug line-clamp-2">{notice}</span>
            <button
              type="button"
              data-testid="flip-notice-ok"
              onClick={onDismissNotice}
              className="min-h-[40px] px-3 rounded-xl text-sm font-bold text-white shrink-0 flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              OK
            </button>
          </div>
        </div>
      )}

      <div className="px-3 pb-3 shrink-0">
        <button
          type="button"
          data-testid="flip-voice"
          onClick={onOpenVoice}
          className="w-full min-h-[52px] px-4 rounded-full flex items-center gap-3 text-left border active:scale-[0.99] transition cursor-pointer"
          style={{
            background: `linear-gradient(135deg, ${DESIGN_TOKENS.companionPetrol}, ${DESIGN_TOKENS.neptune.base})`,
            borderColor: DESIGN_TOKENS.companionHighlight
          }}
        >
          <span className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center shrink-0">
            <Mic className="w-5 h-5 text-white" />
          </span>
          <span className="min-w-0 flex-1 text-[15px] font-semibold text-white truncate">
            Mit {companionName} sprechen
          </span>
        </button>
      </div>
    </div>
  );
};
