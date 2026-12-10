import React from 'react';
import {
  Brain,
  Check,
  LayoutGrid,
  Loader2,
  Lock,
  Maximize2,
  MessageSquare,
  Mic,
  Moon,
  Send,
  Square,
  Unlock,
  Volume2,
  X,
  Zap
} from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { AiExecutedAction, OfflineAudioMemo, ThinkingDepth } from '../../types';
import { OfflineAudioBufferBar } from '../front/OfflineAudioBufferBar';
import { ConversationMessage } from './useVoiceSession';
import { VoiceWaveformBars } from './VoiceWaveformBars';

export interface CompanionStageOneProps {
  activeProjectName: string;
  resolvedProjectId: string;
  userApiKey?: string;
  offlineAudioBufferEnabled: boolean;
  effectiveOfflineMemos: OfflineAudioMemo[];
  onSaveOfflineMemos: (next: OfflineAudioMemo[]) => void;
  projectColor: string;
  accentColor: string;
  glowColor: string;
  silenceLineColor: string;
  progressPercent: number;
  hasSpokenText: boolean;
  transcript: string;
  isListening: boolean;
  isProcessing: boolean;
  isSpeaking: boolean;
  isCooldown: boolean;
  organicMotion?: boolean;
  thinkingDepth: ThinkingDepth;
  listenLockEnabled: boolean;
  feierabendQuickChipEnabled?: boolean;
  onTriggerFeierabend?: () => void;
  showSlowThinkingNotice: boolean;
  wakeLockActive: boolean;
  shareIntakeNotice: string | null;
  voiceStatusNotice: string | null;
  lastAssistantMsg?: ConversationMessage;
  lastAction?: AiExecutedAction;
  canUndoLastAction: boolean;
  onUpdateStage: (stage: 1 | 2 | 0) => void;
  onStage1HexAction: () => void;
  onCycleThinkingDepth: () => void;
  onToggleListenLock: () => void;
  onOpenQuickFan?: () => void;
  onUndoLastAction: () => void;
  onConfirmLastAction?: () => void;
  onTranscriptChange: (value: string) => void;
  onSubmitTranscript: (overrideText?: string) => void;
  onTouchStartY: (clientY: number) => void;
  onTouchEndY: (clientY: number) => void;
}

const DEPTH_META: Record<
  ThinkingDepth,
  { label: string; title: string; badgeClass: string }
> = {
  blitz: {
    label: 'Blitz',
    title: 'Denktiefe: Blitz (sofort, Flash ohne Thinking) – Tippen für Standard',
    badgeClass: 'bg-[#E5A93C]/15 border-[#E5A93C]/50 text-[#E5A93C]'
  },
  standard: {
    label: 'Standard',
    title: 'Denktiefe: Standard (ausgewogener Dialog) – Tippen für Tief',
    badgeClass: 'bg-[#111317] border-white/15 text-[#F1F5F9]'
  },
  deep: {
    label: 'Tief',
    title: 'Denktiefe: Tief (Pro-Analyse & Planung) – Tippen für Blitz',
    badgeClass: 'bg-purple-900/35 border-purple-400/60 text-purple-200'
  }
};

