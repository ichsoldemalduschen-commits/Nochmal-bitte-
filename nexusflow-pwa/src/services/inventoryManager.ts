import { InventoryItem, Project } from '../types';
import { normalizeCartComparisonText } from './gastroInventoryBridge';
import { getActiveExportPrefix } from './storage';

export interface InventoryCsvImportResult {
  mergedItems: InventoryItem[];
  updatedCount: number;
  addedCount: number;
  skippedCount: number;
}

export interface UpsertInventoryInput {
  id?: string;
  name: string;
  quantity: number;
  unit?: string;
  mode?: 'set' | 'delta';
  minQuantity?: number;
  projectId: string;
  category?: string;
  notes?: string;
}

export interface UpsertInventoryResult {
  nextItems: InventoryItem[];
  item: InventoryItem;
  action: 'created' | 'updated';
  previousItem?: InventoryItem;
}

function escapeCsvCell(raw: string | number | undefined, delimiter = ';'): string {
  const str = raw === undefined || raw === null ? '' : String(raw);
  if (
    str.includes(delimiter) ||
    str.includes('"') ||
    str.includes('\n') ||
    str.includes('\r')
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatGermanDecimal(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Number(Math.max(0, value).toFixed(3));
  if (Number.isInteger(rounded)) return String(rounded);
  return String(rounded).replace('.', ',');
}

export function parseGermanNumber(raw: string | number | undefined | null): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.max(0, Number(raw.toFixed(3))) : null;
  }
  const str = String(raw ?? '')
    .replace(/\u00A0/g, '')
    .replace(/\s+/g, '')
    .trim();
  if (!str) return null;

  const hasComma = str.includes(',');
  const hasDot = str.includes('.');
  let normalized = str;

  if (hasComma && hasDot) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      // Deutsches Format z. B. 1.450,5
      normalized = str.replace(/\./g, '').replace(',', '.');
    } else {
      // Englisches Format z. B. 1,450.5
      normalized = str.replace(/,/g, '');
    }
  } else if (hasComma) {
    normalized = str.replace(',', '.');
  } else if (hasDot && /^\d{1,3}(\.\d{3})+$/.test(str)) {
    // Tausenderpunkte ohne Dezimalteil z. B. 1.500
    normalized = str.replace(/\./g, '');
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Number(num.toFixed(3)));
}

/**
 * Erzeugt eine Excel-kompatible deutsche CSV (UTF-8-BOM, Semikolon, Dezimalkomma).
 */
export function exportInventoryToGermanCsv(
  items: InventoryItem[],
  projects: Project[]
): string {
  const projectNameById = new Map<string, string>();
  for (const proj of projects) {
    projectNameById.set(proj.id, proj.name);
  }

  const header = [
    'Artikel',
    'Menge',
    'Einheit',
    'Mindestbestand',
    'Projekt',
    'Kategorie',
    'Notiz',
    'ID'
  ];

  const rows = items.map((item) => {
    const projectLabel = projectNameById.get(item.projectId) || item.projectId || '';
    const minStr =
      typeof item.minQuantity === 'number' && Number.isFinite(item.minQuantity)
        ? formatGermanDecimal(item.minQuantity)
        : '';

    return [
      escapeCsvCell(item.name),
      escapeCsvCell(formatGermanDecimal(item.quantity)),
      escapeCsvCell(item.unit || 'Stk.'),
      escapeCsvCell(minStr),
      escapeCsvCell(projectLabel),
      escapeCsvCell(item.category || ''),
      escapeCsvCell(item.notes || ''),
      escapeCsvCell(item.id)
    ].join(';');
  });

  return '\uFEFF' + [header.join(';'), ...rows].join('\r\n');
}

