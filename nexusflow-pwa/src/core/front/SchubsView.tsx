import React, { useEffect, useRef, useState } from 'react';
import { Check, Shuffle, X } from 'lucide-react';
import type { Project, SchubsIdea, SchubsOutcome, SchubsRun } from '../../types';
import { resolveProjectThemeColors } from '../../config/brandConfig';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { triggerHapticFeedback } from '../../services/storage';
import { SCHUBS_MINUTES } from '../../services/schubs';

interface SchubsViewProps {
  projects: Project[];
  run: SchubsRun | null;
  /** Vorgabe aus einer Aufgabe oder aus dem Hinweis */
  firstIdea?: SchubsIdea | null;
  onPick: (skip: string[]) => SchubsIdea | null;
  onStart: (idea: SchubsIdea) => void;
  onFinish: (idea: SchubsIdea, outcome: SchubsOutcome) => void;
  onClose: () => void;
}

const primary =
  'w-full min-h-[56px] px-4 rounded-2xl text-[17px] font-bold text-white border border-[#3B8B9E]/40 active:scale-[0.98] transition cursor-pointer';
const quiet =
  'w-full min-h-[52px] px-4 rounded-2xl text-[15px] font-semibold text-[#F1F5F9] bg-[#1C2028] border border-white/10 flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer';
const RING = 2 * Math.PI * 54;

/** Schubs mich: eine kleine Sache, zehn Minuten, dann die Frage, wie es lief. */
export const SchubsView: React.FC<SchubsViewProps> = ({
  projects,
  run,
  firstIdea,
  onPick,
  onStart,
  onFinish,
  onClose
}) => {
  const [idea, setIdea] = useState<SchubsIdea | null>(() => run || firstIdea || onPick([]));
  const [seen, setSeen] = useState<string[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [asking, setAsking] = useState(false);
  const buzzed = useRef(false);

  useEffect(() => {
    if (!run) return undefined;
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [run]);

  const leftMs = run ? Date.parse(run.endsAt) - now : 0;
  const isOver = Boolean(run) && leftMs <= 0;
  useEffect(() => {
    if (isOver && !buzzed.current) triggerHapticFeedback([30, 60, 30]);
    buzzed.current = isOver;
  }, [isOver]);

  const shown = run || idea;
  const project = projects.find((p) => p.id === shown?.projectId);
  const stage = !shown ? 'empty' : !run ? 'pick' : isOver || asking ? 'result' : 'run';

  const another = () => {
    if (!idea) return;
    triggerHapticFeedback(10);
    const next = [...seen, idea.key];
    const found = onPick(next);
    // Einmal durch: von vorn, aber nicht zweimal dasselbe hintereinander
    setSeen(found ? next : [idea.key]);
    setIdea(found || onPick([idea.key]) || idea);
  };

  const start = (target: SchubsIdea) => {
    triggerHapticFeedback(20);
    setAsking(false);
    setNow(Date.now());
    onStart(target);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Schubs mich"
      data-testid="schubs-view"
      className="fixed inset-0 z-50 bg-[#14171D]/95 backdrop-blur-md overflow-y-auto bandit-overlay bandit-safe"
    >
      <div className="min-h-full w-full max-w-[420px] mx-auto p-5 flex flex-col bandit-panel">
        <div className="flex items-center justify-between">
          <span className="text-[15px] font-semibold text-[#94A3B8]">Schubs mich</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl flex items-center justify-center text-[#94A3B8] active:scale-95 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 flex flex-col justify-center gap-4 py-6 min-w-0">
          {stage === 'empty' && (
            <p data-testid="schubs-empty" className="text-[20px] font-semibold text-[#F1F5F9] leading-snug">
              Gerade liegt nichts Kleines herum. Das ist kein Fehler, das ist Freizeit.
            </p>
          )}

          {stage === 'run' && run && (
            <div className="relative w-[200px] h-[200px] mx-auto" data-testid="schubs-timer">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle cx="60" cy="60" r="54" fill="none" stroke="#FFFFFF14" strokeWidth="5" />
                <circle
                  cx="60"
                  cy="60"
                  r="54"
                  fill="none"
                  stroke={DESIGN_TOKENS.neptune.highlight}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={RING}
                  strokeDashoffset={RING * (1 - Math.min(1, leftMs / (SCHUBS_MINUTES * 60_000)))}
                  style={{ transition: 'stroke-dashoffset 1s linear' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[44px] font-bold text-[#F1F5F9] leading-none">{Math.ceil(leftMs / 60_000)}</span>
                <span className="text-[15px] text-[#94A3B8] mt-1">Min. noch</span>
              </div>
            </div>
          )}

          {stage === 'result' && <p className="text-[17px] text-[#CBD5E1]">Wie lief’s?</p>}

          {shown && (
            <div className={`space-y-2 min-w-0 ${stage === 'run' ? 'text-center' : ''}`}>
              {project && (
                <span
                  className={`flex items-center gap-2 text-[15px] text-[#94A3B8] ${stage === 'run' ? 'justify-center' : ''}`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: resolveProjectThemeColors(project, project.domain).primary }}
                  />
                  <span className="truncate">{shown.partOf ? `${project.name} · ${shown.partOf}` : project.name}</span>
                </span>
              )}
              <h2
                data-testid="schubs-title"
                className={`font-bold text-[#F1F5F9] leading-tight break-words ${stage === 'pick' ? 'text-[30px]' : 'text-[22px]'}`}
              >
                {shown.title}
              </h2>
              {stage === 'pick' && (
                <p data-testid="schubs-reason" className="text-[17px] text-[#CBD5E1] leading-relaxed">
                  {shown.reason}
                </p>
              )}
              {stage !== 'result' && shown.firstStep && (
                <p className="text-[15px] text-[#E5A93C] leading-relaxed">Erster Handgriff: {shown.firstStep}</p>
              )}
            </div>
          )}
        </div>

        <div className="space-y-2.5 pb-2">
          {stage === 'pick' && idea && (
            <>
              <button
                type="button"
                data-testid="schubs-start"
                onClick={() => start(idea)}
                className={primary}
                style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
              >
                Los, zehn Minuten
              </button>
              <button type="button" data-testid="schubs-other" onClick={another} className={quiet}>
                <Shuffle className="w-4 h-4 text-[#94A3B8]" />
                Was anderes
              </button>
            </>
          )}
          {stage === 'run' && (
            <>
              <button
                type="button"
                data-testid="schubs-early"
                onClick={() => setAsking(true)}
                className={primary}
                style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
              >
                Schon fertig
              </button>
              <button type="button" data-testid="schubs-hide" onClick={onClose} className={quiet}>
                Läuft im Hintergrund weiter
              </button>
            </>
          )}
          {stage === 'result' && run && (
            <>
              <button
                type="button"
                data-testid="schubs-done"
                onClick={() => onFinish(run, 'done')}
                className={`${primary} flex items-center justify-center gap-2`}
                style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
              >
                <Check className="w-5 h-5 stroke-[3]" />
                Geschafft
              </button>
              <button type="button" data-testid="schubs-started" onClick={() => onFinish(run, 'started')} className={quiet}>
                Angefangen, reicht für heute
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button type="button" data-testid="schubs-again" onClick={() => start(run)} className={quiet}>
                  Noch zehn
                </button>
                <button type="button" data-testid="schubs-nope" onClick={() => onFinish(run, 'nope')} className={quiet}>
                  Ging nicht
                </button>
              </div>
            </>
          )}
          {stage === 'empty' && (
            <button type="button" onClick={onClose} className={quiet}>
              Schön
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
