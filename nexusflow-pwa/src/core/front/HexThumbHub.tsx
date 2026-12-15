import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, Loader2, Mic, Volume2, X } from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { scopedKey } from '../../config/previewScope';
import { unlockAudioPlayback } from '../../services/azureSpeech';
import { triggerHapticFeedback } from '../../services/storage';
import { findWheelTarget, ThumbWheel, WheelTargetId } from './ThumbWheel';

/** Ab hier gilt die Bewegung als Hochwischen */
const SWIPE_UP_PX = 30;
/** Der Hinweis aufs Hochwischen kommt höchstens so oft und nie wieder, sobald es einmal geklappt hat */
const MAX_HINTS = 3;
const HINT_MS = 8000;
const HINT_KEY = scopedKey('banditos_wheel_hint_v1');

/** So kurz nach dem Loslassen gehört ein Klick noch zum selben Finger */
const CLICK_AFTER_RELEASE_MS = 400;

/**
 * Beim Loslassen öffnet sich etwas und das Sechseck verschwindet. Der Klick, den das Handy
 * danach für denselben Finger nachschiebt, träfe sonst den Knopf, der jetzt darunter liegt
 * (Denktiefe, Dauer-Aufnahme). Er wird geschluckt. Zeiten kommen vom Gerät selbst.
 */
function swallowClickAfterRelease(): void {
  const done = () => {
    document.removeEventListener('pointerup', onUp, true);
    document.removeEventListener('pointercancel', done, true);
  };
  const onUp = (up: PointerEvent) => {
    done();
    const release = () => {
      document.removeEventListener('click', stop, true);
      document.removeEventListener('pointerdown', release, true);
    };
    const stop = (click: MouseEvent) => {
      release();
      // Nur der Klick desselben Fingers: gleich danach und genau an derselben Stelle
      if (click.timeStamp - up.timeStamp > CLICK_AFTER_RELEASE_MS) return;
      if (Math.abs(click.clientX - up.clientX) > 2 || Math.abs(click.clientY - up.clientY) > 2) return;
      click.preventDefault();
      click.stopPropagation();
    };
    document.addEventListener('click', stop, true);
    // Ein neuer Fingerdruck heißt: der alte Klick kommt nicht mehr
    document.addEventListener('pointerdown', release, true);
  };
  document.addEventListener('pointerup', onUp, true);
  document.addEventListener('pointercancel', done, true);
}

function readHintCount(): number {
  try {
    return Number(window.localStorage.getItem(HINT_KEY)) || 0;
  } catch {
    return MAX_HINTS;
  }
}

function writeHintCount(count: number) {
  try {
    window.localStorage.setItem(HINT_KEY, String(count));
  } catch {
    // Ohne Merker kommt der Hinweis eben noch einmal
  }
}

export interface HexThumbHubProps {
  position?: 'left' | 'center' | 'right';
  organicMotion?: boolean;
  onOpenVoice: (stage?: 1 | 2, latchMode?: boolean) => void;
  onSelectTarget: (target: WheelTargetId) => void;
  /** Erst wenn die Startseite ruhig dasteht */
  mayShowHint?: boolean;
  isCompanionActive?: boolean;
  isFanOpen: boolean;
  onToggleFan: (open: boolean) => void;
  onCloseCompanion?: () => void;
  companionIsListening?: boolean;
  companionIsProcessing?: boolean;
  companionIsSpeaking?: boolean;
  ringColor: string;
}

