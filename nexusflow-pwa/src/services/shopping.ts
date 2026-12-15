import type { CartItem, Project } from '../types';
import { splitOfflineCartItem } from './offlineQuantity';

/**
 * Einkaufslisten: Wocheneinkauf und je Projekt eine.
 * Der Artikel bleibt immer in einem Projekt gespeichert. Der Wocheneinkauf ist nur eine
 * Markierung (`list: 'week'`) und liegt beim privaten Projekt, damit Sicherung, Rückgängig
 * und alte Stände ohne Sonderweg weiterlaufen.
 */
export const WEEK_LIST_ID = 'week';

export interface ShoppingEntry {
  item: CartItem;
  projectId: string;
  listName: string;
}

export interface ShoppingList {
  id: string;
  name: string;
  entries: ShoppingEntry[];
  /** Offen und jetzt dran; „Irgendwann“ zählt nirgends mit. */
  openCount: number;
}

export const isWeekItem = (item: CartItem) => item.list === WEEK_LIST_ID;
export const isOpenNow = (item: CartItem) => !item.completed && !item.later;

/** Was auf der Projektliste steht; der Wocheneinkauf gehört nicht dazu. */
export const projectItems = (project: Project): CartItem[] =>
  (project.cart || []).filter((c) => !isWeekItem(c));

/** Offene Artikel eines Projekts ohne „Irgendwann“ und ohne Wocheneinkauf. */
export const countProjectOpen = (project: Project): number => projectItems(project).filter(isOpenNow).length;

/** Wo der Wocheneinkauf liegt: beim privaten Projekt, sonst beim ersten offenen. */
export function getWeekHost(projects: Project[]): Project | undefined {
  const open = projects.filter((p) => !p.archived);
  const privates = open.filter((p) => p.domain === 'private');
  return privates.find((p) => p.id === 'proj-alltag') || privates[0] || open[0] || projects[0];
}

const toList = (id: string, name: string, entries: ShoppingEntry[]): ShoppingList => ({
  id,
  name,
  entries,
  openCount: entries.filter((e) => isOpenNow(e.item)).length
});

/**
 * Hat das Projekt eine eigene Einkaufsliste? Abschaltbar in den Projekteinstellungen.
 * Steht trotzdem noch etwas darauf, bleibt die Liste sichtbar, damit nichts verloren geht.
 */
export const hasCartList = (project: Project): boolean =>
  (project.enabledTabs || ['cart']).includes('cart') || projectItems(project).length > 0;

/** Wocheneinkauf zuerst, dann private und danach die übrigen Projekte mit Einkauf. */
export function buildShoppingLists(projects: Project[]): ShoppingList[] {
  // Auch aus archivierten Projekten: der Wocheneinkauf darf mit keinem Projekt verschwinden
  const week = projects.flatMap((p) =>
    (p.cart || [])
      .filter(isWeekItem)
      .map((item) => ({ item, projectId: p.id, listName: 'Wocheneinkauf' }))
  );
  const open = projects.filter((p) => !p.archived && hasCartList(p));
  const sorted = [...open.filter((p) => p.domain === 'private'), ...open.filter((p) => p.domain !== 'private')];
  return [
    toList(WEEK_LIST_ID, 'Wocheneinkauf', week),
    ...sorted.map((p) =>
      toList(
        p.id,
        p.name,
        projectItems(p).map((item) => ({ item, projectId: p.id, listName: p.name }))
      )
    )
  ];
}

/** Alle Läden, die schon einmal vergeben wurden, nach Häufigkeit. */
export function listStores(projects: Project[]): string[] {
  const count = new Map<string, number>();
  projects.forEach((p) =>
    (p.cart || []).forEach((c) => {
      const name = c.store?.trim();
      if (name) count.set(name, (count.get(name) || 0) + 1);
    })
  );
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de')).map(([name]) => name);
}

/** In welches Projekt ein Eintrag für diese Liste gehört. */
export function resolveListTarget(
  projects: Project[],
  listId: string
): { projectId: string; list?: 'week' } | null {
  if (listId === WEEK_LIST_ID) {
    const host = getWeekHost(projects);
    return host ? { projectId: host.id, list: 'week' } : null;
  }
  return projects.some((p) => p.id === listId) ? { projectId: listId } : null;
}

/** „2x Milch, Brot, 500 g Mehl“ ergibt drei Artikel. Kommas in Zahlen trennen nicht. */
export function parseQuickAdd(text: string): Array<{ title: string; quantity: string }> {
  return text
    .split(/\n|;|,(?!\d)/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => splitOfflineCartItem(part));
}

/** Verschiebt einen Artikel auf eine andere Liste. Menge, Preis und „Irgendwann“ bleiben. */
export function moveToList(projects: Project[], fromProjectId: string, cartId: string, listId: string): Project[] {
  const target = resolveListTarget(projects, listId);
  const source = projects.find((p) => p.id === fromProjectId)?.cart.find((c) => c.id === cartId);
  if (!target || !source) return projects;
  const { list: _list, ...rest } = source;
  const moved: CartItem = target.list ? { ...rest, list: target.list } : rest;
  return projects.map((p) => {
    if (p.id !== fromProjectId && p.id !== target.projectId) return p;
    const cart = p.cart.filter((c) => p.id !== fromProjectId || c.id !== cartId);
    return { ...p, cart: p.id === target.projectId ? [moved, ...cart] : cart };
  });
}
