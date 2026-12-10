import React, { useEffect, useRef } from 'react';
import {
  Brain,
  Loader2,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  Paperclip,
  Plus,
  Send,
  Unlock,
  X,
  Zap
} from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { Attachment, OfflineAudioMemo, THEME, ThinkingDepth } from '../../types';
import { OfflineAudioBufferBar } from '../front/OfflineAudioBufferBar';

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
  projectColor: string;
  progressPercent: number;
  silenceLineColor: string;
  speechNotice: string;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  onClearAttachment: () => void;
  onCycleThinkingDepth: () => void;
  onToggleListenLock: () => void;
  onTranscriptChange: (value: string) => void;
  onSubmitTranscript: (overrideText?: string) => void;
  onManualMicToggle: () => void;
}

const DEPTH_CONFIG: Record<
  ThinkingDepth,
  { label: string; title: string; className: string }
> = {
  blitz: {
    label: 'Blitz',
    title: 'Aktuell: Blitz (maximales Tempo, kein Thinking) – Tippen für Standard',
    className: 'bg-[#E5A93C]/15 border-[#E5A93C]/50 text-[#E5A93C]'
  },
  standard: {
    label: 'Standard',
    title: 'Aktuell: Standard (ausgewogener Dialog) – Tippen für Tief',
    className: 'bg-[#111317] border-white/10 text-[#F1F5F9]'
  },
  deep: {
    label: 'Tief',
    title: 'Aktuell: Tief (Pro-Analyse & Planung) – Tippen für Blitz',
    className: 'bg-purple-900/35 border-purple-400/70 text-purple-200'
  }
};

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
  projectColor,
  progressPercent,
  silenceLineColor,
  speechNotice,
  onFileUpload,
  onClearAttachment,
  onCycleThinkingDepth,
  onToggleListenLock,
  onTranscriptChange,
  onSubmitTranscript,
  onManualMicToggle
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const canSend = hasSpokenText || Boolean(attachment);
  const depthInfo = DEPTH_CONFIG[thinkingDepth] || DEPTH_CONFIG.standard;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(112, Math.max(44, el.scrollHeight))}px`;
  }, [transcript]);

  return (
    <div className="shrink-0 space-y-2 pt-1">
      {/* Isolierter Offline-Audio-Puffer fürs Funkloch (über der Eingabe-Kapsel) */}
      <OfflineAudioBufferBar
        enabled={offlineAudioBufferEnabled}
        activeProjectId={resolvedProjectId}
        userApiKey={userApiKey}
        memos={effectiveOfflineMemos}
        onSaveMemos={onSaveOfflineMemos}
        onSubmitTranscript={(text) => onSubmitTranscript(text)}
        className="mx-3 mt-1 shrink-0"
      />

      {isListening && (hasSpokenText || listenLockEnabled) && !isProcessing && (
        <div className="px-4 space-y-1">
          <div className="flex justify-between text-xs text-[#94A3B8]">
            <span style={listenLockEnabled ? { color: DESIGN_TOKENS.accentHoney } : undefined}>
              {listenLockEnabled
                ? 'Dauer-Ohr aktiv – Pause pausiert Auto-Versand'
                : 'Automatischer Versand nach Denkpause'}
            </span>
          </div>
          <div className="w-full h-[2px] bg-white/10 rounded-full overflow-hidden">
            <div
              className="h-full transition-all duration-150 rounded-full"
              style={{
                width: listenLockEnabled ? '100%' : `${progressPercent}%`,
                backgroundColor: listenLockEnabled
                  ? DESIGN_TOKENS.accentHoney
                  : silenceLineColor
              }}
            />
          </div>
        </div>
      )}

      {speechNotice && (
        <div className="text-xs text-[#E5A93C] px-4">{speechNotice}</div>
      )}

      {/* Gemini-Eingabe-Kapsel */}
      <div className="mx-3 mb-3 rounded-[24px] bg-[#191C22] border border-white/10 p-2.5 space-y-2 shadow-lg">
        {/* Kompakte Bild-/Datei-Vorschau-Chip */}
        {attachment && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-2xl bg-[#111317] border border-white/10 min-w-0">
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

        {/* Obere Zeile: Auto-mitwachsendes Textarea (max. 4 Zeilen) */}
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
              : 'Gisela fragen, notieren oder diktieren...'
          }
          className="w-full min-w-0 min-h-[44px] max-h-[112px] px-2.5 py-2.5 bg-transparent text-sm text-[#F1F5F9] placeholder-[#94A3B8] resize-none focus:outline-none leading-snug"
        />

        {/* Untere Werkzeugzeile */}
        <div className="flex items-center justify-between gap-1.5 flex-wrap pt-0.5">
          {/* Links: + Foto-Button, 3-Stufen-Denktiefe-Pill & Zuhör-Lock */}
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <label
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[#111317] border border-white/10 text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer shrink-0 flex items-center justify-center active:scale-95 transition"
              title="Foto oder Datei anhängen"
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

            <button
              type="button"
              data-testid="depth-toggle-btn"
              onClick={onCycleThinkingDepth}
              className={`min-h-[44px] px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 active:scale-95 transition cursor-pointer shrink-0 ${depthInfo.className}`}
              title={depthInfo.title}
              aria-label="KI-Modus umschalten"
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
                  ? 'Dauer-Ohr aktiv – Tippen zum Beenden'
                  : 'Dauer-Ohr aktivieren (Pause ohne Auto-Send)'
              }
              className={`min-h-[44px] px-2.5 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 active:scale-95 transition cursor-pointer shrink-0 ${
                listenLockEnabled
                  ? 'bg-[#E5A93C]/20 border-[#E5A93C] text-[#E5A93C]'
                  : 'bg-[#111317] border-white/10 text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              {listenLockEnabled ? (
                <Lock className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Unlock className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>Dauer-Ohr</span>
            </button>
          </div>

          {/* Rechts: Mikrofon-Button & Senden-Button */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative shrink-0">
              {isListening && organicMotion && (
                <>
                  <span className="absolute inset-0 rounded-full bg-[#14B8A6]/30 animate-ping pointer-events-none" />
                  <span className="absolute -inset-1 rounded-full bg-[#0A9396]/20 animate-pulse pointer-events-none" />
                </>
              )}
              <button
                type="button"
                disabled={isProcessing}
                onClick={onManualMicToggle}
                className="relative w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-white transition-transform duration-300 active:scale-90 cursor-pointer"
                style={{
                  backgroundColor: isProcessing
                    ? '#2F363D'
                    : isListening
                      ? THEME.aiGold
                      : projectColor
                }}
                aria-label="Mikrofon umschalten"
              >
                {isProcessing ? (
                  <Loader2 className="w-5 h-5 animate-spin text-[#E5A93C]" />
                ) : isListening ? (
                  <Mic className="w-5 h-5 animate-pulse" />
                ) : (
                  <MicOff className="w-5 h-5" />
                )}
              </button>
            </div>

            <button
              type="button"
              disabled={!canSend || isProcessing}
              onClick={() => onSubmitTranscript()}
              className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-full shrink-0 flex items-center justify-center active:scale-95 transition cursor-pointer ${
                canSend && !isProcessing
                  ? 'text-white shadow-md'
                  : 'bg-[#111317] text-[#94A3B8]/50 border border-white/5 disabled:opacity-50'
              }`}
              style={canSend && !isProcessing ? { backgroundColor: projectColor } : undefined}
              aria-label="Senden"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
