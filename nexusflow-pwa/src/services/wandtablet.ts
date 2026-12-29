import type { CartItem, InboxItem, Project, TaskItem, WeekChange, WeeklyPlanBlock } from '../types';
import { buildProcurementCheck } from '../plugins/procurementCheck';
import { createInboxItem } from './inbox';
import { buildShoppingLists, isOpenNow, parseQuickAdd, resolveListTarget } from './shopping';
import { addDays, buildTodayCards, getDayEntries, toDateKey } from './weekSchedule';

/**
 * Verbindung zum Wandtablet in Home Assistant. Das Handy schickt eine kleine Übersicht und holt
 * dabei ab, was am Tablet abgehakt oder aufgeschrieben wurde. Die Daten selbst bleiben hier.
 *
 * Nicht dabei: private Termine, Google-Termine, Wissen, Notizen, Preise und Beschreibungen.
 */

const DAYS = 7;
const MAX_SEEN = 1000;
const TIMEOUT_MS = 8000;

export interface TabletAenderung {
  id: string;
  art: string;
  ziel?: string;
  titel?: string;
  projekt?: string;
  zeit?: string;
}

export function baueStand(projects: Project[], blocks: WeeklyPlanBlock[], changes: WeekChange[], now: Date) {
  const active = projects.filter((p) => !p.archived);
  const today = new Set(
    buildTodayCards(active, blocks, changes, now).cards.flatMap((c) => c.tasks.map(({ task }) => task.id))
  );
  const lists = buildShoppingLists(projects);
  return {
    zeit: now.toISOString(),
    tage: Array.from({ length: DAYS }, (_, i) => {
      const date = addDays(now, i);
      return {
        datum: toDateKey(date),
        plan: getDayEntries(blocks, changes, date)
          .filter(({ block }) => !block.isPrivate)
          .map(({ block }) => ({ id: block.id, von: block.startTime, bis: block.endTime, titel: block.title }))
      };
    }),
    projekte: active.map((p) => ({ id: p.id, name: p.name })),
    listen: lists.map((l) => ({ id: l.id, name: l.name })),
    aufgaben: active.flatMap((p) =>
      p.tasks
        .filter((t) => !t.completed)
        .map((t) => ({ id: t.id, projekt: p.id, titel: t.title, heute: today.has(t.id) }))
    ),
    einkauf: lists.flatMap((l) =>
      l.entries
        .filter(({ item }) => isOpenNow(item))
        .map(({ item }) => ({
          id: item.id,
          liste: l.id,
          titel: item.title,
          menge: item.quantity,
          ...(item.store ? { laden: item.store } : {})
        }))
    )
  };
}

export type TabletStand = ReturnType<typeof baueStand>;

