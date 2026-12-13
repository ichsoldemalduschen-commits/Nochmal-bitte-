import { useEffect, useRef, useState } from 'react';
import { AiExecutedAction, CalendarLink, InboxItem, OfflineAudioMemo } from '../types';
import { createInboxItem, mergeThoughts, ThoughtOutcome } from '../services/inbox';
import { processOfflineAudioMemo } from '../services/offlineAudioQueue';

const RETRY_BASE_MS = 30_000;
const RETRY_MAX_MS = 30 * 60_000;

export interface ThoughtResult {
  outcome: ThoughtOutcome;
  note?: string;
  logId?: string;
  actions?: AiExecutedAction[];
  calendarLinks?: CalendarLink[];
}

interface UseInboxOptions {
  hydrated: boolean;
  userApiKey: string;
  inbox: InboxItem[];
  memos: OfflineAudioMemo[];
  updateInbox: (change: (items: InboxItem[]) => InboxItem[]) => void;
  saveMemos: (memos: OfflineAudioMemo[]) => void;
  sortThought: (item: InboxItem) => Promise<ThoughtResult>;
  undoAction: (logId: string, actionId: string) => void;
  offerUndo: (action: { message: string; undo: () => void }) => void;
}

const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

/**
 * Der Eingang: Jeder Gedanke liegt hier, bevor irgendetwas damit passiert. Was im Gespräch
 * nicht geklappt hat (Funkloch, abgebrochen, KI nicht erreichbar), wird im Hintergrund nachgeholt.
 */