export function downloadInventoryCsv(
  items: InventoryItem[],
  projects: Project[],
  filename = `${getActiveExportPrefix()}-bestand.csv`
): void {
  const csvContent = exportInventoryToGermanCsv(items, projects);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Liest eine hochgeladene CSV-Datei robust ein (UTF-8 mit Fallback auf Windows-1252 für deutsches Excel).
 */
export async function readCsvFileText(file: File): Promise<string> {
  if (typeof file.arrayBuffer === 'function') {
    const buffer = await file.arrayBuffer();
    const utf8Text = new TextDecoder('utf-8').decode(buffer);
    if (!utf8Text.includes('\uFFFD')) {
      return utf8Text;
    }
    try {
      return new TextDecoder('windows-1252').decode(buffer);
    } catch {
      return utf8Text;
    }
  }
  return file.text();
}

function detectCsvDelimiter(headerLine: string): ';' | ',' {
  let semicolonCount = 0;
  let commaCount = 0;
  let inQuotes = false;

  for (let i = 0; i < headerLine.length; i += 1) {
    const ch = headerLine[i];
    if (ch === '"') {
      if (inQuotes && headerLine[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (!inQuotes) {
      if (ch === ';') semicolonCount += 1;
      else if (ch === ',') commaCount += 1;
    }
  }

  return semicolonCount >= commaCount ? ';' : ',';
}

function parseCsvRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      continue;
    }

    if (ch === delimiter) {
      currentRow.push(currentCell);
      currentCell = '';
      continue;
    }

    if (ch === '\r' && next === '\n') {
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
      i += 1;
      continue;
    }

    if (ch === '\n' || ch === '\r') {
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
      continue;
    }

    currentCell += ch;
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    rows.push(currentRow);
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
}

function resolveProjectIdFromCsvCell(
  rawProject: string,
  projects: Project[],
  fallbackProjectId: string
): string {
  const clean = String(rawProject || '').trim();
  if (!clean) return fallbackProjectId;

  const exactId = projects.find((p) => p.id.toLowerCase() === clean.toLowerCase());
  if (exactId) return exactId.id;

  const normCell = normalizeCartComparisonText(clean);
  if (!normCell) return fallbackProjectId;

  const exactName = projects.find(
    (p) => normalizeCartComparisonText(p.name) === normCell
  );
  if (exactName) return exactName.id;

  const partialMatch = projects.find((p) => {
    const normName = normalizeCartComparisonText(p.name);
    return (
      normName.length >= 3 &&
      (normName.includes(normCell) || normCell.includes(normName))
    );
  });

  return partialMatch ? partialMatch.id : fallbackProjectId;
}

/** Zutaten und Material gehören zum Verkaufswagen: das Projekt mit Verkaufs-Klicker oder Teigrechner */
export function pickInventoryProject(projects: Project[]): Project | undefined {
  return projects.find(
    (p) => !p.archived && (p.enabledPlugins || []).some((id) => id === 'pos-tap-clicker' || id === 'event-quantity-calc')
  );
}

function buildNameProjectKey(name: string, projectId: string): string {
  return `${projectId}::${normalizeCartComparisonText(name)}`;
}

/**
 * Liest eine aus Excel nachbearbeitete CSV sauber zurück und führt ein verlustfreies Merge durch.
 */
export function parseInventoryCsvImport(
  csvText: string,
  existingItems: InventoryItem[],
  projects: Project[],
  fallbackProjectId: string
): InventoryCsvImportResult {
  const cleanedText = String(csvText || '').replace(/^\uFEFF/, '').trim();
  if (!cleanedText) {
    return {
      mergedItems: [...existingItems],
      updatedCount: 0,
      addedCount: 0,
      skippedCount: 0
    };
  }

  const firstNewline = cleanedText.search(/\r?\n/);
  const firstLine = firstNewline === -1 ? cleanedText : cleanedText.slice(0, firstNewline);
  const delimiter = detectCsvDelimiter(firstLine);
  const rows = parseCsvRows(cleanedText, delimiter);

  if (rows.length < 2) {
    return {
      mergedItems: [...existingItems],
      updatedCount: 0,
      addedCount: 0,
      skippedCount: 0
    };
  }

  const headers = rows[0].map((h) => normalizeCartComparisonText(h));
  const findCol = (aliases: string[]): number =>
    headers.findIndex((h) => aliases.includes(h));

  const colName = findCol(['artikel', 'name', 'bezeichnung', 'produkt']);
  const colQty = findCol(['menge', 'bestand', 'ist menge', 'anzahl']);
  const colUnit = findCol(['einheit', 'unit']);
  const colMin = findCol(['mindestbestand', 'min', 'mindestmenge']);
  const colProject = findCol(['projekt', 'project', 'projekt id']);
  const colCategory = findCol(['kategorie', 'category']);
  const colNotes = findCol(['notiz', 'notizen', 'hinweis', 'notes']);
  const colId = findCol(['id']);

  const nameIdx = colName >= 0 ? colName : 0;
  const qtyIdx = colQty >= 0 ? colQty : 1;
  const unitIdx = colUnit >= 0 ? colUnit : 2;
  const minIdx = colMin >= 0 ? colMin : 3;
  const projectIdx = colProject >= 0 ? colProject : 4;
  const categoryIdx = colCategory >= 0 ? colCategory : 5;
  const notesIdx = colNotes >= 0 ? colNotes : 6;
  const idIdx = colId >= 0 ? colId : 7;

  const merged = existingItems.map((it) => ({ ...it }));
  const indexById = new Map<string, number>();
  const indexByNameProj = new Map<string, number>();

  merged.forEach((item, idx) => {
    indexById.set(item.id, idx);
    indexByNameProj.set(buildNameProjectKey(item.name, item.projectId), idx);
  });

  const nowIso = new Date().toISOString();
  const resolvedFallbackId =
    fallbackProjectId || projects.find((p) => !p.archived)?.id || projects[0]?.id || '';

  let updatedCount = 0;
  let addedCount = 0;
  let skippedCount = 0;
  const touchedIndices = new Set<number>();

  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r];
    const rawName = String(row[nameIdx] ?? '').trim();
    const rawQty = row[qtyIdx];
    const parsedQty = parseGermanNumber(rawQty);

    if (!rawName || parsedQty === null) {
      skippedCount += 1;
      continue;
    }

    const rawUnit = String(row[unitIdx] ?? '').trim();
    const rawMin = row[minIdx];
    const parsedMin =
      rawMin !== undefined && String(rawMin).trim() !== '' ? parseGermanNumber(rawMin) : undefined;
    const rawProject = String(row[projectIdx] ?? '').trim();
    const resolvedProjectId = resolveProjectIdFromCsvCell(
      rawProject,
      projects,
      resolvedFallbackId
    );
    const rawCategory = String(row[categoryIdx] ?? '').trim();
    const rawNotes = String(row[notesIdx] ?? '').trim();
    const rawId = String(row[idIdx] ?? '').trim();

    let matchIdx: number | undefined =
      rawId && indexById.has(rawId) ? indexById.get(rawId) : undefined;
    if (matchIdx === undefined) {
      matchIdx = indexByNameProj.get(buildNameProjectKey(rawName, resolvedProjectId));
    }

    if (matchIdx !== undefined) {
      const existing = merged[matchIdx];
      const finalProjectId = rawProject ? resolvedProjectId : existing.projectId;
      merged[matchIdx] = {
        ...existing,
        name: rawName,
        quantity: parsedQty,
        unit: rawUnit || existing.unit || 'Stk.',
        ...(parsedMin !== undefined && parsedMin !== null
          ? { minQuantity: parsedMin }
          : rawMin !== undefined && String(rawMin).trim() === ''
            ? { minQuantity: undefined }
            : {}),
        projectId: finalProjectId,
        ...(rawCategory ? { category: rawCategory } : {}),
        ...(rawNotes ? { notes: rawNotes } : {}),
        updatedAt: nowIso
      };
      indexByNameProj.set(buildNameProjectKey(rawName, finalProjectId), matchIdx);
      if (!touchedIndices.has(matchIdx)) {
        touchedIndices.add(matchIdx);
        updatedCount += 1;
      }
    } else {
      const newId =
        rawId && !indexById.has(rawId)
          ? rawId
          : `inv-${Date.now()}-${r}-${Math.random().toString(36).slice(2, 6)}`;
      const newItem: InventoryItem = {
        id: newId,
        name: rawName,
        quantity: parsedQty,
        unit: rawUnit || 'Stk.',
        ...(parsedMin !== undefined && parsedMin !== null ? { minQuantity: parsedMin } : {}),
        projectId: resolvedProjectId,
        ...(rawCategory ? { category: rawCategory } : {}),
        ...(rawNotes ? { notes: rawNotes } : {}),
        updatedAt: nowIso
      };
      const newIdx = merged.length;
      merged.push(newItem);
      indexById.set(newItem.id, newIdx);
      indexByNameProj.set(buildNameProjectKey(newItem.name, newItem.projectId), newIdx);
      touchedIndices.add(newIdx);
      addedCount += 1;
    }
  }

  return {
    mergedItems: merged,
    updatedCount,
    addedCount,
    skippedCount
  };
}

