import React, { useEffect, useRef } from 'react';
import {
  Check,
  LayoutGrid,
  Loader2,
  Lock,
  Maximize2,
  Mic,
  Moon,
  Paperclip,
  Plus,
  Send,
  Square,
  Unlock,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { getActiveBrandMeta } from '../../config/brandConfig';
import { loadUserPrefs } from '../../services/storage';
import { AiExecutedAction, Attachment, OfflineAudioMemo, ThinkingDepth } from '../../types';
import { OfflineAudioBufferBar } from '../front/OfflineAudioBufferBar';
import { CompanionDepthDropdown } from './CompanionDepthDropdown';
import { ConversationMessage } from './useVoiceSession';
import { VoiceWaveformBars } from './VoiceWaveformBars';

export interface CompanionStageOneProps {
  resolvedProjectId: string;
  userApiKey?: string;
  offlineAudioBufferEnabled: boolean;
  effectiveOfflineMemos: OfflineAudioMemo[];
  onSaveOfflineMemos: (next: OfflineAudioMemo[]) => void;
  projectColor: string;
  progressPercent: number;
  hasSpokenText: boolean;
  transcript: string;
  attachment: Attachment | null;
  isListening: boolean;
  isProcessing: boolean;
  isSpeaking: boolean;
  isCooldown: boolean;
  organicMotion?: boolean;
  thinkingDepth: ThinkingDepth;
  listenLockEnabled: boolean;
  ttsActive: boolean;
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
  onSelectThinkingDepth: (depth: ThinkingDepth) => void;
  onToggleListenLock: () => void;
  onToggleTts: () => void;
  onOpenQuickFan?: () => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  onClearAttachment: () => void;
  onJumpToAction?: (act: AiExecutedAction) => void;
  onUndoLastAction: () => void;
  onConfirmLastAction?: () => void;
  onTranscriptChange: (value: string) => void;
  onSubmitTranscript: (overrideText?: string, targetProjectId?: string) => boolean;
  onTouchStartY: (clientY: number) => void;
  onTouchEndY: (clientY: number) => void;
}

/**
 * Begleiter Stufe 1: Kompakte, einspaltige Sprech- & Direktquittungs-Karte.
 * Bewahrt die ruhige Bedienung ohne automatisches Vollbild-Aufspringen.
 */
export const CompanionStageOne: React.FC<CompanionStageOneProps> = ({
  resolvedProjectId,
  userApiKey = '',
  offlineAudioBufferEnabled,
  effectiveOfflineMemos,
  onSaveOfflineMemos,
  projectColor,
  progressPercent,
  hasSpokenText,
  transcript,
  attachment,
  isListening,
  isProcessing,
  isSpeaking,
  isCooldown,
  organicMotion = true,
  thinkingDepth,
  listenLockEnabled,
  ttsActive,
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
  onSelectThinkingDepth,
  onToggleListenLock,
  onToggleTts,
  onOpenQuickFan,
  onFileUpload,
  onClearAttachment,
  onJumpToAction,
  onUndoLastAction,
  onConfirmLastAction,
  onTranscriptChange,
  onSubmitTranscript,
  onTouchStartY,
  onTouchEndY
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Automatisches Mitscrollen der einzigen Transkript-/Eingabezeile bei längerer Spracheingabe
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    if (isListening || transcript.length > 24) {
      el.scrollLeft = el.scrollWidth;
    }
  }, [transcript, isListening]);

  const statusLabel = isListening
    ? listenLockEnabled
      ? 'Dauer-Aufnahme...'
      : 'Höre zu...'
    : isProcessing
      ? 'Denkt nach...'
      : isSpeaking
        ? 'Spricht...'
        : isCooldown
          ? 'Bereit...'
          : 'Bereit';

  const canSendNow = !isProcessing && !isSpeaking && (hasSpokenText || Boolean(attachment));

  const hexAriaLabel = isProcessing
    ? 'Eingabe wird verarbeitet'
    : isSpeaking
      ? 'Sprachausgabe stoppen'
      : canSendNow
        ? 'Jetzt absenden'
        : isListening
          ? 'Mikrofon stoppen'
          : 'Spracheingabe starten';

  const hexStrokeColor = isProcessing
    ? DESIGN_TOKENS.accentHoney
    : isSpeaking
      ? DESIGN_TOKENS.accentHoney
      : canSendNow || isListening
        ? DESIGN_TOKENS.companionHighlight
        : projectColor;

  return (
    <div
      role="region"
      aria-label="KI-Begleiter Kompakt"
      className="fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 pointer-events-none px-3"
    >
      <div
        className="max-w-[440px] mx-auto pointer-events-auto rounded-2xl border shadow-2xl p-3 space-y-2 stage1-organic-grow transition-all duration-300 relative overflow-visible"
        style={{
          backgroundColor: 'rgba(28, 32, 40, 0.96)',
          borderColor: DESIGN_TOKENS.borderSubtle,
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)'
        }}
        onTouchStart={(e) => onTouchStartY(e.touches[0].clientY)}
        onTouchEnd={(e) => onTouchEndY(e.changedTouches[0].clientY)}
      >
        {/* Feine 2-px-Abbau-Linie am oberen Rand während aktiver Aufnahme */}
        <div className="absolute top-0 inset-x-3 h-[2px] rounded-full overflow-hidden bg-white/[0.04] pointer-events-none">
          {isListening && !listenLockEnabled && (
            <div
              data-testid="companion-stage1-countdown-line"
              className="h-full transition-all duration-150 rounded-full"
              style={{
                width: `${progressPercent}%`,
                backgroundColor: DESIGN_TOKENS.companionHighlight
              }}
            />
          )}
          {isListening && listenLockEnabled && (
            <div
              className="h-full w-full rounded-full"
              style={{ backgroundColor: DESIGN_TOKENS.companionPetrol }}
            />
          )}
        </div>

        {/* Oberer Zieh-Griff zum Hochziehen in Stufe 2 */}
        <div
          onClick={() => onUpdateStage(2)}
          className="w-12 h-1 rounded-full bg-white/20 mx-auto cursor-pointer hover:bg-white/40 transition"
          title="Nach oben ziehen für vollen Begleiter-Chat"
          aria-label="Nach oben ziehen für volles Gespräch"
        />

        {/* Projektfreier Kopf: Status links, [Ton/Stumm] [⊞] [⤢] [✕] rechts */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div
            className="flex items-center gap-2 text-xs min-w-0 flex-1 cursor-pointer"
            onClick={() => onUpdateStage(2)}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${isListening || isProcessing ? 'animate-pulse' : ''
                }`}
              style={{
                backgroundColor: isProcessing
                  ? DESIGN_TOKENS.accentHoney
                  : DESIGN_TOKENS.companionPetrol
              }}
            />
            <span
              className="font-semibold text-sm shrink-0"
              style={{
                color: isProcessing
                  ? DESIGN_TOKENS.accentHoney
                  : isListening
                    ? DESIGN_TOKENS.companionHighlight
                    : DESIGN_TOKENS.textPrimary
              }}
            >
              {statusLabel}
            </span>
            {isListening && (
              <VoiceWaveformBars
                color={DESIGN_TOKENS.companionHighlight}
                organicMotion={organicMotion}
              />
            )}
            {wakeLockActive && (
              <span className="text-xs text-[#94A3B8] shrink-0 hidden sm:inline">· Wach</span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="companion-mute-toggle"
              onClick={onToggleTts}
              aria-pressed={!ttsActive}
              aria-label={ttsActive ? 'Stimme stummschalten' : 'Stimme einschalten'}
              title={ttsActive ? 'Stimme stummschalten' : 'Stimme einschalten'}
              className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl border flex items-center justify-center active:scale-95 transition cursor-pointer ${ttsActive
                ? 'bg-[#14B8A6]/15 border-[#14B8A6]/50 text-[#F1F5F9]'
                : 'bg-[#252A34] border-white/[0.07] text-[#94A3B8]'
                }`}
            >
              {ttsActive ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {onOpenQuickFan && (
              <button
                type="button"
                onClick={() => {
                  onUpdateStage(0);
                  onOpenQuickFan();
                }}
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-[#252A34] hover:bg-[#2C3340] text-[#94A3B8] hover:text-[#F1F5F9] border border-white/[0.07] flex items-center justify-center active:scale-95 transition cursor-pointer"
                title="Schnellauswahl öffnen"
                aria-label="Schnellauswahl öffnen"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onUpdateStage(2)}
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-[#252A34] hover:bg-[#2C3340] text-[#94A3B8] hover:text-[#F1F5F9] border border-white/[0.07] flex items-center justify-center active:scale-95 transition cursor-pointer"
              title="Vergrößern"
              aria-label="Vergrößern zu Vollbild"
            >
              <Maximize2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onUpdateStage(0)}
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-[#252A34] hover:bg-[#2C3340] text-[#94A3B8] hover:text-[#F1F5F9] border border-white/[0.07] flex items-center justify-center active:scale-95 transition cursor-pointer"
              title="Schließen"
              aria-label="Begleiter schließen"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Schlichter Quittungs- & Status-Bereich (keine doppelte Transkript-Leiste!) */}
        <div
          className="min-w-0 cursor-pointer select-none rounded-2xl bg-[#14171D]/90 border border-white/[0.06] px-3 py-2"
          onClick={() => onUpdateStage(2)}
          title="Antippen für vollen Gesprächsverlauf"
        >
          {isProcessing ? (
            <div className="flex items-center gap-2 min-w-0 min-h-[28px]">
              <Loader2 className="w-4 h-4 animate-spin text-[#E5A93C] shrink-0" />
              <span
                data-testid={showSlowThinkingNotice ? 'slow-thinking-notice' : undefined}
                className="text-sm text-[#CBD5E1] truncate"
              >
                {showSlowThinkingNotice
                  ? `${getActiveBrandMeta(loadUserPrefs().starterProfile).companionName} denkt noch kurz nach…`
                  : 'Eingabe wird verarbeitet…'}
              </span>
            </div>
          ) : lastAction ? (
            <div
              data-testid="companion-stage1-receipt"
              className="flex items-center justify-between gap-2 min-w-0"
            >
              <div className="min-w-0 flex-1 flex items-center gap-2">
                <Check className="w-4 h-4 text-[#2E9E6B] shrink-0" />
                <span className="text-sm font-medium text-[#F1F5F9] truncate">
                  {lastAction.shortCheckableTitle}
                  {lastAction.targetProjectName ? ` · ${lastAction.targetProjectName}` : ''}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {lastAction.confirmationPending && !lastAction.undone && onConfirmLastAction ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onConfirmLastAction();
                    }}
                    className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#E5A93C] text-[#14171D] shrink-0 active:scale-95 transition flex items-center justify-center cursor-pointer"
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
                      className="min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[#E5A93C]/15 text-[#E5A93C] border border-[#E5A93C]/30 shrink-0 active:scale-95 transition flex items-center justify-center cursor-pointer"
                      aria-label="Rückgängig"
                    >
                      Rückgängig
                    </button>
                  )
                )}
                {onJumpToAction && !lastAction.undone && (
                  <button
                    type="button"
                    data-testid="companion-receipt-open-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onJumpToAction(lastAction);
                      onUpdateStage(0);
                    }}
                    className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#163A44] hover:bg-[#0F4C5C] text-[#F1F5F9] border border-[#3B8B9E]/60 shrink-0 active:scale-95 transition flex items-center justify-center cursor-pointer"
                  >
                    Öffnen
                  </button>
                )}
              </div>
            </div>
          ) : isSpeaking ? (
            <div className="flex items-center gap-2 min-w-0">
              <Volume2 className="w-4 h-4 text-[#14B8A6] shrink-0" />
              <span className="text-sm text-[#F1F5F9] truncate">
                {lastAssistantMsg?.text || 'Sprachausgabe läuft...'}
              </span>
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
            <p className="text-sm text-[#F1F5F9] leading-snug line-clamp-2 break-words">
              {lastAssistantMsg.text}
            </p>
          ) : isListening ? (
            <p className="text-xs text-[#94A3B8] leading-snug">
              Sprich frei – Live-Text läuft unten mit…
            </p>
          ) : (
            <p className="text-xs text-[#94A3B8] leading-snug">
              Begleiter bereit – sprechen, Foto wählen oder eintippen
            </p>
          )}
        </div>

        {/* Ruhige Hinweis-Leisten */}
        {shareIntakeNotice && (
          <div
            data-testid="share-intake-notice"
            className="px-3 py-1.5 rounded-xl bg-[#E5A93C]/10 border border-[#E5A93C]/30 text-[#E5A93C] text-xs leading-snug"
          >
            {shareIntakeNotice}
          </div>
        )}

        {voiceStatusNotice && (
          <div className="px-3 py-1.5 rounded-xl bg-[#E5A93C]/10 border border-[#E5A93C]/30 text-[#E5A93C] text-xs leading-snug">
            {voiceStatusNotice}
          </div>
        )}

        {/* Optionale Bild-/Datei-Vorschau für Vollautomatik */}
        {attachment && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#14171D] border border-white/[0.07] min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {attachment.type === 'image' && attachment.dataUrl ? (
                <img
                  src={attachment.dataUrl}
                  alt={attachment.name}
                  className="w-8 h-8 rounded-lg object-cover shrink-0"
                />
              ) : (
                <Paperclip className="w-4 h-4 text-[#14B8A6] shrink-0" />
              )}
              <span className="text-xs text-[#F1F5F9] truncate">{attachment.name}</span>
            </div>
            <button
              type="button"
              onClick={onClearAttachment}
              aria-label="Anhang entfernen"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Isolierter Offline-Audio-Puffer fürs Funkloch */}
        <OfflineAudioBufferBar
          enabled={offlineAudioBufferEnabled}
          activeProjectId={resolvedProjectId}
          userApiKey={userApiKey}
          memos={effectiveOfflineMemos}
          onSaveMemos={onSaveOfflineMemos}
          onSubmitTranscript={onSubmitTranscript}
          compact
        />

        {/* EINZIGE Auto-Scroll-Transkript-/Eingabezeile */}
        <input
          ref={inputRef}
          type="text"
          value={transcript}
          disabled={isProcessing}
          onChange={(e) => onTranscriptChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (transcript.trim() || attachment) && !isProcessing) {
              onSubmitTranscript(transcript);
            }
          }}
          placeholder="Befehl oder Notiz tippen..."
          aria-label="Befehl oder Notiz eingeben"
          className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-sm bg-[#14171D] text-[#F1F5F9] placeholder-[#94A3B8] border border-white/[0.08] focus:outline-none focus:border-[#14B8A6] disabled:opacity-50"
        />

        {/* Einspaltig saubere Werkzeugzeile: Links [Foto] [Denktiefe-Dropdown] [Schloss], Rechts [Hex-Mikro/Senden] */}
        <div className="flex items-center justify-between gap-2 pt-0.5 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <label
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-[#252A34] border border-white/[0.07] text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer shrink-0 flex items-center justify-center active:scale-95 transition"
              title="Foto oder Beleg automatisch erkennen"
              aria-label="Foto oder Datei anhängen"
            >
              <Plus className="w-4 h-4" />
              <input
                type="file"
                data-testid="stage1-file-input"
                accept="image/*,.heic,.heif,application/pdf"
                className="hidden"
                onChange={onFileUpload}
              />
            </label>

            <CompanionDepthDropdown
              thinkingDepth={thinkingDepth}
              onSelectDepth={onSelectThinkingDepth}
              disabled={isProcessing}
              roundedClass="rounded-xl"
            />

            <button
              type="button"
              data-testid="companion-listen-lock-btn"
              onClick={onToggleListenLock}
              aria-pressed={listenLockEnabled}
              aria-label={listenLockEnabled ? 'Dauer-Aufnahme aktiv' : 'Dauer-Aufnahme einschalten'}
              title={
                listenLockEnabled
                  ? 'Dauer-Aufnahme aktiv (Schloss zu) – Tippen zum Beenden'
                  : 'Dauer-Aufnahme einschalten (Schloss auf)'
              }
              className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl border flex items-center justify-center active:scale-95 transition cursor-pointer shrink-0 ${
                listenLockEnabled
                  ? 'bg-[#2E9E6B]/20 border-[#2E9E6B] text-[#34D399]'
                  : 'bg-[#252A34] hover:bg-[#2C3340] border-white/[0.07] text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              {listenLockEnabled ? (
                <Lock className="w-4 h-4 shrink-0" />
              ) : (
                <Unlock className="w-4 h-4 shrink-0" />
              )}
            </button>

            {feierabendQuickChipEnabled && onTriggerFeierabend && (
              <button
                type="button"
                data-testid="feierabend-quick-chip"
                disabled={isProcessing}
                onClick={onTriggerFeierabend}
                aria-label="Feierabend-Modus aktivieren"
                title="Feierabend-Modus aktivieren"
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl border border-[#E5A93C]/35 bg-[#E5A93C]/12 hover:bg-[#E5A93C]/20 text-[#E5A93C] flex items-center justify-center active:scale-95 transition cursor-pointer shrink-0 disabled:opacity-50"
              >
                <Moon className="w-4 h-4 shrink-0" />
              </button>
            )}
          </div>

          {/* Unten rechts (Daumen-Zone): Kombinierter Sechseck Mikro-/Senden-Button (exakte SVG-Kontur) */}
          <button
            type="button"
            data-testid="stage1-hex-action"
            disabled={isProcessing}
            onClick={onStage1HexAction}
            aria-label={hexAriaLabel}
            title={hexAriaLabel}
            className="w-14 h-14 min-w-[56px] min-h-[56px] bg-transparent border-0 flex items-center justify-center relative cursor-pointer active:scale-95 transition shrink-0 disabled:opacity-75 overflow-visible"
            style={
              {
                '--hex-glow': 'rgba(20, 184, 166, 0.48)'
              } as React.CSSProperties
            }
          >
            <svg
              width="56"
              height="56"
              viewBox="0 0 56 56"
              overflow="visible"
              className={`w-full h-full pointer-events-none ${organicMotion && isListening ? 'hex-active-listening' : ''
                }`}
            >
              <polygon
                points="28,4 49,16 49,40 28,52 7,40 7,16"
                fill="#14171D"
                stroke={hexStrokeColor}
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
            </svg>
            <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
              {isProcessing ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#E5A93C]" />
              ) : isSpeaking ? (
                <Square className="w-4 h-4 fill-current text-[#E5A93C]" />
              ) : canSendNow ? (
                <Send className="w-5 h-5" style={{ color: DESIGN_TOKENS.companionHighlight }} />
              ) : (
                <Mic className="w-5 h-5" style={{ color: DESIGN_TOKENS.companionHighlight }} />
              )}
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
