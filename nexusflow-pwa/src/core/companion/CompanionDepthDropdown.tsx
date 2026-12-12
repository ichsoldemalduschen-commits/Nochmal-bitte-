import React, { useEffect, useRef, useState } from 'react';
import { Brain, Check, ChevronDown, MessageSquare, Zap } from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { ThinkingDepth } from '../../types';

export interface CompanionDepthDropdownProps {
  thinkingDepth: ThinkingDepth;
  onSelectDepth: (depth: ThinkingDepth) => void;
  disabled?: boolean;
  roundedClass?: string;
}

const DEPTH_OPTIONS: Array<{
  id: ThinkingDepth;
  label: string;
  hint: string;
  badgeClass: string;
  iconColor: string;
}> = [
  {
    id: 'blitz',
    label: 'Blitz',
    hint: 'Sofort-Antwort, schlanker Kontext',
    badgeClass: 'bg-[#E5A93C]/15 border-[#E5A93C]/45 text-[#E5A93C]',
    iconColor: '#E5A93C'
  },
  {
    id: 'standard',
    label: 'Standard',
    hint: 'Ausgewogen – kurze Befehle laufen blitzschnell',
    badgeClass: 'bg-[#1C2028] border-[#3B8B9E]/45 text-[#F1F5F9]',
    iconColor: DESIGN_TOKENS.companionPetrol
  },
  {
    id: 'deep',
    label: 'Nachdenken',
    hint: 'Tiefere Analyse & Zusammenhänge',
    badgeClass: 'bg-[#163A44] border-[#3B8B9E]/65 text-[#F1F5F9]',
    iconColor: DESIGN_TOKENS.neptune.highlight
  }
];

function DepthIcon({ depth, className = 'w-4 h-4 shrink-0' }: { depth: ThinkingDepth; className?: string }) {
  if (depth === 'blitz') return <Zap className={className} style={{ color: '#E5A93C' }} />;
  if (depth === 'deep') {
    return <Brain className={className} style={{ color: DESIGN_TOKENS.neptune.highlight }} />;
  }
  return <MessageSquare className={className} style={{ color: DESIGN_TOKENS.companionPetrol }} />;
}

/**
 * Einheitliches, kompaktes Dropdown-Menü für die 3 Denktiefen (Blitz / Standard / Nachdenken)
 * in Begleiter Stufe 1 und Stufe 2.
 */
export const CompanionDepthDropdown: React.FC<CompanionDepthDropdownProps> = ({
  thinkingDepth,
  onSelectDepth,
  disabled = false,
  roundedClass = 'rounded-xl'
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (ev: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const activeOpt = DEPTH_OPTIONS.find((o) => o.id === thinkingDepth) || DEPTH_OPTIONS[1];

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        data-testid="depth-toggle-btn"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="KI-Modus umschalten"
        title={`Denktiefe: ${activeOpt.label} (${activeOpt.hint})`}
        onClick={() => setOpen((prev) => !prev)}
        className={`min-h-[44px] px-2.5 py-1.5 ${roundedClass} text-xs font-semibold border flex items-center gap-1.5 active:scale-95 transition cursor-pointer shrink-0 disabled:opacity-50 ${activeOpt.badgeClass}`}
      >
        <DepthIcon depth={activeOpt.id} className="w-4 h-4 shrink-0" />
        <span>{activeOpt.label}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-[#94A3B8] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          data-testid="thinking-depth-dropdown"
          aria-label="Denktiefe wählen"
          className="absolute left-0 bottom-full mb-1.5 z-50 w-[min(256px,calc(100vw-32px))] rounded-2xl bg-[#1C2028] border border-white/[0.08] shadow-2xl p-1.5 space-y-1 animate-fadeIn"
        >
          {DEPTH_OPTIONS.map((opt) => {
            const isSelected = opt.id === thinkingDepth;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={isSelected}
                data-testid={`thinking-depth-option-${opt.id}`}
                onClick={() => {
                  onSelectDepth(opt.id);
                  setOpen(false);
                }}
                className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                  isSelected
                    ? 'bg-[#163A44] border border-[#3B8B9E]/60 text-[#F1F5F9]'
                    : 'bg-transparent hover:bg-[#252A34] border border-transparent text-[#F1F5F9]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <DepthIcon depth={opt.id} className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#F1F5F9] leading-tight">
                      {opt.label}
                    </div>
                    <div className="text-xs text-[#94A3B8] leading-snug truncate">
                      {opt.hint}
                    </div>
                  </div>
                </div>
                {isSelected && <Check className="w-4 h-4 text-[#2E9E6B] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