export const CompanionStageOne: React.FC<CompanionStageOneProps> = ({
  activeProjectName,
  resolvedProjectId,
  userApiKey = '',
  offlineAudioBufferEnabled,
  effectiveOfflineMemos,
  onSaveOfflineMemos,
  projectColor,
  accentColor,
  glowColor,
  silenceLineColor,
  progressPercent,
  hasSpokenText,
  transcript,
  isListening,
  isProcessing,
  isSpeaking,
  isCooldown,
  organicMotion = true,
  thinkingDepth,
  listenLockEnabled,
  feierabendQuickChipEnabled = true,
  onTriggerFeierabend,
  showSlowThinkingNotice,
  wakeLockActive,
  shareIntakeNotice,
  voiceStatusNotice,
  lastAssistantMsg,
  lastAction,
  canUndoLastAction,
  onUpdateStage,
  onStage1HexAction,
  onCycleThinkingDepth,
  onToggleListenLock,
  onOpenQuickFan,
  onUndoLastAction,
  onConfirmLastAction,
  onTranscriptChange,
  onSubmitTranscript,
  onTouchStartY,
  onTouchEndY
}) => {
  const statusLabel = isListening
    ? listenLockEnabled
      ? 'Dauer-Ohr...'
      : 'Höre zu...'
    : isProcessing
      ? 'Denkt nach...'
      : isSpeaking
        ? 'Spricht...'
        : isCooldown
          ? 'Bereit...'
          : 'Bereit';

  const depthInfo = DEPTH_META[thinkingDepth] || DEPTH_META.standard;
  const showSendAction = !isProcessing && !isSpeaking && (isListening || hasSpokenText);

  const hexAriaLabel = isProcessing
    ? 'Eingabe wird verarbeitet'
    : isSpeaking
      ? 'Sprachausgabe stoppen'
      : showSendAction
        ? 'Jetzt absenden'
        : 'Spracheingabe starten';

  const hexStrokeColor = isProcessing
    ? '#E5A93C'
    : showSendAction
      ? accentColor
      : isSpeaking
        ? '#E5A93C'
        : projectColor;

  return (
    <div
      role="region"
      aria-label="KI-Begleiter Kompakt"
      className="fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 pointer-events-none px-3"
    >
      <div
        className="max-w-[440px] mx-auto pointer-events-auto rounded-[24px] border shadow-2xl p-3 space-y-2 stage1-organic-grow transition-all duration-300 relative overflow-hidden"
        style={{
          backgroundColor: 'rgba(25, 28, 34, 0.96)',
          borderColor: 'rgba(255,255,255,0.08)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          boxShadow: `0 16px 45px rgba(0,0,0,0.72), 0 0 18px ${glowColor}`
        }}
        onTouchStart={(e) => onTouchStartY(e.touches[0].clientY)}
        onTouchEnd={(e) => onTouchEndY(e.changedTouches[0].clientY)}
      >
        {/* Oberer Zieh-Griff zum Hochziehen in Stufe 2 */}
        <div
          onClick={() => onUpdateStage(2)}
          className="w-12 h-1 rounded-full bg-white/20 mx-auto cursor-pointer hover:bg-white/40 transition"
          title="Nach oben ziehen für volles Gespräch"
          aria-label="Nach oben ziehen für volles Gespräch"
        />

        {/* Aufgeräumte Kopfzeile: Status links, kompakt [⊞] [⤢] [✕] rechts */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div
            className="flex items-center gap-2 text-xs min-w-0 flex-1 cursor-pointer"
            onClick={() => onUpdateStage(2)}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isListening || isProcessing ? 'animate-pulse' : ''
              }`}
              style={{
                backgroundColor: isProcessing ? DESIGN_TOKENS.accentHoney : projectColor
              }}
            />
            <span
              className="font-semibold shrink-0"
              style={{
                color: isProcessing
                  ? DESIGN_TOKENS.accentHoney
                  : isListening
                    ? accentColor
                    : DESIGN_TOKENS.textPrimary
              }}
            >
              {statusLabel}
            </span>
            {isListening && <VoiceWaveformBars color={accentColor} organicMotion={organicMotion} />}
            <span className="text-[#94A3B8] truncate">{activeProjectName}</span>
            {wakeLockActive && (
              <span className="text-xs text-[#94A3B8] shrink-0 hidden sm:inline">· Wach</span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onOpenQuickFan && (
              <button
                type="button"
                onClick={() => {
                  onUpdateStage(0);
                  onOpenQuickFan();
                }}
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-[#22262F] hover:bg-[#2A3038] text-[#94A3B8] hover:text-[#F1F5F9] border border-white/[0.06] flex items-center justify-center active:scale-95 transition cursor-pointer"
                title="Schnellauswahl öffnen"
                aria-label="Schnellauswahl öffnen"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onUpdateStage(2)}
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-[#22262F] hover:bg-[#2A3038] text-[#94A3B8] hover:text-[#F1F5F9] border border-white/[0.06] flex items-center justify-center active:scale-95 transition cursor-pointer"
              title="Vergrößern"
              aria-label="Vergrößern zu Vollbild"
            >
              <Maximize2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onUpdateStage(0)}
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-[#22262F] hover:bg-[#2A3038] text-[#94A3B8] hover:text-[#F1F5F9] border border-white/[0.06] flex items-center justify-center active:scale-95 transition cursor-pointer"
              title="Schließen"
              aria-label="Begleiter schließen"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Status-/Antwort-/Quittungs-Bereich (Text-Quittung erscheint sofort, nie blockiert durch TTS) */}
        <div
          className="min-w-0 cursor-pointer select-none rounded-2xl bg-[#111317]/80 border border-white/[0.04] px-3 py-2 space-y-1.5"
          onClick={() => onUpdateStage(2)}
          title="Antippen für volles Gespräch"
        >
          {isListening ? (
            <p className="text-xs sm:text-sm text-[#F1F5F9] leading-snug break-words line-clamp-2">
              {transcript || 'Sprechen – oder unten direkt tippen...'}
            </p>
          ) : isProcessing ? (
            <div className="flex items-center gap-2 min-w-0">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5A93C] shrink-0" />
              <span
                data-testid={showSlowThinkingNotice ? 'slow-thinking-notice' : undefined}
                className="text-xs text-[#94A3B8] break-words"
              >
                {showSlowThinkingNotice ? 'Gisela denkt noch kurz nach…' : 'Eingabe wird verarbeitet'}
              </span>
            </div>
          ) : lastAction ? (
            <div className="space-y-1">
              {isSpeaking && (
                <div className="text-xs font-semibold text-[#14B8A6] flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 animate-pulse shrink-0" />
                  <span>Gisela antwortet…</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[#14B8A6] flex items-center gap-1.5 min-w-0">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span className="break-words line-clamp-1">
                      {lastAction.shortCheckableTitle}
                    </span>
                  </div>
                  <div className="text-xs text-[#94A3B8] truncate">
                    {lastAction.targetProjectName} / {lastAction.targetSubTab}
                  </div>
                </div>
                {lastAction.confirmationPending && !lastAction.undone && onConfirmLastAction ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onConfirmLastAction();
                    }}
                    className="min-h-[44px] min-w-[44px] px-3 py-1.5 rounded-xl text-xs font-bold bg-[#E5A93C] text-[#111317] shrink-0 active:scale-95 transition flex items-center justify-center cursor-pointer"
                  >
                    Jetzt leeren
                  </button>
                ) : (
                  canUndoLastAction && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUndoLastAction();
                      }}
                      className="min-h-[44px] min-w-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#E5A93C]/15 text-[#E5A93C] border border-[#E5A93C]/30 shrink-0 active:scale-95 transition flex items-center justify-center cursor-pointer"
                      aria-label="Rückgängig"
                    >
                      Rückgängig
                    </button>
                  )
                )}
              </div>
            </div>
          ) : isSpeaking ? (
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-[#14B8A6] flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 animate-pulse shrink-0" />
                <span>Gisela antwortet:</span>
              </div>
              <p className="text-xs text-[#F1F5F9] leading-snug break-words line-clamp-2">
                {lastAssistantMsg?.text || 'Sprachausgabe läuft...'}
              </p>
            </div>
          ) : isCooldown ? (
            <p className="text-xs text-[#94A3B8] leading-snug">
              Mikrofon startet gleich automatisch…
            </p>
          ) : lastAssistantMsg?.isErrorFallback ? (
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-[#E5A93C]">
                Verbindung unterbrochen – nichts angelegt
              </div>
              <div className="text-xs text-[#94A3B8]">
                Antippen für Erneut senden oder Parken
              </div>
            </div>
          ) : lastAssistantMsg?.text ? (
            <p className="text-xs text-[#F1F5F9] leading-snug break-words line-clamp-2">
              {lastAssistantMsg.text}
            </p>
          ) : (
            <p className="text-xs text-[#94A3B8] leading-snug">
              Begleiter bereit – sprechen oder unten direkt eintippen
            </p>
          )}

          {/* Feine 2-px-Fortschrittslinie (pausiert im Dauer-Ohr-Lock) */}
          <div className="w-full h-[2px] bg-white/5 rounded-full overflow-hidden">
            {isListening && hasSpokenText && !listenLockEnabled && (
              <div
                className="h-full transition-all duration-150 rounded-full"
                style={{
                  width: `${progressPercent}%`,
                  backgroundColor: silenceLineColor
                }}
              />
            )}
            {isListening && listenLockEnabled && (
              <div
                className="h-full rounded-full"
                style={{
                  width: '100%',
                  backgroundColor: DESIGN_TOKENS.accentHoney
                }}
              />
            )}
          </div>
        </div>

        {/* Ruhiger Honig-Gold-Hinweis bei geteilten Inhalten */}
        {shareIntakeNotice && (
          <div
            data-testid="share-intake-notice"
            className="px-3 py-1.5 rounded-xl bg-[#E5A93C]/10 border border-[#E5A93C]/30 text-[#E5A93C] text-xs leading-snug"
          >
            {shareIntakeNotice}
          </div>
        )}

        {/* Ruhiger Honig-Gold-Statushinweis (Fallback / API-Timeout) */}
        {voiceStatusNotice && (
          <div className="px-3 py-1.5 rounded-xl bg-[#E5A93C]/10 border border-[#E5A93C]/30 text-[#E5A93C] text-xs leading-snug">
            {voiceStatusNotice}
          </div>
        )}

        {/* Isolierter Offline-Audio-Puffer fürs Funkloch */}
        <OfflineAudioBufferBar
          enabled={offlineAudioBufferEnabled}
          activeProjectId={resolvedProjectId}
          userApiKey={userApiKey}
          memos={effectiveOfflineMemos}
          onSaveMemos={onSaveOfflineMemos}
          onSubmitTranscript={(text) => onSubmitTranscript(text)}
          compact
        />

        {/* Direkt ansprechbares Textfeld (kein extra Tastatur-Button mehr nötig) */}
        <input
          type="text"
          value={transcript}
          disabled={isProcessing}
          onChange={(e) => onTranscriptChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && transcript.trim() && !isProcessing) {
              onSubmitTranscript(transcript);
            }
          }}
          placeholder="Befehl oder Notiz tippen..."
          aria-label="Befehl oder Notiz eingeben"
          className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs bg-[#111317] text-[#F1F5F9] placeholder-[#94A3B8] border border-white/10 focus:outline-none focus:border-[#14B8A6] disabled:opacity-50"
        />

        {/* Untere Daumen-Zeile: Links [Denktiefe] + [Zuhör-Lock], Rechts [Interaktives Sechseck] */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <button
              type="button"
              data-testid="depth-toggle-btn"
              onClick={onCycleThinkingDepth}
              title={depthInfo.title}
              aria-label={`Denktiefe wechseln (aktuell: ${depthInfo.label})`}
              className={`min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 active:scale-95 transition cursor-pointer shrink-0 ${depthInfo.badgeClass}`}
            >
              {thinkingDepth === 'blitz' ? (
                <Zap className="w-3.5 h-3.5 text-[#E5A93C] shrink-0" />
              ) : thinkingDepth === 'deep' ? (
                <Brain className="w-3.5 h-3.5 text-purple-300 shrink-0" />
              ) : (
                <MessageSquare className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
              )}
              <span>{depthInfo.label}</span>
            </button>

            <button
              type="button"
              data-testid="listen-lock-btn"
              onClick={onToggleListenLock}
              aria-pressed={listenLockEnabled}
              aria-label="Zuhör-Lock umschalten"
              title={
                listenLockEnabled
                  ? 'Dauer-Ohr aktiv (Auto-Send pausiert) – Tippen zum Beenden'
                  : 'Dauer-Ohr aktivieren (Pause ohne Auto-Send zum Nachdenken)'
              }
              className={`min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 active:scale-95 transition cursor-pointer shrink-0 ${
                listenLockEnabled
                  ? 'bg-[#E5A93C]/20 border-[#E5A93C] text-[#E5A93C]'
                  : 'bg-[#22262F] hover:bg-[#2A3038] border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              {listenLockEnabled ? (
                <Lock className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Unlock className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>Dauer-Ohr</span>
            </button>

            {feierabendQuickChipEnabled && onTriggerFeierabend && (
              <button
                type="button"
                data-testid="feierabend-quick-chip"
                disabled={isProcessing}
                onClick={onTriggerFeierabend}
                className="min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-semibold border border-[#E5A93C]/35 bg-[#E5A93C]/12 hover:bg-[#E5A93C]/20 text-[#E5A93C] flex items-center gap-1.5 active:scale-95 transition cursor-pointer shrink-0 disabled:opacity-50"
                title="Feierabend-Modus aktivieren & Tagesabschluss starten"
              >
                <Moon className="w-3.5 h-3.5 shrink-0" />
                <span>Feierabend</span>
              </button>
            )}
          </div>

          {/* Unten rechts (Daumen-Zone): Einziges interaktives Sechseck */}
          <button
            type="button"
            data-testid="stage1-hex-action"
            disabled={isProcessing}
            onClick={onStage1HexAction}
            aria-label={hexAriaLabel}
            title={hexAriaLabel}
            className={`w-14 h-14 min-w-[56px] min-h-[56px] rounded-2xl flex items-center justify-center relative cursor-pointer active:scale-95 transition shrink-0 disabled:opacity-75 ${
              organicMotion && isListening ? 'hex-active-listening' : ''
            }`}
            style={
              {
                '--hex-glow': glowColor,
                boxShadow: `0 6px 20px rgba(0,0,0,0.65), 0 0 14px ${glowColor}`
              } as React.CSSProperties
            }
          >
            <svg width="56" height="56" viewBox="0 0 56 56" className="absolute inset-0 pointer-events-none">
              <path
                d="M28 4 L49 16 L49 40 L28 52 L7 40 L7 16 Z"
                fill="#14171D"
                stroke={hexStrokeColor}
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path
                d="M28 7.5 L46 18 L46 38 L28 48.5 L10 38 L10 18 Z"
                fill="none"
                stroke="rgba(255, 255, 255, 0.2)"
                strokeWidth="1"
                strokeLinejoin="round"
              />
            </svg>
            <div className="relative z-10 flex items-center justify-center">
              {isProcessing ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#E5A93C]" />
              ) : isSpeaking ? (
                <Square className="w-4 h-4 fill-current text-[#E5A93C]" />
              ) : showSendAction ? (
                <Send
                  className={`w-5 h-5 ${isListening && organicMotion ? 'animate-pulse' : ''}`}
                  style={{ color: accentColor }}
                />
              ) : (
                <Mic className="w-5 h-5" style={{ color: accentColor }} />
              )}
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
