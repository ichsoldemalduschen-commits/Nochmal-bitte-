import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Edit3,
  Minus,
  Package,
  Plus,
  ShoppingCart,
  Trash2,
  Upload
} from 'lucide-react';
import { InventoryItem, Project } from '../../types';
import { resolveProjectThemeColors } from '../../config/brandConfig';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { isTitleInOpenCart } from '../../services/gastroInventoryBridge';
import {
  downloadInventoryCsv,
  formatGermanDecimal,
  parseGermanNumber,
  parseInventoryCsvImport,
  readCsvFileText,
  upsertInventoryByName
} from '../../services/inventoryManager';
import { triggerHapticFeedback } from '../../services/aiRouter';
import { getActiveExportPrefix } from '../../services/storage';
import { useSoftList } from '../../hooks/useSoftList';
import { ThemeColors } from './FrontHeader';

export interface InventoryViewProps {
  activeProject: Project;
  allProjects: Project[];
  themeColors: ThemeColors;
  items: InventoryItem[];
  onUpdateItems: (items: InventoryItem[]) => void;
  onAddCartItems: (
    projectId: string,
    items: Array<{ title: string; quantity: string; price?: string; reason?: string }>
  ) => void;
  onRegisterUndo?: (action: { message: string; undo: () => void }) => void;
  onNotify: (msg: string) => void;
}

const UNIT_PRESETS = ['kg', 'Stk.', 'Karton', 'L', 'Sack'];

