import React, { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  ChevronLeft,
  ChevronRight,
  MicOff,
  RotateCcw,
  X
} from 'lucide-react';
import { DESIGN_TOKENS } from '../config/designTokens';
import { KnowledgeItem, THEME } from '../types';
import { speakText, stopSpeaking } from '../services/aiRouter';
import { triggerHapticFeedback } from '../services/storage';

interface StepByStepAudioGuideProps {
  item?: KnowledgeItem | null;
  explanation?: KnowledgeItem | null;
  accentColor: string;
  onClose: () => void;
}

/**
 * Update 5: Freihändiger Vorlesemodus (Step-by-Step Audio-Guide)
 * Liest Arbeitserklärungen Schritt für Schritt vor und hört auf Sprachkommandos
 * wie "Weiter", "Nächster Schritt", "Wiederholen", "Zurück", "Stopp".
 */
export const StepByStepAudioGuide: React.FC<StepByStepAudioGuideProps> = ({
  item,
  explanation,
  accentColor,
  onClose
}) => {
  const actualItem = item || explanation;
  const [currentIndex, setCurrentIndex] = useState(0);
  const [voiceControlActive, setVoiceControlActive] = useState(true);
  const [lastHeardCommand, setLastHeardCommand] = useState('');
  const recognitionRef = useRef<any>(null);

  const steps = React.useMemo(() => {
    if (!actualItem) return [];
    const text = actualItem.content || actualItem.stepsText || '';
    const lines = text
      .split(/\n+/)
      .map((l: string) => l.trim())
      .filter(Boolean);
    return lines.length > 0 ? lines : [text];
  }, [actualItem]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const readStepAloud = (idx: number) => {
    if (!steps[idx]) return;
    triggerHapticFeedback(15);
    speakText(`Schritt ${idx + 1} von ${steps.length}: ${steps[idx]}`);
  };

  useEffect(() => {
    if (!actualItem || steps.length === 0) return;
    readStepAloud(currentIndex);
  }, [currentIndex, actualItem]);

  useEffect(() => {
    if (!actualItem || !voiceControlActive) return;

    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) return;

    let active = true;
    const rec = new SpeechRec();
    rec.lang = 'de-DE';
    rec.continuous = true;
    rec.interimResults = false;

    rec.onresult = (ev: any) => {
      const lastResult = ev.results[ev.results.length - 1];
      const phrase = String(lastResult?.[0]?.transcript || '')
        .toLowerCase()
        .trim();
      if (!phrase) return;
      setLastHeardCommand(phrase);

      if (/(weiter|nächster|ok|erledigt|fertig)/i.test(phrase)) {
        setCurrentIndex((prev) => {
          const next = Math.min(steps.length - 1, prev + 1);
          return next;
        });
      } else if (/(zurück|vorheriger)/i.test(phrase)) {
        setCurrentIndex((prev) => Math.max(0, prev - 1));
      } else if (/(wiederholen|nochmal|bitte\s+wiederholen)/i.test(phrase)) {
        readStepAloud(currentIndex);
      } else if (/(stopp|beenden|schließen)/i.test(phrase)) {
        stopSpeaking();
        onClose();
      }
    };

    rec.onend = () => {
      if (active && voiceControlActive) {
        try {
          rec.start();
        } catch {
          // ignore
        }
      }
    };

    try {
      rec.start();
      recognitionRef.current = rec;
    } catch {
      // ignore
    }

    return () => {
      active = false;
      try {
        rec.onend = null;
        rec.stop();
      } catch {
        // ignore
      }
    };
  }, [actualItem, voiceControlActive, steps.length, currentIndex]);

  if (!actualItem) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 bandit-overlay bandit-safe">
      <div
        className="w-full max-w-md rounded-3xl border border-white/15 p-5 space-y-5 shadow-2xl bandit-panel"
        style={{ backgroundColor: THEME.bgCard }}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#3B8B9E]">
              Freihändiger Vorlesemodus (Audio-Guide)
            </div>
            <h3 className="text-sm font-bold text-white truncate max-w-[260px]">
              {actualItem.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              onClose();
            }}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#14171D] text-[#94A3B8] hover:text-white"
            aria-label="Schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Fortschrittsanzeige */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-bold text-[#94A3B8]">
            <span>
              Schritt {currentIndex + 1} von {steps.length}
            </span>
            <span>{Math.round(((currentIndex + 1) / steps.length) * 100)} %</span>
          </div>
          <div className="w-full h-2 bg-[#14171D] rounded-full overflow-hidden">
            <div
              className="h-full transition-all duration-300 rounded-full"
              style={{
                width: `${((currentIndex + 1) / steps.length) * 100}%`,
                backgroundColor: accentColor
              }}
            />
          </div>
        </div>

        {/* Großes Schritt-Display für Baustelle / Backstube */}
        <div className="p-5 rounded-2xl bg-[#14171D] border border-white/10 min-h-[150px] flex items-center justify-center text-center">
          <p className="text-base sm:text-lg font-bold text-white leading-relaxed">
            {steps[currentIndex]}
          </p>
        </div>

        {/* Sprachsteuerungs-Hinweis */}
        <div className="p-3 rounded-xl bg-[#252A34] border border-white/10 flex items-center justify-between gap-2">
          <div className="text-xs text-[#94A3B8]">
            Sprachbefehle: <strong className="text-white">„Weiter“</strong>,{' '}
            <strong className="text-white">„Wiederholen“</strong>,{' '}
            <strong className="text-white">„Zurück“</strong>
            {lastHeardCommand && (
              <div className="text-xs text-[#3B8B9E] mt-0.5">
                Erkannt: „{lastHeardCommand}“
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setVoiceControlActive((v) => !v)}
            style={
              voiceControlActive
                ? { backgroundColor: DESIGN_TOKENS.companionHighlight }
                : undefined
            }
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition ${
              voiceControlActive
                ? 'text-[#14171D] border-transparent'
                : 'bg-[#2C3340] text-[#CBD5E1] border-white/10'
            }`}
          >
            {voiceControlActive ? (
              <AudioLines className="w-4 h-4" />
            ) : (
              <MicOff className="w-4 h-4" />
            )}
            <span>{voiceControlActive ? 'Hört zu' : 'Aus'}</span>
          </button>
        </div>

        {/* Große Handschuh-Buttons */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            className="min-h-[44px] py-3 rounded-xl bg-[#14171D] text-white text-xs font-bold border border-white/10 disabled:opacity-40 flex items-center justify-center gap-1 active:scale-95 transition"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Zurück</span>
          </button>

          <button
            type="button"
            onClick={() => readStepAloud(currentIndex)}
            className="min-h-[44px] py-3 rounded-xl bg-[#14171D] text-[#3B8B9E] text-xs font-bold border border-white/10 flex items-center justify-center gap-1.5 active:scale-95 transition"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Nochmal</span>
          </button>

          <button
            type="button"
            disabled={currentIndex >= steps.length - 1}
            onClick={() => setCurrentIndex((i) => Math.min(steps.length - 1, i + 1))}
            className="min-h-[44px] py-3 rounded-xl text-white text-xs font-bold disabled:opacity-40 flex items-center justify-center gap-1 active:scale-95 transition"
            style={{ backgroundColor: accentColor }}
          >
            <span>Weiter</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
