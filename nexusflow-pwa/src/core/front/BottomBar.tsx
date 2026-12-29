import React from 'react';
import { FolderOpen, LayoutGrid, NotebookPen, ShoppingCart, Sun } from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';

export type BottomBarTarget = 'today' | 'cart' | 'notes' | 'projects' | 'tools';

const ITEMS: Array<{ id: BottomBarTarget; label: string; icon: React.ElementType }> = [
  { id: 'today', label: 'Heist', icon: Sun },
  { id: 'cart', label: 'Einkauf', icon: ShoppingCart },
  { id: 'notes', label: 'Notizen', icon: NotebookPen },
  { id: 'projects', label: 'Projekte', icon: FolderOpen },
  { id: 'tools', label: 'Werkzeuge', icon: LayoutGrid }
];

interface BottomBarProps {
  /** Wo das Sechseck sitzt; dort bleibt in der Leiste Platz frei */
  position: 'left' | 'center' | 'right';
  active: BottomBarTarget | null;
  onSelect: (target: BottomBarTarget) => void;
  /** Offene Einkäufe; steht als kleine Zahl am Einkauf */
  cartCount?: number;
}

/**
 * Die eine Leiste unten: Heute, Einkauf, Notizen | Sechseck | Projekte, Werkzeuge.
 * Jeder Bereich hat hier seinen festen Platz; Seitenmenü und Startkacheln gibt es dafür nicht mehr.
 */
export const BottomBar: React.FC<BottomBarProps> = ({ position, active, onSelect, cartCount = 0 }) => {
  const gap = <div key="hex" className="w-[84px] shrink-0" aria-hidden="true" />;
  const buttons = ITEMS.map(({ id, label, icon: Icon }) => {
    const isActive = active === id;
    const count = id === 'cart' ? cartCount : 0;
    return (
      <button
        key={id}
        type="button"
        data-testid={`bar-${id}`}
        aria-current={isActive ? 'page' : undefined}
        aria-label={count > 0 ? `${label}, ${count} offen` : undefined}
        onClick={() => onSelect(id)}
        className={`flex-1 min-w-0 min-h-[56px] flex flex-col items-center justify-center gap-1 rounded-2xl active:scale-95 transition cursor-pointer ${
          isActive ? 'text-[#F1F5F9]' : 'text-[#94A3B8]'
        }`}
      >
        <span className="relative">
          <Icon
            className="w-6 h-6"
            style={isActive ? { color: DESIGN_TOKENS.neptune.highlight } : undefined}
            aria-hidden="true"
          />
          {count > 0 && (
            <span
              data-testid={`bar-${id}-count`}
              aria-hidden="true"
              className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#252A34] border border-white/15 text-[#F1F5F9] text-xs font-bold leading-[16px] text-center"
            >
              {count > 99 ? '99+' : count}
            </span>
          )}
        </span>
        <span className={`text-xs leading-none tracking-tight whitespace-nowrap ${isActive ? 'font-semibold' : 'font-medium'}`}>
          {label}
        </span>
      </button>
    );
  });
  const row =
    position === 'left'
      ? [gap, ...buttons]
      : position === 'right'
        ? [...buttons, gap]
        : [
            // Zwei gleich breite Hälften, damit die Lücke genau unter dem Sechseck liegt
            <div key="left" className="flex-1 min-w-0 flex">{buttons.slice(0, 3)}</div>,
            gap,
            <div key="right" className="flex-1 min-w-0 flex">{buttons.slice(3)}</div>
          ];

  return (
    <nav
      aria-label="Hauptbereiche"
      data-testid="bottom-bar"
      className="fixed bottom-0 inset-x-0 z-[39] border-t border-white/[0.07] backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      style={{ backgroundColor: 'rgba(28, 32, 40, 0.94)' }}
    >
      <div className="max-w-[440px] mx-auto px-1 h-16 flex items-center">{row}</div>
    </nav>
  );
};
