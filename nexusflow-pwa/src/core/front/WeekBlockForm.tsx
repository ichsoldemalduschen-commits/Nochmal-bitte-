import React, { useState } from 'react';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { FloatingWindow } from './FloatingWindow';
import { CompanionOperatingMode, Project, WeekdayId, WeeklyPlanBlock } from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { WEEKDAY_FULL_LABELS, WEEKDAY_ORDER } from '../../services/weeklyPlanManager';
import {
  addDays,
  formatDayLabel,
  nextDateForWeekday,
  runsOnDate,
  toDateKey
} from '../../services/weekSchedule';

export interface WeekBlockDraft {
  weekday: WeekdayId;
  startTime: string;
  endTime: string;
  title: string;
  projectId: string;
  theme: string;
  everyTwoWeeks: boolean;
  rhythmStart: string;
  leadMinutes: number;
  takeAlong: string;
  isPrivate: boolean;
  targetMode: '' | CompanionOperatingMode;
  autoQuiet: boolean;
  notes: string;
}

interface WeekBlockFormProps {
  heading: string;
  saveLabel: string;
  block?: WeeklyPlanBlock;
  defaultWeekday: WeekdayId;
  /** Nur für einen einzelnen Tag: Wochentag und Rhythmus stehen dann fest */
  singleDay?: boolean;
  projects: Project[];
  now: Date;
  onSave: (draft: WeekBlockDraft) => void;
  onCancel: () => void;
}

const LEAD_OPTIONS = [0, 10, 15, 20, 30, 45, 60, 90];
const inputClass =
  'w-full min-w-0 min-h-[48px] px-3 py-2 rounded-2xl bg-[#14171D] text-[15px] text-[#F1F5F9] placeholder-[#64748B] border border-white/10 [color-scheme:dark]';

const Field: React.FC<{ id: string; label: string; children: React.ReactNode }> = ({
  id,
  label,
  children
}) => (
  <div className="min-w-0">
    <label htmlFor={id} className="block text-sm text-[#94A3B8] mb-1 font-medium">
      {label}
    </label>
    {children}
  </div>
);

const SwitchRow: React.FC<{
  testId: string;
  label: string;
  checked: boolean;
  onToggle: () => void;
}> = ({ testId, label, checked, onToggle }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    data-testid={testId}
    onClick={onToggle}
    className="w-full min-h-[48px] px-3 py-2 rounded-2xl bg-[#14171D] border border-white/10 flex items-center justify-between gap-3 text-left cursor-pointer"
  >
    <span className="text-[15px] text-[#F1F5F9] min-w-0">{label}</span>
    <span
      className={`px-2.5 py-1 rounded-xl text-sm font-bold shrink-0 border ${
        checked
          ? 'bg-[#2E9E6B] text-white border-[#34D399]/60'
          : 'bg-[#2C3340] text-[#CBD5E1] border-white/10'
      }`}
    >
      {checked ? 'An' : 'Aus'}
    </span>
  </button>
);

