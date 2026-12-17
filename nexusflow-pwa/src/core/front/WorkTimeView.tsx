import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Pause, Play, Plus, Settings2, Square } from 'lucide-react';
import { Project, WorkTimeEntry } from '../../types';
import { FloatingWindow } from './FloatingWindow';
import {
  downloadWorkTimesCsv,
  estimateEarnings,
  formatClock,
  formatEuro,
  formatHours,
  formatTimer,
  getRunningEntry,
  localDayKey,
  startWork,
  stopWork,
  summarizeMonth,
  togglePause,
  useTickingNow,
  useWorkTimes,
  workTimeProjects,
  workTimesToCsv,
  workedMinutes
} from '../../services/workTime';

interface WorkTimeViewProps {
  activeProject?: Project;
  allProjects: Project[];
  onRegisterUndo?: (action: { message: string; undo: () => void }) => void;
  onNotify: (msg: string) => void;
  onUpdateProject?: (projectId: string, patch: Partial<Project>) => void;
}

const CARD = 'p-4 rounded-2xl bg-[#1C2028] border border-white/[0.07]';
const CHIP =
  'min-h-[44px] px-3.5 rounded-xl text-sm font-semibold border active:scale-95 transition cursor-pointer';
const CHIP_ON = 'bg-[#163A44] text-white border-[#3B8B9E]/60';
const CHIP_OFF = 'bg-[#14171D] text-[#CBD5E1] border-white/10';
const SECONDARY_BTN =
  'min-h-[48px] px-4 rounded-xl text-sm font-semibold bg-[#14171D] text-[#F1F5F9] border border-white/10 flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer disabled:opacity-40 disabled:cursor-default';
const FIELD =
  'w-full min-h-[48px] px-3 rounded-xl bg-[#14171D] border border-white/10 text-[15px] text-[#F1F5F9]';

interface FormState {
  id: string | null;
  projectId: string;
  date: string;
  from: string;
  to: string;
  pause: string;
  note: string;
}

function toTimeInput(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Stundenlohn-Feld: Komma erlaubt, leer heißt kein Lohn. */
const RateField: React.FC<{ project: Project; onChange: (rate: number | undefined) => void }> = ({
  project,
  onChange
}) => {
  const [text, setText] = useState(
    project.workTimeHourlyRate ? project.workTimeHourlyRate.toFixed(2).replace('.', ',') : ''
  );
  return (
    <label className="flex items-center gap-2">
      <span className="text-sm text-[#94A3B8] shrink-0">Stundenlohn</span>
      <input
        type="text"
        inputMode="decimal"
        data-testid={`worktime-rate-${project.id}`}
        value={text}
        placeholder="z. B. 15,50"
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value.replace(',', '.'));
          onChange(e.target.value.trim() && Number.isFinite(n) && n > 0 ? n : undefined);
        }}
        className="w-28 min-h-[44px] px-3 rounded-xl bg-[#14171D] border border-white/10 text-[15px] text-[#F1F5F9]"
      />
      <span className="text-sm text-[#94A3B8]">€</span>
    </label>
  );
};

function dayLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
}

