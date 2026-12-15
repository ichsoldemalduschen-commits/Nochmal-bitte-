import React, { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { COMPANION_TILE_MS } from '../../config/runtimeConfig';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { AiExecutedAction } from '../../types';
import {
  getActionDetailText,
  getActionDoneLabel,
  getActionPlaceLabel,
  getActionQuantityLabel
} from './companionActionLabels';

export interface CompanionActionTileProps {
  actions: AiExecutedAction[];
  canUndo: boolean;
  onUndo: () => void;
  onOpen?: () => void;
  onConfirm?: () => void;
  onDismiss: () => void;
}

/**
 * Bestätigungskachel für Stufe 1: fährt von oben ein, zeigt ungekürzt, was gemacht wurde,
 * und verschwindet von selbst. Eine offene Rückfrage bleibt stehen, bis sie beantwortet ist.
 */
export const CompanionActionTile: React.FC<CompanionActionTileProps> = ({
  actions,
  canUndo,
  onUndo,
  onOpen,
  onConfirm,
  onDismiss
}) => {
  const needsAnswer = Boolean(onConfirm) && actions.some((a) => a.confirmationPending);
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  const timerRef = useRef<number | null>(null);

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const restartTimer = () => {
    stopTimer();
    if (needsAnswer) return;
    timerRef.current = window.setTimeout(() => dismissRef.current(), COMPANION_TILE_MS);
  };

  useEffect(() => {
    restartTimer();
    return stopTimer;
  }, [needsAnswer]);

  const tapTarget =
    'min-h-[44px] min-w-[44px] px-1 flex items-center justify-center active:scale-95 transition cursor-pointer';
  const pill = 'px-3 py-1.5 rounded-lg text-xs font-semibold border';

  return (
    <div className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+6.75rem)] z-[48] px-3 pointer-events-none">
      <div
        role="status"
        data-testid="companion-action-tile"
        // Wer die Liste berührt oder schiebt, liest noch: Zeit beginnt von vorn
        onPointerDown={restartTimer}
        className="companion-tile-drop pointer-events-auto max-w-[360px] mx-auto rounded-[20px] border px-3.5 pt-3 pb-1"
        style={{
          backgroundColor: DESIGN_TOKENS.notice.background,
          borderColor: DESIGN_TOKENS.notice.border,
          boxShadow: DESIGN_TOKENS.notice.shadow
        }}
      >
        <ul className="max-h-[38vh] overflow-y-auto space-y-2.5">
          {actions.map((act) => {
            const quantity = getActionQuantityLabel(act);
            const detail = getActionDetailText(act);
            return (
              <li key={act.actionId} className="flex items-start gap-2.5">
                <Check
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    act.confirmationPending ? 'text-[#E5A93C]' : 'text-[#7EE7D6]'
                  }`}
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-xs text-[#C5E4EA]">{getActionDoneLabel(act)}</div>
                  <div className="text-sm font-semibold text-[#F1F5F9] leading-snug break-words">
                    {act.shortCheckableTitle}
                  </div>
                  <div className="text-xs text-[#C5E4EA] leading-snug break-words">
                    {[quantity, getActionPlaceLabel(act)].filter(Boolean).join(' · ')}
                  </div>
                  {detail && (
                    <p className="text-xs text-[#C5E4EA] leading-snug whitespace-pre-wrap break-words">
                      {detail}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center justify-end gap-0.5 -mr-1">
          {needsAnswer ? (
            <>
              <button
                type="button"
                data-testid="companion-tile-dismiss-btn"
                onClick={onDismiss}
                className={tapTarget}
              >
                <span className={`${pill} bg-[#252A34] text-[#F1F5F9] border-white/10`}>
                  Nein, behalten
                </span>
              </button>
              <button
                type="button"
                data-testid="companion-tile-confirm-btn"
                onClick={onConfirm}
                className={tapTarget}
              >
                <span className={`${pill} bg-[#E5A93C] text-[#14171D] border-[#E5A93C]`}>
                  Jetzt leeren
                </span>
              </button>
            </>
          ) : (
            <>
              {canUndo && (
                <button
                  type="button"
                  data-testid="companion-tile-undo-btn"
                  onClick={onUndo}
                  className={tapTarget}
                >
                  <span
                    className={`${pill} bg-[#E5A93C]/15 text-[#E5A93C] border-[#E5A93C]/30`}
                  >
                    {actions.length > 1 ? 'Alles rückgängig' : 'Rückgängig'}
                  </span>
                </button>
              )}
              {onOpen && (
                <button
                  type="button"
                  data-testid="companion-receipt-open-btn"
                  onClick={onOpen}
                  className={tapTarget}
                >
                  <span className={`${pill} bg-[#013C4A] text-[#F1F5F9] border-white/25`}>
                    Öffnen
                  </span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
