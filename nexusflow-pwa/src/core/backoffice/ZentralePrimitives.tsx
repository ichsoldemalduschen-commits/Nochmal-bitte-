import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';

interface ZentraleAccordionProps {
  id: string;
  title: string;
  subtitle?: string;
  statusText?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

/**
 * Einheitliche Akkordeon-Karte für die 5 Bereiche der Einstellungen.
 */
export const ZentraleAccordion: React.FC<ZentraleAccordionProps> = ({
  id,
  title,
  subtitle,
  statusText,
  icon,
  badge,
  isOpen,
  onToggle,
  children
}) => (
  <div
    className="rounded-2xl border overflow-hidden shadow-md transition-colors"
    style={{
      backgroundColor: DESIGN_TOKENS.surface,
      borderColor: isOpen ? DESIGN_TOKENS.neptune.border : DESIGN_TOKENS.borderSubtle
    }}
  >
    <button
      type="button"
      aria-expanded={isOpen}
      data-testid={`settings-${id}`}
      onClick={onToggle}
      className="w-full min-h-[56px] p-4 flex items-center justify-between gap-2 text-left active:bg-white/5 transition cursor-pointer"
      style={isOpen ? { backgroundColor: DESIGN_TOKENS.neptune.surface } : undefined}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {icon && <span className="shrink-0">{icon}</span>}
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold text-[#F1F5F9] flex items-center gap-2 flex-wrap">
            <span className="break-words">
              {title}
            </span>
            {badge}
          </div>
          {subtitle && (
            <div className="text-xs text-[#94A3B8] leading-snug break-words">{subtitle}</div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0 ml-1">
        {statusText && (
          <span className="text-xs tabular-nums text-[#94A3B8]">{statusText}</span>
        )}
        {isOpen ? (
          <ChevronUp className="w-4 h-4 text-[#94A3B8]" />
        ) : (
          <ChevronDown className="w-4 h-4 text-[#94A3B8]" />
        )}
      </div>
    </button>

    {isOpen && (
      <div className="px-4 pb-4 pt-3 border-t border-white/[0.07] space-y-4 bg-[#14171D]/55">
        {children}
      </div>
    )}
  </div>
);

/** Selten gebrauchte Schalter: standardmäßig zugeklappt am Ende eines Bereichs. */
export const ZentraleAdvanced: React.FC<{ id: string; children: React.ReactNode }> = ({
  id,
  children
}) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-white/[0.07] overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        data-testid={`advanced-${id}`}
        onClick={() => setOpen((v) => !v)}
        className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-semibold text-[#94A3B8] active:bg-white/5 transition cursor-pointer"
      >
        <span>Für Fortgeschrittene</span>
        {open ? (
          <ChevronUp className="w-4 h-4 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 shrink-0" />
        )}
      </button>
      {open && <div className="px-3 pb-3 pt-1 space-y-4">{children}</div>}
    </div>
  );
};

interface ZentraleToggleRowProps {
  title: string;
  description?: string;
  checked: boolean;
  onToggle: () => void;
  onLabel?: string;
  offLabel?: string;
  icon?: React.ReactNode;
  ariaLabel?: string;
  testId?: string;
  containerClassName?: string;
}

/**
 * Einheitliche Ein/Aus-Schalter-Zeile mit >= 44 px Touch-Fläche und 390-px-Flex-Wrap-Hygiene.
 */
interface ConfirmReplaceBoxProps {
  text: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  testId: string;
  confirmDisabled?: boolean;
  children?: React.ReactNode;
}

/** Rückfrage, bevor ein Schritt vorhandene Daten ersetzt oder verändert. */
export const ConfirmReplaceBox: React.FC<ConfirmReplaceBoxProps> = ({
  text,
  confirmLabel,
  onConfirm,
  onCancel,
  testId,
  confirmDisabled = false,
  children
}) => (
  <div
    role="alert"
    data-testid={testId}
    className="p-3 rounded-2xl border border-[#E5A93C]/40 bg-[#E5A93C]/10 space-y-2.5 animate-fadeIn"
  >
    <div className="text-xs font-semibold text-[#E5A93C] leading-snug break-words">{text}</div>
    {children}
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        data-testid={`${testId}-cancel`}
        onClick={onCancel}
        className="flex-1 min-w-[110px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold bg-[#14171D] text-[#F1F5F9] border border-white/15 active:scale-95 transition cursor-pointer"
      >
        Abbrechen
      </button>
      <button
        type="button"
        data-testid={`${testId}-confirm`}
        disabled={confirmDisabled}
        onClick={onConfirm}
        className="flex-1 min-w-[130px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold bg-[#E5A93C] text-[#14171D] active:scale-95 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {confirmLabel}
      </button>
    </div>
  </div>
);

export const ZentraleToggleRow: React.FC<ZentraleToggleRowProps> = ({
  title,
  description,
  checked,
  onToggle,
  onLabel = 'An',
  offLabel = 'Aus',
  icon,
  ariaLabel,
  testId,
  containerClassName = 'p-3.5 rounded-2xl bg-[#252A34] border border-white/[0.07]'
}) => {
  const activeBg = DESIGN_TOKENS.toggleSage;
  const activeText = '#FFFFFF';

  return (
    <div className={`${containerClassName} flex items-center justify-between gap-3 flex-wrap`}>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-[#F1F5F9] flex items-center gap-2">
          {icon}
          <span className="break-words">{title}</span>
        </div>
        {description && (
          <div className="text-xs text-[#94A3B8] leading-snug break-words mt-0.5">
            {description}
          </div>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel || title}
        data-testid={testId}
        onClick={onToggle}
        className="min-h-[44px] px-3.5 py-1.5 rounded-xl text-xs font-bold border transition shrink-0 cursor-pointer bandit-pressable"
        style={{
          backgroundColor: checked ? activeBg : DESIGN_TOKENS.toggleOff,
          color: checked ? activeText : '#CBD5E1',
          borderColor: checked
            ? 'rgba(52, 211, 153, 0.55)'
            : 'rgba(255,255,255,0.1)'
        }}
      >
        {checked ? onLabel : offLabel}
      </button>
    </div>
  );
};

/**
 * Immer sichtbare Fußzeile der Zentrale mit Build-Stempel und Reload-Aktion.
 */
export const ZentraleFooter: React.FC = () => {
  const buildTimestamp =
    typeof __BUILD_TIMESTAMP__ !== 'undefined' ? __BUILD_TIMESTAMP__ : 'dev';
  const buildCommit =
    typeof __BUILD_COMMIT__ !== 'undefined' ? __BUILD_COMMIT__ : 'local';

  const handleReload = () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (reg) {
            reg
              .update()
              .then(() => window.location.reload())
              .catch(() => window.location.reload());
          } else {
            window.location.reload();
          }
        })
        .catch(() => window.location.reload());
    } else {
      window.location.reload();
    }
  };

  return (
    <div className="mt-6 px-4 pb-4 flex items-center justify-between gap-3 flex-wrap">
      <span className="text-xs text-[#94A3B8]/70 tabular-nums min-w-0 flex-1 break-all">
        Build {buildTimestamp} · {buildCommit}
      </span>
      <button
        type="button"
        onClick={handleReload}
        className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold text-[#CBD5E1] hover:text-white bg-[#252A34] hover:bg-[#2C3340] border border-white/[0.07] active:scale-95 transition shrink-0 cursor-pointer"
      >
        Neu laden
      </button>
    </div>
  );
};