/** Eigene Arbeitszeit: Kommen, Pause, Gehen, dazu der Monat auf einen Blick. */
export const WorkTimeView: React.FC<WorkTimeViewProps> = ({
  activeProject,
  allProjects,
  onRegisterUndo,
  onNotify,
  onUpdateProject
}) => {
  const [entries, saveEntries] = useWorkTimes();
  const running = getRunningEntry(entries);
  // Die Uhr läuft sekundengenau, solange gearbeitet wird
  const now = useTickingNow(Boolean(running), 1000);
  const openProjects = useMemo(() => allProjects.filter((p) => !p.archived), [allProjects]);
  const projects = useMemo(() => workTimeProjects(allProjects), [allProjects]);
  const nameOf = (id: string) => allProjects.find((p) => p.id === id)?.name || 'Ohne Projekt';
  const [showSettings, setShowSettings] = useState(false);

  const lastUsed = [...entries].reverse().find((e) => projects.some((p) => p.id === e.projectId))?.projectId;
  const [pickedRaw, setPickedProjectId] = useState<string>(
    lastUsed || (activeProject?.workTimeEnabled ? activeProject.id : '') || projects[0]?.id || ''
  );
  const pickedProjectId = projects.some((p) => p.id === pickedRaw) ? pickedRaw : projects[0]?.id || '';
  const todayKey = localDayKey(new Date().toISOString());
  const lastToday = running
    ? null
    : [...entries].reverse().find((e) => e.end && localDayKey(e.start) === todayKey) || null;
  const shown = running || lastToday;

  const today = new Date();
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const isCurrentMonth = cursor.year === today.getFullYear() && cursor.month === today.getMonth();
  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleDateString('de-DE', {
    month: 'long',
    year: 'numeric'
  });
  const shiftMonth = (delta: number) =>
    setCursor(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });

  const trackedProjectIds = useMemo(
    () => Array.from(new Set(entries.map((e) => e.projectId))),
    [entries]
  );
  const [filterId, setFilterId] = useState<string | null>(null);
  const summary = summarizeMonth(entries, cursor.year, cursor.month, filterId, now);
  const earnings = estimateEarnings(summary.entries, allProjects, now);

  const [form, setForm] = useState<FormState | null>(null);
  const [formError, setFormError] = useState('');

  const formProjects = (current: string) =>
    openProjects.filter((p) => p.workTimeEnabled || p.id === current);

  const openNewForm = () => {
    setFormError('');
    setForm({
      id: null,
      projectId: pickedProjectId,
      date: localDayKey(new Date().toISOString()),
      from: '',
      to: '',
      pause: '0',
      note: ''
    });
  };

  const openEditForm = (entry: WorkTimeEntry) => {
    if (!entry.end) return;
    setFormError('');
    setForm({
      id: entry.id,
      projectId: entry.projectId,
      date: localDayKey(entry.start),
      from: toTimeInput(entry.start),
      to: toTimeInput(entry.end),
      pause: String(entry.pauseMinutes),
      note: entry.note || ''
    });
  };

  const saveForm = () => {
    if (!form) return;
    if (!form.date || !form.from || !form.to) {
      setFormError('Bitte Tag, Kommen und Gehen ausfüllen.');
      return;
    }
    const start = new Date(`${form.date}T${form.from}`);
    const end = new Date(`${form.date}T${form.to}`);
    // Gehen vor Kommen heißt: über Mitternacht gearbeitet
    if (end <= start) end.setDate(end.getDate() + 1);
    const pause = Math.max(0, Math.round(Number(form.pause.replace(',', '.')) || 0));
    if (pause >= (end.getTime() - start.getTime()) / 60_000) {
      setFormError('Die Pause ist länger als die Arbeitszeit.');
      return;
    }
    const entry: WorkTimeEntry = {
      id: form.id || `wt-${Date.now()}`,
      projectId: form.projectId,
      start: start.toISOString(),
      end: end.toISOString(),
      pauseMinutes: pause,
      ...(form.note.trim() ? { note: form.note.trim() } : {})
    };
    saveEntries(form.id ? entries.map((e) => (e.id === form.id ? entry : e)) : [...entries, entry]);
    setCursor({ year: start.getFullYear(), month: start.getMonth() });
    setForm(null);
    onNotify(form.id ? 'Zeit geändert.' : 'Zeit nachgetragen.');
  };

  const deleteFromForm = () => {
    if (!form?.id) return;
    const before = entries;
    saveEntries(entries.filter((e) => e.id !== form.id));
    setForm(null);
    if (onRegisterUndo) {
      onRegisterUndo({ message: 'Zeit gelöscht.', undo: () => saveEntries(before) });
    } else {
      onNotify('Zeit gelöscht.');
    }
  };

  const exportMonth = () => {
    const key = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}`;
    downloadWorkTimesCsv(workTimesToCsv(summary.entries, allProjects, now), key);
  };

  return (
    <div data-testid="worktime-view" className="space-y-4">
      {/* Jetzt: große Uhr mit Beginn und Ende, darunter Kommen oder Pause/Gehen */}
      <section data-testid="worktime-status" className={`${CARD} space-y-4`}>
        <div className="flex items-center justify-between gap-3">
          <p
            data-testid="worktime-state"
            className={`min-w-0 truncate text-sm font-semibold ${running ? 'text-[#E5A93C]' : 'text-[#94A3B8]'}`}
          >
            {running
              ? `${running.pauseStartedAt ? 'Pause' : 'Läuft'} · ${nameOf(running.projectId)}`
              : lastToday
                ? `Heute · ${nameOf(lastToday.projectId)}`
                : projects.length === 1
                  ? projects[0].name
                  : 'Nicht gestartet'}
          </p>
          <button
            type="button"
            data-testid="worktime-settings-toggle"
            aria-label="Einstellungen Arbeitszeit"
            aria-expanded={showSettings}
            onClick={() => setShowSettings((v) => !v)}
            className="w-11 h-11 -mr-2 rounded-xl text-[#94A3B8] hover:bg-white/5 flex items-center justify-center cursor-pointer shrink-0"
          >
            <Settings2 className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {showSettings && (
          <div data-testid="worktime-settings" className="p-3 rounded-2xl bg-[#14171D] border border-white/10 space-y-3">
            <p className="text-sm text-[#94A3B8]">Für welche Projekte erfasst du Arbeitszeit?</p>
            <ul className="space-y-2.5">
              {openProjects.map((p) => (
                <li key={p.id} className="space-y-2">
                  <button
                    type="button"
                    data-testid={`worktime-settings-enable-${p.id}`}
                    aria-pressed={Boolean(p.workTimeEnabled)}
                    onClick={() => onUpdateProject?.(p.id, { workTimeEnabled: !p.workTimeEnabled })}
                    className={`${CHIP} w-full text-left ${p.workTimeEnabled ? CHIP_ON : CHIP_OFF}`}
                  >
                    {p.name}
                  </button>
                  {p.workTimeEnabled && (
                    <RateField
                      project={p}
                      onChange={(rate) => onUpdateProject?.(p.id, { workTimeHourlyRate: rate })}
                    />
                  )}
                </li>
              ))}
            </ul>
            <p className="text-xs text-[#94A3B8]">
              Der Betrag ist nur grob gerechnet: Stunden mal Stundenlohn, ohne Steuern und Abzüge.
            </p>
          </div>
        )}

        {projects.length === 0 && !running ? (
          <div data-testid="worktime-setup" className="space-y-3">
            <p className="text-[15px] text-[#F1F5F9]">Für welches Projekt erfasst du Arbeitszeit?</p>
            <div className="flex flex-wrap gap-2">
              {openProjects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`worktime-enable-${p.id}`}
                  onClick={() => {
                    onUpdateProject?.(p.id, { workTimeEnabled: true });
                    setPickedProjectId(p.id);
                  }}
                  className={`${CHIP} ${CHIP_OFF}`}
                >
                  {p.name}
                </button>
              ))}
            </div>
            <p className="text-sm text-[#94A3B8]">Später änderst du das über das Zahnrad oder im Projekt.</p>
          </div>
        ) : (
          <>
            <div className="text-center">
              <p
                data-testid="worktime-clock"
                aria-live="off"
                className={`text-5xl font-bold tabular-nums tracking-tight ${shown ? 'text-[#F1F5F9]' : 'text-[#475569]'}`}
              >
                {shown ? formatTimer(shown, now) : '0:00:00'}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <div className="py-2 rounded-xl bg-[#14171D] border border-white/[0.06]">
                  <span className="block text-xs text-[#94A3B8]">Beginn</span>
                  <span data-testid="worktime-begin" className="block text-lg font-semibold text-[#F1F5F9] tabular-nums">
                    {shown ? formatClock(shown.start) : '–'}
                  </span>
                </div>
                <div className="py-2 rounded-xl bg-[#14171D] border border-white/[0.06]">
                  <span className="block text-xs text-[#94A3B8]">Ende</span>
                  <span data-testid="worktime-end" className="block text-lg font-semibold text-[#F1F5F9] tabular-nums">
                    {shown?.end ? formatClock(shown.end) : '–'}
                  </span>
                </div>
              </div>
            </div>

            {running ? (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="worktime-pause"
                  onClick={() => saveEntries(togglePause(entries))}
                  className={SECONDARY_BTN}
                >
                  {running.pauseStartedAt ? (
                    <Play className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Pause className="w-4 h-4" aria-hidden="true" />
                  )}
                  {running.pauseStartedAt ? 'Weiter' : 'Pause'}
                </button>
                <button
                  type="button"
                  data-testid="worktime-stop"
                  onClick={() => {
                    saveEntries(stopWork(entries));
                    onNotify(`Gehen gespeichert: ${formatHours(workedMinutes(running))}`);
                  }}
                  className="min-h-[48px] px-4 rounded-xl text-sm font-bold text-white bg-[#163A44] border border-[#3B8B9E]/60 flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer"
                >
                  <Square className="w-4 h-4" aria-hidden="true" />
                  Gehen
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {projects.length > 1 && (
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Projekt">
                    {projects.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        data-testid={`worktime-project-${p.id}`}
                        aria-pressed={pickedProjectId === p.id}
                        onClick={() => setPickedProjectId(p.id)}
                        className={`${CHIP} ${pickedProjectId === p.id ? CHIP_ON : CHIP_OFF}`}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  data-testid="worktime-start"
                  disabled={!pickedProjectId}
                  onClick={() => saveEntries(startWork(entries, pickedProjectId))}
                  className="w-full min-h-[56px] rounded-2xl text-base font-bold text-white bg-[#163A44] border border-[#3B8B9E]/60 flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer disabled:opacity-40"
                >
                  <Play className="w-5 h-5" aria-hidden="true" />
                  Kommen
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* Monat */}
      <section data-testid="worktime-month" className={`${CARD} space-y-3`}>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="worktime-prev"
            aria-label="Monat davor"
            onClick={() => shiftMonth(-1)}
            className="w-11 h-11 rounded-xl text-[#CBD5E1] hover:bg-white/5 flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" aria-hidden="true" />
          </button>
          <h3 data-testid="worktime-month-label" className="text-base font-semibold text-[#F1F5F9]">
            {monthLabel}
          </h3>
          <button
            type="button"
            data-testid="worktime-next"
            aria-label="Monat danach"
            disabled={isCurrentMonth}
            onClick={() => shiftMonth(1)}
            className="w-11 h-11 rounded-xl text-[#CBD5E1] hover:bg-white/5 flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-default"
          >
            <ChevronRight className="w-6 h-6" aria-hidden="true" />
          </button>
        </div>

        {trackedProjectIds.length > 1 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Nur ein Projekt zeigen">
            <button
              type="button"
              data-testid="worktime-filter-all"
              aria-pressed={filterId === null}
              onClick={() => setFilterId(null)}
              className={`${CHIP} ${filterId === null ? CHIP_ON : CHIP_OFF}`}
            >
              Alle
            </button>
            {trackedProjectIds.map((id) => (
              <button
                key={id}
                type="button"
                data-testid={`worktime-filter-${id}`}
                aria-pressed={filterId === id}
                onClick={() => setFilterId(id)}
                className={`${CHIP} ${filterId === id ? CHIP_ON : CHIP_OFF}`}
              >
                {nameOf(id)}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-baseline justify-between gap-3 px-1">
          <span data-testid="worktime-total" className="text-xl font-bold text-[#F1F5F9]">
            {formatHours(summary.totalMinutes)}
          </span>
          <span data-testid="worktime-days" className="text-sm text-[#94A3B8]">
            {summary.dayCount === 1 ? 'an 1 Tag' : `an ${summary.dayCount} Tagen`}
          </span>
        </div>
        {earnings !== null && (
          <p data-testid="worktime-earnings" className="px-1 -mt-1 text-[15px] text-[#CBD5E1]">
            etwa {formatEuro(earnings)}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" data-testid="worktime-add" onClick={openNewForm} className={SECONDARY_BTN}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Nachtragen
          </button>
          <button
            type="button"
            data-testid="worktime-export"
            onClick={exportMonth}
            disabled={summary.entries.length === 0}
            className={SECONDARY_BTN}
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Als Tabelle
          </button>
        </div>

        <FloatingWindow
          open={Boolean(form)}
          title={form?.id ? 'Zeit ändern' : 'Zeit nachtragen'}
          onClose={() => setForm(null)}
          testId="worktime-form-window"
        >
        {form && (
          <div data-testid="worktime-form" className="space-y-3">
            {formProjects(form.projectId).length > 1 && (
              <label className="block space-y-1">
                <span className="text-sm text-[#94A3B8]">Projekt</span>
                <select
                  data-testid="worktime-form-project"
                  value={form.projectId}
                  onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                  className={FIELD}
                >
                  {formProjects(form.projectId).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="block space-y-1">
              <span className="text-sm text-[#94A3B8]">Tag</span>
              <input
                type="date"
                data-testid="worktime-form-date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className={FIELD}
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-sm text-[#94A3B8]">Kommen</span>
                <input
                  type="time"
                  data-testid="worktime-form-from"
                  value={form.from}
                  onChange={(e) => setForm({ ...form, from: e.target.value })}
                  className={FIELD}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm text-[#94A3B8]">Gehen</span>
                <input
                  type="time"
                  data-testid="worktime-form-to"
                  value={form.to}
                  onChange={(e) => setForm({ ...form, to: e.target.value })}
                  className={FIELD}
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-sm text-[#94A3B8]">Pause in Minuten</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                data-testid="worktime-form-pause"
                value={form.pause}
                onChange={(e) => setForm({ ...form, pause: e.target.value })}
                className={FIELD}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-sm text-[#94A3B8]">Notiz (freiwillig)</span>
              <input
                type="text"
                data-testid="worktime-form-note"
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                className={FIELD}
              />
            </label>
            {formError && (
              <p role="alert" data-testid="worktime-form-error" className="text-sm text-[#F59E0B]">
                {formError}
              </p>
            )}
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                data-testid="worktime-form-save"
                onClick={saveForm}
                className="flex-1 min-h-[48px] px-4 rounded-xl text-sm font-bold text-white bg-[#163A44] border border-[#3B8B9E]/60 active:scale-95 transition cursor-pointer"
              >
                Speichern
              </button>
              <button
                type="button"
                data-testid="worktime-form-cancel"
                onClick={() => setForm(null)}
                className={SECONDARY_BTN}
              >
                Abbrechen
              </button>
              {form.id && (
                <button
                  type="button"
                  data-testid="worktime-form-delete"
                  onClick={deleteFromForm}
                  className={SECONDARY_BTN}
                >
                  Löschen
                </button>
              )}
            </div>
          </div>
        )}
        </FloatingWindow>

        {summary.entries.length === 0 ? (
          <p data-testid="worktime-empty" className="px-1 text-[15px] text-[#94A3B8]">
            In diesem Monat noch keine Zeiten.
          </p>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {summary.entries.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  data-testid={`worktime-entry-${e.id}`}
                  onClick={() => openEditForm(e)}
                  aria-label={e.end ? `${dayLabel(e.start)} ändern` : `${dayLabel(e.start)}, läuft noch`}
                  className="w-full min-h-[56px] py-2.5 px-1 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold text-[#F1F5F9]">
                      {dayLabel(e.start)}
                      {filterId === null && trackedProjectIds.length > 1 && (
                        <span className="font-normal text-[#94A3B8]"> · {nameOf(e.projectId)}</span>
                      )}
                    </span>
                    <span className="block text-sm text-[#94A3B8] truncate">
                      {formatClock(e.start)}–{e.end ? formatClock(e.end) : 'läuft'}
                      {e.pauseMinutes > 0 ? ` · Pause ${e.pauseMinutes} Min.` : ''}
                      {e.note ? ` · ${e.note}` : ''}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 text-[15px] font-semibold ${e.end ? 'text-[#F1F5F9]' : 'text-[#E5A93C]'}`}
                  >
                    {formatHours(workedMinutes(e, now))}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
