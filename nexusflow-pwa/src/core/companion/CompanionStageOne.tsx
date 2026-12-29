import React, { useEffect, useRef } from 'react';
import {
  LayoutGrid,
  Loader2,
  Lock,
  Maximize2,
  Paperclip,
  Plus,
  Unlock,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { getActiveBrandMeta } from '../../config/brandConfig';
import { loadUserPrefs } from '../../services/storage';
import { Attachment, ThinkingDepth } from '../../types';
import { CalendarLinkButtons } from './CalendarLinkButtons';
import { CompanionHexButton } from './CompanionHexButton';
import { MemoRecordingHint } from './MemoRecordingHint';
import { ConversationMessage } from './useVoiceSession';

// Symbole im Kopf: optisch klein, Tippfläche bleibt 44 px
const HEADER_TAP_TARGET =
  'w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center active:scale-95 transition cursor-pointer';
const HEADER_ICON_CHIP = 'w-8 h-8 rounded-lg border flex items-center justify-center';
const HEADER_ICON_IDLE = `${HEADER_ICON_CHIP} bg-[#252A34] border-white/[0.07] text-[#94A3B8]`;

export interface CompanionStageOneProps {
  memoSeconds: number | null;
  /** Der letzte Gedanke liegt noch im Eingang */
  lastThoughtOpen: boolean;
  onOpenInbox?: () => void;
  onCalendarLinkOpened: (msg: ConversationMessage) => void;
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
  showSlowThinkingNotice: boolean;
  wakeLockActive: boolean;
  shareIntakeNotice: string | null;
  voiceStatusNotice: string | null;
  lastAssistantMsg?: ConversationMessage;
  onUpdateStage: (stage: 1 | 2 | 0) => void;
  onStage1HexAction: () => void;
  onSelectThinkingDepth: (depth: ThinkingDepth) => void;
  onToggleListenLock: () => void;
  onToggleTts: () => void;
  onOpenQuickFan?: () => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  onClearAttachment: () => void;
  onTranscriptChange: (value: string) => void;
  onSubmitTranscript: (overrideText?: string) => boolean;
  onTouchStartY: (clientY: number) => void;
  onTouchEndY: (clientY: number) => void;
}

/**
 * Begleiter Stufe 1: Kompakte, einspaltige Sprech-Karte. Was angelegt wurde, zeigt die
 * Bestätigungskachel am oberen Rand (`CompanionActionTile`).
 * Bewahrt die ruhige Bedienung ohne automatisches Vollbild-Aufspringen.
 */
export const CompanionStageOne: React.FC<CompanionStageOneProps> = ({
  memoSeconds,
  lastThoughtOpen,
  onOpenInbox,
  onCalendarLinkOpened,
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
  showSlowThinkingNotice,
  wakeLockActive,
  shareIntakeNotice,
  voiceStatusNotice,
  lastAssistantMsg,
  onUpdateStage,
  onStage1HexAction,
  onSelectThinkingDepth,
  onToggleListenLock,
  onToggleTts,
  onOpenQuickFan,
  onFileUpload,
  onClearAttachment,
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

  const statusLabel = memoSeconds !== null
    ? 'Nehme auf...'
    : isListening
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

  const lastActions = lastAssistantMsg?.actions || [];
  const lastReplyText =
    lastActions.length > 0 && lastActions.every((a) => a.undone)
      ? 'Rückgängig gemacht.'
      : lastAssistantMsg?.text;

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

  return (
    <div
      role="region"
      aria-label="KI-Begleiter Kompakt"
      className="fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 pointer-events-none px-3"
    >
      <div
        className="max-w-[440px] mx-auto pointer-events-auto rounded-2xl border shadow-2xl p-3 space-y-2 bandit-panel relative overflow-visible"
        style={{
          backgroundColor: 'rgba(28, 32, 40, 0.96)',
          borderColor: DESIGN_TOKENS.borderSubtle,
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)'
        }}
        onTouchStart={(e) => {
          // Wer eine lange Antwort liest und dabei scrollt, will das Fenster weder schließen noch vergrößern
          const reading = (e.target as HTMLElement).closest<HTMLElement>('[data-reading-area]');
          if (reading && reading.scrollHeight > reading.clientHeight + 1) return;
          onTouchStartY(e.touches[0].clientY);
        }}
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
          data-testid="companion-stage1-grip"
          className="h-6 -mt-3 -mb-2 flex items-center justify-center cursor-pointer"
          title="Nach oben ziehen für ganzen Chat"
          aria-label="Nach oben ziehen für volles Gespräch"
        >
          <span className="w-12 h-1 rounded-full bg-white/20" />
        </div>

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
            {/* Zuhören zeigt das Sechseck allein durch seine Bewegung; Vorlesehilfen hören es weiter */}
            <span
              className={`font-semibold text-sm shrink-0 ${isListening && memoSeconds === null ? 'sr-only' : ''}`}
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
            {wakeLockActive && (
              <span className="text-xs text-[#94A3B8] shrink-0 hidden sm:inline">· Wach</span>
            )}
          </div>

          <div className="flex items-center shrink-0 -mr-1.5 -my-1.5">
            <button
              type="button"
              data-testid="companion-mute-toggle"
              onClick={onToggleTts}
              aria-pressed={!ttsActive}
              aria-label={ttsActive ? 'Stimme stummschalten' : 'Stimme einschalten'}
              title={ttsActive ? 'Stimme stummschalten' : 'Stimme einschalten'}
              className={HEADER_TAP_TARGET}
            >
              <span
                className={`${HEADER_ICON_CHIP} ${
                  ttsActive
                    ? 'bg-[#14B8A6]/15 border-[#14B8A6]/50 text-[#F1F5F9]'
                    : 'bg-[#252A34] border-white/[0.07] text-[#94A3B8]'
                }`}
              >
                {ttsActive ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
              </span>
            </button>

            {onOpenQuickFan && (
              <button
                type="button"
                onClick={() => {
                  onUpdateStage(0);
                  onOpenQuickFan();
                }}
                className={HEADER_TAP_TARGET}
                title="Schnellauswahl öffnen"
                aria-label="Schnellauswahl öffnen"
              >
                <span className={HEADER_ICON_IDLE}>
                  <LayoutGrid className="w-3.5 h-3.5" />
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onUpdateStage(2)}
              className={HEADER_TAP_TARGET}
              title="Vergrößern"
              aria-label="Vergrößern zu Vollbild"
            >
              <span className={HEADER_ICON_IDLE}>
                <Maximize2 className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onUpdateStage(0)}
              className={HEADER_TAP_TARGET}
              title="Schließen"
              aria-label="Chat schließen"
            >
              <span className={HEADER_ICON_IDLE}>
                <X className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>
        </div>

        {/* Schlichter Status-Bereich (keine doppelte Transkript-Leiste!) */}
        <div
          data-reading-area
          className="min-w-0 max-h-[26vh] overflow-y-auto overscroll-contain cursor-pointer select-none rounded-2xl bg-[#14171D]/90 border border-white/[0.06] px-3 py-2"
          onClick={() => onUpdateStage(2)}
          title="Antippen für vollen Gesprächsverlauf"
        >
          {isProcessing ? (
            <div className="flex items-center gap-2 min-w-0 min-h-[28px]">
              <Loader2 className="w-4 h-4 animate-spin text-[#E5A93C] shrink-0" />
              <span
                data-testid={showSlowThinkingNotice ? 'slow-thinking-notice' : undefined}
                className="text-sm text-[#CBD5E1] leading-snug"
              >
                {showSlowThinkingNotice
                  ? `${getActiveBrandMeta(loadUserPrefs().starterProfile).companionName} denkt noch kurz nach…`
                  : 'Eingabe wird verarbeitet…'}
              </span>
            </div>
          ) : isSpeaking ? (
            <div className="flex items-start gap-2 min-w-0">
              <Volume2 className="w-4 h-4 mt-0.5 text-[#14B8A6] shrink-0" />
              <span className="text-sm text-[#F1F5F9] leading-snug break-words min-w-0">
                {lastReplyText || 'Sprachausgabe läuft...'}
              </span>
            </div>
          ) : lastReplyText ? (
            <p
              className={`text-sm leading-snug break-words ${
                lastAssistantMsg?.isErrorFallback ? 'text-[#E5A93C]' : 'text-[#F1F5F9]'
              }`}
            >
              {lastReplyText}
            </p>
          ) : isCooldown ? (
            <p className="text-xs text-[#94A3B8] leading-snug">Mikrofon startet gleich…</p>
          ) : isListening ? (
            <p className="text-xs text-[#94A3B8] leading-snug">
              Sprich frei – Live-Text läuft unten mit…
            </p>
          ) : (
            <p className="text-xs text-[#94A3B8] leading-snug">
              {getActiveBrandMeta(loadUserPrefs().starterProfile).companionName} hört zu – sprechen, Foto wählen oder tippen
            </p>
          )}
        </div>

        {!isProcessing && (
          <CalendarLinkButtons
            links={lastAssistantMsg?.calendarLinks}
            onOpened={() => lastAssistantMsg && onCalendarLinkOpened(lastAssistantMsg)}
          />
        )}

        {lastThoughtOpen && !isProcessing && onOpenInbox && (
          <button
            type="button"
            data-testid="companion-open-inbox"
            onClick={onOpenInbox}
            className="min-h-[44px] px-1 text-xs font-semibold text-[#E5A93C] cursor-pointer"
          >
            Eingang ansehen
          </button>
        )}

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

        <MemoRecordingHint seconds={memoSeconds} />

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
                  ? 'bg-[#2DD4BF] border-[#2DD4BF] text-[#14171D]'
                  : 'bg-[#252A34] hover:bg-[#2C3340] border-white/[0.07] text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              {listenLockEnabled ? (
                <Lock className="w-4 h-4 shrink-0" />
              ) : (
                <Unlock className="w-4 h-4 shrink-0" />
              )}
            </button>

          </div>

          {/* Unten rechts (Daumen-Zone): Kombinierter Sechseck Mikro-/Senden-Button (exakte SVG-Kontur) */}
          <CompanionHexButton
            testId="stage1-hex-action"
            label={hexAriaLabel}
            isListening={isListening}
            isProcessing={isProcessing}
            isSpeaking={isSpeaking}
            canSend={canSendNow}
            idleStrokeColor={projectColor}
            organicMotion={organicMotion}
            onPress={onStage1HexAction}
          />
        </div>
      </div>
    </div>
  );
};
