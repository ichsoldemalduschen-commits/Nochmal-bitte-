import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookmarkPlus,
  Check,
  CheckSquare,
  Copy,
  MoreVertical,
  Pencil,
  Receipt,
  RotateCw,
  Search,
  ShoppingCart,
  Undo2,
  Volume2
} from 'lucide-react';
import { AiExecutedAction, Project } from '../../types';
import { getActiveBrandMeta } from '../../config/brandConfig';
import { loadUserPrefs } from '../../services/storage';
import { getActionPlaceLabel } from './companionActionLabels';
import { copyTextToClipboard } from './companionExport';
import { CalendarLinkButtons } from './CalendarLinkButtons';
import { ConversationMessage } from './useVoiceSession';

export interface CompanionMessageItemProps {
  message: ConversationMessage;
  associatedPrompt?: string;
  activeProjects: Project[];
  projectColor: string;
  isProcessing: boolean;
  messageToolsEnabled: boolean;
  onJumpToAction?: (act: AiExecutedAction) => void;
  onCloseAfterJump: () => void;
  onMoveAiAction?: (logId: string, actionId: string, newProjectId: string) => void;
  onUndoAction: (messageId: string, logId: string, actionId: string) => void;
  onConfirmAction?: (messageId: string, logId: string, actionId: string) => void;
  hasUndoHandler: boolean;
  onRetryMessage: (msg: ConversationMessage) => void;
  onCalendarLinkOpened: (msg: ConversationMessage) => void;
  /** Der Gedanke zu dieser Antwort liegt noch im Eingang */
  thoughtOpen: boolean;
  onOpenInbox?: () => void;
  onSaveAsInfo: (msg: ConversationMessage) => void;
  onSaveVisionReceipt?: (msg: ConversationMessage) => void;
  onSaveVisionTask?: (msg: ConversationMessage) => void;
  onSaveVisionCart?: (msg: ConversationMessage) => void;
  onSaveVisionKnowledge?: (msg: ConversationMessage) => void;
  onSpeakMessage: (text: string) => void;
  onEditPrompt: (text: string) => void;
  onReprocessPrompt: (promptText: string, mode?: 'flash' | 'research') => void;
}

