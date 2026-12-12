/** Eine Bewegung für die ganze App. Die gleichen Werte stehen in `index.css` (`.bandit-overlay`, `.bandit-panel`). */
export const MOTION_IN_MS = 240;
export const MOTION_OUT_MS = 180;
export const MOTION_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** Schalter „Organische Animationen“ aus oder im Gerät „Bewegung reduzieren“ gewählt. */
export function isMotionReduced(): boolean {
  if (typeof document === 'undefined') return true;
  return (
    document.documentElement.dataset.organicMotion === 'off' ||
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)
  );
}