export const HexThumbHub: React.FC<HexThumbHubProps> = ({
  position = 'center',
  organicMotion = true,
  onOpenVoice,
  onSelectTarget,
  mayShowHint = false,
  isCompanionActive = false,
  isFanOpen,
  onToggleFan,
  onCloseCompanion,
  companionIsListening = false,
  companionIsProcessing = false,
  companionIsSpeaking = false,
  ringColor
}) => {
  const [hovered, setHovered] = useState<WheelTargetId | null>(null);
  const hoveredRef = useRef<WheelTargetId | null>(null);
  const [hintVisible, setHintVisible] = useState(false);

  const hover = (id: WheelTargetId | null) => {
    if (id === hoveredRef.current) return;
    if (id) triggerHapticFeedback(8);
    hoveredRef.current = id;
    setHovered(id);
  };
  const openWheel = () => {
    writeHintCount(MAX_HINTS);
    setHintVisible(false);
    onToggleFan(true);
  };
  const select = (id: WheelTargetId) => {
    hover(null);
    onToggleFan(false);
    onSelectTarget(id);
  };

  useEffect(() => {
    if (!mayShowHint || readHintCount() >= MAX_HINTS) return undefined;
    writeHintCount(readHintCount() + 1);
    setHintVisible(true);
    const timer = window.setTimeout(() => setHintVisible(false), HINT_MS);
    return () => {
      window.clearTimeout(timer);
      setHintVisible(false);
    };
  }, [mayShowHint]);

  const [isScrolledDown, setIsScrolledDown] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [pulseRings, setPulseRings] = useState<number[]>([]);
  const [isPressed, setIsPressed] = useState(false);

  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const didTriggerGestureRef = useRef(false);
  const lastScrollYRef = useRef(0);

  // Scroll-Erkennung: Bei Nach-unten-Scrollen dezent kompakter
  useEffect(() => {
    const handleScroll = () => {
      const currentY = window.scrollY;
      if (currentY > lastScrollYRef.current + 12 && currentY > 60) {
        setIsScrolledDown(true);
      } else if (currentY < lastScrollYRef.current - 10 || currentY <= 20) {
        setIsScrolledDown(false);
      }
      lastScrollYRef.current = currentY;
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const clearHoldTimers = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (holdIntervalRef.current) {
      clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearHoldTimers();
  }, []);

  const clearHoldState = () => {
    setIsPressed(false);
    clearHoldTimers();
    setHoldProgress(0);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    // Der Wisch zählt auch, wenn der Finger dabei über die Rückgängig-Leiste fährt
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (e.button !== 0) return;
    swallowClickAfterRelease();
    setIsScrolledDown(false);
    didTriggerGestureRef.current = false;
    pointerStartRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };

    clearHoldState();
    setIsPressed(true);
    if (isCompanionActive) return;

    // 1,6s-Gedrückthalten -> startet Begleiter direkt im Dauer-Aufnahmemodus (listenLockEnabled)
    const LONG_PRESS_MS = 1600;
    const startTime = Date.now();
    holdIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      if (elapsed < 180) {
        setHoldProgress(0);
        return;
      }
      const progress = Math.min(100, ((elapsed - 180) / (LONG_PRESS_MS - 180)) * 100);
      setHoldProgress(progress);
    }, 25);

    holdTimerRef.current = setTimeout(() => {
      didTriggerGestureRef.current = true;
      clearHoldState();
      unlockAudioPlayback();
      triggerHapticFeedback(28);
      if (organicMotion) {
        setPulseRings([Date.now(), Date.now() + 90]);
        setTimeout(() => setPulseRings([]), 500);
      }
      onToggleFan(false);
      onOpenVoice(1, true);
    }, LONG_PRESS_MS);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!pointerStartRef.current) return;
    if (!didTriggerGestureRef.current) {
      if (pointerStartRef.current.y - e.clientY <= SWIPE_UP_PX) return;
      didTriggerGestureRef.current = true;
      clearHoldState();
      triggerHapticFeedback(20);
      openWheel();
      return;
    }
    if (!isFanOpen) return;
    const box = e.currentTarget.getBoundingClientRect();
    hover(
      findWheelTarget(position, e.clientX - (box.left + box.width / 2), box.top + box.height / 2 - e.clientY)
    );
  };

  const handlePointerUp = () => {
    setIsPressed(false);
    const wasGesture = didTriggerGestureRef.current;
    clearHoldState();

    if (wasGesture && hoveredRef.current) {
      select(hoveredRef.current);
    } else if (!wasGesture && pointerStartRef.current) {
      setHintVisible(false);
      if (isFanOpen) {
        onToggleFan(false);
      } else if (isCompanionActive) {
        // Stufe 1 schließen per erneutem Tipp
        triggerHapticFeedback(15);
        onCloseCompanion?.();
      } else {
        // Stufe 0 → Stufe 1: Synchroner Audio-Unlock + Pulsringe + Öffnen beim Loslassen
        unlockAudioPlayback();
        triggerHapticFeedback(15);
        if (organicMotion) {
          setPulseRings([Date.now(), Date.now() + 90]);
          setTimeout(() => setPulseRings([]), 500);
        }
        onOpenVoice(1);
      }
    }
    pointerStartRef.current = null;
    didTriggerGestureRef.current = false;
  };

  const handlePointerCancel = () => {
    setIsPressed(false);
    clearHoldState();
    hover(null);
    pointerStartRef.current = null;
    didTriggerGestureRef.current = false;
  };

  // Positionierung nach thumbHubPosition
  const positionClasses = {
    left: 'left-5',
    center: 'left-1/2 -translate-x-1/2',
    right: 'right-5'
  }[position];

  return (
    <>
      <ThumbWheel
        open={isFanOpen}
        position={position}
        hovered={hovered}
        onSelect={select}
        onClose={() => onToggleFan(false)}
      />

      {hintVisible && !isFanOpen && !isCompanionActive && (
        <div
          data-testid="wheel-hint"
          className={`fixed z-30 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+84px)] ${positionClasses} px-3.5 py-2 rounded-2xl border border-white/10 bg-[#252A34] text-sm font-medium text-[#F1F5F9] whitespace-nowrap shadow-xl pointer-events-none animate-fadeIn`}
        >
          Vom Sechseck hochwischen geht auch
        </div>
      )}

      {/* ── Stufe 0 – Präsenter Sechseck-Anker (~72×72 px) mit doppelter Kontur (ausgeblendet sobald VoiceModal offen ist, damit immer genau 1 Sechseck sichtbar bleibt) ── */}
      {(!isCompanionActive || isFanOpen) && (
        <div
          className={`fixed z-40 bottom-[max(1rem,env(safe-area-inset-bottom))] ${positionClasses} pointer-events-auto transition-all duration-300 ${isScrolledDown && !isFanOpen
              ? 'scale-90 opacity-80'
              : 'scale-100 opacity-100'
            }`}
        >
          <button
            type="button"
            aria-label="Daumen-Steuerung"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            className={`w-[72px] h-[72px] min-w-[72px] min-h-[72px] bg-transparent border-0 flex items-center justify-center relative cursor-pointer select-none touch-none overflow-visible transition-transform duration-300 ${organicMotion && !isCompanionActive ? 'hex-companion-breathing ' : ''
              }${isPressed ? 'scale-[0.94]' : 'active:scale-95'}`}
            style={
              {
                '--hex-glow': 'rgba(20, 184, 166, 0.45)'
              } as React.CSSProperties
            }
          >
            {/* SVG-Hexagon: Exakte Kontur ohne Quadrat-Schimmer (Außen = Projektfarbe, Inneres + Wellen = Begleiter-Petrol) */}
            <svg
              width="72"
              height="72"
              viewBox="0 0 72 72"
              overflow="visible"
              data-testid="hex-thumb-svg"
              className={`w-full h-full pointer-events-none ${!organicMotion
                ? ''
                : isCompanionActive && companionIsListening
                  ? 'hex-active-listening'
                  : isCompanionActive && companionIsProcessing
                    ? 'hex-active-thinking'
                    : isCompanionActive && companionIsSpeaking
                      ? 'hex-active-speaking'
                      : ''
                }`}
            >
              <defs>
                <radialGradient id="nfHexInnerPetrol" cx="50%" cy="50%" r="55%">
                  <stop offset="0%" stopColor={DESIGN_TOKENS.companionPetrol} stopOpacity="0.18" />
                  <stop offset="100%" stopColor={DESIGN_TOKENS.canvas} stopOpacity="0.96" />
                </radialGradient>
              </defs>

              {/* Organische Doppel-Wellen auf exakter Hexagon-Geometrie während aktiver Sprachphase */}
              {organicMotion && isCompanionActive && (companionIsListening || companionIsSpeaking) && (
                <>
                  <polygon
                    points="36,6 63,21.6 63,50.4 36,66 9,50.4 9,21.6"
                    fill="none"
                    stroke={DESIGN_TOKENS.companionHighlight}
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                    className="nf-hex-wave-ring"
                  />
                  <polygon
                    points="36,6 63,21.6 63,50.4 36,66 9,50.4 9,21.6"
                    fill="none"
                    stroke={DESIGN_TOKENS.companionPetrol}
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                    className="nf-hex-wave-ring-delayed"
                  />
                </>
              )}

              {/* Konzentrische Klick-/Langdruck-Pulse exakt auf Sechseck-Kontur */}
              {pulseRings.map((id, index) => (
                <polygon
                  key={id}
                  points="36,6 63,21.6 63,50.4 36,66 9,50.4 9,21.6"
                  fill="none"
                  stroke={DESIGN_TOKENS.companionHighlight}
                  strokeWidth="2"
                  strokeLinejoin="round"
                  className="hex-pulse-ring-anim"
                  style={{ animationDelay: `${index * 80}ms` }}
                />
              ))}

              {/* Exakte Einzel-Hexagon-Kontur: Außenring = Projektfarbe, Füllung = dunkles Schiefer-Anthrazit + Petrol-Schimmer */}
              <polygon
                data-testid="hex-outer-polygon"
                points="36,6 63,21.6 63,50.4 36,66 9,50.4 9,21.6"
                fill="url(#nfHexInnerPetrol)"
                stroke={
                  isCompanionActive && companionIsProcessing
                    ? '#E5A93C'
                    : isFanOpen
                      ? DESIGN_TOKENS.companionHighlight
                      : ringColor
                }
                strokeWidth="2.5"
                strokeLinejoin="round"
              />

              {/* Lade-Kontur in Begleiter-Petrol (#2DD4BF) beim 2-s-Gedrückthalten für Dauer-Aufnahme */}
              {holdProgress > 0 && (
                <polygon
                  points="36,6 63,21.6 63,50.4 36,66 9,50.4 9,21.6"
                  fill="none"
                  stroke={DESIGN_TOKENS.companionHighlight}
                  strokeWidth="3.2"
                  strokeDasharray="190"
                  strokeDashoffset={190 - (190 * holdProgress) / 100}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </svg>

            {/* Icon im Zentrum (exklusives Begleiter-Petrol, sanft ohne hartes Blinken) */}
            <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
              {isCompanionActive && companionIsListening ? (
                <AudioLines
                  className="w-6 h-6"
                  style={{ color: DESIGN_TOKENS.companionHighlight }}
                />
              ) : isCompanionActive && companionIsProcessing ? (
                <Loader2 className="w-6 h-6 text-[#E5A93C] animate-spin" />
              ) : isCompanionActive && companionIsSpeaking ? (
                <Volume2 className="w-6 h-6 text-[#14B8A6] hex-speak-anim" />
              ) : isCompanionActive ? (
                <Mic
                  className="w-6 h-6 stroke-[2.2]"
                  style={{ color: DESIGN_TOKENS.companionHighlight }}
                />
              ) : isFanOpen ? (
                <X className="w-6 h-6 text-white stroke-[2.2]" />
              ) : (
                <Mic
                  className="w-6 h-6 stroke-[2.2]"
                  style={{ color: DESIGN_TOKENS.companionHighlight }}
                />
              )}
            </div>
          </button>
        </div>
      )}
    </>
  );
};