/** Ein Eintrag der Grundwoche oder eines einzelnen Tages. Das Seltene liegt hinter „Mehr“. */
export const WeekBlockForm: React.FC<WeekBlockFormProps> = ({
  heading,
  saveLabel,
  block,
  defaultWeekday,
  singleDay = false,
  projects,
  now,
  onSave,
  onCancel
}) => {
  const [draft, setDraft] = useState<WeekBlockDraft>(() => ({
    weekday: block?.weekday ?? defaultWeekday,
    startTime: block?.startTime ?? '09:00',
    endTime: block?.endTime ?? '17:00',
    title: block?.title ?? '',
    projectId: block?.projectId ?? '',
    theme: block?.theme ?? '',
    everyTwoWeeks: Boolean(block?.everyTwoWeeks),
    rhythmStart: block?.rhythmStart ?? '',
    leadMinutes: block?.leadMinutes ?? 0,
    takeAlong: block?.takeAlong ?? '',
    isPrivate: Boolean(block?.isPrivate),
    targetMode: block?.targetMode ?? '',
    autoQuiet: Boolean(block?.autoQuiet),
    notes: block?.notes ?? ''
  }));
  const [showMore, setShowMore] = useState(false);
  const set = (patch: Partial<WeekBlockDraft>) => setDraft((prev) => ({ ...prev, ...patch }));

  const nextDate = nextDateForWeekday(draft.weekday, now);
  const rhythmDates = [nextDate, addDays(nextDate, 7)];
  const pickedRhythm = draft.rhythmStart
    ? Math.max(
        rhythmDates.findIndex((date) => runsOnDate({ ...draft, everyTwoWeeks: true }, date)),
        0
      )
    : 0;

  const themes = Array.from(
    new Set(
      (projects.find((p) => p.id === draft.projectId)?.tasks ?? [])
        .map((t) => t.assemblyGroup?.trim() || '')
        .filter(Boolean)
    )
  );
  const leadOptions = LEAD_OPTIONS.includes(draft.leadMinutes)
    ? LEAD_OPTIONS
    : [...LEAD_OPTIONS, draft.leadMinutes].sort((a, b) => a - b);

  return (
    <FloatingWindow
      open
      title={heading}
      icon={<CalendarDays className="w-5 h-5 text-[#3B8B9E]" aria-hidden="true" />}
      onClose={onCancel}
      testId="week-form-window"
    >
    <form
      data-testid="weekly-plan-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          ...draft,
          title: draft.title.trim(),
          startTime: draft.startTime || '09:00',
          endTime: draft.endTime || '17:00',
          rhythmStart: draft.everyTwoWeeks ? toDateKey(rhythmDates[pickedRhythm]) : ''
        });
      }}
      className="space-y-3"
    >

      <Field id="weekly-form-title" label="Was?">
        <input
          id="weekly-form-title"
          data-testid="weekly-form-title"
          type="text"
          value={draft.title}
          onChange={(e) => set({ title: e.target.value })}
          placeholder="z. B. Arbeit, Büro, Sport"
          className={inputClass}
        />
      </Field>

      {!singleDay && (
        <Field id="weekly-form-weekday" label="Wochentag">
          <select
            id="weekly-form-weekday"
            data-testid="weekly-form-weekday"
            value={draft.weekday}
            onChange={(e) => set({ weekday: e.target.value as WeekdayId })}
            className={inputClass}
          >
            {WEEKDAY_ORDER.map((day) => (
              <option key={day} value={day}>
                {WEEKDAY_FULL_LABELS[day]}
              </option>
            ))}
          </select>
        </Field>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Field id="weekly-form-start" label="Von">
          <input
            id="weekly-form-start"
            data-testid="weekly-form-start"
            type="time"
            value={draft.startTime}
            onChange={(e) => set({ startTime: e.target.value })}
            className={`${inputClass} tabular-nums`}
          />
        </Field>
        <Field id="weekly-form-end" label="Bis">
          <input
            id="weekly-form-end"
            data-testid="weekly-form-end"
            type="time"
            value={draft.endTime}
            onChange={(e) => set({ endTime: e.target.value })}
            className={`${inputClass} tabular-nums`}
          />
        </Field>
      </div>

      <Field id="weekly-form-project" label="Projekt">
        <select
          id="weekly-form-project"
          data-testid="weekly-form-project"
          value={draft.projectId}
          onChange={(e) => set({ projectId: e.target.value })}
          className={inputClass}
        >
          <option value="">Kein Projekt</option>
          {projects
            .filter((p) => !p.archived)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
      </Field>

      <Field id="weekly-form-theme" label="Thema des Tages">
        <input
          id="weekly-form-theme"
          data-testid="weekly-form-theme"
          type="text"
          list="weekly-form-themes"
          value={draft.theme}
          onChange={(e) => set({ theme: e.target.value })}
          placeholder="z. B. Elektrik"
          className={inputClass}
        />
        <datalist id="weekly-form-themes">
          {themes.map((theme) => (
            <option key={theme} value={theme} />
          ))}
        </datalist>
      </Field>

      <button
        type="button"
        data-testid="weekly-form-more"
        aria-expanded={showMore}
        onClick={() => setShowMore((v) => !v)}
        className="min-h-[44px] px-1 text-[15px] font-semibold text-[#3B8B9E] flex items-center gap-1.5 text-left cursor-pointer"
      >
        <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${showMore ? 'rotate-180' : ''}`} />
        {showMore ? 'Weniger' : 'Mehr: Anstupser, Mitnehmen, Rhythmus'}
      </button>

      {showMore && (
        <div className="space-y-3">
          <Field id="weekly-form-lead" label="Vorher anstupsen">
            <select
              id="weekly-form-lead"
              data-testid="weekly-form-lead"
              value={draft.leadMinutes}
              onChange={(e) => set({ leadMinutes: Number(e.target.value) })}
              className={inputClass}
            >
              {leadOptions.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes === 0 ? 'Nein' : `${minutes} Minuten vorher`}
                </option>
              ))}
            </select>
          </Field>

          <Field id="weekly-form-take-along" label="Mitnehmen">
            <input
              id="weekly-form-take-along"
              data-testid="weekly-form-take-along"
              type="text"
              value={draft.takeAlong}
              onChange={(e) => set({ takeAlong: e.target.value })}
              placeholder="z. B. Schlüssel, Unterlagen"
              className={inputClass}
            />
          </Field>

          {!singleDay && (
            <SwitchRow
              testId="weekly-form-two-weeks"
              label="Nur alle 2 Wochen"
              checked={draft.everyTwoWeeks}
              onToggle={() => set({ everyTwoWeeks: !draft.everyTwoWeeks })}
            />
          )}
          {!singleDay && draft.everyTwoWeeks && (
            <div role="group" aria-label="Nächster Termin" className="grid grid-cols-2 gap-2">
              {rhythmDates.map((date, index) => (
                <button
                  key={toDateKey(date)}
                  type="button"
                  data-testid={`weekly-form-rhythm-${index}`}
                  aria-pressed={pickedRhythm === index}
                  onClick={() => set({ rhythmStart: toDateKey(date) })}
                  className={`min-h-[48px] px-2 rounded-2xl text-sm font-semibold border cursor-pointer ${
                    pickedRhythm === index
                      ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                      : 'bg-[#14171D] text-[#CBD5E1] border-white/10'
                  }`}
                >
                  ab {formatDayLabel(date)}
                </button>
              ))}
            </div>
          )}

          <SwitchRow
            testId="weekly-form-private"
            label="Privat: in Meldungen und im Kalender steht nur „Termin“"
            checked={draft.isPrivate}
            onToggle={() => set({ isPrivate: !draft.isPrivate })}
          />
          <SwitchRow
            testId="weekly-form-auto-quiet"
            label="Erinnerungen so lange stumm"
            checked={draft.autoQuiet}
            onToggle={() => set({ autoQuiet: !draft.autoQuiet })}
          />

          <Field id="weekly-form-mode" label="Modus wechseln">
            <select
              id="weekly-form-mode"
              data-testid="weekly-form-mode"
              value={draft.targetMode}
              onChange={(e) => set({ targetMode: e.target.value as WeekBlockDraft['targetMode'] })}
              className={inputClass}
            >
              <option value="">Nein</option>
              <option value="workshop">Arbeit</option>
              <option value="feierabend">Feierabend</option>
            </select>
          </Field>

          <Field id="weekly-form-notes" label="Notiz">
            <input
              id="weekly-form-notes"
              data-testid="weekly-form-notes"
              type="text"
              value={draft.notes}
              onChange={(e) => set({ notes: e.target.value })}
              className={inputClass}
            />
          </Field>
        </div>
      )}

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[48px] px-4 rounded-2xl text-[15px] font-semibold text-[#CBD5E1] bg-[#14171D] border border-white/10 cursor-pointer"
        >
          Abbrechen
        </button>
        <button
          type="submit"
          data-testid="weekly-form-save-btn"
          className="flex-1 min-h-[48px] px-4 rounded-2xl text-[15px] font-bold text-white border border-[#3B8B9E]/40 active:scale-95 transition cursor-pointer"
          style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
        >
          {saveLabel}
        </button>
      </div>
    </form>
    </FloatingWindow>
  );
};