export const InventoryView: React.FC<InventoryViewProps> = ({
  activeProject,
  allProjects,
  themeColors,
  items,
  onUpdateItems,
  onAddCartItems,
  onRegisterUndo,
  onNotify
}) => {
  const sectionRef = useSoftList<HTMLElement>();
  const listRef = useSoftList<HTMLDivElement>();
  const activeProjects = useMemo(
    () => allProjects.filter((p) => !p.archived),
    [allProjects]
  );
  const fallbackProjectId = activeProject?.id || activeProjects[0]?.id || '';

  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formQty, setFormQty] = useState('1');
  const [formUnit, setFormUnit] = useState('kg');
  const [formMinQty, setFormMinQty] = useState('');
  const [formProjectId, setFormProjectId] = useState(fallbackProjectId);
  const [formCategory, setFormCategory] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [csvImportReceipt, setCsvImportReceipt] = useState<string | null>(null);

  const openAddForm = () => {
    setEditingId(null);
    setFormName('');
    setFormQty('1');
    setFormUnit('kg');
    setFormMinQty('');
    setFormProjectId(projectFilter !== 'ALL' ? projectFilter : fallbackProjectId);
    setFormCategory('');
    setFormNotes('');
    setFormOpen(true);
  };

  const openEditForm = (item: InventoryItem) => {
    setEditingId(item.id);
    setFormName(item.name);
    setFormQty(formatGermanDecimal(item.quantity));
    setFormUnit(item.unit || 'Stk.');
    setFormMinQty(
      typeof item.minQuantity === 'number' ? formatGermanDecimal(item.minQuantity) : ''
    );
    setFormProjectId(item.projectId || fallbackProjectId);
    setFormCategory(item.category || '');
    setFormNotes(item.notes || '');
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items
      .filter((it) => {
        if (projectFilter !== 'ALL' && it.projectId !== projectFilter) return false;
        if (q) {
          const hay = `${it.name} ${it.category || ''} ${it.notes || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aLow =
          typeof a.minQuantity === 'number' && a.quantity <= a.minQuantity ? 0 : 1;
        const bLow =
          typeof b.minQuantity === 'number' && b.quantity <= b.minQuantity ? 0 : 1;
        if (aLow !== bLow) return aLow - bLow;
        return a.name.localeCompare(b.name, 'de');
      });
  }, [items, projectFilter, searchQuery]);

  const lowStockCount = useMemo(
    () =>
      items.filter(
        (it) => typeof it.minQuantity === 'number' && it.quantity <= it.minQuantity
      ).length,
    [items]
  );

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    if (!cleanName) return;
    const parsedQty = parseGermanNumber(formQty) ?? 0;
    const parsedMin = formMinQty.trim() !== '' ? parseGermanNumber(formMinQty) : undefined;
    const targetProjectId = formProjectId || fallbackProjectId;
    const nowIso = new Date().toISOString();

    if (editingId) {
      const next = items.map((it) =>
        it.id === editingId
          ? {
              ...it,
              name: cleanName,
              quantity: parsedQty,
              unit: formUnit.trim() || 'Stk.',
              minQuantity: parsedMin === null ? undefined : parsedMin,
              projectId: targetProjectId,
              category: formCategory.trim() || undefined,
              notes: formNotes.trim() || undefined,
              updatedAt: nowIso
            }
          : it
      );
      onUpdateItems(next);
      onNotify(`„${cleanName}“ aktualisiert.`);
    } else {
      const res = upsertInventoryByName(items, {
        name: cleanName,
        quantity: parsedQty,
        unit: formUnit.trim() || 'Stk.',
        mode: 'set',
        minQuantity: parsedMin === null ? undefined : parsedMin,
        projectId: targetProjectId,
        category: formCategory.trim() || undefined,
        notes: formNotes.trim() || undefined
      });
      onUpdateItems(res.nextItems);
      onNotify(
        res.action === 'created'
          ? `„${res.item.name}“ zum Bestand hinzugefügt.`
          : `„${res.item.name}“ aktualisiert.`
      );
    }

    triggerHapticFeedback(12);
    closeForm();
  };

  const handleStepQuantity = (item: InventoryItem, delta: number) => {
    triggerHapticFeedback(10);
    const nextQty = Math.max(0, Number((item.quantity + delta).toFixed(3)));
    const next = items.map((it) =>
      it.id === item.id
        ? { ...it, quantity: nextQty, updatedAt: new Date().toISOString() }
        : it
    );
    onUpdateItems(next);
  };

  const handleDeleteWithUndo = (item: InventoryItem) => {
    const prevSnapshot = [...items];
    triggerHapticFeedback(12);
    onUpdateItems(items.filter((it) => it.id !== item.id));
    onRegisterUndo?.({
      message: `„${item.name}“ aus Bestand entfernt`,
      undo: () => {
        onUpdateItems(prevSnapshot);
        onNotify(`„${item.name}“ wiederhergestellt.`);
      }
    });
    onNotify(`„${item.name}“ gelöscht.`);
  };

  const handleSendToCart = (item: InventoryItem) => {
    const targetProj =
      activeProjects.find((p) => p.id === item.projectId) ||
      activeProject ||
      activeProjects[0];
    if (!targetProj) return;

    const openTitles = (targetProj.cart || [])
      .filter((c) => !c.completed)
      .map((c) => c.title);

    if (isTitleInOpenCart(item.name, openTitles)) {
      onNotify(`„${item.name}“ steht bereits auf der Einkaufsliste.`);
      return;
    }

    const neededQty =
      typeof item.minQuantity === 'number'
        ? Math.max(1, Math.ceil(item.minQuantity - item.quantity + 1))
        : 1;
    onAddCartItems(targetProj.id, [
      {
        title: item.name,
        quantity: `${neededQty} ${item.unit || 'Stk.'}`.trim(),
        reason: 'Bestand niedrig (Nachbestellen)'
      }
    ]);
    triggerHapticFeedback(14);
    onNotify(`„${item.name}“ auf Einkauf gesetzt ✓`);
  };

  const handleExportCsv = () => {
    triggerHapticFeedback(12);
    const filename = `${getActiveExportPrefix()}-bestand.csv`;
    downloadInventoryCsv(items, allProjects, filename);
    onNotify(`Excel-CSV (${filename}) exportiert.`);
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const prevSnapshot = [...items];
      const csvText = await readCsvFileText(file);
      const res = parseInventoryCsvImport(
        csvText,
        items,
        allProjects,
        fallbackProjectId
      );
      onUpdateItems(res.mergedItems);
      const receiptMsg = `${res.updatedCount} aktualisiert, ${res.addedCount} neu angelegt${
        res.skippedCount > 0 ? ` (${res.skippedCount} übersprungen)` : ''
      }`;
      setCsvImportReceipt(receiptMsg);
      onRegisterUndo?.({
        message: 'CSV-Import rückgängig machen',
        undo: () => {
          onUpdateItems(prevSnapshot);
          setCsvImportReceipt(null);
          onNotify('Bestands-Import zurückgesetzt.');
        }
      });
      triggerHapticFeedback(16);
      onNotify(`CSV eingespielt: ${receiptMsg}`);
    } catch {
      onNotify('CSV konnte nicht gelesen werden.');
    }
  };

  return (
    <section ref={sectionRef} data-testid="inventory-view" className="space-y-3.5">
      {/* Sektions-Kopf mit Anzahl & + Bestand */}
      <div className="flex items-center justify-between gap-2 px-1 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <Package className="w-5 h-5 shrink-0" style={{ color: themeColors.highlight }} />
          <h3 className="text-base font-bold text-[#F1F5F9] tracking-wide">
            Bestandsverwaltung
          </h3>
          <span className="text-xs font-mono font-semibold text-[#94A3B8] px-2 py-0.5 rounded-full bg-[#1C2028] border border-white/[0.07]">
            {items.length}
          </span>
          {lowStockCount > 0 && (
            <span className="text-xs font-mono font-semibold text-[#E5A93C] px-2 py-0.5 rounded-full bg-[#E5A93C]/12 border border-[#E5A93C]/30">
              {lowStockCount} niedrig
            </span>
          )}
        </div>

        <button
          type="button"
          data-testid="inventory-add-btn"
          onClick={() => (formOpen && !editingId ? closeForm() : openAddForm())}
          className="min-h-[44px] px-3.5 rounded-2xl text-xs font-bold text-white border border-[#3B8B9E]/40 flex items-center gap-1.5 active:scale-95 transition cursor-pointer shrink-0"
          style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Bestand</span>
        </button>
      </div>

      {/* Suchfeld & Projekt-Filter-Chips */}
      <div className="space-y-2">
        <input
          type="search"
          data-testid="inventory-search-input"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Bestand durchsuchen (Artikel, Kategorie, Notiz)..."
          className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-2xl text-xs bg-[#1C2028] text-[#F1F5F9] placeholder-[#94A3B8] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
        />

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setProjectFilter('ALL')}
            className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold border shrink-0 transition active:scale-95 cursor-pointer ${
              projectFilter === 'ALL'
                ? 'bg-[#163A44] text-white border-[#3B8B9E] shadow-sm'
                : 'bg-[#1C2028] text-[#94A3B8] border-white/[0.07] hover:text-white'
            }`}
          >
            Alle ({items.length})
          </button>

          {activeProjects.map((proj) => {
            const isActive = projectFilter === proj.id;
            const projCount = items.filter((it) => it.projectId === proj.id).length;
            const pColor = resolveProjectThemeColors(proj, proj.domain).primary;

            return (
              <button
                key={proj.id}
                type="button"
                onClick={() =>
                  setProjectFilter((prev) => (prev === proj.id ? 'ALL' : proj.id))
                }
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold border shrink-0 flex items-center gap-1.5 transition active:scale-95 cursor-pointer ${
                  isActive
                    ? 'text-white border-white/30 shadow-sm'
                    : 'bg-[#1C2028] text-[#94A3B8] border-white/[0.07] hover:text-white'
                }`}
                style={isActive ? { backgroundColor: pColor } : {}}
              >
                <span className="truncate max-w-[140px]">{proj.name}</span>
                <span className="font-mono text-xs px-1.5 py-0.5 rounded-md bg-black/30">
                  {projCount}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Excel-CSV-Roundtrip-Leiste */}
      <div className="p-3 rounded-2xl bg-[#1C2028] border border-white/[0.07] space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="inventory-csv-export-btn"
            onClick={handleExportCsv}
            className="flex-1 min-w-[148px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#14171D] hover:bg-[#252A34] text-[#F1F5F9] border border-white/10 flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#3B8B9E] shrink-0" />
            <span>Excel-CSV exportieren</span>
          </button>

          <label className="flex-1 min-w-[148px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#14171D] hover:bg-[#252A34] text-[#F1F5F9] border border-white/10 flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer">
            <Upload className="w-4 h-4 text-[#E5A93C] shrink-0" />
            <span>Excel-CSV einspielen</span>
            <input
              type="file"
              accept=".csv,text/csv"
              data-testid="inventory-csv-import-input"
              onChange={(e) => void handleImportCsv(e)}
              className="hidden"
            />
          </label>
        </div>

        {csvImportReceipt && (
          <div
            data-testid="inventory-csv-import-receipt"
            className="px-3 py-2 rounded-xl bg-[#E5A93C]/12 border border-[#E5A93C]/30 text-xs font-semibold text-[#E5A93C] flex items-center justify-between gap-2"
          >
            <span className="break-words">{csvImportReceipt}</span>
            <button
              type="button"
              onClick={() => setCsvImportReceipt(null)}
              className="min-h-[44px] px-2 text-xs text-[#E5A93C] underline shrink-0 cursor-pointer"
            >
              OK
            </button>
          </div>
        )}
      </div>

      {/* Formular zum Anlegen oder Bearbeiten */}
      {formOpen && (
        <form
          data-testid="inventory-form"
          onSubmit={handleSubmitForm}
          className="p-4 rounded-2xl bg-[#1C2028] border border-white/10 space-y-3 shadow-lg"
        >
          <div className="text-xs font-bold text-[#F1F5F9]">
            {editingId ? 'Bestandsartikel bearbeiten' : 'Neuen Bestandsartikel erfassen'}
          </div>

          <input
            type="text"
            required
            autoFocus
            data-testid="inventory-form-name"
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            placeholder="Artikelname (z. B. Mehl Tipo 00)"
            className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-sm bg-[#14171D] text-[#F1F5F9] placeholder-[#94A3B8] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
          />

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8] block">Menge</label>
              <input
                type="text"
                inputMode="decimal"
                data-testid="inventory-form-qty"
                value={formQty}
                onChange={(e) => setFormQty(e.target.value)}
                placeholder="z. B. 15"
                className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-mono bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8] block">Einheit</label>
              <input
                type="text"
                data-testid="inventory-form-unit"
                value={formUnit}
                onChange={(e) => setFormUnit(e.target.value)}
                placeholder="kg, Stk., Karton..."
                className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-sm bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {UNIT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setFormUnit(preset)}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  formUnit === preset
                    ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                    : 'bg-[#14171D] text-[#94A3B8] border-white/10 hover:text-white'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8] block">Mindestbestand (opt.)</label>
              <input
                type="text"
                inputMode="decimal"
                data-testid="inventory-form-min"
                value={formMinQty}
                onChange={(e) => setFormMinQty(e.target.value)}
                placeholder="z. B. 5"
                className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-mono bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8] block">Projekt</label>
              <select
                data-testid="inventory-form-project"
                value={formProjectId}
                onChange={(e) => setFormProjectId(e.target.value)}
                className="w-full min-w-0 min-h-[44px] px-3 py-2 rounded-xl text-xs bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
              >
                {activeProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              data-testid="inventory-form-category"
              value={formCategory}
              onChange={(e) => setFormCategory(e.target.value)}
              placeholder="Kategorie (opt.)"
              className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs bg-[#14171D] text-[#F1F5F9] placeholder-[#94A3B8] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
            />
            <input
              type="text"
              data-testid="inventory-form-notes"
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              placeholder="Notiz / Lagerort (opt.)"
              className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs bg-[#14171D] text-[#F1F5F9] placeholder-[#94A3B8] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={closeForm}
              className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-[#94A3B8] hover:text-white cursor-pointer"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              data-testid="inventory-form-save"
              disabled={!formName.trim()}
              className="min-h-[44px] px-5 rounded-xl text-xs font-bold text-white shadow-md active:scale-95 transition disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: themeColors.primary }}
            >
              Speichern
            </button>
          </div>
        </form>
      )}

      {/* Bestandsliste */}
      {filteredItems.length === 0 ? (
        <div className="p-6 rounded-2xl bg-[#1C2028] border border-white/[0.07] text-center space-y-2">
          <Package className="w-7 h-7 text-[#94A3B8] mx-auto" />
          <div className="text-sm font-semibold text-[#F1F5F9]">
            {items.length === 0 ? 'Noch kein Bestand erfasst' : 'Keine passenden Artikel'}
          </div>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Per „Bestand“, per Sprache („Bestand: 15 kg Mehl Tipo 00“) oder per Excel-CSV einspielen.
          </p>
        </div>
      ) : (
        <div ref={listRef} className="space-y-2.5">
          {filteredItems.map((item) => {
            const proj =
              allProjects.find((p) => p.id === item.projectId) || activeProject;
            const projColor = proj
              ? resolveProjectThemeColors(proj, proj.domain).primary
              : themeColors.primary;
            const isLowStock =
              typeof item.minQuantity === 'number' &&
              Number.isFinite(item.minQuantity) &&
              item.quantity <= item.minQuantity;

            return (
              <div
                key={item.id}
                id={`inventory-card-${item.id}`}
                data-testid="inventory-item-card"
                className="p-3.5 rounded-2xl bg-[#1C2028] border border-white/[0.07] space-y-2.5 shadow-sm"
                style={{ borderLeft: `3px solid ${projColor}` }}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1 space-y-1">
                    {/* Mehrzeiliger Artikelname ohne Ellipsis */}
                    <div className="text-base font-semibold text-[#F1F5F9] leading-snug break-words">
                      {item.name}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {proj && (
                        <span className="text-xs font-medium text-[#CBD5E1] px-2 py-0.5 rounded-md bg-[#14171D]">
                          {proj.name}
                        </span>
                      )}
                      {item.category && (
                        <span className="text-xs text-[#94A3B8] px-2 py-0.5 rounded-md bg-[#14171D]">
                          {item.category}
                        </span>
                      )}
                      {isLowStock && (
                        <span
                          data-testid="inventory-low-stock-badge"
                          className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-md border"
                          style={{
                            color: DESIGN_TOKENS.accentHoney,
                            backgroundColor: 'rgba(229,169,60,0.12)',
                            borderColor: 'rgba(229,169,60,0.3)'
                          }}
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Nachbestellen (Min: {formatGermanDecimal(item.minQuantity!)}{' '}
                            {item.unit})
                          </span>
                        </span>
                      )}
                    </div>

                    {item.notes && (
                      <div className="text-xs text-[#94A3B8] break-words">
                        {item.notes}
                      </div>
                    )}
                  </div>

                  {/* Stepper + JetBrains Mono Menge */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      data-testid="inventory-dec-btn"
                      onClick={() => handleStepQuantity(item, -1)}
                      aria-label={`Menge für ${item.name} verringern`}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-[#14171D] hover:bg-[#252A34] text-[#F1F5F9] border border-white/10 flex items-center justify-center active:scale-95 transition cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <div
                      data-testid="inventory-item-qty"
                      className="min-w-[60px] px-2 text-center font-mono text-sm font-bold text-[#F1F5F9]"
                    >
                      {formatGermanDecimal(item.quantity)}{' '}
                      <span className="text-xs font-normal text-[#94A3B8]">{item.unit}</span>
                    </div>
                    <button
                      type="button"
                      data-testid="inventory-inc-btn"
                      onClick={() => handleStepQuantity(item, 1)}
                      aria-label={`Menge für ${item.name} erhöhen`}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-[#14171D] hover:bg-[#252A34] text-[#F1F5F9] border border-white/10 flex items-center justify-center active:scale-95 transition cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Aktionszeile */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
                  {isLowStock && (
                    <button
                      type="button"
                      data-testid="inventory-to-cart-btn"
                      onClick={() => handleSendToCart(item)}
                      className="min-h-[44px] px-3 rounded-xl text-xs font-bold text-[#14171D] flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
                      style={{ backgroundColor: DESIGN_TOKENS.accentHoney }}
                    >
                      <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                      <span>Auf Einkauf</span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="inventory-edit-btn"
                    onClick={() => openEditForm(item)}
                    className="min-h-[44px] px-3 rounded-xl text-xs font-semibold bg-[#14171D] hover:bg-[#252A34] text-[#F1F5F9] border border-white/10 flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#3B8B9E] shrink-0" />
                    <span>Bearbeiten</span>
                  </button>

                  <button
                    type="button"
                    data-testid="inventory-delete-btn"
                    onClick={() => handleDeleteWithUndo(item)}
                    className="min-h-[44px] px-3 rounded-xl text-xs font-semibold bg-[#EF4444]/10 hover:bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/25 flex items-center gap-1.5 active:scale-95 transition cursor-pointer ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Löschen</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
