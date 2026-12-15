import React from 'react';
import { Send, Square } from 'lucide-react';
import { CompanionLight } from './CompanionLight';
import { DESIGN_TOKENS } from '../../config/designTokens';

export interface CompanionHexButtonProps {
  testId: string;
  label: string;
  isListening: boolean;
  isProcessing: boolean;
  isSpeaking?: boolean;
  canSend: boolean;
  /** Rand im Ruhezustand (Projektfarbe) */
  idleStrokeColor: string;
  organicMotion: boolean;
  onPress: () => void;
}

/**
 * Das eine Sechseck in Stufe 1 und 2. Gisela ist darin ein Licht: beim Zuhören hell und
 * schnell pulsierend, beim Nachdenken golden. Zeichen nur, wenn ein Tipp etwas anderes
 * tut als Zuhören: Senden oder Vorlesen stoppen.
 */
export const CompanionHexButton: React.FC<CompanionHexButtonProps> = ({
  testId,
  label,
  isListening,
  isProcessing,
  isSpeaking = false,
  canSend,
  idleStrokeColor,
  organicMotion,
  onPress
}) => {
  const showListening = isListening && !isProcessing;
  const strokeColor =
    isProcessing || isSpeaking
      ? DESIGN_TOKENS.accentHoney
      : canSend || showListening
        ? DESIGN_TOKENS.companionHighlight
        : idleStrokeColor;
  const mood = isProcessing ? 'thinking' : showListening ? 'listening' : isSpeaking ? 'speaking' : 'rest';

  return (
    <button
      type="button"
      data-testid={testId}
      data-listening={showListening}
      disabled={isProcessing}
      onClick={onPress}
      aria-label={label}
      title={label}
      className="w-14 h-14 min-w-[56px] min-h-[56px] bg-transparent border-0 flex items-center justify-center relative cursor-pointer active:scale-95 transition shrink-0 disabled:opacity-75 overflow-visible"
      style={{ '--hex-glow': 'rgba(20, 184, 166, 0.48)' } as React.CSSProperties}
    >
      <svg
        width="56"
        height="56"
        viewBox="0 0 56 56"
        overflow="visible"
        className={`w-full h-full pointer-events-none ${
          organicMotion && showListening ? 'hex-active-listening' : ''
        }`}
      >
        <CompanionLight box={56} points="28,4 49,16 49,40 28,52 7,40 7,16" mood={mood} motion={organicMotion} />
        <polygon
          points="28,4 49,16 49,40 28,52 7,40 7,16"
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      </svg>
      <span className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
        {isProcessing ? null : isSpeaking ? (
          <Square className="w-4 h-4 fill-current text-[#E5A93C] drop-shadow" />
        ) : canSend ? (
          <Send className="w-5 h-5 text-white drop-shadow" />
        ) : null}
      </span>
    </button>
  );
};
