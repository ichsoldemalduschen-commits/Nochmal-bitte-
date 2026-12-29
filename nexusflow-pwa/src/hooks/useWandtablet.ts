import { useEffect, useRef } from 'react';
import type { AppStateSnapshot, WeeklyPlanBlock } from '../types';
import { formatNow } from '../services/storage';
import { baueStand, gleicheAb, pruefeAdresse, wendeAn } from '../services/wandtablet';

/** Nach einer Änderung kurz warten, damit nicht jeder Tipp eine Anfrage wird */
const AFTER_CHANGE_MS = 3000;
const WHILE_OPEN_MS = 60_000;

/** Hält das Wandtablet auf Stand, solange die App offen ist. Ohne Adresse passiert nichts. */
export function useWandtablet(
  ready: boolean,
  state: AppStateSnapshot,
  blocks: WeeklyPlanBlock[],
  setState: React.Dispatch<React.SetStateAction<AppStateSnapshot>>,
  onNotify: (msg: string) => void
) {
  const url = state.wallTablet?.url || '';
  const latest = useRef({ state, blocks, onNotify });
  latest.current = { state, blocks, onNotify };
  const busy = useRef(false);
  const again = useRef(false);

  const syncRef = useRef(async () => {});
  syncRef.current = async () => {
    if (!ready || !url || pruefeAdresse(url) || document.visibilityState !== 'visible') return;
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    try {
      const now = latest.current;
      const seen = now.state.wallTablet?.seen || [];
      const stand = baueStand(now.state.projects, now.blocks, now.state.weekChanges || [], new Date());
      const incoming = await gleicheAb(url, stand, seen);
      const merge = (s: AppStateSnapshot) =>
        wendeAn({ projects: s.projects, inbox: s.inbox || [], seen: s.wallTablet?.seen || [] }, incoming, formatNow());
      const isNew = incoming.some((a) => !seen.includes(a.id));
      if (isNew) {
        // Übernommenes und seine Kennung landen im selben Speicherstand: nichts geht verloren, nichts kommt doppelt
        const { count } = merge(latest.current.state);
        setState((prev) => {
          const next = merge(prev);
          return {
            ...prev,
            projects: next.projects,
            inbox: next.inbox,
            wallTablet: { url: prev.wallTablet?.url || '', seen: next.seen }
          };
        });
        if (count > 0) latest.current.onNotify(count === 1 ? 'Vom Wandtablet übernommen.' : `${count} Sachen vom Wandtablet übernommen.`);
      }
    } catch {
      // Zuhause aus oder kein Netz: beim nächsten Mal wieder
    } finally {
      busy.current = false;
      if (again.current) {
        again.current = false;
        void syncRef.current();
      }
    }
  };

  useEffect(() => {
    if (!ready || !url) return;
    const timer = window.setTimeout(() => void syncRef.current(), AFTER_CHANGE_MS);
    return () => window.clearTimeout(timer);
    // `seen`: Übernommenes gleich bestätigen, sonst wartet es auf dem Tablet bis zur nächsten Minute
  }, [ready, url, state.projects, state.weekChanges, blocks, state.wallTablet?.seen]);

  useEffect(() => {
    if (!ready || !url) return;
    const run = () => void syncRef.current();
    run();
    const timer = window.setInterval(run, WHILE_OPEN_MS);
    document.addEventListener('visibilitychange', run);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', run);
    };
  }, [ready, url]);
}
