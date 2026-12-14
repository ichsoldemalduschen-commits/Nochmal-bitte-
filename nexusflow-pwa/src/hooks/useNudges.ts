import { useCallback, useEffect, useRef, useState } from 'react';
import { scopedKey } from '../config/previewScope';
import { REMINDER_POLL_INTERVAL_MS } from '../config/runtimeConfig';
import { triggerDesktopReminderNotification } from '../services/cloudSyncAndPush';
import { logNudge, mayNudge, Nudge, NudgeLog, toDateKey } from '../services/weekSchedule';

const NUDGE_LOG_KEY = scopedKey('banditos_nudge_log_v1');

function readLog(): NudgeLog {
  try {
    const raw = JSON.parse(window.localStorage.getItem(NUDGE_LOG_KEY) || 'null');
    if (typeof raw?.date === 'string' && Array.isArray(raw.fired)) return raw;
  } catch {
    // Merker unlesbar: lieber einmal zu viel melden als gar nicht
  }
  return { date: '', fired: [] };
}

interface UseNudgesOptions {
  enabled: boolean;
  systemPushEnabled: boolean;
  /** Ruhezeit: hält alles zurück, was nicht dringend ist */
  isQuiet: (now: Date) => boolean;
  getDue: (now: Date) => Nudge[];
}

/**
 * Alles, womit sich die App von sich aus meldet, läuft hier durch und teilt sich eine feste
 * Obergrenze pro Tag. Selbst gestellte Erinnerungen laufen getrennt über useReminderEngine.
 */
export function useNudges(options: UseNudgesOptions) {
  const [active, setActive] = useState<Nudge | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const activeRef = useRef<Nudge | null>(null);
  activeRef.current = active;

  const check = useCallback(() => {
    const { enabled, systemPushEnabled, isQuiet, getDue } = optionsRef.current;
    if (!enabled) return;
    const now = new Date();
    const today = toDateKey(now);
    const log = readLog();
    const next = getDue(now).find(
      (n) =>
        mayNudge(log, n, today) &&
        (n.urgent || !isQuiet(now)) &&
        // Was schon auf dem Bildschirm steht, weicht nur etwas Dringendem
        (!activeRef.current || (n.urgent && !activeRef.current.urgent))
    );
    if (!next) return;
    try {
      window.localStorage.setItem(NUDGE_LOG_KEY, JSON.stringify(logNudge(log, next.key, today)));
    } catch {
      // Ohne Merker käme er bei jeder Prüfung wieder
      return;
    }
    activeRef.current = next;
    setActive(next);
    if (systemPushEnabled) void triggerDesktopReminderNotification(next.title, next.text);
  }, []);

  useEffect(() => {
    if (!options.enabled) {
      setActive(null);
      return;
    }
    check();
    const timer = window.setInterval(check, REMINDER_POLL_INTERVAL_MS);
    const onVisible = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [options.enabled, check]);

  return { activeNudge: active, dismissNudge: () => setActive(null), checkNudges: check };
}
