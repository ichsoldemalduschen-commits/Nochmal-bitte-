import React from 'react';
import { BellRing } from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';
import type { Nudge } from '../../services/weekSchedule';

interface NudgeBannerProps {
  nudge: Nudge;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
}

/** Ein Anstupser: ein Satz, höchstens zwei Knöpfe. */
export const NudgeBanner: React.FC<NudgeBannerProps> = ({ nudge, actionLabel, onAction, onDismiss }) => (
  <div
    role="alertdialog"
    aria-label={nudge.title}
    data-testid="nudge-banner"
    className="reminder-banner fixed left-1/2 -translate-x-1/2 z-[48] w-[calc(100%-48px)] max-w-[360px] rounded-[20px] border p-3.5 space-y-3 animate-fadeIn"
    style={{
      backgroundColor: DESIGN_TOKENS.notice.background,
      borderColor: `${DESIGN_TOKENS.accentHoney}66`,
      boxShadow: DESIGN_TOKENS.notice.shadow
    }}
  >
    <div className="flex items-start gap-3 min-w-0">
      <BellRing className="w-5 h-5 mt-0.5 shrink-0 text-[#E5A93C]" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold text-[#F1F5F9] leading-snug break-words">{nudge.title}</p>
        <p className="text-sm text-[#C5E4EA] leading-snug break-words mt-0.5">{nudge.text}</p>
      </div>
    </div>
    <div className="flex gap-2">
      {actionLabel && onAction && (
        <button
          type="button"
          data-testid="nudge-action"
          onClick={onAction}
          className="flex-1 min-h-[44px] px-3 rounded-xl text-sm font-bold text-[#14171D] active:scale-95 transition cursor-pointer"
          style={{ backgroundColor: DESIGN_TOKENS.accentHoney }}
        >
          {actionLabel}
        </button>
      )}
      <button
        type="button"
        data-testid="nudge-dismiss"
        onClick={onDismiss}
        className="flex-1 min-h-[44px] px-3 rounded-xl text-sm font-semibold bg-[#013C4A] text-[#F1F5F9] border border-white/20 active:scale-95 transition cursor-pointer"
      >
        OK
      </button>
    </div>
  </div>
);
