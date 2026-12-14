import { useEffect, useRef } from 'react';
import type { BanditUserPreferences, RoundsState, WeekChange, WeeklyPlanBlock } from '../types';
import { getActiveWeeklyBlock, toDateKey } from '../services/weekSchedule';

const CHECK_EVERY_MS = 60_000;
/** Vorher gehört die Nacht noch zum Vortag */
const NEW_DAY_FROM_HOUR = 5;

interface UseRoundsOptions {
  hydrated: boolean;
  prefs: BanditUserPreferences;
  rounds: RoundsState;
  blocks: WeeklyPlanBlock[];
  changes: WeekChange[];
  onPatchRounds: (patch: Partial<RoundsState>) => void;
  onEndFeierabend: () => void;
}

/** Feierabend gilt für einen Abend. Am nächsten Morgen ist er von selbst vorbei. */
export function useRounds(options: UseRoundsOptions): void {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const { hydrated, prefs, rounds } = options;

  useEffect(() => {
    if (!hydrated) return undefined;
    const check = () => {
      const { prefs, rounds, blocks, changes, onPatchRounds, onEndFeierabend } = optionsRef.current;
      const now = new Date();
      const day = toDateKey(
        now.getHours() < NEW_DAY_FROM_HOUR ? new Date(now.getTime() - 24 * 3_600_000) : now
      );
      if (prefs.companionMode !== 'feierabend') {
        if (rounds.feierabendSince) onPatchRounds({ feierabendSince: undefined });
        return;
      }
      if (!rounds.feierabendSince) {
        onPatchRounds({ feierabendSince: day });
      } else if (
        rounds.feierabendSince < day &&
        getActiveWeeklyBlock(blocks, now, changes)?.block.targetMode !== 'feierabend'
      ) {
        onPatchRounds({ feierabendSince: undefined });
        onEndFeierabend();
      }
    };
    check();
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [hydrated, prefs.companionMode, rounds.feierabendSince]);
}
