import { useEffect, useRef } from 'react';

export interface AndroidBackLayer {
  id: string;
  onClose: () => void;
}

const HISTORY_SETTLE_TIMEOUT_MS = 300;

/**
 * Synchronisiert offene Overlays, Modals, Seitenmenü, App-Deck und Zentrale
 * mit `window.history.pushState` / `popstate`, sodass die Android-Zurücktaste
 * zuerst das oberste offene Layer schließt statt die PWA direkt zu verlassen.
 */
export function useAndroidBackHandler(activeLayers: AndroidBackLayer[], enabled = true): void {
  const sessionIdRef = useRef<string>(
    `nf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  );
  const committedDepthRef = useRef<number>(0);
  const settlingTargetDepthRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const pendingResyncRef = useRef<boolean>(false);
  const latestDesiredRef = useRef<AndroidBackLayer[]>(activeLayers);
  latestDesiredRef.current = activeLayers;
  // Als Ref, weil der Zurück-Empfänger nur einmal angemeldet wird und sonst den Startwert behielte
  const enabledRef = useRef<boolean>(enabled);
  enabledRef.current = enabled;

  const layerSignature = enabled ? activeLayers.map((l) => l.id).join('|') : '';

  const buildHistoryState = (
    base: unknown,
    depth: number,
    layerId: string
  ): Record<string, unknown> => {
    const baseObj =
      base && typeof base === 'object' && !Array.isArray(base)
        ? { ...(base as Record<string, unknown>) }
        : {};
    return {
      ...baseObj,
      __nfSession: sessionIdRef.current,
      __nfDepth: depth,
      __nfLayer: layerId
    };
  };

  const clearSettleTimer = () => {
    if (settleTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  };

  const syncHistoryWithLayers = () => {
    if (typeof window === 'undefined' || !window.history) return;
    if (settlingTargetDepthRef.current !== null) {
      pendingResyncRef.current = true;
      return;
    }

    const desired = enabledRef.current ? latestDesiredRef.current : [];
    const desiredDepth = desired.length;
    const committedDepth = committedDepthRef.current;

    if (desiredDepth > committedDepth) {
      try {
        const curState = window.history.state;
        const hasSessionRoot =
          curState &&
          typeof curState === 'object' &&
          (curState as Record<string, unknown>).__nfSession === sessionIdRef.current;

        if (committedDepth === 0 && !hasSessionRoot) {
          window.history.replaceState(
            buildHistoryState(curState, 0, 'stage'),
            '',
            window.location.href
          );
        }

        for (let d = committedDepth + 1; d <= desiredDepth; d += 1) {
          const layerId = desired[d - 1]?.id || 'layer';
          window.history.pushState(
            buildHistoryState(window.history.state, d, layerId),
            '',
            window.location.href
          );
        }
        committedDepthRef.current = desiredDepth;
      } catch {
        committedDepthRef.current = desiredDepth;
      }
      return;
    }

    if (desiredDepth === committedDepth) {
      if (desiredDepth > 0) {
        try {
          const topLayerId = desired[desiredDepth - 1]?.id || 'layer';
          const curState = window.history.state as Record<string, unknown> | null;
          if (!curState || curState.__nfLayer !== topLayerId || curState.__nfDepth !== desiredDepth) {
            window.history.replaceState(
              buildHistoryState(curState, desiredDepth, topLayerId),
              '',
              window.location.href
            );
          }
        } catch {
          // ignoriere eingeschränkte History-API-Kontexte
        }
      }
      return;
    }

    // desiredDepth < committedDepth -> Overlay wurde manuell per ✕ / Zurück-Button geschlossen
    const delta = desiredDepth - committedDepth;
    settlingTargetDepthRef.current = desiredDepth;
    clearSettleTimer();
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      settlingTargetDepthRef.current = null;
      committedDepthRef.current = Math.min(committedDepthRef.current, latestDesiredRef.current.length);
      if (
        pendingResyncRef.current ||
        committedDepthRef.current !== latestDesiredRef.current.length
      ) {
        pendingResyncRef.current = false;
        syncHistoryWithLayers();
      }
    }, HISTORY_SETTLE_TIMEOUT_MS);

    try {
      window.history.go(delta);
    } catch {
      clearSettleTimer();
      settlingTargetDepthRef.current = null;
      pendingResyncRef.current = false;
      committedDepthRef.current = desiredDepth;
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const handlePopState = (event: PopStateEvent) => {
      const st =
        event.state && typeof event.state === 'object' && !Array.isArray(event.state)
          ? (event.state as Record<string, unknown>)
          : null;
      const targetDepth =
        st && st.__nfSession === sessionIdRef.current && typeof st.__nfDepth === 'number'
          ? Math.max(0, Math.floor(st.__nfDepth))
          : 0;

      // 1. Laufendes programmatisches history.go(delta) abschließen
      if (settlingTargetDepthRef.current !== null) {
        committedDepthRef.current = targetDepth;
        if (targetDepth <= settlingTargetDepthRef.current) {
          clearSettleTimer();
          settlingTargetDepthRef.current = null;
          pendingResyncRef.current = false;
          syncHistoryWithLayers();
        }
        return;
      }

      // 2. Echte System-/Browser-Zurücktaste abfangen
      const prevCommitted = committedDepthRef.current;
      if (targetDepth < prevCommitted) {
        committedDepthRef.current = targetDepth;
        const desired = latestDesiredRef.current;
        for (let idx = Math.min(prevCommitted, desired.length) - 1; idx >= targetDepth; idx -= 1) {
          desired[idx]?.onClose();
        }
      } else {
        committedDepthRef.current = targetDepth;
      }
    };

    let prevScrollRestoration: History['scrollRestoration'] | undefined;
    if ('scrollRestoration' in window.history) {
      prevScrollRestoration = window.history.scrollRestoration;
      window.history.scrollRestoration = 'manual';
    }

    window.addEventListener('popstate', handlePopState);
    return () => {
      clearSettleTimer();
      window.removeEventListener('popstate', handlePopState);
      if (prevScrollRestoration && 'scrollRestoration' in window.history) {
        window.history.scrollRestoration = prevScrollRestoration;
      }
    };
  }, []);

  useEffect(() => {
    syncHistoryWithLayers();
  }, [layerSignature, enabled]);
}
