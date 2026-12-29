import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, MoreHorizontal, Plus, Scale, Search, ShoppingCart, Trash2, X } from 'lucide-react';
import { FloatingWindow } from './FloatingWindow';
import { CartItem, Project } from '../../types';
import { resolveProjectThemeColors } from '../../config/brandConfig';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { ProcurementCheckPanel } from '../../plugins/procurementCheck';
import { triggerHapticFeedback } from '../../services/aiRouter';
import {
  buildShoppingLists,
  isOpenNow,
  listStores,
  parseQuickAdd,
  resolveListTarget,
  ShoppingEntry,
  WEEK_LIST_ID
} from '../../services/shopping';
import { useSoftList } from '../../hooks/useSoftList';
import { AiTouchedDot } from './AiTouchedDot';

export interface NewCartItem {
  title: string;
  quantity: string;
  price?: string;
  reason?: string;
  list?: 'week';
  later?: boolean;
  store?: string;
}

/** Wocheneinkauf (für den Laden) oder Merkliste (alles für später, nach Projekt) */
type CartMode = 'week' | 'merk';
const MERK_ID = 'merk';

interface CartViewProps {
  allProjects: Project[];
  /** Im Projekt geöffnet: nur diese Liste, ohne Auswahl. */
  fixedProjectId?: string;
  /** Liste, mit der die Ansicht aufgeht (z. B. nach einem Sprung von der KI). */
  initialListId?: string | null;
  searchQuery: string;
  /** Feste Läden aus den Einstellungen, stehen vorne */
  fixedStores?: string[];
  highlightedItemId: string | null;
  onToggleCartItem: (projectId: string, cartId: string) => void;
  onDeleteCartItem: (projectId: string, cartId: string) => void;
  onClearBoughtCartItems: (items: Array<{ projectId: string; cartId: string }>) => void;
  onRestoreCartItems: (projectId: string, items: CartItem[]) => void;
  onAddCartItems: (projectId: string, items: NewCartItem[]) => void;
  onUpdateCartItem: (projectId: string, cartId: string, patch: Partial<CartItem>) => void;
  onMoveCartItem: (fromProjectId: string, cartId: string, listId: string) => void;
  onConfirmRedDot: (
    projectId: string,
    section: 'tasks' | 'cart' | 'knowledge',
    itemId: string
  ) => void;
  onRegisterUndo?: (action: { message: string; undo: () => void }) => void;
}

const FIELD =
  'min-h-[44px] px-3.5 rounded-2xl text-base bg-[#14171D] text-[#F1F5F9] border border-white/10 placeholder-[#94A3B8] focus:outline-none focus:border-[#3B8B9E]';
const QUIET =
  'min-h-[44px] px-3.5 rounded-2xl text-sm font-semibold bg-[#1C2028] hover:bg-[#252A34] text-[#F1F5F9] border border-white/[0.07] flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer';

const formatDetails = (item: CartItem) => {
  const price = item.price ? (item.price.includes('€') ? item.price : `${item.price} €`) : '';
  const quantity = /^1\s*x?$/i.test(item.quantity.trim()) ? '' : item.quantity;
  return { price, quantity };
};

