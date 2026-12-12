import { useCallback, useRef } from 'react';
import { isMotionReduced, MOTION_EASING, MOTION_IN_MS } from '../services/motion';

interface Box {
  top: number;
  height: number;
}

interface Motion {
  el: HTMLElement;
  frames: Keyframe[];
  clip: boolean;
  animation: Animation;
}

function attachSoftList(container: HTMLElement): () => void {
  let boxes = new Map<HTMLElement, Box>();
  let containerHeight = 0;
  let running: Motion[] = [];

  const topOf = (el: HTMLElement) =>
    el.offsetParent === container ? el.offsetTop : el.offsetTop - container.offsetTop;

  const remember = () => {
    boxes = new Map();
    Array.from(container.children).forEach((child) => {
      if (child instanceof HTMLElement) {
        boxes.set(child, { top: topOf(child), height: child.offsetHeight });
      }
    });
    containerHeight = container.offsetHeight;
  };

  const stop = () => {
    const stopped = running.map((motion) => ({
      ...motion,
      elapsed: Number(motion.animation.currentTime ?? 0)
    }));
    running = [];
    stopped.forEach(({ animation, el, clip }) => {
      animation.cancel();
      if (clip) el.style.removeProperty('overflow');
    });
    return stopped;
  };

  const play = (el: HTMLElement, frames: Keyframe[], clip = false, elapsed = 0) => {
    const animation = el.animate(frames, { duration: MOTION_IN_MS, easing: MOTION_EASING });
    animation.currentTime = elapsed;
    // `clip` statt `hidden`: haftende Leisten in der Liste bleiben stehen
    if (clip) el.style.overflow = 'clip';
    const motion: Motion = { el, frames, clip, animation };
    running.push(motion);
    animation.onfinish = () => {
      if (!running.includes(motion)) return;
      running = running.filter((other) => other !== motion);
      if (clip) el.style.removeProperty('overflow');
      if (running.length === 0) remember();
    };
  };

  const playHeight = (el: HTMLElement, from: number, to: number) =>
    play(el, [{ height: `${from}px` }, { height: `${to}px` }], true);

  const onChange = () => {
    const before = boxes;
    const beforeHeight = containerHeight;
    const stopped = stop();
    remember();
    const after = boxes;
    const afterHeight = containerHeight;
    if (isMotionReduced() || before.size === 0) return;

    const sameLayout =
      after.size === before.size &&
      Math.abs(afterHeight - beforeHeight) <= 1 &&
      [...after].every(([el, box]) => {
        const old = before.get(el);
        return old && Math.abs(old.top - box.top) <= 1 && Math.abs(old.height - box.height) <= 1;
      });
    if (sameLayout) {
      // Nur ein Symbol oder Text getauscht: laufende Bewegung genau dort fortsetzen
      stopped.forEach(({ el, frames, clip, elapsed }) => play(el, frames, clip, elapsed));
      return;
    }

    const stayed = [...after.keys()].filter((el) => before.has(el));
    // Nichts geblieben heißt: andere Liste (z. B. Projektwechsel). Ausnahme: letzter Eintrag gelöscht
    if (stayed.length === 0 && before.size > 1) return;

    stayed.forEach((el) => {
      const from = before.get(el)!.height;
      const to = after.get(el)!.height;
      if (Math.abs(from - to) > 1) playHeight(el, from, to);
    });

    // Ab hier steht die Liste am Anfang der Höhenänderung. Was jetzt noch abweicht, ist gewandert
    const moves = stayed.map((el) => ({ el, delta: before.get(el)!.top - topOf(el) }));
    const heightNow = container.offsetHeight;
    // Über mehr als einen Bildschirm fliegt nichts, es blendet am neuen Platz ein
    const maxTravel = window.innerHeight;
    moves.forEach(({ el, delta }) => {
      if (Math.abs(delta) > maxTravel) play(el, [{ opacity: 0 }, { opacity: 1 }]);
      else if (Math.abs(delta) > 1) {
        play(el, [{ transform: `translateY(${delta}px)` }, { transform: 'none' }]);
      }
    });
    after.forEach((_box, el) => {
      if (!before.has(el)) play(el, [{ opacity: 0 }, { opacity: 1 }]);
    });
    if (Math.abs(beforeHeight - heightNow) > 1) playHeight(container, beforeHeight, afterHeight);
  };

  remember();
  // Meldet sich nach der Änderung, aber noch vor dem nächsten Bild: Es gibt keinen sichtbaren Sprung
  const changes = new MutationObserver(onChange);
  changes.observe(container, { childList: true, subtree: true });
  const sizes = new ResizeObserver(() => {
    if (running.length === 0) remember();
  });
  sizes.observe(container);

  return () => {
    changes.disconnect();
    sizes.disconnect();
    stop();
  };
}

/**
 * Macht Aufklappen, Abhaken, Hinzufügen und Löschen in einer Liste weich.
 * Als `ref` an das Element hängen, dessen direkte Kinder die Einträge sind.
 */
export function useSoftList<T extends HTMLElement>(): (node: T | null) => void {
  const detachRef = useRef<(() => void) | null>(null);
  return useCallback((node: T | null) => {
    detachRef.current?.();
    detachRef.current = node ? attachSoftList(node) : null;
  }, []);
}
