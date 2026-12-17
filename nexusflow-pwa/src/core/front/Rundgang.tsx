import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';

export type ThumbPosition = 'left' | 'center' | 'right';

export interface RundgangResult {
  userName: string;
  geminiApiKey: string;
  /** true = bis zum Ende durchgeklickt, false = übersprungen */
  completed: boolean;
}

interface RundgangProps {
  open: boolean;
  companionName: string;
  appName: string;
  initialName: string;
  initialGeminiKey: string;
  thumbPosition: ThumbPosition;
  /** Setzt das Sechseck sofort an die gewählte Stelle */
  onChangeThumbPosition: (pos: ThumbPosition) => void;
  onDone: (result: RundgangResult) => void;
}

type StepId = 'hallo' | 'schluessel' | 'sechseck' | 'leiste' | 'ausprobieren' | 'fertig';

const STEPS: Array<{ id: StepId; target?: string; round?: boolean }> = [
  { id: 'hallo' },
  { id: 'schluessel' },
  { id: 'sechseck', target: '[aria-label="Daumen-Steuerung"]', round: true },
  { id: 'leiste', target: '[data-testid="bottom-bar"]' },
  { id: 'ausprobieren', target: '[aria-label="Daumen-Steuerung"]', round: true },
  { id: 'fertig' }
];

const KEY_LINK = 'https://aistudio.google.com/apikey';

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** Sucht das Ziel in der echten App und meldet seine Lage; folgt ihm, wenn es sich bewegt. */
function useTargetBox(selector: string | undefined, active: boolean): Box | null {
  const [box, setBox] = useState<Box | null>(null);

  useLayoutEffect(() => {
    if (!active || !selector) {
      setBox(null);
      return undefined;
    }
    const measure = () => {
      const el = document.querySelector(selector);
      if (!el) {
        setBox(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        setBox(null);
        return;
      }
      setBox((prev) =>
        prev && prev.top === r.top && prev.left === r.left && prev.width === r.width && prev.height === r.height
          ? prev
          : { top: r.top, left: r.left, width: r.width, height: r.height }
      );
    };
    measure();
    const timer = window.setInterval(measure, 250);
    window.addEventListener('resize', measure);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', measure);
    };
  }, [selector, active]);

  return box;
}

/**
 * Erster Rundgang: kleine Karten über der echten App. Zeigt Sechseck und Leiste,
 * fragt nach dem Namen und dem KI-Schlüssel. Ändert keine Projekte oder Einträge.
 */