/** Alles vom Tablet einarbeiten. Was schon einmal hier war (`seen`), zählt nicht doppelt. */
export function wendeAn(
  current: { projects: Project[]; inbox: InboxItem[]; seen: string[] },
  incoming: TabletAenderung[],
  stamp: string
): { projects: Project[]; inbox: InboxItem[]; seen: string[]; count: number } {
  let { projects, inbox } = current;
  const known = new Set(current.seen);
  const fresh = incoming.filter((a) => a && typeof a.id === 'string' && !known.has(a.id));
  let count = 0;

  for (const a of fresh) {
    const at = a.zeit && !Number.isNaN(Date.parse(a.zeit)) ? new Date(a.zeit).toISOString() : new Date().toISOString();
    const title = (a.titel || '').trim().slice(0, 200);
    if (a.art === 'aufgabe_erledigt' || a.art === 'aufgabe_offen') {
      const done = a.art === 'aufgabe_erledigt';
      // Inzwischen gelöscht oder schon so: nichts zu melden
      if (!projects.some((p) => p.tasks.some((t) => t.id === a.ziel && t.completed !== done))) continue;
      projects = projects.map((p) =>
        p.tasks.some((t) => t.id === a.ziel && t.completed !== done)
          ? {
              ...p,
              tasks: p.tasks.map((t) =>
                t.id === a.ziel ? { ...t, completed: done, completedAt: done ? at : undefined, lastModified: stamp } : t
              )
            }
          : p
      );
    } else if (a.art === 'einkauf_gekauft' || a.art === 'einkauf_offen') {
      const done = a.art === 'einkauf_gekauft';
      if (!projects.some((p) => p.cart.some((c) => c.id === a.ziel && c.completed !== done))) continue;
      projects = projects.map((p) =>
        p.cart.some((c) => c.id === a.ziel && c.completed !== done)
          ? {
              ...p,
              cart: p.cart.map((c) =>
                c.id === a.ziel ? { ...c, completed: done, boughtAt: done ? at : undefined, lastModified: stamp } : c
              )
            }
          : p
      );
    } else if (a.art === 'aufgabe_neu' && title) {
      const target = projects.find((p) => p.id === a.projekt && !p.archived);
      if (!target) {
        inbox = [createInboxItem(title, { source: 'typed', createdAt: at, note: 'Vom Wandtablet' }), ...inbox];
      } else {
        const task: TaskItem = {
          id: `t-${a.id}`,
          title,
          completed: false,
          priority: 'Mittel',
          estimatedMinutes: 0,
          dayBlock: null,
          reminderAt: '',
          aiTouched: false,
          capturedAt: at,
          captureContext: `Wandtablet · ${target.name}`,
          lastModified: stamp,
          updatedAt: at,
          changeReason: 'Am Wandtablet angelegt',
          source: 'Manuell',
          customMeta: {}
        };
        projects = projects.map((p) => (p.id === target.id ? { ...p, tasks: [task, ...p.tasks] } : p));
      }
    } else if (a.art === 'einkauf_neu' && title) {
      const place = resolveListTarget(projects, a.projekt || 'week') || resolveListTarget(projects, 'week');
      if (!place) continue;
      const items: CartItem[] = parseQuickAdd(title).map((entry, i) => ({
        id: `cart-${a.id}-${i}`,
        title: entry.title,
        quantity: entry.quantity || '1x',
        price: '',
        completed: false,
        ...(place.list ? { list: place.list } : {}),
        aiTouched: false,
        lastModified: stamp,
        changeReason: 'Am Wandtablet angelegt',
        source: 'Manuell',
        procurementCheck: buildProcurementCheck(entry.title),
        customMeta: {}
      }));
      projects = projects.map((p) => (p.id === place.projectId ? { ...p, cart: [...items, ...p.cart] } : p));
    } else {
      continue;
    }
    count += 1;
  }
  return { projects, inbox, seen: [...current.seen, ...fresh.map((a) => a.id)].slice(-MAX_SEEN), count };
}

/** Warum die Adresse nicht gehen kann, sonst null. */
export function pruefeAdresse(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return 'Das ist keine vollständige Adresse.';
  }
  if (!parsed.pathname.startsWith('/api/webhook/') || parsed.pathname.length < 30) {
    return 'Hier fehlt etwas. Kopiere die ganze Adresse aus Home Assistant.';
  }
  if (parsed.protocol !== 'https:') {
    return 'Die Adresse muss mit https beginnen. Schalte dafür in der Home Assistant Cloud den Fernzugriff ein.';
  }
  return null;
}

/** Schickt den Stand (oder nur ein Lebenszeichen) und gibt zurück, was am Tablet neu ist. */
export async function gleicheAb(url: string, stand: TabletStand | null, quittung: string[]): Promise<TabletAenderung[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    // text/plain hält die Anfrage einfach: der Browser fragt dann nicht vorher extra nach
    const response = await fetch(url.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ v: 1, ...(stand ? { stand } : {}), quittung }),
      signal: controller.signal
    });
    const answer = await response.json();
    if (answer?.ok !== true || !Array.isArray(answer.aenderungen)) throw new Error('Antwort passt nicht');
    return answer.aenderungen;
  } finally {
    clearTimeout(timer);
  }
}
