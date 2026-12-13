import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, Eye, Loader2, Mic, Scale, Send, Settings, ShoppingCart, Volume2, X } from 'lucide-react';
import { CartOpenMode, Project, ProjectTabId } from '../../types';
import { resolveProjectThemeColors } from '../../config/brandConfig';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { unlockAudioPlayback } from '../../services/azureSpeech';
import { triggerHapticFeedback } from '../../services/storage';
import { ModalPresence } from '../../components/ModalPresence';

export interface HexThumbHubProps {
  position?: 'left' | 'center' | 'right';
  organicMotion?: boolean;
  cartOpenMode?: CartOpenMode;
  activeProject?: Project;
  domainProjects: Project[];
  allProjects?: Project[];
  activeTab: ProjectTabId;
  onSelectProject: (id: string) => void;
  onChangeTab: (tab: ProjectTabId) => void;
  onOpenVoice: (stage?: 1 | 2, latchMode?: boolean) => void;
  onOpenDeepResearch: () => void;
  onOpenSingleFocus: (taskId?: string) => void;
  onOpenZentrale: () => void;
  onOpenFloatingCart?: () => void;
  onOpenCartApp?: () => void;
  isCompanionActive?: boolean;
  isFloatingCartOpen?: boolean;
  isFanOpen?: boolean;
  onToggleFan?: (open: boolean) => void;
  onCloseCompanion?: () => void;
  companionIsListening?: boolean;
  companionIsProcessing?: boolean;
  companionIsSpeaking?: boolean;
  bottomAiText: string;
  onSetBottomAiText: (text: string) => void;
  onSubmitBottomAi: (e?: React.FormEvent) => void;
  themeColors: {
    primary: string;
    highlight: string;
    glow: string;
  };
}

