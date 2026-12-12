import React, { useEffect, useRef } from 'react';
import {
  Loader2,
  Lock,
  Mic,
  MicOff,
  Paperclip,
  Plus,
  Send,
  Unlock,
  X
} from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { getActiveBrandMeta } from '../../config/brandConfig';
import { loadUserPrefs } from '../../services/storage';
import { Attachment, OfflineAudioMemo, ThinkingDepth } from '../../types';
import { OfflineAudioBufferBar } from '../front/OfflineAudioBufferBar';
import { CompanionDepthDropdown } from './CompanionDepthDropdown';

export interface CompanionComposerProps {
  offlineAudioBufferEnabled: boolean;
  resolvedProjectId: string;
  userApiKey?: string;
  effectiveOfflineMemos: OfflineAudioMemo[];
  onSaveOfflineMemos: (next: OfflineAudioMemo[]) => void;
  transcript: string;
  attachment: Attachment | null;
  hasSpokenText: boolean;
  isListening: boolean;
  isProcessing: boolean;
  organicMotion: boolean;
  thinkingDepth: ThinkingDepth;
  listenLockEnabled: boolean;
  progressPercent: number;
  speechNotice: string;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  onClearAttachment: () => void;
  onSelectThinkingDepth: (depth: ThinkingDepth) => void;
  onToggleListenLock: () => void;
  onTranscriptChange: (value: string) => void;
  onSubmitTranscript: (overrideText?: string, targetProjectId?: string) => boolean;
  onManualMicToggle: () => void;
}

/**
 * Eingabe-Kapsel für Begleiter Stufe 2: vereinheitlicht mit Denktiefe-Dropdown,
 * Schloss-Button für Dauer-Aufnahme und kombiniertem Mikro-/Senden-Button.
 */
export const CompanionComposer: React.FC<CompanionComposerProps> = ({
  offlineAudioBufferEnabled,
  resolvedProjectId,
  userApiKey = '',
  effectiveOfflineMemos,
  onSaveOfflineMemos,
  transcript,
  attachment,
  hasSpokenText,
  isListening,
  isProcessing,
  organicMotion,
  thinkingDepth,
  listenLockEnabled,
  progressPercent,
  speechNotice,
  onFileUpload,
  onClearAttachment,
  onSelectThinkingDepth,
  onToggleListenLock,
  onTranscriptChange,
  onSubmitTranscript,
  onManualMicToggle
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const canSend = hasSpokenText || Boolean(attachment);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(112, Math.max(44, el.scrollHeight))}px`;
    if (isListening || transcript.length > 40) {
      el.scrollTop = el.scrollHeight;
    }
  }, [transcript, isListening]);

  return (
    <div className="shrink-0 space-y-2 pt-1">
      {/* Isolierter Offline-Audio-Puffer fürs Funkloch */}
      <OfflineAudioBufferBar
        enabled={offlineAudioBufferEnabled}
        activeProjectId={resolvedProjectId}
        userApiKey={userApiKey}
        memos={effectiveOfflineMemos}
        onSaveMemos={onSaveOfflineMemos}
        onSubmitTranscript={onSubmitTranscript}
        className="mx-3 mt-1 shrink-0"
      />

      {speechNotice && (
        <div className="text-xs text-[#E5A93C] px-4">{speechNotice}</div>
      )}

      {/* Schiefer-Anthrazit Eingabe-Kapsel mit feiner Rand-Abbau-Linie */}
      <div className="mx-3 mb-3 rounded-2xl bg-[#1C2028] border border-white/[0.08] p-2.5 space-y-2 shadow-lg relative overflow-visible">
        {/* Feine Abbau-Linie am oberen Rand während normaler Sprachaufnahme */}
        <div className="absolute top-0 inset-x-3 h-[2px] rounded-full overflow-hidden bg-white/[0.04] pointer-events-none">
          {isListening && !listenLockEnabled && !isProcessing && (
            <div
              data-testid="companion-stage2-countdown-line"
              className="h-full transition-all duration-150 rounded-full"
              style={{
                width: `${progressPercent}%`,
                backgroundColor: DESIGN_TOKENS.companionHighlight
              }}
            />
          )}
          {isListening && listenLockEnabled && !isProcessing && (
            <div
              className="h-full w-full rounded-full"
              style={{ backgroundColor: DESIGN_TOKENS.companionPetrol }}
            />
          )}
        </div>

        {/* Kompakte Bild-/Datei-Vorschau-Chip (Foto-Vollautomatik ohne Vorwahl) */}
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

        {/* Auto-mitwachsendes & mitscrollendes Textarea */}
        <textarea
          ref={textareaRef}
          rows={1}
          value={transcript}
          onChange={(e) => onTranscriptChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && canSend && !isProcessing) {
              e.preventDefault();
              onSubmitTranscript();
            }
          }}
          placeholder={
            isListening
              ? 'Höre zu – einfach sprechen...'
              : `${getActiveBrandMeta(loadUserPrefs().starterProfile).companionName} fragen, notieren oder Foto anhängen...`
          }
          className="w-full min-w-0 min-h-[44px] max-h-[112px] px-2.5 py-2 bg-transparent text-sm text-[#F1F5F9] placeholder-[#94A3B8] resize-none focus:outline-none leading-snug"
        />

        {/* Einheitliche Werkzeugzeile: [+ Foto] [Denktiefe-Dropdown] [Schloss] | [Kombinierter Mikro/Senden-Button] */}
        <div className="flex items-center justify-between gap-1.5 pt-0.5 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <label
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-[#252A34] border border-white/[0.07] text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer shrink-0 flex items-center justify-center active:scale-95 transition"
              title="Foto oder Datei anhängen (Vollautomatik)"
              aria-label="Foto oder Datei anhängen"
            >
              <Plus className="w-4 h-4" />
              <input
                type="file"
                data-testid="companion-file-input"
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
          </div>

          {/* Kombinierter dynamischer Action-Button: leer -> Mikrofon, mit Text/Anhang -> Senden */}
          <div className="relative shrink-0">
            {!canSend && isListening && organicMotion && (
              <>
                <span className="absolute inset-0 rounded-full bg-[#14B8A6]/30 animate-ping pointer-events-none" />
                <span className="absolute -inset-1 rounded-full bg-[#2DD4BF]/20 pointer-events-none" />
              </>
            )}
            <button
              type="button"
              data-testid="companion-combined-action-btn"
              disabled={isProcessing}
              onClick={() => {
                if (canSend) {
                  onSubmitTranscript();
                } else {
                  onManualMicToggle();
                }
              }}
              className={`relative w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-all duration-200 active:scale-90 cursor-pointer disabled:opacity-60 ${
                canSend
                  ? 'bg-[#14B8A6] hover:bg-[#0D9488] text-[#14171D] shadow-md'
                  : isListening
                    ? 'bg-[#14B8A6] text-[#14171D]'
                    : 'bg-[#252A34] hover:bg-[#2C3340] border border-[#14B8A6]/50 text-[#2DD4BF]'
              }`}
              aria-label={canSend ? 'Senden' : 'Mikrofon umschalten'}
              title={canSend ? 'Nachricht senden' : 'Mikrofon starten/stoppen'}
            >
              {isProcessing ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#E5A93C]" />
              ) : canSend ? (
                <Send className="w-4 h-4 stroke-[2.2]" />
              ) : isListening ? (
                <Mic className="w-5 h-5" />
              ) : (
                <MicOff className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