export const Rundgang: React.FC<RundgangProps> = ({
  open,
  companionName,
  appName,
  initialName,
  initialGeminiKey,
  thumbPosition,
  onChangeThumbPosition,
  onDone
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [name, setName] = useState(initialName);
  const [apiKey, setApiKey] = useState(initialGeminiKey);

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
    setName(initialName);
    setApiKey(initialGeminiKey);
    // Nur beim Öffnen neu vorbelegen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const step = STEPS[stepIndex];
  const box = useTargetBox(step.target, open);
  const isLast = stepIndex === STEPS.length - 1;
  const cleanName = name.trim().slice(0, 40);
  const hasKey = apiKey.trim().length > 0;

  const finish = useCallback(
    (completed: boolean) => {
      onDone({ userName: cleanName, geminiApiKey: apiKey.trim(), completed });
    },
    [onDone, cleanName, apiKey]
  );

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, finish]);

  if (!open) return null;

  const next = () => (isLast ? finish(true) : setStepIndex((i) => i + 1));
  const back = () => setStepIndex((i) => Math.max(0, i - 1));

  const pad = step.round ? 10 : 6;
  const hole = box
    ? {
      top: box.top - pad,
      left: box.left - pad,
      width: box.width + pad * 2,
      height: box.height + pad * 2
    }
    : null;

  // Karte über dem Ziel, sonst in der Mitte
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
  const cardStyle: React.CSSProperties = hole
    ? { bottom: Math.max(16, viewportH - hole.top + 14) }
    : { top: '50%', transform: 'translateY(-50%)' };

  const greetingName = cleanName ? `, ${cleanName}` : '';

  const body: Record<StepId, { title: string; content: React.ReactNode }> = {
    hallo: {
      title: `Hallo, ich bin ${companionName}.`,
      content: (
        <>
          <p>
            {appName} merkt sich, was du sagst: Aufgaben, Termine und Einkäufe. Ich zeig dir in einer Minute, wie
            es geht.
          </p>
          <label className="block space-y-1.5 pt-1">
            <span className="text-sm font-semibold text-[#F1F5F9]">Wie heißt du?</span>
            <input
              type="text"
              data-testid="rundgang-name"
              value={name}
              maxLength={40}
              autoComplete="given-name"
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') next();
              }}
              placeholder="Vorname (geht auch ohne)"
              className="w-full min-w-0 min-h-[48px] px-3.5 py-2 rounded-xl text-base bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
            />
          </label>
        </>
      )
    },
    schluessel: {
      title: `Schön, dass du da bist${greetingName}.`,
      content: (
        <>
          <p>
            Damit ich dich verstehe, brauche ich einen Schlüssel von Google. Den gibt es kostenlos, du brauchst
            nur ein Google-Konto.
          </p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>
              <a
                href={KEY_LINK}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="rundgang-key-link"
                className="inline-flex items-center gap-1 font-semibold text-[#5FB3C6] underline underline-offset-2"
              >
                Schlüssel bei Google holen <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </li>
            <li>Dort „Create API key“ tippen und den Schlüssel kopieren.</li>
            <li>Hier einfügen:</li>
          </ol>
          <input
            type="password"
            data-testid="rundgang-key"
            value={apiKey}
            autoComplete="off"
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Schlüssel einfügen"
            className="w-full min-w-0 min-h-[48px] px-3.5 py-2 rounded-xl text-sm bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
          />
          {hasKey && !apiKey.trim().startsWith('AIza') && (
            <p className="text-xs text-[#E5A93C]">Ein Google-Schlüssel fängt meistens mit „AIza“ an. Prüf ihn kurz.</p>
          )}
          <p className="text-xs text-[#94A3B8]">
            Ohne Schlüssel geht es auch: Dann landet alles erst im Eingang und du sortierst selbst. Eintragen kannst
            du ihn jederzeit in den Einstellungen unter {companionName}.
          </p>
        </>
      )
    },
    sechseck: {
      title: 'Das Sechseck ist dein Knopf für alles',
      content: (
        <>
          <p>
            <b className="text-[#F1F5F9]">Tippen:</b> mit mir sprechen.
            <br />
            <b className="text-[#F1F5F9]">Hochwischen:</b> das Daumenrad mit Abkürzungen.
          </p>
          <div className="space-y-1.5">
            <span className="text-sm font-semibold text-[#F1F5F9]">Wo soll es sitzen?</span>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Platz des Sechsecks">
              {(
                [
                  ['left', 'Links'],
                  ['center', 'Mitte'],
                  ['right', 'Rechts']
                ] as Array<[ThumbPosition, string]>
              ).map(([pos, label]) => (
                <button
                  key={pos}
                  type="button"
                  role="radio"
                  aria-checked={thumbPosition === pos}
                  data-testid={`rundgang-pos-${pos}`}
                  onClick={() => onChangeThumbPosition(pos)}
                  className={`min-h-[44px] rounded-xl text-sm font-semibold border transition active:scale-95 cursor-pointer ${
                    thumbPosition === pos
                      ? 'bg-[#163A44] border-[#3B8B9E] text-white'
                      : 'bg-[#14171D] border-white/10 text-[#94A3B8]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </>
      )
    },
    leiste: {
      title: 'Unten ist alles mit einem Tipp erreichbar',
      content: (
        <ul className="space-y-1">
          <li>
            <b className="text-[#F1F5F9]">Heist:</b> das Wichtigste für heute
          </li>
          <li>
            <b className="text-[#F1F5F9]">Einkauf:</b> deine Einkaufsliste
          </li>
          <li>
            <b className="text-[#F1F5F9]">Projekte:</b> Zuhause und alles, was du anlegst
          </li>
          <li>
            <b className="text-[#F1F5F9]">Werkzeuge:</b> Woche, Arbeitszeit, Belege und mehr
          </li>
        </ul>
      )
    },
    ausprobieren: {
      title: 'Probier es gleich aus',
      content: (
        <>
          <p>
            Tipp nach dem Rundgang aufs Sechseck und sag zum Beispiel:{' '}
            <b className="text-[#F1F5F9]">„Morgen Müll rausbringen“</b>.
          </p>
          <p>
            {hasKey
              ? 'Ich lege daraus eine Aufgabe für morgen an. Termine, Einkäufe und Fragen gehen genauso.'
              : 'Ohne Schlüssel landet der Satz erst im Eingang. Mit Schlüssel mache ich daraus selbst eine Aufgabe.'}
          </p>
          <p className="text-xs text-[#94A3B8]">
            Im Beispielprojekt warten drei kleine Übungskarten. Das Projekt darfst du danach löschen.
          </p>
        </>
      )
    },
    fertig: {
      title: cleanName ? `Fertig, ${cleanName}!` : 'Fertig!',
      content: (
        <p>
          Den Rundgang kannst du jederzeit wiederholen: Einstellungen, dann „Sicherung &amp; Daten“, dann
          „Rundgang starten“.
        </p>
      )
    }
  };

  const { title, content } = body[step.id];

  return (
    <div
      className="fixed inset-0 z-[70] bandit-safe"
      data-testid="rundgang"
      role="dialog"
      aria-modal="true"
      aria-label="Rundgang"
    >
      {hole ? (
        <div
          aria-hidden="true"
          data-testid="rundgang-spotlight"
          className={`absolute border-2 border-[#3B8B9E] transition-all duration-300 pointer-events-none ${
            step.round ? 'rounded-full' : 'rounded-2xl'
          }`}
          style={{ ...hole, boxShadow: '0 0 0 200vmax rgba(6, 8, 12, 0.74)' }}
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-[rgba(6,8,12,0.74)]" />
      )}

      <div
        key={step.id}
        className="absolute inset-x-3 mx-auto max-w-md max-h-[70vh] overflow-y-auto rounded-3xl border shadow-2xl p-4 space-y-3 animate-fadeIn"
        style={{
          ...cardStyle,
          backgroundColor: DESIGN_TOKENS.surface,
          borderColor: DESIGN_TOKENS.borderSubtle,
          color: DESIGN_TOKENS.textPrimary
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span data-testid="rundgang-step" className="text-xs tabular-nums font-semibold text-[#94A3B8]">
            Schritt {stepIndex + 1} von {STEPS.length}
          </span>
          {!isLast && (
            <button
              type="button"
              data-testid="rundgang-skip"
              onClick={() => finish(false)}
              className="min-h-[44px] px-3 -mr-2 rounded-xl text-sm font-medium text-[#94A3B8] hover:text-white cursor-pointer"
            >
              Überspringen
            </button>
          )}
        </div>

        <h2 className="text-lg font-bold leading-snug text-[#F1F5F9]">{title}</h2>
        <div className="space-y-2.5 text-sm leading-relaxed text-[#CBD5E1]">{content}</div>

        <div className="flex gap-2 pt-1">
          {stepIndex > 0 && !isLast && (
            <button
              type="button"
              data-testid="rundgang-back"
              onClick={back}
              className="min-h-[48px] px-4 rounded-xl text-sm font-semibold bg-[#14171D] text-[#CBD5E1] border border-white/10 active:scale-95 transition cursor-pointer"
            >
              Zurück
            </button>
          )}
          <button
            type="button"
            data-testid={isLast ? 'rundgang-finish' : 'rundgang-next'}
            onClick={next}
            className="flex-1 min-h-[48px] px-4 rounded-xl text-sm font-bold text-white active:scale-95 transition cursor-pointer"
            style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
          >
            {isLast
              ? 'Los geht’s'
              : step.id === 'schluessel' && !hasKey
                ? 'Später eintragen'
                : 'Weiter'}
          </button>
        </div>
      </div>
    </div>
  );
};