/**
 * Helfer für Sprach- und UI-Eingaben: aktualisiert bei gleichem Artikel + Projekt oder legt neu an.
 * Unterstützt absolutes Setzen (mode: 'set') sowie Zu-/Abbuchen (mode: 'delta'), clamp auf >= 0.
 */
export function upsertInventoryByName(
  items: InventoryItem[],
  incoming: UpsertInventoryInput
): UpsertInventoryResult {
  const cleanName = String(incoming.name || '').trim() || 'Artikel';
  const cleanProjId = String(incoming.projectId || '').trim();
  const mode = incoming.mode === 'delta' ? 'delta' : 'set';
  const rawQty = Number(incoming.quantity);
  const safeInputQty = Number.isFinite(rawQty) ? rawQty : 0;
  const nowIso = new Date().toISOString();

  const normIncomingName = normalizeCartComparisonText(cleanName);
  const existingIdx = items.findIndex((it) => {
    if (incoming.id && it.id === incoming.id) return true;
    return (
      it.projectId === cleanProjId &&
      normalizeCartComparisonText(it.name) === normIncomingName
    );
  });

  if (existingIdx !== -1) {
    const prev = items[existingIdx];
    const computedQty = mode === 'delta' ? prev.quantity + safeInputQty : safeInputQty;
    const clampedQty = Math.max(0, Number(computedQty.toFixed(3)));
    const updatedItem: InventoryItem = {
      ...prev,
      name: cleanName,
      quantity: clampedQty,
      unit: incoming.unit?.trim() || prev.unit || 'Stk.',
      ...(incoming.minQuantity !== undefined
        ? {
            minQuantity: Number.isFinite(incoming.minQuantity)
              ? Math.max(0, Number(incoming.minQuantity.toFixed(3)))
              : undefined
          }
        : {}),
      ...(incoming.category?.trim() ? { category: incoming.category.trim() } : {}),
      ...(incoming.notes?.trim() ? { notes: incoming.notes.trim() } : {}),
      updatedAt: nowIso
    };
    const nextItems = items.map((it, idx) => (idx === existingIdx ? updatedItem : it));
    return {
      nextItems,
      item: updatedItem,
      action: 'updated',
      previousItem: prev
    };
  }

  const initialQty = Math.max(0, Number(safeInputQty.toFixed(3)));
  const newItem: InventoryItem = {
    id: incoming.id || `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    quantity: initialQty,
    unit: incoming.unit?.trim() || 'Stk.',
    ...(incoming.minQuantity !== undefined && Number.isFinite(incoming.minQuantity)
      ? { minQuantity: Math.max(0, Number(incoming.minQuantity.toFixed(3))) }
      : {}),
    projectId: cleanProjId,
    ...(incoming.category?.trim() ? { category: incoming.category.trim() } : {}),
    ...(incoming.notes?.trim() ? { notes: incoming.notes.trim() } : {}),
    updatedAt: nowIso
  };

  return {
    nextItems: [newItem, ...items],
    item: newItem,
    action: 'created'
  };
}

/**
 * Sucht einen Bestandsartikel nach ID oder normalisiertem Namen (bevorzugt aktives Projekt).
 */
export function findBestInventoryMatch(
  items: InventoryItem[],
  query: { id?: string; name?: string; preferredProjectId?: string }
): InventoryItem | null {
  if (query.id) {
    const byId = items.find((it) => it.id === query.id);
    if (byId) return byId;
  }

  const normQuery = normalizeCartComparisonText(query.name || '');
  if (!normQuery) return null;

  const ordered = query.preferredProjectId
    ? [
        ...items.filter((it) => it.projectId === query.preferredProjectId),
        ...items.filter((it) => it.projectId !== query.preferredProjectId)
      ]
    : items;

  const exact = ordered.find((it) => normalizeCartComparisonText(it.name) === normQuery);
  if (exact) return exact;

  const partial = ordered.find((it) => {
    const normIt = normalizeCartComparisonText(it.name);
    return (
      normIt.length >= 3 &&
      normQuery.length >= 3 &&
      (normIt.includes(normQuery) || normQuery.includes(normIt))
    );
  });

  return partial || null;
}

export function countLowStockInventoryItems(items: InventoryItem[]): number {
  return items.filter(
    (it) => typeof it.minQuantity === 'number' && Number.isFinite(it.minQuantity) && it.quantity <= it.minQuantity
  ).length;
}
