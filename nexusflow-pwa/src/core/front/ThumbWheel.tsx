import React from 'react';
import { Camera, FolderOpen, ShoppingCart, Sun, Zap } from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { ModalPresence } from '../../components/ModalPresence';

export type WheelTargetId = 'today' | 'cart' | 'projects' | 'receipt' | 'schubs';

const TARGETS: Array<{ id: WheelTargetId; label: string; icon: React.ElementType }> = [
  { id: 'today', label: 'Heute', icon: Sun },
  { id: 'cart', label: 'Einkauf', icon: ShoppingCart },
  { id: 'projects', label: 'Projekte', icon: FolderOpen },
  { id: 'receipt', label: 'Foto', icon: Camera },
  { id: 'schubs', label: 'Schubs mich', icon: Zap }
];

/** So nah muss der Finger beim Loslassen an einem Ziel sein */
const CATCH_RADIUS = 46;

/** Abstände vom Sechseck: mittig ein Halbkreis, am Rand ein Viertelkreis nach innen. */
function getSpots(position: 'left' | 'center' | 'right') {
  const radius = position === 'center' ? Math.min(138, window.innerWidth / 2 - 44) : Math.min(212, window.innerWidth - 110);
  const angles = position === 'center' ? [-80, -40, 0, 40, 80] : [0, 22.5, 45, 67.5, 90];
  const spots = angles.map((deg) => {
    const rad = (deg * Math.PI) / 180;
    const x = Math.sin(rad) * radius * (position === 'right' ? -1 : 1);
    return { x, y: Math.cos(rad) * radius };
  });
  // Rechts außen liegt sonst „Heute“ statt links
  return position === 'right' ? spots.reverse() : spots;
}

/** Welches Ziel liegt unter dem Finger? Abstände vom Sechseck, y zählt nach oben. */
export function findWheelTarget(position: 'left' | 'center' | 'right', dx: number, dy: number): WheelTargetId | null {
  const spots = getSpots(position);
  let best = -1;
  let bestDistance = CATCH_RADIUS;
  spots.forEach((spot, i) => {
    const distance = Math.hypot(spot.x - dx, spot.y - dy);
    if (distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  });
  return best < 0 ? null : TARGETS[best].id;
}

interface ThumbWheelProps {
  open: boolean;
  position: 'left' | 'center' | 'right';
  hovered: WheelTargetId | null;
  onSelect: (id: WheelTargetId) => void;
  onClose: () => void;
}

/** Fünf Ziele im Bogen um das Sechseck. Ziehen und loslassen, oder einfach antippen. */
export const ThumbWheel: React.FC<ThumbWheelProps> = ({ open, position, hovered, onSelect, onClose }) => {
  const spots = getSpots(position);
  const anchor = { left: 'left-[56px]', center: 'left-1/2', right: 'right-[56px]' }[position];
  return (
    <ModalPresence open={open}>
      <div
        className="fixed inset-0 bg-[#14171D]/85 backdrop-blur-md z-40 cursor-pointer bandit-overlay"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="region"
        aria-label="Schnellauswahl"
        data-testid="thumb-wheel"
        className={`fixed z-40 w-px h-px bottom-[calc(max(1rem,env(safe-area-inset-bottom))+36px)] ${anchor}`}
      >
        {TARGETS.map(({ id, label, icon: Icon }, i) => {
          const active = hovered === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`wheel-${id}`}
              data-hovered={active || undefined}
              onClick={() => onSelect(id)}
              className="absolute w-[80px] -translate-x-1/2 translate-y-1/2 flex flex-col items-center gap-1 cursor-pointer"
              style={{ left: spots[i].x, bottom: spots[i].y }}
            >
              <span
                className={`w-[56px] h-[56px] rounded-full border flex items-center justify-center shadow-xl transition ${
                  active ? 'scale-110 text-white border-[#3B8B9E]' : 'text-[#F1F5F9] border-white/10'
                }`}
                style={{ backgroundColor: active ? DESIGN_TOKENS.neptune.base : DESIGN_TOKENS.surface }}
              >
                <Icon className="w-6 h-6" />
              </span>
              <span className={`text-[13px] font-semibold whitespace-nowrap ${active ? 'text-white' : 'text-[#CBD5E1]'}`}>
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </ModalPresence>
  );
};
