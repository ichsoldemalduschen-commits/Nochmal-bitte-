import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Edit3,
  MoreVertical,
  Plus,
  Scale,
  Search,
  Settings,
  ShoppingCart,
  Trash2,
  X
} from 'lucide-react';
import { CartItem, Project } from '../../types';
import { findPrivateDefaultProject, resolveProjectThemeColors } from '../../config/brandConfig';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { ProcurementCheckPanel } from '../../plugins/procurementCheck';
import { triggerHapticFeedback } from '../../services/aiRouter';
import { useSoftList } from '../../hooks/useSoftList';
import { AiTouchedDot } from './AiTouchedDot';

interface CartViewProps {
  activeProject: Project;
  allProjects: Project[];
  /** Vorauswahl in der Projektansicht; ohne Angabe werden alle Projekte gezeigt. */
  initialProjectFilter?: string;
  searchQuery: string;
  highlightedItemId: string | null;
  compact?: boolean;
  onToggleCartItem: (projectId: string, cartId: string) => void;
  onDeleteCartItem: (projectId: string, cartId: string) => void;
  onClearBoughtCartItems?: (items: Array<{ projectId: string; cartId: string }>) => void;
  onRestoreCartItems?: (projectId: string, items: CartItem[]) => void;
  onAddCartItems: (
    projectId: string,
    items: Array<{ title: string; quantity: string; price?: string; reason?: string }>
  ) => void;
  onUpdateCartItem?: (projectId: string, cartId: string, patch: Partial<CartItem>) => void;
  onMoveCartItem?: (fromProjectId: string, toProjectId: string, cartId: string) => void;
  onConfirmRedDot: (
    projectId: string,
    section: 'tasks' | 'cart' | 'knowledge',
    itemId: string
  ) => void;
  onOpenSettings?: () => void;
  onNotify: (msg: string) => void;
  onRegisterUndo?: (action: { message: string; undo: () => void }) => void;
  onConfigMissing?: (msg: string) => void;
}