const ItemDetails: React.FC<{
  entry: ShoppingEntry;
  stores: string[];
  moveTargets: Array<{ id: string; name: string }>;
  onSave: (patch: Partial<CartItem>) => void;
  onMove: (listId: string) => void;
  onConfirm: () => void;
  onDelete: () => void;
}> = ({ entry: { item }, stores, moveTargets, onSave, onMove, onConfirm, onDelete }) => {
  const [title, setTitle] = useState(item.title);
  const [quantity, setQuantity] = useState(item.quantity);
  const [price, setPrice] = useState(item.price);
  const [store, setStore] = useState(item.store || '');
  const [note, setNote] = useState(item.note || '');
  const [newStoreOpen, setNewStoreOpen] = useState(false);
  const [checkOpen, setCheckOpen] = useState(false);
  const changed =
    title.trim() !== item.title ||
    quantity.trim() !== item.quantity ||
    price.trim() !== item.price ||
    store.trim() !== (item.store || '') ||
    note.trim() !== (item.note || '').trim();
  const storeChoices = Array.from(new Set([...stores, ...(item.store ? [item.store] : [])]));

  return (
    <div className="px-3.5 pb-3.5 pt-1 space-y-2.5">
      {item.aiTouched && (
        <button type="button" onClick={onConfirm} className={`${QUIET} w-full`}>
          <AiTouchedDot className="w-2 h-2" />
          <span>Passt so</span>
        </button>
      )}
      <input
        type="text"
        data-testid="cart-edit-title"
        aria-label="Artikel"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className={`${FIELD} w-full`}
      />
      <div className="flex gap-2">
        <input
          type="text"
          data-testid="cart-edit-quantity"
          aria-label="Menge"
          placeholder="Menge"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          className={`${FIELD} flex-1 min-w-0`}
        />
        <input
          type="text"
          data-testid="cart-edit-price"
          aria-label="Preis"
          placeholder="Preis"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className={`${FIELD} flex-1 min-w-0`}
        />
      </div>
      <div className="space-y-1.5">
        <span className="block px-1 text-sm font-semibold text-[#94A3B8]">Laden</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Laden">
          {storeChoices.map((name) => (
            <button
              key={name}
              type="button"
              data-testid="cart-edit-store"
              aria-pressed={store === name}
              onClick={() => setStore(store === name ? '' : name)}
              className={`min-h-[44px] max-w-full px-3.5 rounded-2xl text-sm font-semibold border truncate active:scale-95 transition cursor-pointer ${
                store === name
                  ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                  : 'bg-[#14171D] text-[#CBD5E1] border-white/10'
              }`}
            >
              {name}
            </button>
          ))}
          {newStoreOpen ? (
            <input
              type="text"
              data-testid="cart-edit-store-new"
              aria-label="Neuer Laden"
              placeholder="Laden"
              autoFocus
              value={storeChoices.includes(store) ? '' : store}
              onChange={(e) => setStore(e.target.value)}
              className={`${FIELD} w-36 min-w-0`}
            />
          ) : (
            <button
              type="button"
              data-testid="cart-edit-store-add"
              aria-label="Neuen Laden eintragen"
              onClick={() => setNewStoreOpen(true)}
              className="w-11 min-h-[44px] rounded-2xl border border-white/10 bg-[#14171D] text-[#CBD5E1] flex items-center justify-center active:scale-95 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <label className="block space-y-1.5">
        <span className="block px-1 text-sm font-semibold text-[#94A3B8]">Info</span>
        <textarea
          data-testid="cart-edit-note"
          rows={2}
          placeholder="z. B. die kleinen im Angebot"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={`${FIELD} w-full py-2.5 resize-none`}
        />
      </label>
      {changed && title.trim() && (
        <button
          type="button"
          data-testid="cart-edit-save"
          onClick={() =>
            onSave({
              title: title.trim(),
              quantity: quantity.trim() || '1x',
              price: price.trim(),
              store: store.trim() || undefined,
              note: note.trim() ? note.trim() : undefined
            })
          }
          className="w-full min-h-[44px] rounded-2xl text-sm font-bold text-white border border-[#3B8B9E]/40 active:scale-95 transition cursor-pointer"
          style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
        >
          Speichern
        </button>
      )}
      <div className="grid grid-cols-2 gap-2">
        {!item.completed && (
          <button
            type="button"
            data-testid="cart-item-later"
            onClick={() => onSave({ later: item.later ? undefined : true })}
            className={QUIET}
          >
            {item.later ? 'Jetzt kaufen' : 'Irgendwann'}
          </button>
        )}
        <button type="button" data-testid="cart-delete-item-btn" onClick={onDelete} className={QUIET}>
          <Trash2 className="w-4 h-4 text-[#94A3B8]" aria-hidden="true" />
          <span>Löschen</span>
        </button>
      </div>
      {moveTargets.length > 0 && (
        <select
          data-testid="cart-item-move"
          aria-label="Auf andere Liste"
          value=""
          onChange={(e) => e.target.value && onMove(e.target.value)}
          className={`${FIELD} w-full text-sm cursor-pointer`}
        >
          <option value="">Auf andere Liste …</option>
          {moveTargets.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      )}
      {!item.completed && (
        <button
          type="button"
          aria-expanded={checkOpen}
          onClick={() => setCheckOpen((v) => !v)}
          className={`${QUIET} w-full`}
        >
          <Scale className="w-4 h-4 text-[#3B8B9E]" aria-hidden="true" />
          <span>{checkOpen ? 'Vergleich schließen' : 'Beschaffungs-Check'}</span>
        </button>
      )}
      {checkOpen && <ProcurementCheckPanel title={item.title} customCheck={item.procurementCheck} />}
    </div>
  );
};

/** Ein Abschnitt der Liste: Laden im Wocheneinkauf, Projekt in der Merkliste. */
interface Group {
  key: string;
  title: string;
  color?: string;
  entries: ShoppingEntry[];
}

const NO_STORE = 'Egal wo';

/**
 * Einkauf: oben nur Wocheneinkauf und Merkliste. Der Wocheneinkauf ist die Liste für den Laden,
 * nach Laden sortiert, sobald ein Artikel einen hat. Die Merkliste sammelt alles aus den
 * Projekten mit Einkauf, nach Projekt. Antippen macht blass, „Einkauf fertig“ räumt weg.
 */
export const CartView: React.FC<CartViewProps> = ({
  allProjects,
  fixedProjectId,
  initialListId,
  searchQuery,
  fixedStores,
  highlightedItemId,
  onToggleCartItem,
  onDeleteCartItem,
  onClearBoughtCartItems,
  onRestoreCartItems,
  onAddCartItems,
  onUpdateCartItem,
  onMoveCartItem,
  onConfirmRedDot,
  onRegisterUndo
}) => {
  const sectionRef = useSoftList<HTMLElement>();
  const listRef = useSoftList<HTMLDivElement>();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lists = useMemo(() => buildShoppingLists(allProjects), [allProjects]);
  const weekList = lists[0];
  const projectLists = lists.filter((l) => l.id !== WEEK_LIST_ID);
  const stores = useMemo(
    () => Array.from(new Set([...(fixedStores || []), ...listStores(allProjects)])),
    [allProjects, fixedStores]
  );
  const startMode = (): CartMode => {
    if (initialListId) return initialListId === WEEK_LIST_ID ? 'week' : 'merk';
    if (weekList?.openCount) return 'week';
    return projectLists.some((l) => l.openCount > 0) ? 'merk' : 'week';
  };
  const [mode, setMode] = useState<CartMode>(startMode);
  const [merkTargetId, setMerkTargetId] = useState<string | null>(
    initialListId && initialListId !== WEEK_LIST_ID ? initialListId : null
  );
  const [draft, setDraft] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [addStore, setAddStore] = useState('');
  const [query, setQuery] = useState('');
  /** Merkliste: nur ein Projekt zeigen */
  const [projectFilter, setProjectFilter] = useState<string | null>(null);
  const [laterOpen, setLaterOpen] = useState(false);
  const [openItemId, setOpenItemId] = useState<string | null>(null);
  /** Frisch Angetipptes bleibt kurz an seinem Platz, damit nichts unter dem Finger wegrutscht. */
  const [fresh, setFresh] = useState<string[]>([]);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  useEffect(() => {
    if (!initialListId || fixedProjectId) return;
    setMode(initialListId === WEEK_LIST_ID ? 'week' : 'merk');
    if (initialListId !== WEEK_LIST_ID) setMerkTargetId(initialListId);
  }, [initialListId, fixedProjectId]);

  const fixedList = fixedProjectId ? lists.find((l) => l.id === fixedProjectId) : undefined;
  const isMerk = !fixedProjectId && mode === 'merk';
  // Neues in der Merkliste landet beim zuletzt gewählten Projekt, sonst beim ersten privaten
  const merkTarget =
    projectLists.find((l) => l.id === merkTargetId) ||
    projectLists.find((l) => allProjects.find((p) => p.id === l.id)?.domain === 'private') ||
    projectLists[0];
  const addListId = fixedProjectId || (isMerk ? merkTarget?.id : WEEK_LIST_ID);
  const homeListId = fixedProjectId || (isMerk ? null : WEEK_LIST_ID);

  const needle = (query || searchQuery).trim().toLowerCase();
  const shownProjectLists = projectLists.filter((l) => !projectFilter || l.id === projectFilter);
  const source = fixedProjectId
    ? fixedList?.entries || []
    : isMerk
      ? shownProjectLists.flatMap((l) => l.entries)
      : weekList?.entries || [];
  const entries = source.filter((e) => !needle || e.item.title.toLowerCase().includes(needle));
  const settled = (e: ShoppingEntry) => e.item.completed && !fresh.includes(e.item.id);
  const now = entries.filter((e) => e.item.completed || isOpenNow(e.item));
  const active = now.filter((e) => !settled(e));
  const done = now.filter(settled);
  const later = entries.filter((e) => !e.item.completed && e.item.later);
  const bought = entries.filter((e) => e.item.completed);
  const openCount = entries.filter((e) => isOpenNow(e.item)).length;
  const showLater = laterOpen || later.some((e) => e.item.id === highlightedItemId);

  const projectColor = (projectId: string) => {
    const project = allProjects.find((p) => p.id === projectId);
    return project ? resolveProjectThemeColors(project, project.domain).primary : DESIGN_TOKENS.neptune.highlight;
  };

  /** Merkliste nach Projekt; sonst nach Laden, sobald ein offener Artikel einen hat */
  const groups: Group[] = (() => {
    if (isMerk) {
      return shownProjectLists
        .map((l) => ({
          key: l.id,
          title: l.name,
          color: projectColor(l.id),
          entries: active.filter((e) => e.projectId === l.id)
        }))
        .filter((g) => g.entries.length > 0);
    }
    if (!active.some((e) => e.item.store)) return [{ key: 'alle', title: '', entries: active }];
    const named = Array.from(new Set(active.map((e) => e.item.store || '').filter(Boolean)));
    return [
      ...named.map((name) => ({ key: name, title: name, entries: active.filter((e) => e.item.store === name) })),
      { key: NO_STORE, title: NO_STORE, entries: active.filter((e) => !e.item.store) }
    ].filter((g) => g.entries.length > 0);
  })();

  const add = (later: boolean) => {
    const target = addListId ? resolveListTarget(allProjects, addListId) : null;
    const items = parseQuickAdd(draft);
    if (!target || items.length === 0) return;
    triggerHapticFeedback(10);
    onAddCartItems(
      target.projectId,
      items.map((it) => ({
        ...it,
        ...(addStore ? { store: addStore } : {}),
        ...(target.list ? { list: target.list } : {}),
        ...(later ? { later: true } : {})
      }))
    );
    setDraft('');
    setAddStore('');
    setAddOpen(false);
    if (later) setLaterOpen(true);
  };

  const toggle = ({ item, projectId }: ShoppingEntry) => {
    triggerHapticFeedback(15);
    if (!item.completed) {
      setFresh((prev) => [...prev, item.id]);
      timers.current.push(
        window.setTimeout(() => setFresh((prev) => prev.filter((id) => id !== item.id)), 900)
      );
    }
    onToggleCartItem(projectId, item.id);
  };

  const remove = ({ item, projectId }: ShoppingEntry) => {
    setOpenItemId(null);
    onDeleteCartItem(projectId, item.id);
    onRegisterUndo?.({
      message: `„${item.title}“ gelöscht`,
      undo: () => onRestoreCartItems(projectId, [item])
    });
  };

  const move = ({ item, projectId, listName }: ShoppingEntry, targetId: string) => {
    const target = lists.find((l) => l.id === targetId);
    const backId = item.list === 'week' ? 'week' : projectId;
    const landsIn = resolveListTarget(allProjects, targetId)?.projectId;
    if (!target || !landsIn) return;
    setOpenItemId(null);
    onMoveCartItem(projectId, item.id, targetId);
    onRegisterUndo?.({
      message: `„${item.title}“ auf ${target.name}, vorher ${listName}`,
      undo: () => onMoveCartItem(landsIn, item.id, backId)
    });
  };

  const finish = () => {
    const snapshot = new Map<string, CartItem[]>();
    bought.forEach((e) => snapshot.set(e.projectId, [...(snapshot.get(e.projectId) || []), e.item]));
    triggerHapticFeedback(15);
    onClearBoughtCartItems(bought.map((e) => ({ projectId: e.projectId, cartId: e.item.id })));
    onRegisterUndo?.({
      message: `Einkauf fertig, ${bought.length} weggeräumt`,
      undo: () => snapshot.forEach((items, projectId) => onRestoreCartItems(projectId, items))
    });
  };

  const renderRow = (entry: ShoppingEntry) => {
    const { item, projectId } = entry;
    const { price, quantity } = formatDetails(item);
    const isOpen = openItemId === item.id;
    // Laden steht nur dabei, wo die Liste nicht schon danach sortiert ist
    const shownStore = isMerk ? item.store : '';
    return (
      <div
        key={`${projectId}-${item.id}`}
        id={`item-card-${item.id}`}
        className={`rounded-2xl border transition-colors duration-300 overflow-hidden ${
          highlightedItemId === item.id ? 'ring-2 ring-[#3B8B9E]' : ''
        }`}
        style={{ backgroundColor: DESIGN_TOKENS.surface, borderColor: DESIGN_TOKENS.borderSubtle }}
      >
        <div className="flex items-center">
          <button
            type="button"
            role="checkbox"
            aria-checked={item.completed}
            aria-label={`${item.title}${item.completed ? ', gekauft' : ''}`}
            data-testid="cart-item-toggle"
            onClick={() => toggle(entry)}
            className={`flex-1 min-w-0 min-h-[56px] pl-3.5 pr-1 py-2 flex items-center gap-3 text-left cursor-pointer transition-opacity duration-300 ${
              item.completed ? 'opacity-45' : ''
            }`}
          >
            <span
              className="w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors"
              style={{
                borderColor: item.completed ? DESIGN_TOKENS.toggleSageLight : '#3B8B9E',
                backgroundColor: item.completed ? DESIGN_TOKENS.toggleSage : 'transparent'
              }}
              aria-hidden="true"
            >
              {item.completed && <Check className="w-4 h-4 text-white" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-base font-semibold text-[#F1F5F9] leading-snug">
                <span className="min-w-0 break-words">{item.title}</span>
                {item.aiTouched && <AiTouchedDot />}
              </span>
              {item.note && (
                <span data-testid="cart-item-note" className="block text-sm text-[#CBD5E1] leading-snug break-words">
                  {item.note}
                </span>
              )}
              {(quantity || price || shownStore) && (
                <span className="block text-sm text-[#94A3B8]">
                  {[quantity, price, shownStore].filter(Boolean).join(' · ')}
                </span>
              )}
            </span>
          </button>
          {item.later && !item.completed && (
            <button
              type="button"
              data-testid="cart-item-now"
              aria-label={`„${item.title}“ jetzt kaufen`}
              onClick={() => onUpdateCartItem(projectId, item.id, { later: undefined })}
              className="min-h-[44px] px-3 rounded-2xl text-sm font-semibold text-[#3B8B9E] shrink-0 cursor-pointer"
            >
              Jetzt
            </button>
          )}
          <button
            type="button"
            data-testid="cart-item-more"
            aria-label={`Mehr zu „${item.title}“`}
            aria-expanded={isOpen}
            onClick={() => setOpenItemId(isOpen ? null : item.id)}
            className="w-11 h-11 mr-1.5 flex items-center justify-center text-[#94A3B8] shrink-0 cursor-pointer"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
        {isOpen && (
          <ItemDetails
            entry={entry}
            stores={stores}
            moveTargets={lists.filter((l) => l.id !== (item.list === 'week' ? 'week' : projectId))}
            onSave={(patch) => {
              onUpdateCartItem(projectId, item.id, patch);
              setOpenItemId(null);
            }}
            onMove={(targetId) => move(entry, targetId)}
            onConfirm={() => onConfirmRedDot(projectId, 'cart', item.id)}
            onDelete={() => remove(entry)}
          />
        )}
      </div>
    );
  };

  const modes: Array<{ id: CartMode; label: string; testId: string }> = [
    { id: 'week', label: 'Wocheneinkauf', testId: `cart-list-${WEEK_LIST_ID}` },
    { id: 'merk', label: 'Merkliste', testId: `cart-list-${MERK_ID}` }
  ];

  return (
    <section ref={sectionRef} data-testid="cart-view" className="space-y-3.5">
      {!fixedProjectId && (
        <div
          className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#101318] border border-white/[0.05]"
          role="group"
          aria-label="Liste wählen"
        >
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              data-testid={m.testId}
              aria-pressed={mode === m.id}
              onClick={() => {
                setMode(m.id);
                setOpenItemId(null);
                setLaterOpen(false);
              }}
              className={`min-h-[44px] px-3 rounded-xl text-[15px] font-semibold active:scale-95 transition cursor-pointer ${
                mode === m.id ? 'text-white' : 'text-[#94A3B8]'
              }`}
              style={mode === m.id ? { backgroundColor: DESIGN_TOKENS.neptune.base } : undefined}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-5 h-5 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            data-testid="cart-search"
            aria-label="In der Liste suchen"
            placeholder="Suchen"
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={`${FIELD} w-full min-h-[48px] pl-11 ${query ? 'pr-11' : ''}`}
          />
          {query && (
            <button
              type="button"
              data-testid="cart-search-clear"
              aria-label="Suche leeren"
              onClick={() => setQuery('')}
              className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-[#94A3B8] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {addListId && (
          <button
            type="button"
            data-testid="cart-add-open"
            aria-label="Artikel hinzufügen"
            onClick={() => {
              if (isMerk && projectFilter) setMerkTargetId(projectFilter);
              setAddOpen(true);
            }}
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-md active:scale-95 transition shrink-0 cursor-pointer"
            style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
          >
            <Plus className="w-6 h-6" />
          </button>
        )}
      </div>

      {isMerk && projectLists.length > 1 && (
        <div
          data-testid="cart-filter"
          role="group"
          aria-label="Nach Projekt filtern"
          className="-mx-1 px-1 flex gap-2 overflow-x-auto no-scrollbar"
        >
          {[{ id: null as string | null, name: 'Alle', count: 0 }, ...projectLists.map((l) => ({ id: l.id as string | null, name: l.name, count: l.openCount }))].map((f) => (
            <button
              key={f.id || 'alle'}
              type="button"
              data-testid={f.id ? `cart-filter-${f.id}` : 'cart-filter-all'}
              aria-pressed={projectFilter === f.id}
              onClick={() => setProjectFilter(f.id)}
              className={`min-h-[40px] px-3.5 rounded-full text-sm font-semibold flex items-center gap-2 shrink-0 border transition cursor-pointer ${
                projectFilter === f.id
                  ? 'text-white border-transparent'
                  : 'text-[#CBD5E1] bg-[#1C2028] border-white/[0.07]'
              }`}
              style={projectFilter === f.id ? { backgroundColor: DESIGN_TOKENS.neptune.base } : undefined}
            >
              {f.id && (
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: projectColor(f.id) }} aria-hidden="true" />
              )}
              <span className="whitespace-nowrap">{f.name}</span>
              {f.id && f.count > 0 && <span className="text-xs text-[#94A3B8]">{f.count}</span>}
            </button>
          ))}
        </div>
      )}

      <FloatingWindow
        open={addOpen && Boolean(addListId)}
        title={isMerk ? 'Für später merken' : fixedProjectId ? 'Neuer Artikel' : 'Fehlt im Wocheneinkauf'}
        subtitle="Mehreres geht mit Komma, zum Beispiel „2 Milch, Brot“."
        icon={<ShoppingCart className="w-5 h-5 text-[#3B8B9E]" />}
        testId="cart-add-window"
        onClose={() => {
          setAddOpen(false);
          setDraft('');
          setAddStore('');
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add(false);
          }}
          className="space-y-3"
        >
          <input
            ref={inputRef}
            type="text"
            autoFocus
            data-testid="cart-add-input"
            aria-label="Was fehlt?"
            placeholder="Was fehlt?"
            enterKeyHint="done"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className={`${FIELD} w-full min-h-[52px]`}
          />
          {isMerk && projectLists.length > 1 && (
            <select
              data-testid="cart-add-project"
              aria-label="Für welches Projekt"
              value={merkTarget?.id || ''}
              onChange={(e) => setMerkTargetId(e.target.value)}
              className={`${FIELD} w-full text-sm cursor-pointer`}
            >
              {projectLists.map((l) => (
                <option key={l.id} value={l.id}>
                  Für {l.name}
                </option>
              ))}
            </select>
          )}
          {stores.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#94A3B8]">Laden (freiwillig)</div>
              <div className="flex flex-wrap gap-2" data-testid="cart-add-stores">
                {stores.map((name) => (
                  <button
                    key={name}
                    type="button"
                    data-testid="cart-add-store"
                    aria-pressed={addStore === name}
                    onClick={() => setAddStore(addStore === name ? '' : name)}
                    className={`min-h-[40px] px-3.5 rounded-full text-sm font-semibold border transition cursor-pointer ${
                      addStore === name ? 'text-white border-transparent' : 'text-[#CBD5E1] bg-[#14171D] border-white/10'
                    }`}
                    style={addStore === name ? { backgroundColor: DESIGN_TOKENS.neptune.base } : undefined}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="submit"
              data-testid="cart-add-now"
              disabled={!draft.trim()}
              className="min-h-[48px] rounded-2xl text-sm font-bold text-white border border-[#3B8B9E]/40 active:scale-95 transition disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
            >
              Jetzt kaufen
            </button>
            <button
              type="button"
              data-testid="cart-add-later"
              disabled={!draft.trim()}
              onClick={() => add(true)}
              className={`${QUIET} disabled:opacity-40`}
            >
              Irgendwann
            </button>
          </div>
        </form>
      </FloatingWindow>

      <div ref={listRef} className="space-y-2" data-testid="cart-now" data-list={homeListId || MERK_ID}>
        {groups.map((g) => (
          // Ein Rahmen je Laden oder Projekt; ohne Überschrift bleibt es eine schlichte Liste
          <div
            key={g.key}
            className={g.title ? 'rounded-3xl border p-2.5 space-y-2' : 'space-y-2'}
            style={g.title ? { borderColor: g.color ? `${g.color}80` : 'rgba(255,255,255,0.14)' } : undefined}
          >
            {g.title && (
              <h3
                data-testid="cart-group"
                className="flex items-center gap-2 px-1.5 pt-0.5 text-[15px] font-bold text-[#F1F5F9]"
              >
                {g.color && (
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: g.color }} aria-hidden="true" />
                )}
                <span className="min-w-0 truncate">{g.title}</span>
              </h3>
            )}
            {g.entries.map(renderRow)}
          </div>
        ))}
        {done.map(renderRow)}
        {now.length === 0 && (
          <p data-testid="cart-empty" className="px-1 text-[15px] text-[#94A3B8]">
            {isMerk
              ? 'Nichts gemerkt. Tipp oben ein, was du irgendwann brauchst.'
              : 'Nichts offen. Tipp oben ein, was fehlt, auch mehreres mit Komma.'}
          </p>
        )}
      </div>
      {now.length > 0 && (
        <p data-testid="cart-open-count" className="px-1 text-right text-sm text-[#94A3B8]">
          {openCount} offen
        </p>
      )}

      {bought.length > 0 && (
        <button
          type="button"
          data-testid="cart-finish"
          onClick={finish}
          className="w-full min-h-[48px] rounded-2xl text-[15px] font-bold text-white border border-[#3B8B9E]/40 active:scale-95 transition cursor-pointer"
          style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
        >
          Einkauf fertig
        </button>
      )}

      {later.length > 0 && (
        <div className="space-y-2">
          <button
            type="button"
            data-testid="cart-later-toggle"
            aria-expanded={showLater}
            onClick={() => setLaterOpen((v) => !v)}
            className="w-full min-h-[44px] px-1 flex items-center gap-2 text-left text-base font-bold text-[#CBD5E1] cursor-pointer"
          >
            <ChevronDown
              className={`w-4 h-4 text-[#3B8B9E] transition-transform ${showLater ? '' : '-rotate-90'}`}
              aria-hidden="true"
            />
            <span>Irgendwann · {later.length}</span>
          </button>
          {showLater && (
            <div data-testid="cart-later" className="space-y-2">
              {later.map(renderRow)}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