export const HexThumbHub: React.FC<HexThumbHubProps> = ({
  position = 'center',
  organicMotion = true,
  cartOpenMode = 'floating',
  activeProject,
  domainProjects,
  allProjects = [],
  activeTab,
  onSelectProject,
  onChangeTab,
  onOpenVoice,
  onOpenDeepResearch,
  onOpenSingleFocus,
  onOpenZentrale,
  onOpenFloatingCart,
  onOpenCartApp,
  isCompanionActive = false,
  isFloatingCartOpen = false,
  isFanOpen: controlledFanOpen,
  onToggleFan,
  onCloseCompanion,
  companionIsListening = false,
  companionIsProcessing = false,
  companionIsSpeaking = false,
  bottomAiText,
  onSetBottomAiText,
  onSubmitBottomAi,
  themeColors
}) => {
  const [internalFanOpen, setInternalFanOpen] = useState(false);
  const isFanOpen = controlledFanOpen !== undefined ? controlledFanOpen : internalFanOpen;
  const setIsFanOpen = (open: boolean) => {
    if (onToggleFan) {
      onToggleFan(open);
    } else {
      setInternalFanOpen(open);
    }
  };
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
      setIsFanOpen(false);
      onOpenVoice(1, true);
    }, LONG_PRESS_MS);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!pointerStartRef.current || didTriggerGestureRef.current) return;
    const deltaY = pointerStartRef.current.y - e.clientY; // Wisch nach oben
    if (deltaY > 30) {
      didTriggerGestureRef.current = true;
      clearHoldState();
      triggerHapticFeedback(20);
      setIsFanOpen(true);
    }
  };

  const handlePointerUp = () => {
    setIsPressed(false);
    const wasGesture = didTriggerGestureRef.current;
    clearHoldState();

    if (!wasGesture && pointerStartRef.current) {
      if (isFanOpen) {
        setIsFanOpen(false);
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
    pointerStartRef.current = null;
    didTriggerGestureRef.current = false;
  };

  // Positionierung nach thumbHubPosition
  const positionClasses = {
    left: 'left-5',
    center: 'left-1/2 -translate-x-1/2',
    right: 'right-5'
  }[position];

  const fanAlignmentClasses = {
    left: 'left-4 items-start',
    center: 'left-1/2 -translate-x-1/2 items-center',
    right: 'right-4 items-end'
  }[position];

  const projectsToDisplay = domainProjects.length > 0 ? domainProjects : allProjects.filter((p) => !p.archived);
  const enabledTabs = activeProject?.enabledTabs || ['tasks', 'cart', 'knowledge', 'extras'];

  const tabDefs: Array<{ id: ProjectTabId; label: string }> = [
    ...(enabledTabs.includes('tasks') ? [{ id: 'tasks' as ProjectTabId, label: 'Aufgaben' }] : []),
    ...(enabledTabs.includes('knowledge') ? [{ id: 'knowledge' as ProjectTabId, label: 'Wissen' }] : []),
    ...(enabledTabs.includes('extras') ? [{ id: 'extras' as ProjectTabId, label: 'Extras' }] : [])
  ];

  return (
    <>
      {/* ── Backdrop-Blur bei geöffneter Schnellauswahl ── */}
      <ModalPresence open={isFanOpen}>
        <div
          className="fixed inset-0 bg-[#14171D]/80 backdrop-blur-md z-40 cursor-pointer bandit-overlay"
          onClick={() => setIsFanOpen(false)}
          aria-hidden="true"
        />
      </ModalPresence>

      {/* ── Ergonomisches Schnellauswahl-Menü (Daumen-Fächer) ── */}
      <ModalPresence open={isFanOpen}>
        <div
          role="region"
          aria-label="Daumen-Fächer"
          className={`fixed z-40 bottom-[max(5.8rem,calc(env(safe-area-inset-bottom)+4.8rem))] ${fanAlignmentClasses} w-[calc(100vw-2rem)] max-w-[360px]`}
        >
          <div
            className="w-full rounded-2xl border border-white/[0.08] p-3.5 shadow-2xl space-y-3 bandit-panel"
            style={{
              backgroundColor: DESIGN_TOKENS.surface,
              boxShadow: '0 12px 40px rgba(0,0,0,0.7), 0 0 20px rgba(255,255,255,0.03)'
            }}
          >
            {/* 1. Sprechen-Direktknopf (exklusives Begleiter-Petrol) */}
            <button
              type="button"
              onClick={() => {
                unlockAudioPlayback();
                setIsFanOpen(false);
                onOpenVoice(1);
              }}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl text-white font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition shadow-lg cursor-pointer"
              style={{
                backgroundColor: DESIGN_TOKENS.companionPetrol,
                boxShadow: '0 4px 16px rgba(20, 184, 166, 0.35)'
              }}
              aria-label="Sofort sprechen"
            >
              <Mic className="w-4 h-4 text-white" />
              <span>Sofort sprechen (Zuhör-Modus)</span>
            </button>

            {/* 2. Projektwechsel */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#94A3B8] px-0.5">
                Projekte
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                {projectsToDisplay.map((p) => {
                  const isActive = p.id === activeProject?.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onSelectProject(p.id);
                        setIsFanOpen(false);
                      }}
                      className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 border transition shrink-0 active:scale-95 cursor-pointer ${isActive
                        ? 'bg-[#252A34] text-white border-white/25'
                        : 'bg-[#14171D] text-[#94A3B8] border-white/[0.07] hover:text-white'
                        }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: resolveProjectThemeColors(p, p.domain).primary }}
                      />
                      <span className="truncate max-w-[130px]">{p.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Bereichswechsel */}
            {tabDefs.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#94A3B8] px-0.5">
                  Bereiche
                </div>
                <div
                  className={`grid gap-1.5 ${tabDefs.length === 1
                    ? 'grid-cols-1'
                    : tabDefs.length === 2
                      ? 'grid-cols-2'
                      : 'grid-cols-3'
                    }`}
                >
                  {tabDefs.map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          onChangeTab(tab.id);
                          setIsFanOpen(false);
                        }}
                        className={`min-h-[44px] px-2 py-1.5 rounded-xl text-xs font-bold border flex items-center justify-center transition active:scale-95 cursor-pointer ${isActive
                          ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                          : 'bg-[#14171D] text-[#94A3B8] border-white/[0.07] hover:text-white'
                          }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4. Werkzeuge: 1-Fokus, Einkauf (Schwebend), Vorschriften-Wächter (wenn legalWatchEnabled), Einstellungen */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#94A3B8] px-0.5">
                Werkzeuge
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsFanOpen(false);
                    onOpenSingleFocus();
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#14171D] hover:bg-[#252A34] text-[#F1F5F9] border border-white/[0.07] flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                  title="1-Fokus-Modus öffnen"
                >
                  <Eye className="w-4 h-4 text-[#3B8B9E] shrink-0" />
                  <span>1-Fokus</span>
                </button>

                {/* Neuer Schnell-Einstieg: Einkauf (Schwebend oder Vollbild-Tab je nach Einstellung) */}
                <button
                  type="button"
                  onClick={() => {
                    setIsFanOpen(false);
                    if (cartOpenMode !== 'tab' && onOpenFloatingCart) {
                      onOpenFloatingCart();
                    } else if (onOpenCartApp) {
                      onOpenCartApp();
                    } else {
                      onChangeTab('cart');
                    }
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#14171D] hover:bg-[#252A34] text-[#F1F5F9] border border-white/[0.07] flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                  title={
                    cartOpenMode === 'tab'
                      ? 'Einkaufswagen als Tab öffnen'
                      : 'Einkaufswagen schwebend öffnen'
                  }
                >
                  <ShoppingCart className="w-4 h-4 text-[#3B8B9E] shrink-0" />
                  <span className="truncate">
                    {cartOpenMode === 'tab' ? 'Einkauf (Tab)' : 'Einkauf (Schwebend)'}
                  </span>
                </button>

                {/* Vorschriften-Wächter (⚖️) – NUR sichtbar wenn legalWatchEnabled aktiv ist */}
                {activeProject?.legalWatchEnabled !== false && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsFanOpen(false);
                      onOpenDeepResearch();
                    }}
                    className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#14171D] hover:bg-[#252A34] text-[#F1F5F9] border border-white/[0.07] flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                    title="Vorschriften-Wächter &amp; Recherche"
                  >
                    <Scale className="w-4 h-4 text-[#3B8B9E] shrink-0" />
                    <span>Wächter ⚖️</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsFanOpen(false);
                    onOpenZentrale();
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#14171D] hover:bg-[#252A34] text-[#F1F5F9] border border-white/[0.07] flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                  title="Einstellungen öffnen"
                >
                  <Settings className="w-4 h-4 text-[#3B8B9E] shrink-0" />
                  <span>Einstellungen</span>
                </button>
              </div>
            </div>

            {/* 5. „⌨ Kurz tippen…“ (Lautlos-Ausweg an Begleiter) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!bottomAiText.trim()) return;
                onSubmitBottomAi(e);
                setIsFanOpen(false);
              }}
              className="pt-1.5 border-t border-white/[0.06] flex items-center gap-1.5"
            >
              <input
                type="text"
                value={bottomAiText}
                onChange={(e) => onSetBottomAiText(e.target.value)}
                placeholder="⌨ Kurz tippen…"
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#14171D] text-xs text-[#F1F5F9] placeholder-[#94A3B8] border border-white/10 focus:outline-none focus:border-[#14B8A6]/60 transition"
              />
              <button
                type="submit"
                disabled={!bottomAiText.trim()}
                className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl text-xs font-bold text-white flex items-center justify-center shrink-0 disabled:opacity-35 active:scale-95 transition cursor-pointer"
                style={{ backgroundColor: DESIGN_TOKENS.companionPetrol }}
                aria-label="Befehl senden"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </ModalPresence>

      {/* ── Stufe 0 – Präsenter Sechseck-Anker (~72×72 px) mit doppelter Kontur (ausgeblendet sobald VoiceModal offen ist, damit immer genau 1 Sechseck sichtbar bleibt) ── */}
      {(!isCompanionActive || isFanOpen) && (
        <div
          className={`fixed z-40 bottom-[max(1rem,env(safe-area-inset-bottom))] ${positionClasses} pointer-events-auto transition-all duration-300 ${isFloatingCartOpen
            ? 'scale-90 opacity-40 pointer-events-none'
            : isScrolledDown && !isFanOpen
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
                      : themeColors.primary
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
