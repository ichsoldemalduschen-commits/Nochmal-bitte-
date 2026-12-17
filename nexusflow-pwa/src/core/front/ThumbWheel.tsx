import React from 'react';
import { Camera, NotebookPen, ReceiptText, ShoppingCart, Zap } from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { ModalPresence } from '../../components/ModalPresence';

/** Schnelles im Bogen; Heute, Einkauf, Projekte und Werkzeuge liegen in der Leiste unten */
export type WheelTargetId = 'photo' | 'note' | 'shopping' | 'receipt' | 'schubs';

export const WHEEL_TARGETS: Array<{ id: WheelTargetId; label: string; icon: React.ElementType }> = [
  { id: 'photo', label: 'Foto', icon: Camera },
  { id: 'note', label: 'Notiz', icon: NotebookPen },
  { id: 'shopping', label: 'Einkauf', icon: ShoppingCart },
  { id: 'receipt', label: 'Beleg', icon: ReceiptText },
  { id: 'schubs', label: 'Schieb mich', icon: Zap }
];
export const DEFAULT_WHEEL: WheelTargetId[] = WHEEL_TARGETS.map((t) => t.id);

/** Gewählte Ziele in fester Reihenfolge, mindestens eins */
export function resolveWheelTargets(ids?: WheelTargetId[]) {
  const picked = WHEEL_TARGETS.filter((t) => !ids || ids.includes(t.id));
  return picked.length > 0 ? picked : WHEEL_TARGETS;
}

/** So nah muss der Finger beim Loslassen an einem Ziel sein */
const CATCH_RADIUS = 46;

/** Abstände vom Sechseck: mittig ein Halbkreis, am Rand ein Viertelkreis nach innen. */
function getSpots(position: 'left' | 'center' | 'right', count: number) {
  const radius =
    position === 'center'
      ? Math.min(count > 3 ? 150 : 138, window.innerWidth / 2 - 44)
      : Math.min(count > 3 ? 175 : 150, window.innerWidth - 110);
  // Mittig ein Halbkreis, am Rand ein Viertelkreis, gleichmäßig verteilt
  const [from, to] = position === 'center' ? (count > 2 ? [-70, 70] : [-35, 35]) : count > 2 ? [6, 84] : [20, 70];
  const angles = count === 1 ? [position === 'center' ? 0 : 45] : Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1));
  const spots = angles.map((deg) => {
    const rad = (deg * Math.PI) / 180;
    const x = Math.sin(rad) * radius * (position === 'right' ? -1 : 1);
    return { x, y: Math.cos(rad) * radius };
  });
  // Rechts außen liegt sonst „Foto“ statt links
  return position === 'right' ? spots.reverse() : spots;
}

/** Welches Ziel liegt unter dem Finger? Abstände vom Sechseck, y zählt nach oben. */
export function findWheelTarget(
  position: 'left' | 'center' | 'right',
  dx: number,
  dy: number,
  ids?: WheelTargetId[]
): WheelTargetId | null {
  const targets = resolveWheelTargets(ids);
  const spots = getSpots(position, targets.length);
  let best = -1;
  let bestDistance = CATCH_RADIUS;
  spots.forEach((spot, i) => {
    const distance = Math.hypot(spot.x - dx, spot.y - dy);
    if (distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  });
  return best < 0 ? null : targets[best].id;
}

interface ThumbWheelProps {
  open: boolean;
  position: 'left' | 'center' | 'right';
  hovered: WheelTargetId | null;
  /** Gewählte Ziele, sonst alle */
  targets?: WheelTargetId[];
  onSelect: (id: WheelTargetId) => void;
  onClose: () => void;
}

/** Ziele im Bogen über dem Sechseck. Ziehen und loslassen, oder einfach antippen. */
export const ThumbWheel: React.FC<ThumbWheelProps> = ({ open, position, hovered, targets: ids, onSelect, onClose }) => {
  const targets = resolveWheelTargets(ids);
  const spots = getSpots(position, targets.length);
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
        className={`fixed z-40 w-px h-px bottom-[calc(env(safe-area-inset-bottom)+1rem+36px)] ${anchor}`}
      >
        {targets.map(({ id, label, icon: Icon }, i) => {
          const active = hovered === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`wheel-${id}`}
              data-hovered={active || undefined}
              onClick={() => onSelect(id)}
              className="absolute w-[76px] -translate-x-1/2 translate-y-1/2 flex flex-col items-center gap-1 cursor-pointer"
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