export const CartView: React.FC<CartViewProps> = ({
  activeProject,
  allProjects,
  initialProjectFilter = 'ALL',
  searchQuery,
  highlightedItemId: _highlightedItemId,
  compact = false,
  onToggleCartItem,
  onDeleteCartItem,
  onClearBoughtCartItems,
  onRestoreCartItems,
  onAddCartItems,
  onUpdateCartItem,
  onMoveCartItem,
  onConfirmRedDot,
  onOpenSettings,
  onNotify,
  onRegisterUndo,
  onConfigMissing: _onConfigMissing
}) => {
  const sectionRef = useSoftList<HTMLElement>();
  const listRef = useSoftList<HTMLDivElement>();
  const [isAddingCart, setIsAddingCart] = useState(false);
  const [newCartTitle, setNewCartTitle] = useState('');
  const [newCartQty, setNewCartQty] = useState('1x');
  const [newCartPrice, setNewCartPrice] = useState('');
  const [newCartTarget, setNewCartTarget] = useState('');
  const [cartProjectFilter, setCartProjectFilter] = useState<string>(initialProjectFilter);
  const [cartCategoryFilter, setCartCategoryFilter] = useState<'ALL' | 'open' | 'completed'>('ALL');
  const [cartFilterOpen, setCartFilterOpen] = useState(false);
  const [localSearchQuery, setLocalSearchQuery] = useState('');
  const [cartMenuOpen, setCartMenuOpen] = useState(false);
  const cartMenuRef = useRef<HTMLDivElement | null>(null);
  const [editingCartId, setEditingCartId] = useState<string | null>(null);
  const [editCartTitle, setEditCartTitle] = useState('');
  const [editCartQty, setEditCartQty] = useState('');
  const [editCartPrice, setEditCartPrice] = useState('');
  const [openProcurements, setOpenProcurements] = useState<Record<string, boolean>>({});
  const [expandedActionCards, setExpandedActionCards] = useState<Record<string, boolean>>({});
  const [glowItemId, setGlowItemId] = useState<string | null>(null);
  const [confirmClearBoughtOpen, setConfirmClearBoughtOpen] = useState(false);

  useEffect(() => {
    if (!cartMenuOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (cartMenuRef.current && !cartMenuRef.current.contains(e.target as Node)) {
        setCartMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCartMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [cartMenuOpen]);

  const effectiveSearch = (localSearchQuery || searchQuery).trim().toLowerCase();

  const toggleActionCard = (id: string) => {
    triggerHapticFeedback(10);
    setExpandedActionCards((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const activeProjectsList = useMemo(
    () =>
      allProjects.length > 0
        ? allProjects.filter((p) => !p.archived)
        : activeProject
          ? [activeProject]
          : [],
    [allProjects, activeProject]
  );

  // In der Gesamtansicht nie still in ein Projekt legen: ohne Auswahl gehört es zu Privat
  const addTargetId =
    cartProjectFilter !== 'ALL'
      ? cartProjectFilter
      : newCartTarget || findPrivateDefaultProject(activeProjectsList)?.id || activeProject.id;

  const displayedCart = useMemo(() => {
    const items: Array<CartItem & { originProjectId: string; originProjectName: string }> =
      activeProjectsList.flatMap((p) =>
        p.cart.map((c) => ({
          ...c,
          originProjectId: p.id,
          originProjectName: p.name
        }))
      );

    return items
      .filter((c) => {
        if (cartProjectFilter !== 'ALL' && c.originProjectId !== cartProjectFilter) {
          return false;
        }
        if (cartCategoryFilter === 'open' && c.completed) return false;
        if (cartCategoryFilter === 'completed' && !c.completed) return false;
        if (effectiveSearch && !c.title.toLowerCase().includes(effectiveSearch)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => Number(a.completed) - Number(b.completed));
  }, [activeProjectsList, cartProjectFilter, cartCategoryFilter, effectiveSearch]);

  const boughtItemsInView = useMemo(
    () => displayedCart.filter((c) => c.completed),
    [displayedCart]
  );

  useEffect(() => {
    if (boughtItemsInView.length === 0 && confirmClearBoughtOpen) {
      setConfirmClearBoughtOpen(false);
    }
  }, [boughtItemsInView.length, confirmClearBoughtOpen]);

  const handleSoftToggle = (e: React.MouseEvent, item: CartItem & { originProjectId: string }) => {
    e.stopPropagation();
    triggerHapticFeedback(15);

    if (!item.completed) {
      // 400-500ms soft glow before re-sorting
      setGlowItemId(item.id);
      setTimeout(() => {
        onToggleCartItem(item.originProjectId, item.id);
        setGlowItemId(null);
        onRegisterUndo?.({
          message: `„${item.title}“ besorgt`,
          undo: () => onToggleCartItem(item.originProjectId, item.id)
        });
      }, 450);
    } else {
      onToggleCartItem(item.originProjectId, item.id);
      onRegisterUndo?.({
        message: `„${item.title}“ wieder offen`,
        undo: () => onToggleCartItem(item.originProjectId, item.id)
      });
    }
  };

  const handleDeleteWithUndo = (
    item: CartItem & { originProjectId: string; originProjectName?: string }
  ) => {
    const { originProjectId, originProjectName: _opn, ...rawCartItem } = item;
    triggerHapticFeedback(12);
    onDeleteCartItem(originProjectId, item.id);
    onRegisterUndo?.({
      message: `„${item.title}“ gelöscht`,
      undo: () => {
        if (onRestoreCartItems) {
          onRestoreCartItems(originProjectId, [rawCartItem]);
        } else {
          onAddCartItems(originProjectId, [
            {
              title: rawCartItem.title,
              quantity: rawCartItem.quantity,
              price: rawCartItem.price,
              reason: rawCartItem.changeReason
            }
          ]);
        }
        onNotify('Artikel wiederhergestellt.');
      }
    });
    onNotify('Artikel entfernt.');
  };

  const handleConfirmClearBought = () => {
    if (boughtItemsInView.length === 0) {
      setConfirmClearBoughtOpen(false);
      return;
    }
    const snapshotByProject = new Map<string, CartItem[]>();
    const targets: Array<{ projectId: string; cartId: string }> = [];
    for (const item of boughtItemsInView) {
      const { originProjectId, originProjectName: _opn, ...rawCartItem } = item;
      const list = snapshotByProject.get(originProjectId) || [];
      list.push(rawCartItem);
      snapshotByProject.set(originProjectId, list);
      targets.push({ projectId: originProjectId, cartId: item.id });
    }

    if (onClearBoughtCartItems) {
      onClearBoughtCartItems(targets);
    } else {
      for (const t of targets) {
        onDeleteCartItem(t.projectId, t.cartId);
      }
    }
    setConfirmClearBoughtOpen(false);
    triggerHapticFeedback(15);

    const removedCount = targets.length;
    onRegisterUndo?.({
      message: `${removedCount} erledigte Artikel entfernt`,
      undo: () => {
        snapshotByProject.forEach((itemsToRestore, projId) => {
          if (onRestoreCartItems) {
            onRestoreCartItems(projId, itemsToRestore);
          } else {
            onAddCartItems(
              projId,
              itemsToRestore.map((it) => ({
                title: it.title,
                quantity: it.quantity,
                price: it.price,
                reason: it.changeReason
              }))
            );
          }
        });
        onNotify(`${removedCount} Artikel wiederhergestellt.`);
      }
    });
    onNotify(`${removedCount} erledigte Artikel entfernt.`);
  };

  const totalOpenAllProjects = activeProjectsList
    .flatMap((p) => p.cart || [])
    .filter((c) => !c.completed).length;

  const hasActiveStatusOrSearch =
    cartCategoryFilter !== 'ALL' || Boolean(localSearchQuery.trim());

  return (
    <section ref={sectionRef} className="space-y-3.5">
      {/* Sektions-Kopf mit Filter/Suche, +, und ⋮-Menü (inkl. Erledigte entfernen) */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShoppingCart className="w-[18px] h-[18px] text-[#3B8B9E] shrink-0" />
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#F1F5F9] tracking-wide leading-tight">
              Einkaufswagen
            </h3>
            <span data-testid="cart-open-count" className="text-xs text-[#94A3B8]">
              {displayedCart.filter((c) => !c.completed).length} offen
            </span>
          </div>
        </div>

        <div ref={cartMenuRef} className="relative flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="cart-filter-toggle-btn"
            aria-label="Filter und Suche öffnen"
            aria-expanded={cartFilterOpen}
            title="Filter & Suche"
            onClick={() => setCartFilterOpen((v) => !v)}
            className={`w-11 h-11 min-h-[44px] min-w-[44px] rounded-2xl border flex items-center justify-center transition active:scale-95 cursor-pointer ${
              cartFilterOpen || hasActiveStatusOrSearch
                ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                : 'bg-[#1C2028] hover:bg-[#252A34] text-[#3B8B9E] border-white/[0.07]'
            }`}
          >
            <Search className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={() => setIsAddingCart((v) => !v)}
            className={`w-11 h-11 min-h-[44px] min-w-[44px] rounded-2xl border flex items-center justify-center transition active:scale-95 cursor-pointer ${
              isAddingCart
                ? 'bg-[#0F4C5C] text-white border-[#3B8B9E]/50'
                : 'bg-[#1C2028] hover:bg-[#252A34] text-[#3B8B9E] border-white/[0.07]'
            }`}
            aria-label="Artikel hinzufügen"
            title="Artikel hinzufügen"
          >
            <Plus className={`w-[18px] h-[18px] ${isAddingCart ? 'text-white' : 'text-[#3B8B9E]'}`} />
          </button>

          <button
            type="button"
            data-testid="cart-more-menu-btn"
            aria-label="Einkaufswagen-Aktionen"
            aria-expanded={cartMenuOpen}
            title="Weitere Aktionen"
            onClick={() => setCartMenuOpen((v) => !v)}
            className={`w-11 h-11 min-h-[44px] min-w-[44px] rounded-2xl border flex items-center justify-center transition active:scale-95 cursor-pointer ${
              cartMenuOpen
                ? 'bg-[#252A34] text-white border-white/20'
                : 'bg-[#1C2028] hover:bg-[#252A34] text-[#94A3B8] hover:text-white border-white/[0.07]'
            }`}
          >
            <MoreVertical className="w-[18px] h-[18px]" />
          </button>

          {cartMenuOpen && (
            <div
              role="menu"
              data-testid="cart-more-menu"
              aria-label="Einkaufswagen-Aktionen"
              className="absolute right-0 top-12 z-40 w-60 p-1.5 rounded-2xl bg-[#1C2028] border border-white/10 shadow-2xl space-y-1 animate-fadeIn"
            >
              <button
                type="button"
                role="menuitem"
                data-testid="cart-clear-bought-btn"
                disabled={boughtItemsInView.length === 0}
                onClick={() => {
                  triggerHapticFeedback(10);
                  setCartMenuOpen(false);
                  setConfirmClearBoughtOpen(true);
                }}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl text-xs font-semibold text-left flex items-center gap-2.5 hover:bg-[#EF4444]/10 text-[#EF4444] disabled:text-[#94A3B8]/50 disabled:hover:bg-transparent disabled:pointer-events-none active:scale-95 transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>Erledigte entfernen ({boughtItemsInView.length})</span>
              </button>

              {onOpenSettings && (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="cart-menu-settings-btn"
                  onClick={() => {
                    setCartMenuOpen(false);
                    onOpenSettings();
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl text-xs font-semibold text-left flex items-center gap-2.5 hover:bg-[#252A34] text-[#94A3B8] hover:text-[#F1F5F9] active:scale-95 transition cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-[#3B8B9E] shrink-0" />
                  <span>Einkauf-Einstellungen</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* EINZIGE KLARE REGISTER-/DROPDOWN-ZEILE (keine doppelten „Alle“-Reihen mehr) */}
      <div
        className={`sticky ${compact ? 'top-0' : 'top-[env(safe-area-inset-top)]'} z-20 py-1.5 bg-[#14171D]/92 backdrop-blur-md`}
      >
        <div className="p-2 rounded-2xl bg-[#1C2028] border border-white/[0.07] space-y-2 shadow-sm">
          <select
            data-testid="cart-project-select"
            aria-label="Einkaufswagen-Bereich wählen"
            value={cartProjectFilter}
            onChange={(e) => setCartProjectFilter(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl text-sm font-semibold bg-[#14171D] text-[#F1F5F9] border border-white/[0.07] focus:outline-none focus:border-[#3B8B9E] cursor-pointer"
          >
            <option value="ALL">
              Alle Einkaufswagen ({totalOpenAllProjects} offen)
            </option>
            {activeProjectsList.map((proj) => {
              const openCount = proj.cart.filter((c) => !c.completed).length;
              return (
                <option key={proj.id} value={proj.id}>
                  {proj.name} ({openCount} offen)
                </option>
              );
            })}
          </select>

          {cartFilterOpen && (
            <div
              data-testid="cart-filter-drawer"
              className="space-y-2 pt-1.5 border-t border-white/[0.06] animate-fadeIn"
            >
              <div className="flex items-center gap-2 px-3 rounded-2xl bg-[#14171D] border border-white/[0.07]">
                <Search className="w-4 h-4 text-[#94A3B8] shrink-0" />
                <input
                  type="text"
                  data-testid="cart-search-input"
                  value={localSearchQuery}
                  onChange={(e) => setLocalSearchQuery(e.target.value)}
                  placeholder="Artikel suchen..."
                  className="flex-1 min-h-[44px] bg-transparent text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none"
                />
                {localSearchQuery && (
                  <button
                    type="button"
                    aria-label="Suche leeren"
                    onClick={() => setLocalSearchQuery('')}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#94A3B8] hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {(['open', 'completed', 'ALL'] as const).map((status) => {
                  const isSelected = cartCategoryFilter === status;
                  const label =
                    status === 'open'
                      ? 'Offen'
                      : status === 'completed'
                        ? 'Erledigt'
                        : 'Alle Status';
                  return (
                    <button
                      key={status}
                      type="button"
                      data-testid={`cart-status-filter-${status}`}
                      aria-pressed={isSelected}
                      onClick={() => setCartCategoryFilter(status)}
                      className={`min-h-[44px] px-3.5 rounded-2xl text-xs font-semibold border transition active:scale-95 cursor-pointer ${
                        isSelected
                          ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                          : 'bg-[#14171D] text-[#94A3B8] hover:text-white border-white/[0.07]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 2-Schritt-Bestätigung für Erledigte entfernen (aus ⋮-Menü ausgelöst) */}
      {confirmClearBoughtOpen && boughtItemsInView.length > 0 && (
        <div
          data-testid="cart-clear-bought-confirm"
          className="p-3.5 rounded-2xl bg-[#1C2028] border border-[#EF4444]/35 flex flex-wrap items-center justify-between gap-2 animate-fadeIn shadow-md"
        >
          <span className="text-xs font-semibold text-[#F1F5F9] min-w-0 flex-1 break-words">
            {boughtItemsInView.length} erledigte Artikel endgültig löschen?
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="cart-clear-bought-cancel-btn"
              onClick={() => setConfirmClearBoughtOpen(false)}
              className="min-h-[44px] px-3.5 rounded-2xl text-xs font-semibold bg-[#14171D] text-[#94A3B8] hover:text-white border border-white/10 active:scale-95 transition cursor-pointer"
            >
              Abbrechen
            </button>
            <button
              type="button"
              data-testid="cart-clear-bought-confirm-btn"
              onClick={handleConfirmClearBought}
              className="min-h-[44px] px-3.5 rounded-2xl text-xs font-bold text-white active:scale-95 transition cursor-pointer"
              style={{ backgroundColor: DESIGN_TOKENS.signalRed }}
            >
              Ja, entfernen
            </button>
          </div>
        </div>
      )}

      {/* PROGRESSIVE DISCLOSURE: Eingabeformular für Einkaufswagen */}
      {isAddingCart && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newCartTitle.trim()) return;
            onAddCartItems(addTargetId, [
              {
                title: newCartTitle.trim(),
                quantity: newCartQty.trim() || '1x',
                price: newCartPrice.trim()
              }
            ]);
            setNewCartTitle('');
            setNewCartQty('1x');
            setNewCartPrice('');
            setIsAddingCart(false);
            onNotify('Artikel zum Einkaufswagen hinzugefügt.');
          }}
          className="p-4 rounded-2xl bg-[#1C2028] border border-white/[0.07] space-y-3 shadow-lg"
        >
          <input
            type="text"
            autoFocus
            value={newCartTitle}
            onChange={(e) => setNewCartTitle(e.target.value)}
            placeholder="Material / Artikel beschreiben..."
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl text-sm bg-[#14171D] text-[#F1F5F9] border border-white/10 placeholder-[#94A3B8] focus:outline-none focus:border-[#3B8B9E]"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={newCartQty}
              onChange={(e) => setNewCartQty(e.target.value)}
              placeholder="Menge (z.B. 2x, 50kg)"
              className="w-36 min-h-[44px] px-3.5 py-2.5 rounded-2xl text-sm bg-[#14171D] text-[#F1F5F9] border border-white/10 placeholder-[#94A3B8] focus:outline-none focus:border-[#3B8B9E] font-mono"
            />
            <input
              type="text"
              value={newCartPrice}
              onChange={(e) => setNewCartPrice(e.target.value)}
              placeholder="Preis (opt., z.B. 45 €)"
              className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 rounded-2xl text-sm bg-[#14171D] text-[#F1F5F9] border border-white/10 placeholder-[#94A3B8] focus:outline-none focus:border-[#3B8B9E] font-mono"
            />
          </div>
          {cartProjectFilter === 'ALL' && (
            <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
              <span className="shrink-0">Gehört zu</span>
              <select
                data-testid="cart-add-target"
                value={addTargetId}
                onChange={(e) => setNewCartTarget(e.target.value)}
                className="flex-1 min-w-0 min-h-[44px] px-3 rounded-2xl text-sm bg-[#14171D] text-[#F1F5F9] border border-white/10"
              >
                {activeProjectsList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setIsAddingCart(false);
                setNewCartTitle('');
                setNewCartQty('1x');
                setNewCartPrice('');
              }}
              className="min-h-[44px] px-4 rounded-2xl text-xs font-semibold text-[#94A3B8] hover:text-white transition cursor-pointer"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={!newCartTitle.trim()}
              className="min-h-[44px] px-5 rounded-2xl text-xs font-bold text-white border border-[#3B8B9E]/40 shadow-md active:scale-95 transition disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
            >
              Speichern
            </button>
          </div>
        </form>
      )}

      {/* Einkaufswagen-Liste: Zwei-Zonen-Karten direkt auf dem Canvas */}
      <div ref={listRef} className="space-y-2.5">
        {displayedCart.map((item) => {
          const isProcOpen = !!openProcurements[item.id];
          const isTrayOpen = !!expandedActionCards[item.id];
          const isGlowing = glowItemId === item.id;
          const isEffectivelyCompleted = item.completed || isGlowing;
          const originProject = allProjects.find((p) => p.id === item.originProjectId) || activeProject;
          const projColor = resolveProjectThemeColors(originProject, originProject?.domain || 'business').primary;
          const formattedPrice = item.price
            ? item.price.includes('€')
              ? item.price
              : `${item.price} €`
            : null;

          return (
            <div
              key={`${item.originProjectId}-${item.id}`}
              id={`item-card-${item.id}`}
              className={`rounded-2xl border transition-all duration-300 overflow-hidden shadow-sm ${
                item.completed && !isGlowing ? 'opacity-65' : ''
              }`}
              style={{
                backgroundColor: DESIGN_TOKENS.surface,
                borderColor: isGlowing ? `${projColor}99` : DESIGN_TOKENS.borderSubtle,
                borderLeft: `3px solid ${projColor}`,
                boxShadow: isGlowing ? `0 0 16px ${projColor}44` : undefined
              }}
            >
              {/* Karten-Ruhezustand: Abhaken + Titel + direkter ruhiger Löschen-Button */}
              <div className={`${compact ? 'p-2.5' : 'p-3.5'} flex items-start gap-1`}>
                {/* ZONE 1 (LINKS): Striktes Abhaken (mind. 44x44 Touch-Fläche mit stopPropagation) */}
                <button
                  type="button"
                  onClick={(e) => handleSoftToggle(e, item)}
                  className="min-w-[44px] min-h-[44px] w-11 h-11 flex items-center justify-center -ml-1 shrink-0 cursor-pointer"
                  aria-label={item.completed ? 'Als offen markieren' : 'Als besorgt markieren'}
                >
                  <div
                    className="w-5 h-5 rounded-md flex items-center justify-center border transition-all duration-300 active:scale-90"
                    style={{
                      backgroundColor: isEffectivelyCompleted
                        ? DESIGN_TOKENS.toggleSage
                        : 'rgba(20, 23, 29, 0.85)',
                      borderColor: isEffectivelyCompleted
                        ? DESIGN_TOKENS.toggleSageLight
                        : '#6B7280',
                      boxShadow: isGlowing
                        ? `0 0 8px ${DESIGN_TOKENS.toggleSageLight}`
                        : undefined
                    }}
                  >
                    {isEffectivelyCompleted && (
                      <Check className="w-3.5 h-3.5 text-white stroke-[2.5] animate-fadeIn" />
                    )}
                  </div>
                </button>

                {/* ZONE 2 (MITTE): Volle Breite für Titel & In-Place Aufklappen */}
                <div
                  onClick={() => toggleActionCard(item.id)}
                  className="flex-1 min-w-0 pt-2 pb-1 pr-1 cursor-pointer select-none"
                >
                  {/* Kein Durchstreichen für Mengen/Maße! Ruhiger Titel mit voller Breite */}
                  <span
                    className={`text-base font-semibold leading-snug block break-words transition-colors duration-300 ${
                      item.completed && !isGlowing ? 'text-[#94A3B8]/70' : 'text-[#F1F5F9]'
                    }`}
                  >
                    {item.title}
                  </span>

                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    <span className="text-xs font-mono font-medium text-[#CBD5E1]">
                      Menge: {item.quantity}
                    </span>

                    {formattedPrice && (
                      <span className="text-xs font-mono font-semibold text-[#34D399] bg-[#2E9E6B]/15 px-2 py-0.5 rounded-lg">
                        {formattedPrice}
                      </span>
                    )}

                    <span className="text-xs font-medium text-[#94A3B8] px-2 py-0.5 rounded-lg bg-[#14171D]">
                      {originProject.name}
                    </span>

                    {item.aiTouched && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8] px-2 py-0.5 rounded-lg bg-[#14171D]">
                        <AiTouchedDot />
                        KI-Artikel
                      </span>
                    )}
                  </div>
                </div>

                {/* ZONE 3 (RECHTS): Ruhiger Einzel-Löschen-Button (44×44 px, Signal-Rot bei Hover) */}
                <button
                  type="button"
                  data-testid="cart-delete-item-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteWithUndo(item);
                  }}
                  aria-label={`„${item.title}“ löschen`}
                  title="Löschen"
                  className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-2xl text-[#94A3B8] hover:text-[#EF4444] hover:bg-[#EF4444]/10 flex items-center justify-center shrink-0 active:scale-95 transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* In-Place aufgeklappter Bereich (Kontext-Infos + Kompakte Aktionsleiste) */}
              {isTrayOpen && (
                <div className="px-4 pb-4 pt-2.5 border-t border-white/[0.06] space-y-3 bg-[#14171D]/80 animate-fadeIn">
                  {/* Inline-Bearbeitung für den Artikel */}
                  {editingCartId === item.id ? (
                    <div className="p-3 rounded-2xl bg-[#1C2028] border border-white/10 space-y-2.5">
                      <div className="text-xs font-bold text-[#F1F5F9]">Artikel bearbeiten</div>
                      <input
                        type="text"
                        value={editCartTitle}
                        onChange={(e) => setEditCartTitle(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl text-sm bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={editCartQty}
                          onChange={(e) => setEditCartQty(e.target.value)}
                          placeholder="Menge (z. B. 2x)"
                          className="w-36 min-h-[44px] px-3.5 py-2 rounded-2xl text-xs bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E] font-mono"
                        />
                        <input
                          type="text"
                          value={editCartPrice}
                          onChange={(e) => setEditCartPrice(e.target.value)}
                          placeholder="Preis (opt., z. B. 25 €)"
                          className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-2xl text-xs bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E] font-mono"
                        />
                      </div>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingCartId(null)}
                          className="min-h-[44px] px-4 rounded-2xl text-xs font-semibold text-[#94A3B8] hover:text-white cursor-pointer"
                        >
                          Abbrechen
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!editCartTitle.trim()) return;
                            onUpdateCartItem?.(item.originProjectId, item.id, {
                              title: editCartTitle.trim(),
                              quantity: editCartQty.trim() || '1x',
                              price: editCartPrice.trim()
                            });
                            setEditingCartId(null);
                            onNotify('Artikel aktualisiert.');
                          }}
                          className="min-h-[44px] px-4 rounded-2xl text-xs font-bold text-white border border-[#3B8B9E]/40 shadow-md active:scale-95 transition cursor-pointer"
                          style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
                        >
                          Speichern
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {/* KI-Bestätigung: ruhige Fläche, nur der Punkt ist rot */}
                  {item.aiTouched && (
                    <button
                      type="button"
                      onClick={() => {
                        onConfirmRedDot(item.originProjectId, 'cart', item.id);
                        toggleActionCard(item.id);
                      }}
                      className="w-full min-h-[44px] px-4 rounded-2xl text-xs font-bold bg-[#1C2028] hover:bg-[#252A34] text-[#F1F5F9] border border-white/[0.07] flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer"
                    >
                      <AiTouchedDot className="w-2 h-2" />
                      <span>KI-Änderung prüfen &amp; bestätigen</span>
                    </button>
                  )}

                  {/* Kompakte Aktionsleiste (Touch-Ziele >= 44px) */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCartId(item.id);
                        setEditCartTitle(item.title);
                        setEditCartQty(item.quantity || '1x');
                        setEditCartPrice(item.price || '');
                      }}
                      className="min-h-[44px] px-3.5 rounded-2xl text-xs font-semibold bg-[#1C2028] hover:bg-[#252A34] text-[#F1F5F9] border border-white/[0.07] flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4 text-[#3B8B9E]" />
                      <span>Bearbeiten</span>
                    </button>

                    {!item.completed && (
                      <button
                        type="button"
                        onClick={() =>
                          setOpenProcurements((p) => ({
                            ...p,
                            [item.id]: !p[item.id]
                          }))
                        }
                        className={`flex-1 min-w-0 min-h-[44px] px-3.5 rounded-2xl text-xs font-semibold border flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer ${
                          isProcOpen
                            ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                            : 'bg-[#1C2028] hover:bg-[#252A34] text-[#F1F5F9] border-white/[0.07]'
                        }`}
                      >
                        <Scale className="w-4 h-4 text-[#3B8B9E]" />
                        <span>{isProcOpen ? 'Vergleich schließen' : 'Beschaffungs-Check'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteWithUndo(item)}
                      className="min-h-[44px] px-4 rounded-2xl text-xs font-semibold bg-[#EF4444]/10 hover:bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/25 flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Löschen</span>
                    </button>
                  </div>

                  {/* Projektverschiebung */}
                  {allProjects.filter((p) => !p.archived && p.id !== item.originProjectId).length > 0 && (
                    <div className="pt-1.5 border-t border-white/[0.06]">
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) {
                            onMoveCartItem?.(item.originProjectId, e.target.value, item.id);
                            toggleActionCard(item.id);
                          }
                        }}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl text-xs bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E] cursor-pointer"
                      >
                        <option value="" disabled>
                          In anderes Projekt verschieben...
                        </option>
                        {allProjects
                          .filter((p) => !p.archived && p.id !== item.originProjectId)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              Verschieben nach: {p.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {/* Beschaffungs-Check Panel */}
              {isProcOpen && (
                <div className="border-t border-white/[0.06] bg-[#14171D]">
                  <ProcurementCheckPanel
                    title={item.title}
                    customCheck={item.procurementCheck}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
