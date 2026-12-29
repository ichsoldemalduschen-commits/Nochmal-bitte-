import { useLayoutEffect } from 'react';

interface ViewPosition {
  depth: number;
  y: number;
}

const RESTORE_TIMEOUT_MS = 600;
const USER_INPUT_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

// Gilt für das ganze Fenster: Projektbereich und Zentrale lösen sich gegenseitig ab
const positions = new Map<string, ViewPosition>();
let current: { key: string; depth: number } | null = null;
let stopRestore: (() => void) | null = null;

function rememberPosition() {
  if (current) positions.set(current.key, { depth: current.depth, y: window.scrollY });
}

function restorePosition(y: number) {
  const startedAt = performance.now();
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    USER_INPUT_EVENTS.forEach((name) => window.removeEventListener(name, stop));
    stopRestore = null;
  };
  // Inhalte kommen teils erst einen Moment später, dann ist die Seite anfangs noch zu kurz
  const step = () => {
    window.scrollTo(0, y);
    if (Math.abs(window.scrollY - y) <= 1 || performance.now() - startedAt > RESTORE_TIMEOUT_MS) {
      stop();
      return;
    }
    frame = requestAnimationFrame(step);
  };
  stopRestore = stop;
  USER_INPUT_EVENTS.forEach((name) => window.addEventListener(name, stop, { passive: true }));
  step();
}

/**
 * Jede Ansicht beginnt oben. Nur beim Zurückgehen (kleinere `depth`) steht sie wieder
 * an der Stelle, an der man sie verlassen hat.
 */
export function useViewScroll(key: string, depth: number): void {
  useLayoutEffect(() => {
    if (current?.key === key) return;
    const isBack = current !== null && depth < current.depth;
    const target = isBack ? positions.get(key)?.y ?? 0 : 0;

    // Was tiefer oder daneben lag, beginnt beim nächsten Öffnen wieder oben
    positions.forEach((pos, otherKey) => {
      if (pos.depth >= depth) positions.delete(otherKey);
    });
    stopRestore?.();
    current = { key, depth };
    restorePosition(target);
  }, [key, depth]);

  useLayoutEffect(() => {
    window.addEventListener('scroll', rememberPosition, { passive: true });
    // Der Browser meldet das Rollen erst mit dem nächsten Bild; ein schneller Tipp kommt davor
    window.addEventListener('click', rememberPosition, { capture: true });
    return () => {
      window.removeEventListener('scroll', rememberPosition);
      window.removeEventListener('click', rememberPosition, { capture: true });
    };
  }, []);
}
