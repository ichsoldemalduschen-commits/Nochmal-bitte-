import { EventSalesLog } from '../types';
import { getActiveExportPrefix } from './storage';

export function exportEventSalesToCsv(logs: EventSalesLog[]): void {
  const header = [
    'Datum_Uhrzeit',
    'Event_Name',
    'Pizzen_Gesamt',
    'Umsatz_Brutto_EUR',
    'Wareneinsatz_EUR',
    'Rohertrag_EUR',
    'Feuerwehrauto_Fonds_Trinkgeld_EUR',
    'Sorten_Aufschluesselung'
  ];

  const rows = logs.map((l) => {
    const breakdown = l.items.map((i) => `${i.name}: ${i.count}x`).join(' | ');
    return [
      `"${l.timestamp}"`,
      `"${l.eventName.replace(/"/g, '""')}"`,
      l.totalPizzas,
      l.grossRevenue.toFixed(2).replace('.', ','),
      l.cogsTotal.toFixed(2).replace('.', ','),
      l.grossProfit.toFixed(2).replace('.', ','),
      l.firetruckTipFund.toFixed(2).replace('.', ','),
      `"${breakdown}"`
    ].join(';');
  });

  const csvContent = '\uFEFF' + [header.join(';'), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${getActiveExportPrefix()}-abrechnungen-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function formatIcsLocalDateTime(date: Date, totalMinutes?: number): string {
  const y = date.getFullYear();
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hasExplicitMin = typeof totalMinutes === 'number' && Number.isFinite(totalMinutes);
  const h = String(hasExplicitMin ? Math.floor(totalMinutes / 60) : date.getHours()).padStart(2, '0');
  const mi = String(hasExplicitMin ? totalMinutes % 60 : date.getMinutes()).padStart(2, '0');
  const s = hasExplicitMin ? '00' : String(date.getSeconds()).padStart(2, '0');
  return `${y}${mo}${d}T${h}${mi}${s}`;
}

export const exportSalesLogsCsv = exportEventSalesToCsv;