export function useInbox(options: UseInboxOptions) {
  const { hydrated, userApiKey, inbox, memos } = options;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  // Wer gerade an einem Gedanken arbeitet (Gespräch oder Hintergrund), hält ihn fest: nie doppelt einsortieren
  const claimedRef = useRef<Set<string>>(new Set());
  const runningRef = useRef(false);
  const failuresRef = useRef(0);
  const notBeforeRef = useRef(0);
  const [tick, setTick] = useState(0);

  const captureThought = (
    text: string,
    meta: Parameters<typeof createInboxItem>[1],
    claim = true
  ): string => {
    const item = createInboxItem(text, meta);
    if (claim) claimedRef.current.add(item.id);
    optionsRef.current.updateInbox((items) => [item, ...items]);
    return item.id;
  };

  const claimThought = (id: string): boolean => {
    if (claimedRef.current.has(id) || !optionsRef.current.inbox.some((i) => i.id === id)) return false;
    claimedRef.current.add(id);
    return true;
  };

  /** Liefert die ID, unter der der Gedanke weiter im Eingang liegt, sonst `null`. */
  const settleThought = (id: string, result: ThoughtResult, answersId?: string | null): string | null => {
    claimedRef.current.delete(id);
    const { outcome, note, calendarLinks } = result;
    if (outcome === 'done' || outcome === 'dropped') {
      const answered = outcome === 'dropped' || (result.actions?.length ?? 0) > 0;
      optionsRef.current.updateInbox((items) =>
        items.filter((i) => i.id !== id && !(answered && i.id === answersId))
      );
      return null;
    }
    if (outcome === 'waiting') notBeforeRef.current = Math.max(notBeforeRef.current, Date.now() + 4_000);
    const original = answersId && optionsRef.current.inbox.some((i) => i.id === answersId) ? answersId : null;
    const keptId = original || id;
    optionsRef.current.updateInbox((items) => {
      const merged = original ? mergeThoughts(items, original, id) : items;
      return merged.map((i) =>
        i.id === keptId
          ? {
              ...i,
              status: outcome,
              note: outcome === 'unclear' ? note : undefined,
              ...(calendarLinks?.length ? { calendarLinks } : {})
            }
          : i
      );
    });
    return keptId;
  };

  const removeThought = (id: string): InboxItem | undefined => {
    const item = optionsRef.current.inbox.find((i) => i.id === id);
    claimedRef.current.delete(id);
    optionsRef.current.updateInbox((items) => items.filter((i) => i.id !== id));
    return item;
  };

  const restoreThought = (item: InboxItem, note?: string) => {
    optionsRef.current.updateInbox((items) =>
      items.some((i) => i.id === item.id)
        ? items
        : [{ ...item, status: 'unclear', note: note ?? item.note }, ...items]
    );
  };

  const reportSorted = (sorted: Array<{ item: InboxItem; result: ThoughtResult }>) => {
    const { offerUndo, undoAction } = optionsRef.current;
    const actions = sorted.flatMap(({ result }) => result.actions || []);
    if (actions.length === 0) return;
    const first = actions[0];
    offerUndo({
      message:
        actions.length === 1
          ? `„${first.shortCheckableTitle}“ einsortiert: ${first.targetProjectName}`
          : `${actions.length} Einträge aus dem Eingang einsortiert`,
      undo: () => {
        [...sorted].reverse().forEach(({ item, result }) => {
          [...(result.actions || [])].reverse().forEach((a) => {
            if (result.logId) undoAction(result.logId, a.actionId);
          });
          if (result.outcome === 'done') restoreThought(item, 'Zurückgeholt. Wohin gehört es?');
        });
      }
    });
  };

  const transcribeMemos = async (): Promise<boolean> => {
    for (const memo of [...optionsRef.current.memos].reverse()) {
      const written = (memo.noteText || memo.transcript || '').trim();
      const { userApiKey: key } = optionsRef.current;
      if (!written && (!key.trim() || !isOnline())) continue;
      const res = written
        ? { ok: true, transcript: written, error: undefined }
        : await processOfflineAudioMemo(memo, key);
      const { memos: latest, saveMemos } = optionsRef.current;
      if (!latest.some((m) => m.id === memo.id)) continue;
      if (res.ok && res.transcript) {
        const createdAt = Number.isNaN(Date.parse(memo.createdAt)) ? undefined : memo.createdAt;
        captureThought(
          res.transcript,
          { source: 'voice', createdAt, projectId: memo.projectId || undefined },
          false
        );
        saveMemos(latest.filter((m) => m.id !== memo.id));
      } else {
        saveMemos(
          latest.map((m) => (m.id === memo.id ? { ...m, status: 'error', errorMessage: res.error } : m))
        );
        return false;
      }
      // React den neuen Stand übernehmen lassen, bevor die nächste Aufnahme dran ist
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    }
    return true;
  };

  const sortWaitingThoughts = async (): Promise<boolean> => {
    const sorted: Array<{ item: InboxItem; result: ThoughtResult }> = [];
    const tried = new Set<string>();
    let ok = true;
    while (isOnline() && optionsRef.current.userApiKey.trim()) {
      const item = [...optionsRef.current.inbox]
        .reverse()
        .find((i) => i.status === 'waiting' && !claimedRef.current.has(i.id) && !tried.has(i.id));
      if (!item) break;
      tried.add(item.id);
      claimedRef.current.add(item.id);
      let result: ThoughtResult;
      try {
        result = await optionsRef.current.sortThought(item);
      } catch {
        result = { outcome: 'waiting' };
      }
      settleThought(item.id, result);
      if (result.outcome === 'waiting') {
        ok = false;
        break;
      }
      sorted.push({ item, result });
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    }
    if (sorted.length > 0) reportSorted(sorted);
    return ok;
  };

  const hasWork =
    memos.some((m) => m.noteText || m.transcript || m.audioDataUrl) ||
    inbox.some((i) => i.status === 'waiting');

  useEffect(() => {
    if (!hydrated || !hasWork || runningRef.current) return undefined;
    const wait = notBeforeRef.current - Date.now();
    if (wait > 0) {
      const timer = window.setTimeout(() => setTick((t) => t + 1), wait);
      return () => window.clearTimeout(timer);
    }
    runningRef.current = true;
    void (async () => {
      const memosOk = await transcribeMemos();
      const thoughtsOk = await sortWaitingThoughts();
      runningRef.current = false;
      if (memosOk && thoughtsOk) {
        failuresRef.current = 0;
        // Was während des Einsortierens dazukam, kommt direkt als Nächstes dran
        const latest = optionsRef.current;
        const moreToDo = latest.inbox.some(
          (i) => i.status === 'waiting' && !claimedRef.current.has(i.id)
        );
        if (moreToDo && latest.userApiKey.trim() && isOnline()) setTick((t) => t + 1);
      } else {
        notBeforeRef.current =
          Date.now() + Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** failuresRef.current);
        failuresRef.current += 1;
        setTick((t) => t + 1);
      }
    })();
    return undefined;
  }, [hydrated, hasWork, inbox, memos, userApiKey, tick]);

  useEffect(() => {
    const retryNow = () => {
      if (document.visibilityState === 'hidden' || !isOnline()) return;
      failuresRef.current = 0;
      notBeforeRef.current = 0;
      setTick((t) => t + 1);
    };
    window.addEventListener('online', retryNow);
    document.addEventListener('visibilitychange', retryNow);
    return () => {
      window.removeEventListener('online', retryNow);
      document.removeEventListener('visibilitychange', retryNow);
    };
  }, []);

  useEffect(() => {
    failuresRef.current = 0;
    notBeforeRef.current = 0;
    setTick((t) => t + 1);
  }, [userApiKey]);

  const editThought = (id: string, text: string) => {
    optionsRef.current.updateInbox((items) => items.map((i) => (i.id === id ? { ...i, text } : i)));
  };

  return { captureThought, claimThought, settleThought, removeThought, restoreThought, editThought };
}

export type InboxApi = ReturnType<typeof useInbox>;