export const CompanionMessageItem: React.FC<CompanionMessageItemProps> = ({
  message: msg,
  associatedPrompt,
  activeProjects,
  projectColor,
  isProcessing,
  messageToolsEnabled,
  onJumpToAction,
  onCloseAfterJump,
  onMoveAiAction,
  onUndoAction,
  onConfirmAction,
  hasUndoHandler,
  onRetryMessage,
  onCalendarLinkOpened,
  thoughtOpen,
  onOpenInbox,
  onSaveAsInfo,
  onSaveVisionReceipt,
  onSaveVisionTask,
  onSaveVisionCart,
  onSaveVisionKnowledge,
  onSpeakMessage,
  onEditPrompt,
  onReprocessPrompt
}) => {
  const [copied, setCopied] = useState(false);
  const [savedAsKnowledge, setSavedAsKnowledge] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    await copyTextToClipboard(msg.text);
    setCopied(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveKnowledge = () => {
    onSaveAsInfo(msg);
    setSavedAsKnowledge(true);
    if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => setSavedAsKnowledge(false), 2500);
  };

  // ── NUTZER-NACHRICHT (rechtsbündige, ruhige Kapsel) ──────────────────────
  if (msg.role === 'user') {
    return (
      <div className="flex flex-col items-end space-y-1 min-w-0">
        <div className="max-w-[88%] rounded-2xl rounded-br-md bg-[#252A34] px-3.5 py-2.5 text-sm text-[#F1F5F9] leading-relaxed break-words">
          {msg.attachmentPreviewUrl && (
            <img
              src={msg.attachmentPreviewUrl}
              alt={msg.attachmentName || 'Foto-Anhang'}
              className="w-32 max-h-32 object-cover rounded-xl mb-2 border border-white/10"
            />
          )}
          {msg.attachmentName && (
            <div className="text-xs text-[#94A3B8] mb-1 break-all">
              Anhang: {msg.attachmentName}
            </div>
          )}
          <p className="whitespace-pre-wrap break-words">{msg.text}</p>
          <div className="mt-1 text-right text-xs tabular-nums text-[#94A3B8]/80">
            {msg.timestamp}
          </div>
        </div>

        {messageToolsEnabled && (
          <div className="flex flex-wrap items-center justify-end gap-1.5 max-w-full">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-white/5 flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#14B8A6]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Kopiert ✓' : 'Kopieren'}</span>
            </button>

            <button
              type="button"
              onClick={() => onEditPrompt(msg.text)}
              className="min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-white/5 flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Bearbeiten</span>
            </button>

            <button
              type="button"
              disabled={isProcessing}
              onClick={() => onReprocessPrompt(msg.text)}
              className="min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-white/5 disabled:opacity-40 flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Nochmal senden</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // ── KI-ANTWORT (ruhig und flächig links auf Canvas/Surface) ────────────────
  return (
    <div className="flex flex-col items-start space-y-2 min-w-0">
      <div
        className={`w-full min-w-0 ${
          msg.isErrorFallback
            ? 'bg-[#1C2028] rounded-2xl p-3.5 border border-white/[0.04] border-l-[3px] border-l-[#E5A93C]'
            : 'px-1 py-0.5'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-1 text-xs text-[#94A3B8]">
          <span className={msg.isErrorFallback ? 'text-[#E5A93C] font-semibold' : 'font-medium'}>
            {msg.engine || getActiveBrandMeta(loadUserPrefs().starterProfile).companionName}
          </span>
          <span className="tabular-nums shrink-0">{msg.timestamp}</span>
        </div>

        <p className="text-sm text-[#F1F5F9] leading-relaxed whitespace-pre-wrap break-words">
          {msg.text}
        </p>

        {/* Schmale, gestapelte 1-Zeilen-Quittungskarten für ausgeführte Aktionen */}
        {msg.actions && msg.actions.length > 0 && (
          <div className="mt-2.5 space-y-1.5">
            {msg.actions.map((act) => (
              <div
                key={act.actionId}
                className={`p-2.5 rounded-2xl bg-[#1C2028] border border-white/[0.04] space-y-1.5 ${
                  act.undone ? 'opacity-45' : ''
                }`}
                style={{
                  borderLeftWidth: '3px',
                  borderLeftColor: projectColor
                }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (onJumpToAction) {
                        onJumpToAction(act);
                        onCloseAfterJump();
                      }
                    }}
                    className="min-h-[44px] text-xs font-semibold text-[#14B8A6] hover:underline text-left flex items-center gap-1 min-w-0 flex-1 cursor-pointer"
                  >
                    <span className="break-words">{act.shortCheckableTitle}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                  <span className="text-xs px-2 py-0.5 rounded bg-white/5 text-[#94A3B8] min-w-0 break-words">
                    {getActionPlaceLabel(act)}
                  </span>
                </div>

                {!act.undone && msg.logId && (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/5 flex-wrap min-w-0">
                    {onMoveAiAction &&
                      activeProjects.length > 0 &&
                      act.targetSubTab !== 'feedback' &&
                      act.targetSubTab !== 'companion' &&
                      act.targetSubTab !== 'inventory' &&
                      act.targetSubTab !== 'weekly-plan' &&
                      !act.confirmationPending &&
                      act.actionType !== 'DELETE_CART_ITEM' &&
                      act.actionType !== 'DELETE_TASK' &&
                      act.actionType !== 'CLEAR_BOUGHT_CART_ITEMS' &&
                      act.actionType !== 'DELETE_INVENTORY_ITEM' &&
                      act.actionType !== 'UPSERT_WEEKLY_BLOCK' &&
                      act.actionType !== 'DELETE_WEEKLY_BLOCK' &&
                      act.actionType !== 'CREATE_GOOGLE_CALENDAR_EVENT' &&
                      act.actionType !== 'SET_COMPANION_MODE' &&
                      act.actionType !== 'SAVE_COMPANION_RULE' &&
                      act.actionType !== 'DELETE_COMPANION_RULE' && (
                      <select
                        value={act.targetProjectId}
                        onChange={(e) =>
                          onMoveAiAction(msg.logId!, act.actionId, e.target.value)
                        }
                        className="min-h-[44px] min-w-0 px-2.5 py-1.5 rounded-xl text-xs bg-[#14171D] text-[#F1F5F9] border border-white/10 flex-1"
                      >
                        {activeProjects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {act.confirmationPending && onConfirmAction && (
                      <button
                        type="button"
                        data-testid={`btn-confirm-ai-action-${act.actionId}`}
                        onClick={() => onConfirmAction(msg.id, msg.logId!, act.actionId)}
                        className="min-h-[44px] px-3.5 py-1.5 rounded-xl text-xs font-bold bg-[#E5A93C] text-[#14171D] flex items-center gap-1.5 active:scale-95 transition cursor-pointer shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {act.pendingConfirmCount
                            ? `Jetzt leeren (${act.pendingConfirmCount})`
                            : 'Bestätigen'}
                        </span>
                      </button>
                    )}
                    {hasUndoHandler && !act.confirmationPending && (
                      <button
                        type="button"
                        onClick={() => onUndoAction(msg.id, msg.logId!, act.actionId)}
                        className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#E5A93C]/12 text-[#E5A93C] border border-[#E5A93C]/30 flex items-center gap-1.5 active:scale-95 transition cursor-pointer shrink-0"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        <span>Rückgängig</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Strukturierte Auto-Vision-Erkennung + DATEV-sichere 1-Tipp-Buttons */}
        {msg.visionAnalysis && (
          <div
            data-testid="chat-vision-card"
            className="mt-3 pt-2.5 border-t border-white/10 space-y-2.5"
          >
            <div className="flex items-start gap-2.5">
              {msg.visionAnalysis.thumbnailDataUrl && (
                <img
                  src={msg.visionAnalysis.thumbnailDataUrl}
                  alt={msg.visionAnalysis.title}
                  className="w-12 h-12 rounded-xl object-cover border border-white/10 shrink-0"
                />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    data-testid={`chat-vision-category-${msg.visionAnalysis.category}`}
                    className="text-xs font-bold px-2 py-0.5 rounded-md bg-[#E5A93C]/15 text-[#E5A93C] border border-[#E5A93C]/30"
                  >
                    {msg.visionAnalysis.categoryLabel}
                  </span>
                  <span className="text-xs font-semibold text-[#F1F5F9] break-words">
                    {msg.visionAnalysis.title}
                  </span>
                </div>
                {msg.visionAnalysis.extractedSpecs.length > 0 && (
                  <ul className="text-xs text-[#94A3B8] space-y-0.5 pl-3 list-disc">
                    {msg.visionAnalysis.extractedSpecs.slice(0, 5).map((spec, sIdx) => (
                      <li key={sIdx} className="break-words">
                        {spec}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {msg.visionAnalysis.category === 'receipt' && msg.visionAnalysis.receiptDraft && (
              <div className="p-2.5 rounded-2xl bg-[#14171D] border border-[#E5A93C]/30 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#F1F5F9] truncate">
                  {msg.visionAnalysis.receiptDraft.storeName} ·{' '}
                  {msg.visionAnalysis.receiptDraft.purchaseDate}
                </span>
                <span className="tabular-nums font-bold text-[#14B8A6] shrink-0">
                  {msg.visionAnalysis.receiptDraft.totalAmount} €
                </span>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {msg.visionAnalysis.category === 'receipt' && onSaveVisionReceipt && (
                <button
                  type="button"
                  data-testid="btn-save-chat-vision-receipt"
                  disabled={Boolean(msg.visionAnalysis.savedReceiptId)}
                  onClick={() => onSaveVisionReceipt(msg)}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 active:scale-95 transition cursor-pointer disabled:opacity-70"
                  style={{
                    backgroundColor: msg.visionAnalysis.savedReceiptId ? '#14B8A622' : '#E5A93C',
                    color: msg.visionAnalysis.savedReceiptId ? '#14B8A6' : '#14171D'
                  }}
                >
                  <Receipt className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {msg.visionAnalysis.savedReceiptId
                      ? 'Im Belegscanner gespeichert ✓'
                      : 'Als Beleg in Belegscanner speichern'}
                  </span>
                </button>
              )}

              {(msg.visionAnalysis.suggestedTaskTitle || msg.visionAnalysis.category !== 'receipt') &&
                onSaveVisionTask && (
                  <button
                    type="button"
                    data-testid="btn-save-chat-vision-task"
                    disabled={Boolean(msg.visionAnalysis.savedTask)}
                    onClick={() => onSaveVisionTask(msg)}
                    className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#14171D] text-[#F1F5F9] hover:text-[#14B8A6] border border-white/10 flex items-center gap-1.5 active:scale-95 transition cursor-pointer disabled:opacity-60"
                  >
                    <CheckSquare className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
                    <span>
                      {msg.visionAnalysis.savedTask
                        ? 'Aufgabe angelegt ✓'
                        : msg.visionAnalysis.suggestedTaskTitle
                          ? `Aufgabe: ${msg.visionAnalysis.suggestedTaskTitle}`
                          : 'Als Aufgabe anlegen'}
                    </span>
                  </button>
                )}

              {msg.visionAnalysis.suggestedCartItems &&
                msg.visionAnalysis.suggestedCartItems.length > 0 &&
                onSaveVisionCart && (
                  <button
                    type="button"
                    data-testid="btn-save-chat-vision-cart"
                    disabled={Boolean(msg.visionAnalysis.savedCart)}
                    onClick={() => onSaveVisionCart(msg)}
                    className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#14171D] text-[#F1F5F9] hover:text-[#14B8A6] border border-white/10 flex items-center gap-1.5 active:scale-95 transition cursor-pointer disabled:opacity-60"
                  >
                    <ShoppingCart className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
                    <span>
                      {msg.visionAnalysis.savedCart
                        ? 'Auf Einkaufsliste ✓'
                        : `Auf Einkauf (${msg.visionAnalysis.suggestedCartItems.length})`}
                    </span>
                  </button>
                )}

              {onSaveVisionKnowledge && (
                <button
                  type="button"
                  data-testid="btn-save-chat-vision-knowledge"
                  disabled={Boolean(msg.visionAnalysis.savedKnowledge)}
                  onClick={() => onSaveVisionKnowledge(msg)}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#14171D] text-[#F1F5F9] hover:text-[#14B8A6] border border-white/10 flex items-center gap-1.5 active:scale-95 transition cursor-pointer disabled:opacity-60"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
                  <span>
                    {msg.visionAnalysis.savedKnowledge
                      ? 'Als Wissen gesichert ✓'
                      : 'Als Projekt-Wissen'}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        <CalendarLinkButtons links={msg.calendarLinks} onOpened={() => onCalendarLinkOpened(msg)} />

        {/* Noch nicht einsortiert: nochmal versuchen oder im Eingang selbst entscheiden */}
        {msg.thoughtId && (msg.isErrorFallback || thoughtOpen) && (
          <div className="mt-3 pt-2.5 border-t border-[#E5A93C]/20 flex flex-wrap items-center gap-2">
            {!thoughtOpen && (
              <span className="text-xs text-[#94A3B8]">Inzwischen aus dem Eingang erledigt ✓</span>
            )}
            {thoughtOpen && msg.isErrorFallback && msg.retryText && (
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => onRetryMessage(msg)}
                data-testid="btn-retry-voice-message"
                className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold bg-[#E5A93C] text-[#14171D] disabled:opacity-40 active:scale-95 transition cursor-pointer"
              >
                Nochmal versuchen
              </button>
            )}
            {thoughtOpen && onOpenInbox && (
              <button
                type="button"
                onClick={onOpenInbox}
                data-testid="btn-message-open-inbox"
                className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#14171D] text-[#E5A93C] border border-[#E5A93C]/40 active:scale-95 transition cursor-pointer"
              >
                Eingang ansehen
              </button>
            )}
          </div>
        )}
      </div>

      {/* Schlanke Gemini-Aktionszeile direkt unter jeder KI-Antwort */}
      <div className="flex flex-wrap items-center gap-1.5 max-w-full">
        <button
          type="button"
          onClick={() => onSpeakMessage(msg.text)}
          className="min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-white/5 flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
        >
          <Volume2 className="w-3.5 h-3.5" />
          <span>Vorlesen</span>
        </button>

        {messageToolsEnabled && !msg.isErrorFallback && (
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-white/5 flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#14B8A6]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Kopiert ✓' : 'Kopieren'}</span>
          </button>
        )}

        {/* Seltenes steckt hinter den drei Punkten */}
        {!msg.isErrorFallback && (associatedPrompt || messageToolsEnabled) && (
          <button
            type="button"
            data-testid="msg-more-btn"
            aria-label="Mehr zu dieser Antwort"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((v) => !v)}
            className="w-11 h-11 rounded-xl text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-white/5 flex items-center justify-center transition active:scale-95 cursor-pointer"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
        )}
      </div>

      {moreOpen && (
        <div
          data-testid="msg-more-menu"
          className="w-full max-w-[280px] p-1 rounded-2xl bg-[#252A34] border border-white/[0.07] animate-fadeIn"
        >
          {associatedPrompt && (
            <button
              type="button"
              data-testid="msg-research-btn"
              disabled={isProcessing}
              onClick={() => {
                setMoreOpen(false);
                onReprocessPrompt(associatedPrompt, 'research');
              }}
              className="w-full min-h-[44px] px-3 rounded-xl text-sm text-[#F1F5F9] hover:bg-white/5 disabled:opacity-40 flex items-center gap-2.5 text-left cursor-pointer"
            >
              <Search className="w-4 h-4 text-[#94A3B8] shrink-0" />
              <span>Genauer nachforschen</span>
            </button>
          )}
          {messageToolsEnabled && associatedPrompt && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => {
                setMoreOpen(false);
                onReprocessPrompt(associatedPrompt);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl text-sm text-[#F1F5F9] hover:bg-white/5 disabled:opacity-40 flex items-center gap-2.5 text-left cursor-pointer"
            >
              <RotateCw className="w-4 h-4 text-[#94A3B8] shrink-0" />
              <span>Neu verarbeiten</span>
            </button>
          )}
          {messageToolsEnabled && (
            <button
              type="button"
              onClick={handleSaveKnowledge}
              className="w-full min-h-[44px] px-3 rounded-xl text-sm text-[#F1F5F9] hover:bg-white/5 disabled:opacity-40 flex items-center gap-2.5 text-left cursor-pointer"
            >
              {savedAsKnowledge ? (
                <Check className="w-4 h-4 text-[#14B8A6] shrink-0" />
              ) : (
                <BookmarkPlus className="w-4 h-4 text-[#94A3B8] shrink-0" />
              )}
              <span>{savedAsKnowledge ? 'Gesichert ✓' : 'Als Wissen'}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
