import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, ListChecks } from 'lucide-react';
import { TaskItem } from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';

interface ProjectTaskDeckProps {
  tasks: TaskItem[];
  color: string;
  tint: string;
  /** Aufgabe, die gerade sanft abgehakt wird */
  completingTaskId?: string | null;
  onComplete: (task: TaskItem) => void;
  onOpen: (task: TaskItem) => void;
}

/** „[Thema] Titel“ in Thema und Titel trennen */
function splitTitle(title: string): { group: string; text: string } {
  const m = title.match(/^\[(.*?)\]\s*(.*)$/);
  return m ? { group: m[1], text: m[2] } : { group: '', text: title };
}

/**
 * Offene Aufgaben eines Projekts als Kartenstapel wie auf Heist: eine Karte groß,
 * Wischen blättert zur nächsten.
 */
export const ProjectTaskDeck: React.FC<ProjectTaskDeckProps> = ({
  tasks,
  color,
  tint,
  completingTaskId,
  onComplete,
  onOpen
}) => {
  const deckRef = useRef<HTMLDivElement | null>(null);
  const [shown, setShown] = useState(0);
  const many = tasks.length > 1;

  // Fällt die gezeigte Karte weg (erledigt), bleibt der Zähler im Rahmen
  useEffect(() => {
    if (shown > tasks.length - 1) setShown(Math.max(0, tasks.length - 1));
  }, [tasks.length, shown]);

  const onScroll = () => {
    const deck = deckRef.current;
    if (!deck) return;
    const cards = Array.from(deck.children) as HTMLElement[];
    const middle = deck.scrollLeft + deck.clientWidth / 2;
    let best = 0;
    let bestDist = Infinity;
    cards.forEach((card, i) => {
      const dist = Math.abs(card.offsetLeft - deck.offsetLeft + card.offsetWidth / 2 - middle);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    if (best !== shown) setShown(best);
  };

  if (tasks.length === 0) return null;

  return (
    <section data-testid="project-task-deck" aria-label="Offene Aufgaben zum Blättern" className="space-y-2">
      <div
        ref={deckRef}
        onScroll={onScroll}
        className={`-mx-3 ${many ? 'px-8 scroll-px-8' : 'px-3 scroll-px-3'} flex items-stretch gap-3 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
      >
        {tasks.map((task, index) => {
          const split = splitTitle(task.title);
          const text = split.text;
          const group = task.assemblyGroup || split.group;
          const steps = task.subTasks || [];
          const doneSteps = steps.filter((s) => s.completed).length;
          const glowing = completingTaskId === task.id;
          return (
            <article
              key={task.id}
              data-testid="project-task-card"
              data-task-id={task.id}
              className="snap-center shrink-0 w-full rounded-3xl border p-4 flex flex-col gap-3 transition-colors"
              style={{
                borderColor: index === shown ? `${color}99` : DESIGN_TOKENS.borderSubtle,
                background: `linear-gradient(180deg, ${tint} 0%, ${DESIGN_TOKENS.surface} 65%)`
              }}
            >
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-semibold" style={{ color }}>
                  {many ? `Aufgabe ${index + 1} von ${tasks.length}` : 'Als Nächstes'}
                </span>
                {group && (
                  <span className="min-w-0 truncate px-2.5 py-0.5 rounded-full text-xs font-semibold text-[#CBD5E1] bg-white/[0.06] border border-white/[0.07]">
                    {group}
                  </span>
                )}
              </div>
              <button
                type="button"
                data-testid="project-task-card-open"
                onClick={() => onOpen(task)}
                className="w-full min-h-[56px] text-left cursor-pointer active:scale-[0.99] transition"
              >
                <span className="block text-[22px] font-bold text-[#F1F5F9] leading-tight break-words">{text}</span>
                {task.description && (
                  <span className="block mt-1 text-[15px] text-[#CBD5E1] leading-snug line-clamp-2 break-words">
                    {task.description}
                  </span>
                )}
              </button>
              {steps.length > 0 && (
                <div className="space-y-1.5" data-testid="project-task-card-steps">
                  <div className="flex items-center gap-2 text-sm text-[#CBD5E1]">
                    <ListChecks className="w-4 h-4 shrink-0" style={{ color }} aria-hidden="true" />
                    {doneSteps} von {steps.length} Schritten
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${(doneSteps / steps.length) * 100}%`, backgroundColor: color }}
                    />
                  </div>
                </div>
              )}
              <div className="mt-auto grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  data-testid="project-task-card-done"
                  aria-label={`„${text}“ erledigt`}
                  onClick={() => onComplete(task)}
                  className={`min-h-[52px] rounded-2xl text-[15px] font-bold text-white flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer ${
                    glowing ? 'opacity-60' : ''
                  }`}
                  style={{ backgroundColor: color }}
                >
                  <Check className="w-5 h-5" aria-hidden="true" />
                  Erledigt
                </button>
                <button
                  type="button"
                  onClick={() => onOpen(task)}
                  className="min-h-[52px] rounded-2xl text-[15px] font-semibold text-[#F1F5F9] bg-white/[0.05] border border-white/[0.07] flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                >
                  Öffnen
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {many && (
        <div className="flex justify-center gap-1.5" aria-hidden="true">
          {tasks.slice(0, 12).map((task, i) => (
            <span
              key={task.id}
              className="h-1.5 rounded-full transition-all"
              style={{
                width: i === shown ? 16 : 6,
                backgroundColor: i === shown ? '#CBD5E1' : 'rgba(148,163,184,0.35)'
              }}
            />
          ))}
        </div>
      )}
    </section>
  );
};
