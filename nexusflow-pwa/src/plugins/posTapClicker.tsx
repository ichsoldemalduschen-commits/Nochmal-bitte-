/**
 * Verkaufs-Klicker: große Kacheln zum Mitzählen am Wagen. Jeder Tipp ist sofort gespeichert,
 * Nullen und Abschließen lassen sich zurücknehmen. Sorten und Preise stecken hinter dem Zahnrad.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flame,
  Minus,
  Plus,
  RotateCcw,
  Settings,
  ShoppingCart,
  X,
  Save,
  Undo2,
  Trash2,
  PlusCircle
} from 'lucide-react';
import { PluginContextProps, PosPizzaSlot, PizzaCatalogItem, THEME } from '../types';
import { computePosRestockItems } from '../services/gastroInventoryBridge';
import {
  formatNow,
  loadPizzaCatalog,
  savePizzaCatalog,
  loadPosSlots,
  savePosSlots,
  loadPosRunningSale,
  savePosRunningSale,
  triggerHapticFeedback,
  DEFAULT_PIZZA_CATALOG
} from '../services/storage';

type SettingsTab = 'slots' | 'catalog';

// ── Hilfsfunktionen ───────────────────────────────────────────────────────────

function genId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const euro = (betrag: number) =>
  `${betrag.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

// ── Haupt-Komponente ──────────────────────────────────────────────────────────

export const PosTapClickerPlugin: React.FC<PluginContextProps> = ({
  project,
  onUpdateProjectMeta,
  onAddCartItems,
  onRecordEventSale,
  onNotify,
  gastroCartBridgeEnabled,
  openCartTitles,
  onAddRestockItemsToCart
}) => {
  // ── Kern-State ──────────────────────────────────────────────────────────────
  const [eventName, setEventName] = useState('');
  /** Stand vor dem Nullen, zum Zurückholen */
  const [cleared, setCleared] = useState<{ counts: Record<string, number>; tip: number } | null>(null);
  const [tipFund, setTipFund] = useState<number>(0);
  const [catalog, setCatalog] = useState<PizzaCatalogItem[]>(DEFAULT_PIZZA_CATALOG);
  const [slots, setSlots] = useState<PosPizzaSlot[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingsTab>('slots');
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [restockOpen, setRestockOpen] = useState(false);
  const [deselectedRestockIds, setDeselectedRestockIds] = useState<Record<string, boolean>>({});
  const [restockConfirmation, setRestockConfirmation] = useState<string | null>(null);

  // ── Katalog-Edit-State ──────────────────────────────────────────────────────
  const [editingCatalogId, setEditingCatalogId] = useState<string | null>(null);
  const [catalogEditTitle, setCatalogEditTitle] = useState('');
  const [catalogEditPrice, setCatalogEditPrice] = useState('');
  const [catalogEditScope, setCatalogEditScope] = useState('');
  const [catalogEditDough, setCatalogEditDough] = useState('');
  const [catalogEditCost, setCatalogEditCost] = useState('');

  // ── IDB laden ───────────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const cat = await loadPizzaCatalog();
      setCatalog(cat);
      const [sl, running] = await Promise.all([loadPosSlots(cat), loadPosRunningSale(project.id)]);
      setSlots(sl.map((s) => ({ ...s, count: running?.counts[s.slotId] || 0 })));
      setTipFund(running?.tip || 0);
      setEventName(running?.eventName || '');
      setCatalogLoaded(true);
    })();
  }, []);

  // Jeder Tipp zählt: sofort speichern, das Handy darf die App jederzeit schließen
  const countsOf = (list: PosPizzaSlot[]) => Object.fromEntries(list.map((s) => [s.slotId, s.count]));
  useEffect(() => {
    if (!catalogLoaded) return;
    savePosRunningSale(project.id, { counts: countsOf(slots), tip: tipFund, eventName }).catch(() => {});
  }, [catalogLoaded, slots, tipFund, eventName, project.id]);

  // ── Slots in IDB persistieren (ohne Zählerstände) ──────────────────────────
  const persistSlots = useCallback((newSlots: PosPizzaSlot[]) => {
    savePosSlots(newSlots).catch(() => {});
  }, []);

  // ── Berechnungen ────────────────────────────────────────────────────────────
  const totalPizzas = slots.reduce((acc, s) => acc + s.count, 0);
  const grossRevenue = slots.reduce((acc, s) => acc + s.count * s.price, 0);
  const cogsTotal = slots.reduce((acc, s) => acc + s.count * s.unitCost, 0);
  const grossProfit = grossRevenue - cogsTotal;

  const restockSuggestions = useMemo(
    () => computePosRestockItems(totalPizzas, openCartTitles || []),
    [totalPizzas, openCartTitles]
  );

  const selectedRestockItems = restockSuggestions.filter(
    (item) => !item.alreadyInCart && !deselectedRestockIds[item.id]
  );

  const handleToggleRestockItem = (id: string) => {
    setDeselectedRestockIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSubmitPosRestock = () => {
    if (selectedRestockItems.length === 0) {
      onNotify('Keine neuen Nachorder-Artikel ausgewählt.');
      return;
    }
    const addFn = onAddRestockItemsToCart || onAddCartItems;
    addFn(
      selectedRestockItems.map((item) => ({
        title: item.title,
        quantity: item.quantity,
        reason: item.reason
      }))
    );
    const msg = `${selectedRestockItems.length} Verbrauchsartikel auf Einkaufsliste gelegt.`;
    setRestockConfirmation(msg);
    onNotify(msg);
  };

  // ── Zähler-Aktionen ─────────────────────────────────────────────────────────
  const updateCount = (slotId: string, delta: number) => {
    triggerHapticFeedback(delta > 0 ? 12 : [8, 30, 8]);
    setCleared(null);
    setSlots((prev) =>
      prev.map((s) => (s.slotId === slotId ? { ...s, count: Math.max(0, s.count + delta) } : s))
    );
  };

  const handleReset = () => {
    if (totalPizzas === 0 && tipFund === 0) return;
    setCleared({ counts: countsOf(slots), tip: tipFund });
    setSlots((prev) => prev.map((s) => ({ ...s, count: 0 })));
    setTipFund(0);
  };

  // ── Event-Abrechnung ────────────────────────────────────────────────────────
  const handleCheckoutEvent = () => {
    if (totalPizzas === 0 && tipFund === 0) {
      onNotify('Noch nichts gezählt.');
      return;
    }
    const previousFund = Number(project.customMeta?.feuerwehrautoFondsGesamt || 0);
    const updatedFund = Number((previousFund + tipFund).toFixed(2));

    onRecordEventSale({
      id: `sale-${Date.now()}`,
      timestamp: formatNow(),
      eventName: eventName.trim() || 'Verkauf',
      projectId: project.id,
      totalPizzas,
      grossRevenue,
      cogsTotal,
      grossProfit,
      firetruckTipFund: tipFund,
      items: slots.map((s) => ({
        id: s.slotId,
        name: s.title,
        unitPrice: s.price,
        unitCost: s.unitCost,
        count: s.count
      }))
    });

    onUpdateProjectMeta({
      letztesEventUmsatz: grossRevenue.toFixed(2),
      feuerwehrautoFondsGesamt: updatedFund
    });

    setSlots((prev) => prev.map((s) => ({ ...s, count: 0 })));
    setTipFund(0);
    setCleared(null);
    setEventName('');
    onNotify(`Verkauf gespeichert: ${totalPizzas} Pizzen, ${euro(grossRevenue)}.`);
  };

  // ── Slot-Einstellungen ──────────────────────────────────────────────────────
  const handleSlotCatalogChange = (slotId: string, catalogId: string) => {
    const item = catalog.find((c) => c.id === catalogId);
    if (!item) return;
    setSlots((prev) => {
      const updated = prev.map((s) =>
        s.slotId === slotId
          ? {
              ...s,
              catalogId: item.id,
              title: item.title,
              price: item.price,
              portionScope: item.portionScope,
              unitCost: item.unitCost ?? 2.5,
              isLocallyOverridden: false
            }
          : s
      );
      persistSlots(updated);
      return updated;
    });
  };

  const handleSlotLocalEdit = (slotId: string, field: 'title' | 'price' | 'portionScope', value: string) => {
    setSlots((prev) => {
      const updated = prev.map((s) => {
        if (s.slotId !== slotId) return s;
        const patch: Partial<PosPizzaSlot> = { isLocallyOverridden: true };
        if (field === 'title') patch.title = value;
        if (field === 'price') patch.price = Number(value) || s.price;
        if (field === 'portionScope') patch.portionScope = value;
        return { ...s, ...patch };
      });
      persistSlots(updated);
      return updated;
    });
  };

  const handleSlotReset = (slotId: string) => {
    setSlots((prev) => {
      const updated = prev.map((s) => {
        if (s.slotId !== slotId) return s;
        const origin = catalog.find((c) => c.id === s.catalogId);
        if (!origin) return { ...s, isLocallyOverridden: false };
        return {
          ...s,
          title: origin.title,
          price: origin.price,
          portionScope: origin.portionScope,
          unitCost: origin.unitCost ?? 2.5,
          isLocallyOverridden: false
        };
      });
      persistSlots(updated);
      return updated;
    });
  };

  const handleSlotSaveToCatalog = (slotId: string) => {
    const slot = slots.find((s) => s.slotId === slotId);
    if (!slot) return;
    if (slot.catalogId) {
      // Bestehenden Eintrag aktualisieren
      const updatedCatalog = catalog.map((c) =>
        c.id === slot.catalogId
          ? { ...c, title: slot.title, price: slot.price, portionScope: slot.portionScope }
          : c
      );
      setCatalog(updatedCatalog);
      savePizzaCatalog(updatedCatalog).catch(() => {});
    } else {
      // Neuen Eintrag anlegen
      const newItem: PizzaCatalogItem = {
        id: `cat-${genId()}`,
        title: slot.title,
        price: slot.price,
        portionScope: slot.portionScope,
        unitCost: slot.unitCost
      };
      const updatedCatalog = [...catalog, newItem];
      setCatalog(updatedCatalog);
      savePizzaCatalog(updatedCatalog).catch(() => {});
      // Slot mit neuer catalogId verknüpfen
      setSlots((prev) => {
        const updated = prev.map((s) =>
          s.slotId === slotId ? { ...s, catalogId: newItem.id, isLocallyOverridden: false } : s
        );
        persistSlots(updated);
        return updated;
      });
      return;
    }
    setSlots((prev) => {
      const updated = prev.map((s) =>
        s.slotId === slotId ? { ...s, isLocallyOverridden: false } : s
      );
      persistSlots(updated);
      return updated;
    });
    onNotify('Sorte im Katalog aktualisiert!');
  };

  const handleAddSlot = () => {
    const first = catalog[0];
    const newSlot: PosPizzaSlot = {
      slotId: `slot-${genId()}`,
      catalogId: first?.id ?? null,
      title: first?.title ?? 'Neue Sorte',
      price: first?.price ?? 12.0,
      portionScope: first?.portionScope ?? 'Ø 30 cm',
      unitCost: first?.unitCost ?? 2.5,
      count: 0,
      isLocallyOverridden: false
    };
    setSlots((prev) => {
      const updated = [...prev, newSlot];
      persistSlots(updated);
      return updated;
    });
  };

  const handleRemoveSlot = (slotId: string) => {
    if (slots.length <= 1) return;
    setSlots((prev) => {
      const updated = prev.filter((s) => s.slotId !== slotId);
      persistSlots(updated);
      return updated;
    });
  };

  // ── Katalog-Stammdaten-CRUD ─────────────────────────────────────────────────
  const startCatalogEdit = (item: PizzaCatalogItem) => {
    setEditingCatalogId(item.id);
    setCatalogEditTitle(item.title);
    setCatalogEditPrice(String(item.price));
    setCatalogEditScope(item.portionScope);
    setCatalogEditDough(String(item.doughWeightGrams ?? ''));
    setCatalogEditCost(String(item.unitCost ?? ''));
  };

  const startCatalogNew = () => {
    setEditingCatalogId('__new__');
    setCatalogEditTitle('');
    setCatalogEditPrice('');
    setCatalogEditScope('');
    setCatalogEditDough('');
    setCatalogEditCost('');
  };

  const commitCatalogEdit = () => {
    if (!catalogEditTitle.trim()) return;
    if (editingCatalogId === '__new__') {
      const newItem: PizzaCatalogItem = {
        id: `cat-${genId()}`,
        title: catalogEditTitle.trim(),
        price: Number(catalogEditPrice) || 0,
        portionScope: catalogEditScope.trim(),
        doughWeightGrams: catalogEditDough ? Number(catalogEditDough) : undefined,
        unitCost: catalogEditCost ? Number(catalogEditCost) : undefined
      };
      const updated = [...catalog, newItem];
      setCatalog(updated);
      savePizzaCatalog(updated).catch(() => {});
    } else {
      const updated = catalog.map((c) =>
        c.id === editingCatalogId
          ? {
              ...c,
              title: catalogEditTitle.trim(),
              price: Number(catalogEditPrice) || c.price,
              portionScope: catalogEditScope.trim(),
              doughWeightGrams: catalogEditDough ? Number(catalogEditDough) : c.doughWeightGrams,
              unitCost: catalogEditCost ? Number(catalogEditCost) : c.unitCost
            }
          : c
      );
      setCatalog(updated);
      savePizzaCatalog(updated).catch(() => {});
    }
    setEditingCatalogId(null);
  };

  const handleDeleteCatalogItem = (itemId: string) => {
    const updated = catalog.filter((c) => c.id !== itemId);
    setCatalog(updated);
    savePizzaCatalog(updated).catch(() => {});
    // Slots, die diese Sorte nutzen: catalogId auf null setzen
    setSlots((prev) => {
      const updatedSlots = prev.map((s) =>
        s.catalogId === itemId ? { ...s, catalogId: null, isLocallyOverridden: true } : s
      );
      persistSlots(updatedSlots);
      return updatedSlots;
    });
  };

  // ─────────────────────────────────────────────────────────────────────────────
  if (!catalogLoaded) {
    return (
      <div className="p-3.5 rounded-2xl border border-white/10 bg-[#1C2028] text-xs text-[#94A3B8]">
        Einen Moment …
      </div>
    );
  }

  return (
    <div className="p-3.5 rounded-2xl border border-white/[0.04] bg-[#1C2028] space-y-3">
      {/* ── Kopfzeile ── */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Flame className="w-4 h-4 shrink-0 text-[#3B8B9E]" />
          <h4 className="text-[17px] font-bold text-white leading-tight">Verkaufs-Klicker</h4>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label="Zähler nullen"
            onClick={handleReset}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#14171D] text-[#9CA3AF] hover:text-white border border-white/10 active:scale-95 transition"
            title="Alle Zähler auf 0"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={settingsOpen ? 'Einstellungen schließen' : 'Einstellungen öffnen'}
            onClick={() => setSettingsOpen((o) => !o)}
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition active:scale-95 ${
              settingsOpen
                ? 'bg-[#E5A93C]/20 border-[#E5A93C]/40 text-[#E5A93C]'
                : 'bg-[#14171D] border-white/10 text-[#9CA3AF] hover:text-white'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ── ⚙ Einstellungsbereich (Progressive Disclosure) ── */}
      {settingsOpen && (
        <div className="rounded-2xl border border-white/[0.06] bg-[#14171D] space-y-3 p-3">
          {/* Tab-Leiste */}
          <div className="flex gap-1 p-0.5 bg-[#252A34] rounded-xl">
            {(['slots', 'catalog'] as SettingsTab[]).map((tab) => (
              <button
                key={tab}
                type="button"
                aria-label={tab === 'slots' ? 'Aktive Zähler-Slots' : 'Pizza-Katalog'}
                onClick={() => setActiveTab(tab)}
                className={`flex-1 min-h-[44px] rounded-lg text-xs font-semibold transition ${
                  activeTab === tab
                    ? 'bg-[#1C2028] text-white shadow'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {tab === 'slots' ? 'Kacheln' : 'Alle Sorten'}
              </button>
            ))}
          </div>

          {/* ── Tab 1: Aktive Zähler-Slots ── */}
          {activeTab === 'slots' && (
            <div className="space-y-3" aria-label="Aktive Zähler-Slots Einstellungen">
              {slots.map((slot) => (
                <SlotSettingsCard
                  key={slot.slotId}
                  slot={slot}
                  catalog={catalog}
                  canRemove={slots.length > 1}
                  onCatalogChange={(catalogId) => handleSlotCatalogChange(slot.slotId, catalogId)}
                  onLocalEdit={(field, value) => handleSlotLocalEdit(slot.slotId, field, value)}
                  onReset={() => handleSlotReset(slot.slotId)}
                  onSaveToCatalog={() => handleSlotSaveToCatalog(slot.slotId)}
                  onRemove={() => handleRemoveSlot(slot.slotId)}
                />
              ))}
              <button
                type="button"
                aria-label="Weiteren Pizza-Slot hinzufügen"
                onClick={handleAddSlot}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 text-xs text-[#94A3B8] hover:text-white hover:border-white/40 transition"
              >
                <PlusCircle className="w-4 h-4" />
                Noch eine Kachel
              </button>
            </div>
          )}

          {/* ── Tab 2: Pizza-Katalog Stammdaten ── */}
          {activeTab === 'catalog' && (
            <div className="space-y-2" aria-label="Pizza-Katalog Stammdaten">
              {catalog.map((item) => (
                <div key={item.id}>
                  {editingCatalogId === item.id ? (
                    <CatalogEditForm
                      title={catalogEditTitle}
                      price={catalogEditPrice}
                      scope={catalogEditScope}
                      dough={catalogEditDough}
                      cost={catalogEditCost}
                      onTitleChange={setCatalogEditTitle}
                      onPriceChange={setCatalogEditPrice}
                      onScopeChange={setCatalogEditScope}
                      onDoughChange={setCatalogEditDough}
                      onCostChange={setCatalogEditCost}
                      onSave={commitCatalogEdit}
                      onCancel={() => setEditingCatalogId(null)}
                    />
                  ) : (
                    <div className="flex items-start gap-2 p-2.5 rounded-2xl bg-[#252A34] border border-white/[0.06]">
                      <div className="flex-1 min-w-0">
                        <span className="text-xs font-semibold text-white block">{item.title}</span>
                        <span className="text-xs tabular-nums text-[#E5A93C]">
                          {item.price.toFixed(2)} €
                        </span>
                        <span className="text-xs text-[#94A3B8] ml-2">{item.portionScope}</span>
                        {item.doughWeightGrams && (
                          <span className="text-xs text-[#94A3B8] ml-2 tabular-nums">
                            · {item.doughWeightGrams}g
                          </span>
                        )}
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label={`Sorte ${item.title} bearbeiten`}
                          onClick={() => startCatalogEdit(item)}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#14171D] text-[#94A3B8] hover:text-white border border-white/10 transition"
                        >
                          <Settings className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Sorte ${item.title} löschen`}
                          onClick={() => handleDeleteCatalogItem(item.id)}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#14171D] text-[#94A3B8] hover:text-[#E5A93C] border border-white/10 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {editingCatalogId === '__new__' ? (
                <CatalogEditForm
                  title={catalogEditTitle}
                  price={catalogEditPrice}
                  scope={catalogEditScope}
                  dough={catalogEditDough}
                  cost={catalogEditCost}
                  onTitleChange={setCatalogEditTitle}
                  onPriceChange={setCatalogEditPrice}
                  onScopeChange={setCatalogEditScope}
                  onDoughChange={setCatalogEditDough}
                  onCostChange={setCatalogEditCost}
                  onSave={commitCatalogEdit}
                  onCancel={() => setEditingCatalogId(null)}
                  isNew
                />
              ) : (
                <button
                  type="button"
                  aria-label="Neue Sorte anlegen"
                  onClick={startCatalogNew}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 text-xs text-[#94A3B8] hover:text-white hover:border-white/40 transition"
                >
                  <PlusCircle className="w-4 h-4" />
                  Neue Sorte anlegen
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Event-Name ── */}
      <input
        type="text"
        aria-label="Wo verkaufst du?"
        value={eventName}
        onChange={(e) => setEventName(e.target.value)}
        placeholder="Wo verkaufst du? (wenn du magst)"
        className="w-full min-h-[48px] px-3.5 rounded-xl text-[15px] bg-[#14171D] text-white border border-white/10 placeholder:text-[#94A3B8]/70"
      />

      {cleared && (
        <div className="px-3.5 rounded-xl bg-[#14171D] border border-white/10 flex items-center justify-between gap-3">
          <span className="text-[15px] text-[#CBD5E1]">Alles auf null</span>
          <button
            type="button"
            data-testid="pos-undo-reset"
            onClick={() => {
              setSlots((prev) => prev.map((s) => ({ ...s, count: cleared.counts[s.slotId] || 0 })));
              setTipFund(cleared.tip);
              setCleared(null);
            }}
            className="min-h-[48px] text-[15px] font-semibold text-[#3B8B9E] flex items-center gap-2 cursor-pointer"
          >
            <Undo2 className="w-4 h-4" aria-hidden="true" />
            Zurückholen
          </button>
        </div>
      )}

      {/* ── Pizza-Slots ── */}
      <div
        className="grid gap-2"
        style={{ gridTemplateColumns: slots.length === 1 ? '1fr' : 'repeat(2, 1fr)' }}
        aria-label="POS Pizza-Slots"
      >
        {slots.map((slot) => (
          <div
            key={slot.slotId}
            className="rounded-2xl bg-[#14171D] border border-white/10 overflow-hidden flex flex-col min-w-0"
            data-testid={`pos-slot-${slot.slotId}`}
          >
            {/* Die ganze Kachel zählt hoch: mit Mehl an den Fingern trifft man keine kleinen Knöpfe */}
            <button
              type="button"
              aria-label={`${slot.title} plus`}
              onClick={() => updateCount(slot.slotId, 1)}
              className="flex-1 min-h-[124px] p-3 flex flex-col justify-between gap-2 text-left active:bg-[#013C4A] transition-colors cursor-pointer touch-manipulation"
            >
              <span className="block min-w-0">
                <span className="block text-[15px] font-bold text-white leading-snug break-words">{slot.title}</span>
                <span className="block text-sm tabular-nums text-[#E5A93C]">
                  {euro(slot.price)}
                  {slot.isLocallyOverridden && <span aria-label="Event-Anpassung aktiv" className="text-[#94A3B8]"> · angepasst</span>}
                </span>
              </span>
              <span className="flex items-end justify-between gap-2">
                <span className="text-[40px] leading-none tabular-nums font-extrabold text-[#F1F5F9]">{slot.count}</span>
                <Plus className="w-7 h-7 text-[#3B8B9E]" aria-hidden="true" />
              </span>
            </button>
            <button
              type="button"
              aria-label={`${slot.title} minus`}
              disabled={slot.count === 0}
              onClick={() => updateCount(slot.slotId, -1)}
              className="w-full min-h-[44px] border-t border-white/10 text-[#94A3B8] disabled:opacity-40 flex items-center justify-center cursor-pointer touch-manipulation"
            >
              <Minus className="w-5 h-5" />
            </button>
          </div>
        ))}
      </div>

      {/* ── Trinkgeld ── */}
      <div className="p-3 rounded-2xl bg-[#14171D] border border-white/10 space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[15px] font-bold text-[#F1F5F9]">Trinkgeld fürs Feuerwehrauto</span>
          <span className="text-[17px] tabular-nums font-bold text-[#F1F5F9]">{euro(tipFund)}</span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {[1, 2, 5].map((amt) => (
            <button
              key={amt}
              type="button"
              aria-label={`${amt} Euro Trinkgeld hinzufügen`}
              onClick={() => setTipFund((t) => Number((t + amt).toFixed(2)))}
              className="min-h-[48px] rounded-xl text-[15px] font-bold bg-[#1C2028] text-white border border-white/10 active:bg-[#013C4A] transition-colors cursor-pointer touch-manipulation"
            >
              +{amt} €
            </button>
          ))}
          <button
            type="button"
            aria-label="1 Euro Trinkgeld abziehen"
            onClick={() => setTipFund((t) => Math.max(0, Number((t - 1).toFixed(2))))}
            className="min-h-[48px] rounded-xl text-[15px] bg-[#1C2028] text-[#94A3B8] border border-white/10 cursor-pointer touch-manipulation"
          >
            −1 €
          </button>
        </div>
        <div className="text-sm text-[#94A3B8]">
          Bisher gesammelt:{' '}
          <span className="tabular-nums text-[#CBD5E1]">{euro(Number(project.customMeta?.feuerwehrautoFondsGesamt || 0))}</span>
        </div>
      </div>

      {/* ── Summe und Abschluss ── */}
      <div data-testid="pos-sum" className="px-1 flex items-baseline justify-between gap-3">
        <span className="text-[15px] text-[#CBD5E1]">
          {totalPizzas} {totalPizzas === 1 ? 'Pizza' : 'Pizzen'} · bleibt übrig {euro(grossProfit)}
        </span>
        <span className="text-[24px] tabular-nums font-extrabold text-[#F1F5F9] whitespace-nowrap">{euro(grossRevenue)}</span>
      </div>
      <button
        type="button"
        data-testid="pos-checkout"
        onClick={handleCheckoutEvent}
        className="w-full min-h-[52px] rounded-2xl text-[16px] font-bold text-white border border-[#3B8B9E]/40 flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
        style={{ backgroundColor: THEME.accentPrimary }}
      >
        <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
        Verkauf abschließen
      </button>

      {/* ── Gastro-Einkaufs-Brücke (Verbrauch nachordern) ── */}
      {gastroCartBridgeEnabled !== false && (
        <div
          data-testid="pos-restock-bridge"
          className="rounded-2xl border border-white/10 bg-[#14171D] overflow-hidden"
        >
          <button
            type="button"
            data-testid="pos-restock-toggle"
            aria-expanded={restockOpen}
            onClick={() => setRestockOpen((o) => !o)}
            className="w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-xs font-semibold text-[#F1F5F9] cursor-pointer"
          >
            <span className="flex items-center gap-2 min-w-0">
              <ShoppingCart className="w-4 h-4 text-[#E5A93C] shrink-0" />
              <span className="break-words text-left">Verbrauch nachordern (Einkauf)</span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0 tabular-nums text-[#94A3B8]">
              <span>
                {totalPizzas > 0
                  ? `${restockSuggestions.filter((r) => !r.alreadyInCart).length} offen`
                  : 'ab 1 Pizza'}
              </span>
              {restockOpen ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>

          {restockOpen && (
            <div className="px-3 pb-3 pt-1 border-t border-white/5 space-y-2">
              {totalPizzas === 0 ? (
                <p className="text-xs text-[#94A3B8] leading-snug">
                  Ab 1 gezählter Pizza werden Mehl, Mozzarella, Tomatensauce und Kartons automatisch berechnet.
                </p>
              ) : (
                <>
                  <div className="space-y-1.5">
                    {restockSuggestions.map((item) => {
                      const checked = !item.alreadyInCart && !deselectedRestockIds[item.id];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={item.alreadyInCart}
                          data-testid={`pos-restock-item-${item.id}`}
                          onClick={() => handleToggleRestockItem(item.id)}
                          className={`w-full min-h-[44px] px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition ${
                            item.alreadyInCart
                              ? 'bg-[#1C2028]/60 border-white/5 opacity-75 cursor-default'
                              : checked
                                ? 'bg-[#1C2028] border-[#2E9E6B]/60 text-[#F1F5F9] cursor-pointer'
                                : 'bg-[#1C2028] border-white/10 text-[#94A3B8] cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span
                              className={`w-5 h-5 rounded flex items-center justify-center shrink-0 border ${
                                item.alreadyInCart
                                  ? 'bg-[#252A34] border-white/10 text-[#94A3B8]'
                                  : checked
                                    ? 'bg-[#2E9E6B] border-[#2E9E6B] text-[#14171D]'
                                    : 'bg-[#14171D] border-white/20 text-transparent'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                            </span>
                            <span className="text-xs font-medium break-words min-w-0">
                              {item.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                            <span className="text-xs tabular-nums text-[#E5A93C]">
                              {item.quantity}
                            </span>
                            {item.alreadyInCart && (
                              <span className="text-xs px-1.5 py-0.5 rounded bg-[#252A34] text-[#94A3B8]">
                                Bereits im Wagen
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    data-testid="pos-restock-submit"
                    disabled={selectedRestockItems.length === 0}
                    onClick={handleSubmitPosRestock}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold text-[#14171D] disabled:opacity-50 flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer"
                    style={{ backgroundColor: '#E5A93C' }}
                  >
                    <ShoppingCart className="w-4 h-4 shrink-0" />
                    <span>Ausgewählte auf Einkaufsliste</span>
                  </button>

                  {restockConfirmation && (
                    <div
                      data-testid="pos-restock-confirmation"
                      className="text-xs font-medium text-[#E5A93C] leading-snug"
                    >
                      {restockConfirmation}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ── SlotSettingsCard ──────────────────────────────────────────────────────────

interface SlotSettingsCardProps {
  slot: PosPizzaSlot;
  catalog: PizzaCatalogItem[];
  canRemove: boolean;
  onCatalogChange: (catalogId: string) => void;
  onLocalEdit: (field: 'title' | 'price' | 'portionScope', value: string) => void;
  onReset: () => void;
  onSaveToCatalog: () => void;
  onRemove: () => void;
}

const SlotSettingsCard: React.FC<SlotSettingsCardProps> = ({
  slot,
  catalog,
  canRemove,
  onCatalogChange,
  onLocalEdit,
  onReset,
  onSaveToCatalog,
  onRemove
}) => {
  return (
    <div className="p-2.5 rounded-2xl bg-[#252A34] border border-white/[0.06] space-y-2">
      {/* Slot-Bezeichnung + Löschen */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#94A3B8]">Kachel</span>
        {canRemove && (
          <button
            type="button"
            aria-label={`Slot ${slot.title} entfernen`}
            onClick={onRemove}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#94A3B8] hover:text-[#E5A93C] rounded-xl border border-white/10 bg-[#14171D] transition"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Katalog-Dropdown */}
      <div>
        <label className="text-xs text-[#94A3B8] block mb-1">Sorte</label>
        <select
          aria-label="Sorte aus Katalog wählen"
          value={slot.catalogId ?? ''}
          onChange={(e) => onCatalogChange(e.target.value)}
          className="w-full min-h-[44px] px-2.5 rounded-xl text-xs bg-[#14171D] text-white border border-white/10"
        >
          <option value="" disabled>
            – Sorte wählen –
          </option>
          {catalog.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title} · {item.price.toFixed(2)} € · {item.portionScope}
            </option>
          ))}
        </select>
      </div>

      {/* Lokale Felder */}
      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2">
          <label className="text-xs text-[#94A3B8] block mb-1">Name</label>
          <input
            type="text"
            aria-label="Slot-Titel lokal bearbeiten"
            value={slot.title}
            onChange={(e) => onLocalEdit('title', e.target.value)}
            className="w-full min-h-[44px] px-2.5 rounded-xl text-xs bg-[#14171D] text-white border border-white/10"
          />
        </div>
        <div>
          <label className="text-xs text-[#94A3B8] block mb-1">Preis (€)</label>
          <input
            type="number"
            step="0.5"
            aria-label="Slot-Preis lokal bearbeiten"
            value={slot.price}
            onChange={(e) => onLocalEdit('price', e.target.value)}
            className="w-full min-h-[44px] px-2.5 rounded-xl text-xs tabular-nums bg-[#14171D] text-[#E5A93C] border border-white/10"
          />
        </div>
        <div>
          <label className="text-xs text-[#94A3B8] block mb-1">Umfang / Größe</label>
          <input
            type="text"
            aria-label="Slot-Umfang lokal bearbeiten"
            value={slot.portionScope}
            onChange={(e) => onLocalEdit('portionScope', e.target.value)}
            className="w-full min-h-[44px] px-2.5 rounded-xl text-xs bg-[#14171D] text-white border border-white/10"
          />
        </div>
      </div>

      {/* Aktionen nur wenn lokal angepasst */}
      {slot.isLocallyOverridden && (
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            aria-label="Slot-Änderungen in Katalog speichern"
            onClick={onSaveToCatalog}
            className="flex-1 min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold bg-[#E5A93C]/20 text-[#E5A93C] border border-[#E5A93C]/30 hover:bg-[#E5A93C]/30 transition"
          >
            <Save className="w-3.5 h-3.5" />
            In Katalog speichern
          </button>
          <button
            type="button"
            aria-label="Slot auf Katalog-Werte zurücksetzen"
            onClick={onReset}
            className="flex-1 min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold bg-[#14171D] text-[#94A3B8] hover:text-white border border-white/10 transition"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Zurücksetzen
          </button>
        </div>
      )}
    </div>
  );
};

// ── CatalogEditForm ───────────────────────────────────────────────────────────

interface CatalogEditFormProps {
  title: string;
  price: string;
  scope: string;
  dough: string;
  cost: string;
  isNew?: boolean;
  onTitleChange: (v: string) => void;
  onPriceChange: (v: string) => void;
  onScopeChange: (v: string) => void;
  onDoughChange: (v: string) => void;
  onCostChange: (v: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

const CatalogEditForm: React.FC<CatalogEditFormProps> = ({
  title, price, scope, dough, cost, isNew,
  onTitleChange, onPriceChange, onScopeChange, onDoughChange, onCostChange,
  onSave, onCancel
}) => (
  <div className="p-2.5 rounded-2xl bg-[#252A34] border border-[#E5A93C]/30 space-y-2">
    <span className="text-xs font-semibold text-[#E5A93C]">
      {isNew ? 'Neue Sorte anlegen' : 'Sorte bearbeiten'}
    </span>
    <input
      type="text"
      placeholder="Titel"
      aria-label="Katalog-Titel"
      value={title}
      onChange={(e) => onTitleChange(e.target.value)}
      className="w-full min-h-[44px] px-2.5 rounded-xl text-xs bg-[#14171D] text-white border border-white/10"
    />
    <div className="grid grid-cols-2 gap-2">
      <input
        type="number"
        step="0.5"
        placeholder="Preis €"
        aria-label="Katalog-Preis"
        value={price}
        onChange={(e) => onPriceChange(e.target.value)}
        className="w-full min-h-[44px] px-2.5 rounded-xl text-xs tabular-nums bg-[#14171D] text-[#E5A93C] border border-white/10"
      />
      <input
        type="number"
        step="0.1"
        placeholder="WE €"
        aria-label="Wareneinsatz"
        value={cost}
        onChange={(e) => onCostChange(e.target.value)}
        className="w-full min-h-[44px] px-2.5 rounded-xl text-xs tabular-nums bg-[#14171D] text-[#94A3B8] border border-white/10"
      />
      <input
        type="text"
        placeholder="Umfang z. B. Ø 30 cm"
        aria-label="Umfang / Portionsgröße"
        value={scope}
        onChange={(e) => onScopeChange(e.target.value)}
        className="w-full min-h-[44px] px-2.5 rounded-xl text-xs bg-[#14171D] text-white border border-white/10"
      />
      <input
        type="number"
        placeholder="Teiggewicht g"
        aria-label="Teiggewicht in Gramm"
        value={dough}
        onChange={(e) => onDoughChange(e.target.value)}
        className="w-full min-h-[44px] px-2.5 rounded-xl text-xs tabular-nums bg-[#14171D] text-white border border-white/10"
      />
    </div>
    <div className="flex gap-2">
      <button
        type="button"
        aria-label="Katalog-Eintrag speichern"
        onClick={onSave}
        className="flex-1 min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold bg-[#013C4A] text-white hover:bg-[#163A44] transition"
      >
        <Save className="w-3.5 h-3.5" />
        Speichern
      </button>
      <button
        type="button"
        aria-label="Bearbeitung abbrechen"
        onClick={onCancel}
        className="flex-1 min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl text-xs bg-[#14171D] text-[#94A3B8] hover:text-white border border-white/10 transition"
      >
        <X className="w-3.5 h-3.5" />
        Abbrechen
      </button>
    </div>
  </div>
);
