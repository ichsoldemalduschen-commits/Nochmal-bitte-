import React from 'react';
import { Check } from 'lucide-react';
import { resolveProjectThemeColors } from '../../../config/brandConfig';
import { DESIGN_TOKENS } from '../../../config/designTokens';
import type { TodayTask } from '../../../services/weekSchedule';

export const roundPrimaryClass =
  'w-full min-h-[52px] px-4 rounded-2xl text-[15px] font-bold text-white border border-[#3B8B9E]/40 active:scale-[0.98] transition cursor-pointer';
export const roundQuietClass =
  'min-h-[44px] px-3 rounded-xl text-sm font-semibold text-[#CBD5E1] active:scale-95 transition cursor-pointer';

export const RoundCard: React.FC<{ title?: string; hint?: string; testId?: string; children: React.ReactNode }> = ({
  title,
  hint,
  testId,
  children
}) => (
  <section
    data-testid={testId}
    className="p-4 rounded-2xl border space-y-2"
    style={{ backgroundColor: DESIGN_TOKENS.surface, borderColor: DESIGN_TOKENS.borderSubtle }}
  >
    {title && (
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="min-w-0 text-[15px] font-semibold text-[#F1F5F9] break-words">{title}</h3>
        {hint && <span className="text-sm text-[#94A3B8] shrink-0">{hint}</span>}
      </div>
    )}
    {children}
  </section>
);

/** Eine Aufgabe zum Antippen. Ausgesucht heißt: Haken in der Projektfarbe. */
export const PickRow: React.FC<{
  item: TodayTask;
  picked: boolean;
  onToggle: () => void;
  testId: string;
  detail?: string;
  /** Erledigtes wird blass, aber nie durchgestrichen */
  faded?: boolean;
}> = ({ item, picked, onToggle, testId, detail, faded }) => {
  const color = resolveProjectThemeColors(item.project, item.project.domain).primary;
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={picked}
      onClick={onToggle}
      className="w-full min-h-[48px] py-1.5 flex items-center gap-3 text-left cursor-pointer"
    >
      <span
        className="w-6 h-6 shrink-0 rounded-lg border flex items-center justify-center transition"
        style={{ borderColor: color, backgroundColor: picked ? color : 'transparent' }}
      >
        {picked && <Check className="w-4 h-4 text-white stroke-[3]" />}
      </span>
      <span className={`min-w-0 flex-1 ${faded ? 'opacity-60' : ''}`}>
        <span className="block text-[16px] font-medium text-[#F1F5F9] leading-snug break-words">
          {item.task.title}
        </span>
        {detail && <span className="block text-sm text-[#94A3B8] break-words">{detail}</span>}
      </span>
    </button>
  );
};
