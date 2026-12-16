import { useEffect, useState } from 'react';
import { Project, WorkTimeEntry } from '../types';
import {
  getActiveExportPrefix,
  loadWorkTimes,
  loadWorkTimesAsync,
  normalizeWorkTimes,
  saveWorkTimes
} from './storage';

const MINUTE = 60_000;

/** Gearbeitete Minuten ohne Pausen; eine laufende Zeit oder Pause zählt bis jetzt. */
export function workedMinutes(entry: WorkTimeEntry, now: Date = new Date()): number {
  const end = entry.end ? Date.parse(entry.end) : now.getTime();
  const total = (end - Date.parse(entry.start)) / MINUTE;
  const openPause =
    !entry.end && entry.pauseStartedAt ? (now.getTime() - Date.parse(entry.pauseStartedAt)) / MINUTE : 0;
  return Math.max(0, Math.round(total - entry.pauseMinutes - Math.max(0, openPause)));
}

/** 405 → „6:45 Std.“ */
export function formatHours(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')} Std.`;
}

/** 405 → „6,75“ für Tabellen */
function decimalHours(minutes: number): string {
  return (Math.round((minutes / 60) * 100) / 100).toFixed(2).replace('.', ',');
}

/** Laufende Uhr: gearbeitete Zeit sekundengenau, „2:05:09“ */
export function formatTimer(entry: WorkTimeEntry, now: Date = new Date()): string {
  const end = entry.end ? Date.parse(entry.end) : now.getTime();
  const openPause = !entry.end && entry.pauseStartedAt ? now.getTime() - Date.parse(entry.pauseStartedAt) : 0;
  const ms = end - Date.parse(entry.start) - entry.pauseMinutes * MINUTE - Math.max(0, openPause);
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Projekte, für die Arbeitszeit eingeschaltet ist (ohne archivierte). */
export function workTimeProjects(projects: Project[]): Project[] {
  return projects.filter((p) => p.workTimeEnabled && !p.archived);
}

/** Grober Betrag: Stunden mal Stundenlohn des jeweiligen Projekts. null, wenn kein Lohn hinterlegt ist. */
export function estimateEarnings(entries: WorkTimeEntry[], projects: Project[], now: Date = new Date()): number | null {
  let sum = 0;
  let anyRate = false;
  for (const e of entries) {
    const rate = projects.find((p) => p.id === e.projectId)?.workTimeHourlyRate;
    if (!rate) continue;
    anyRate = true;
    sum += (workedMinutes(e, now) / 60) * rate;
  }
  return anyRate ? Math.round(sum * 100) / 100 : null;
}

export function formatEuro(amount: number): string {
  return `${amount.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

export function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

/** Tag im Ortszeit-Format YYYY-MM-DD; eine Schicht über Mitternacht zählt zum Anfangstag. */
export function localDayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getRunningEntry(entries: WorkTimeEntry[]): WorkTimeEntry | null {
  return entries.find((e) => !e.end) ?? null;
}

export function startWork(entries: WorkTimeEntry[], projectId: string, now: Date = new Date()): WorkTimeEntry[] {
  if (getRunningEntry(entries)) return entries;
  return [
    ...entries,
    { id: `wt-${now.getTime()}`, projectId, start: now.toISOString(), pauseMinutes: 0 }
  ];
}

function closePause(entry: WorkTimeEntry, now: Date): WorkTimeEntry {
  if (!entry.pauseStartedAt) return entry;
  const extra = Math.max(0, Math.round((now.getTime() - Date.parse(entry.pauseStartedAt)) / MINUTE));
  const { pauseStartedAt: _closed, ...rest } = entry;
  return { ...rest, pauseMinutes: entry.pauseMinutes + extra };
}

export function stopWork(entries: WorkTimeEntry[], now: Date = new Date()): WorkTimeEntry[] {
  return entries.map((e) => (e.end ? e : { ...closePause(e, now), end: now.toISOString() }));
}

export function togglePause(entries: WorkTimeEntry[], now: Date = new Date()): WorkTimeEntry[] {
  return entries.map((e) => {
    if (e.end) return e;
    return e.pauseStartedAt ? closePause(e, now) : { ...e, pauseStartedAt: now.toISOString() };
  });
}

export interface MonthSummary {
  entries: WorkTimeEntry[];
  totalMinutes: number;
  dayCount: number;
}

/** Alle Zeiten eines Monats (month 0–11), auf Wunsch nur eines Projekts. */
export function summarizeMonth(
  entries: WorkTimeEntry[],
  year: number,
  month: number,
  projectId: string | null,
  now: Date = new Date()
): MonthSummary {
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
  const inMonth = entries
    .filter((e) => localDayKey(e.start).startsWith(prefix))
    .filter((e) => !projectId || e.projectId === projectId)
    .sort((a, b) => Date.parse(b.start) - Date.parse(a.start));
  return {
    entries: inMonth,
    totalMinutes: inMonth.reduce((sum, e) => sum + workedMinutes(e, now), 0),
    dayCount: new Set(inMonth.map((e) => localDayKey(e.start))).size
  };
}

function csvCell(value: string): string {
  return /[;"\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Monatsliste als Tabelle für Excel (Semikolon, Komma-Zahlen). */
export function workTimesToCsv(entries: WorkTimeEntry[], projects: Project[], now: Date = new Date()): string {
  const names = new Map(projects.map((p) => [p.id, p.name]));
  const header = ['Datum', 'Projekt', 'Kommen', 'Gehen', 'Pause (Min.)', 'Stunden', 'Notiz'];
  const sorted = [...entries].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const rows = sorted.map((e) =>
    [
      new Date(e.start).toLocaleDateString('de-DE'),
      names.get(e.projectId) || '',
      formatClock(e.start),
      e.end ? formatClock(e.end) : 'läuft',
      String(e.pauseMinutes),
      decimalHours(workedMinutes(e, now)),
      e.note || ''
    ]
      .map(csvCell)
      .join(';')
  );
  const total = sorted.reduce((sum, e) => sum + workedMinutes(e, now), 0);
  rows.push(['Summe', '', '', '', '', decimalHours(total), ''].join(';'));
  return '﻿' + [header.join(';'), ...rows].join('\r\n');
}

export function downloadWorkTimesCsv(csv: string, monthLabel: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${getActiveExportPrefix()}-arbeitszeit-${monthLabel}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Arbeitszeiten lesen und speichern; alle offenen Ansichten bleiben im Gleichschritt. */
export function useWorkTimes(): [WorkTimeEntry[], (next: WorkTimeEntry[]) => void] {
  const [entries, setEntries] = useState<WorkTimeEntry[]>(loadWorkTimes);

  useEffect(() => {
    let cancelled = false;
    void loadWorkTimesAsync().then((rows) => {
      if (!cancelled) setEntries(rows);
    });
    const onUpdate = (event: Event) => {
      const detail = (event as CustomEvent<WorkTimeEntry[]>).detail;
      if (Array.isArray(detail)) setEntries(detail);
    };
    window.addEventListener('banditos:work-times-updated', onUpdate);
    return () => {
      cancelled = true;
      window.removeEventListener('banditos:work-times-updated', onUpdate);
    };
  }, []);

  const update = (next: WorkTimeEntry[]) => {
    setEntries(normalizeWorkTimes(next));
    void saveWorkTimes(next);
  };
  return [entries, update];
}

/** Uhr, die nur tickt, solange etwas läuft. */
export function useTickingNow(active: boolean, intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return;
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [active, intervalMs]);
  return now;
}
