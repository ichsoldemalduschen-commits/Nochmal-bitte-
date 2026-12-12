import React, { useEffect, useMemo, useState } from 'react';
import {
  BellOff,
  Calendar,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload
} from 'lucide-react';
import {
  CompanionOperatingMode,
  GoogleCalendarCacheState,
  GoogleCalendarEventItem,
  Project,
  WeekdayId,
  WeeklyPlanBlock
} from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { getActiveBrandMeta, resolveProjectThemeColors } from '../../config/brandConfig';
import { loadUserPrefs } from '../../services/storage';
import {
  WEEKDAY_FULL_LABELS,
  WEEKDAY_ORDER,
  WEEKDAY_SHORT_LABELS,
  dateToWeekdayId,
  downloadWeeklyPlanIcs,
  getActiveWeeklyBlock,
  getBlocksForWeekday,
  getWeekdayLabel,
  upsertWeeklyBlock
} from '../../services/weeklyPlanManager';
import { getGoogleEventsNextSevenDays } from '../../services/googleCalendarBridge';
import { countLabel } from '../../services/germanCount';
import { triggerHapticFeedback } from '../../services/aiRouter';
import { useSoftList } from '../../hooks/useSoftList';
import { ThemeColors } from './FrontHeader';

export interface WeeklyPlanViewProps {
  activeProject: Project;
  allProjects: Project[];
  themeColors: ThemeColors;
  blocks: WeeklyPlanBlock[];
  onUpdateBlocks: (blocks: WeeklyPlanBlock[]) => void;
  googleCalendarSyncEnabled?: boolean;
  googleCalendarCache?: GoogleCalendarCacheState;
  googleCalendarTokenValid?: boolean;
  onPushWeeklyPlanToGoogle?: () => Promise<{ created: number; updated: number } | null>;
  onSyncGoogleEvents?: () => Promise<boolean | void>;
  onConnectGoogleCalendar?: () => Promise<boolean | void>;
  onOpenGoogleCalendarSettings?: () => void;
  onRegisterUndo?: (action: { message: string; undo: () => void }) => void;
  onNotify: (msg: string) => void;
}

const MODE_LABELS: Record<CompanionOperatingMode, string> = {
  workshop: 'Werkstatt',
  drive: 'Antrieb',
  feierabend: 'Feierabend'
};

export const WeeklyPlanView: React.FC<WeeklyPlanViewProps> = ({
  allProjects,
  themeColors,
  blocks,
  onUpdateBlocks,
  googleCalendarSyncEnabled = false,
  googleCalendarCache = { events: [] },
  googleCalendarTokenValid = false,
  onPushWeeklyPlanToGoogle,
  onSyncGoogleEvents,
  onConnectGoogleCalendar,
  onOpenGoogleCalendarSettings,
  onRegisterUndo,
  onNotify
}) => {
  const sectionRef = useSoftList<HTMLDivElement>();
  const listRef = useSoftList<HTMLDivElement>();
  const activeProjects = useMemo(
    () => allProjects.filter((p) => !p.archived),
    [allProjects]
  );

  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [dayFilter, setDayFilter] = useState<'ALL' | WeekdayId>('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formWeekday, setFormWeekday] = useState<WeekdayId>(() => dateToWeekdayId(new Date()));
  const [formStartTime, setFormStartTime] = useState('09:00');
  const [formEndTime, setFormEndTime] = useState('17:00');
  const [formTitle, setFormTitle] = useState('');
  const [formProjectId, setFormProjectId] = useState('');
  const [formTargetMode, setFormTargetMode] = useState<'' | CompanionOperatingMode>('');
  const [formAutoQuiet, setFormAutoQuiet] = useState(false);
  const [formNotes, setFormNotes] = useState('');
  const [icsExportNotice, setIcsExportNotice] = useState<string | null>(null);
  const [gcalAccordionOpen, setGcalAccordionOpen] = useState(false);
  const [gcalBusy, setGcalBusy] = useState<'push' | 'sync' | 'connect' | null>(null);
  const [gcalReceipt, setGcalReceipt] = useState<{
    text: string;
    tone: 'petrol' | 'honey';
    needsConnect?: boolean;
  } | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const todayId = dateToWeekdayId(nowTick);
  const activeMatch = useMemo(() => getActiveWeeklyBlock(blocks, nowTick), [blocks, nowTick]);

  const projectById = useMemo(() => {
    const map = new Map<string, Project>();
    for (const p of allProjects) map.set(p.id, p);
    return map;
  }, [allProjects]);

  const visibleBlocks = useMemo(() => {
    if (dayFilter !== 'ALL') {
      return getBlocksForWeekday(blocks, dayFilter);
    }
    return WEEKDAY_ORDER.flatMap((day) => getBlocksForWeekday(blocks, day));
  }, [blocks, dayFilter]);

  const enabledCount = useMemo(
    () => blocks.filter((b) => b.enabled !== false).length,
    [blocks]
  );

  const nextSevenGoogleEvents = useMemo(
    () =>
      googleCalendarSyncEnabled
        ? getGoogleEventsNextSevenDays(googleCalendarCache?.events || [], nowTick)
        : [],
    [googleCalendarSyncEnabled, googleCalendarCache, nowTick]
  );

  const formatGoogleEventWindow = (ev: GoogleCalendarEventItem): string => {
    let startDt: Date;
    if (ev.allDay && /^\d{4}-\d{2}-\d{2}$/.test(ev.startIso)) {
      const [y, m, d] = ev.startIso.split('-').map(Number);
      startDt = new Date(y, m - 1, d, 0, 0, 0, 0);
    } else {
      startDt = new Date(ev.startIso);
    }
    if (Number.isNaN(startDt.getTime())) return ev.startIso;
    const wd = WEEKDAY_SHORT_LABELS[dateToWeekdayId(startDt)] || 'Mo';
    const ddMm = `${String(startDt.getDate()).padStart(2, '0')}.${String(
      startDt.getMonth() + 1
    ).padStart(2, '0')}.`;
    if (ev.allDay) return `${wd}, ${ddMm} · Ganztägig`;
    const startClock = startDt.toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit'
    });
    const endDt = new Date(ev.endIso);
    const endClock = !Number.isNaN(endDt.getTime())
      ? endDt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
      : '';
    return `${wd}, ${ddMm} · ${endClock ? `${startClock}–${endClock}` : startClock}`;
  };

  const isOfflineOrNetworkError = (err: any): boolean => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
    const msg = String(err?.message || err || '').toLowerCase();
    return (
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('network request failed') ||
      msg.includes('load failed') ||
      msg.includes('offline')
    );
  };

  const isAuthExpiredError = (err: any): boolean => {
    if (err?.name === 'GoogleCalendarAuthError' || err?.needsReauth === true) return true;
    const msg = String(err?.message || '').toLowerCase();
    return msg.includes('401') || msg.includes('403') || msg.includes('abgelaufen') || msg.includes('neu verbinden');
  };

  const handlePushToGoogle = async () => {
    if (enabledCount === 0) {
      onNotify('Keine aktiven Wochenblöcke zum Übertragen vorhanden.');
      return;
    }
    if (!googleCalendarTokenValid) {
      setGcalReceipt({
        text: 'Google Kalender ist noch nicht verbunden – bitte kurz verbinden.',
        tone: 'honey',
        needsConnect: true
      });
      onNotify('Bitte Google Kalender zuerst kurz verbinden.');
      return;
    }
    if (!onPushWeeklyPlanToGoogle) return;
    setGcalBusy('push');
    setGcalReceipt(null);
    try {
      const res = await onPushWeeklyPlanToGoogle();
      if (!res) {
        setGcalReceipt({
          text: 'Google-Verbindung abgelaufen – bitte kurz neu verbinden.',
          tone: 'honey',
          needsConnect: true
        });
        return;
      }
      const msg = `${res.updated} aktualisiert, ${res.created} neu eingetragen`;
      setGcalReceipt({ text: msg, tone: 'petrol' });
      onNotify(`Google Kalender: ${msg}.`);
    } catch (err: any) {
      if (isOfflineOrNetworkError(err)) {
        const offlineMsg =
          'Offline – Google Kalender ist aktuell nicht erreichbar. Deine Verbindung bleibt gespeichert.';
        setGcalReceipt({
          text: offlineMsg,
          tone: 'honey',
          needsConnect: false
        });
        onNotify('Offline – später erneut in Google Kalender schreiben.');
      } else if (isAuthExpiredError(err)) {
        setGcalReceipt({
          text: err?.message || 'Google-Verbindung abgelaufen – bitte kurz neu verbinden.',
          tone: 'honey',
          needsConnect: true
        });
      } else {
        setGcalReceipt({
          text: err?.message || 'Übertragung in Google Kalender fehlgeschlagen.',
          tone: 'honey',
          needsConnect: false
        });
      }
    } finally {
      setGcalBusy(null);
    }
  };

  const handleRefreshGoogleEvents = async () => {
    if (!onSyncGoogleEvents) return;
    if (!googleCalendarTokenValid) {
      setGcalReceipt({
        text: 'Bitte Google Kalender zuerst verbinden.',
        tone: 'honey',
        needsConnect: true
      });
      return;
    }
    setGcalBusy('sync');
    try {
      const ok = await onSyncGoogleEvents();
      if (ok === false) {
        setGcalReceipt({
          text: 'Google-Verbindung abgelaufen – bitte kurz neu verbinden.',
          tone: 'honey',
          needsConnect: true
        });
      }
    } catch (err: any) {
      if (isOfflineOrNetworkError(err)) {
        setGcalReceipt({
          text: 'Offline – gespeicherte Google-Kalender-Termine werden weiter angezeigt.',
          tone: 'honey',
          needsConnect: false
        });
        onNotify('Offline – Termine konnten nicht aktualisiert werden.');
      } else if (isAuthExpiredError(err)) {
        setGcalReceipt({
          text: err?.message || 'Google-Verbindung abgelaufen – bitte kurz neu verbinden.',
          tone: 'honey',
          needsConnect: true
        });
      } else {
        setGcalReceipt({
          text: err?.message || 'Termine konnten nicht aktualisiert werden.',
          tone: 'honey',
          needsConnect: false
        });
      }
    } finally {
      setGcalBusy(null);
    }
  };

  const handleQuickConnectGoogle = async () => {
    if (!onConnectGoogleCalendar) {
      onOpenGoogleCalendarSettings?.();
      return;
    }
    setGcalBusy('connect');
    try {
      const ok = await onConnectGoogleCalendar();
      if (ok !== false) {
        setGcalReceipt({
          text: 'Mit Google Kalender verbunden. Jetzt erneut übertragen.',
          tone: 'petrol'
        });
      }
    } catch (err: any) {
      setGcalReceipt({
        text: err?.message || 'Verbindung fehlgeschlagen.',
        tone: 'honey',
        needsConnect: true
      });
    } finally {
      setGcalBusy(null);
    }
  };

  const openAddForm = () => {
    setEditingId(null);
    setFormWeekday(dayFilter === 'ALL' ? todayId : dayFilter);
    setFormStartTime('09:00');
    setFormEndTime('17:00');
    setFormTitle('');
    setFormProjectId('');
    setFormTargetMode('');
    setFormAutoQuiet(false);
    setFormNotes('');
    setFormOpen(true);
  };

  const openEditForm = (block: WeeklyPlanBlock) => {
    setEditingId(block.id);
    setFormWeekday(block.weekday);
    setFormStartTime(block.startTime);
    setFormEndTime(block.endTime);
    setFormTitle(block.title);
    setFormProjectId(block.projectId || '');
    setFormTargetMode(block.targetMode || '');
    setFormAutoQuiet(Boolean(block.autoQuiet));
    setFormNotes(block.notes || '');
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = formTitle.trim();
    if (!cleanTitle) {
      onNotify('Bitte einen Titel für den Wochenblock angeben.');
      return;
    }

    const prevSnapshot = [...blocks];
    const { nextBlocks, block, action } = upsertWeeklyBlock(blocks, {
      ...(editingId ? { id: editingId } : {}),
      weekday: formWeekday,
      startTime: formStartTime || '09:00',
      endTime: formEndTime || '17:00',
      title: cleanTitle,
      projectId: formProjectId || undefined,
      targetMode: formTargetMode || undefined,
      autoQuiet: formAutoQuiet,
      notes: formNotes.trim() || undefined
    });

    onUpdateBlocks(nextBlocks);
    if (onRegisterUndo) {
      onRegisterUndo({
        message:
          action === 'updated'
            ? `Block „${block.title}“ geändert`
            : `Block „${block.title}“ angelegt`,
        undo: () => onUpdateBlocks(prevSnapshot)
      });
    }
    triggerHapticFeedback(20);
    onNotify(
      action === 'updated'
        ? `Wochenblock „${block.title}“ aktualisiert.`
        : `Wochenblock „${block.title}“ gespeichert.`
    );
    closeForm();
  };

  const handleToggleEnabled = (block: WeeklyPlanBlock) => {
    const nextEnabled = block.enabled === false;
    const nextBlocks = blocks.map((b) =>
      b.id === block.id
        ? { ...b, enabled: nextEnabled, updatedAt: new Date().toISOString() }
        : b
    );
    onUpdateBlocks(nextBlocks);
    onNotify(nextEnabled ? `„${block.title}“ aktiviert.` : `„${block.title}“ pausiert.`);
  };

  const handleDeleteBlock = (block: WeeklyPlanBlock) => {
    const prevSnapshot = [...blocks];
    onUpdateBlocks(blocks.filter((b) => b.id !== block.id));
    if (onRegisterUndo) {
      onRegisterUndo({
        message: `Block „${block.title}“ entfernt`,
        undo: () => onUpdateBlocks(prevSnapshot)
      });
    }
    onNotify(`Wochenblock „${block.title}“ entfernt.`);
  };

  const handleExportIcs = () => {
    if (enabledCount === 0) {
      onNotify('Keine aktiven Wochenblöcke für den Kalender-Export vorhanden.');
      return;
    }
    const prefix = getActiveBrandMeta(loadUserPrefs().starterProfile).exportPrefix;
    const res = downloadWeeklyPlanIcs(blocks, allProjects, new Date(), prefix);
    setIcsExportNotice(`${countLabel(res.count, 'Termin', 'Termine')} als ${res.filename} exportiert`);
    onNotify(`Kalender-Datei ${res.filename} (${countLabel(res.count, 'Block', 'Blöcke')}) heruntergeladen.`);
  };

  return (
    <div ref={sectionRef} data-testid="weekly-plan-view" className="space-y-3.5 animate-fadeIn">
      {/* Kopfzeile + Kalender-Export */}
      <div
        className="p-4 rounded-3xl border space-y-3 shadow-lg"
        style={{
          backgroundColor: DESIGN_TOKENS.surface,
          borderColor: DESIGN_TOKENS.borderSubtle
        }}
      >
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#14171D] border border-white/10 flex items-center justify-center shrink-0">
              <Calendar className="w-[18px] h-[18px] text-[#3B8B9E]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#F1F5F9] leading-snug">
                Wochenplan
              </h3>
              <p className="text-xs font-mono text-[#94A3B8]">
                {enabledCount} aktive Blöcke · Mo–So
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              data-testid="weekly-plan-ics-btn"
              onClick={handleExportIcs}
              className="min-h-[44px] px-3 py-2 rounded-2xl text-xs font-bold bg-[#14171D] hover:bg-[#252A34] text-[#F1F5F9] border border-white/10 flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#3B8B9E] shrink-0" />
              <span>Kalender (.ics)</span>
            </button>
            <button
              type="button"
              data-testid="weekly-plan-add-btn"
              onClick={() => (formOpen && !editingId ? closeForm() : openAddForm())}
              className="min-h-[44px] px-3.5 py-2 rounded-2xl text-xs font-bold text-white border border-[#3B8B9E]/40 flex items-center gap-1.5 shadow-sm active:scale-95 transition cursor-pointer"
              style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Block</span>
            </button>
            {googleCalendarSyncEnabled && (
              <button
                type="button"
                data-testid="weekly-plan-push-gcal-btn"
                disabled={gcalBusy !== null}
                onClick={() => void handlePushToGoogle()}
                className="min-h-[44px] px-3 py-2 rounded-2xl text-xs font-bold bg-[#14171D] hover:bg-[#252A34] text-[#3B8B9E] border border-[#3B8B9E]/45 disabled:opacity-50 flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
              >
                <Upload className="w-4 h-4 shrink-0" />
                <span>
                  {gcalBusy === 'push'
                    ? 'Überträgt...'
                    : 'In Google Kalender schreiben'}
                </span>
              </button>
            )}
          </div>
        </div>

        {gcalReceipt && (
          <div
            data-testid="weekly-plan-gcal-receipt"
            className={`px-3 py-2 rounded-2xl border text-xs flex items-center justify-between gap-2 flex-wrap ${
              gcalReceipt.tone === 'petrol'
                ? 'bg-[#2E9E6B]/12 border-[#34D399]/35 text-[#34D399]'
                : 'bg-[#E5A93C]/12 border-[#E5A93C]/35 text-[#E5A93C]'
            }`}
          >
            <span className="min-w-0 flex-1 break-words">{gcalReceipt.text}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              {gcalReceipt.needsConnect && (
                <button
                  type="button"
                  onClick={() => void handleQuickConnectGoogle()}
                  className="min-h-[44px] px-3 rounded-xl text-xs font-bold bg-[#E5A93C] text-[#14171D] cursor-pointer"
                >
                  Verbinden
                </button>
              )}
              <button
                type="button"
                onClick={() => setGcalReceipt(null)}
                className="min-h-[44px] px-2 text-xs font-bold underline cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        )}

        {icsExportNotice && (
          <div
            data-testid="weekly-plan-ics-receipt"
            className="px-3 py-2 rounded-2xl bg-[#E5A93C]/12 border border-[#E5A93C]/35 text-xs text-[#E5A93C] flex items-center justify-between gap-2"
          >
            <span>{icsExportNotice}</span>
            <button
              type="button"
              onClick={() => setIcsExportNotice(null)}
              className="min-h-[44px] px-2 text-xs font-bold underline cursor-pointer shrink-0"
            >
              OK
            </button>
          </div>
        )}
      </div>

      {/* Jetzt aktiver Block */}
      {activeMatch && (
        <div
          data-testid="weekly-plan-active-banner"
          className="p-3.5 rounded-3xl bg-[#E5A93C]/10 border border-[#E5A93C]/35 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold text-[#E5A93C] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Jetzt aktiv ({getWeekdayLabel(activeMatch.block.weekday, true)})</span>
            </span>
            <span className="text-xs font-mono font-bold text-[#E5A93C]">
              {activeMatch.block.startTime}–{activeMatch.block.endTime}
            </span>
          </div>
          <p className="text-sm font-bold text-[#F1F5F9] break-words">
            {activeMatch.block.title}
          </p>
          <div className="flex items-center gap-1.5 flex-wrap">
            {activeMatch.block.projectId && projectById.get(activeMatch.block.projectId) && (
              <span className="text-xs px-2 py-0.5 rounded-lg bg-[#14171D] text-[#F1F5F9] border border-white/10">
                {projectById.get(activeMatch.block.projectId)!.name}
              </span>
            )}
            {activeMatch.block.targetMode && (
              <span className="text-xs px-2 py-0.5 rounded-lg bg-[#14171D] text-[#E5A93C] border border-[#E5A93C]/30">
                Modus: {MODE_LABELS[activeMatch.block.targetMode]}
              </span>
            )}
            {activeMatch.block.autoQuiet && (
              <span className="text-xs px-2 py-0.5 rounded-lg bg-[#14171D] text-[#E5A93C] border border-[#E5A93C]/30 flex items-center gap-1">
                <BellOff className="w-3.5 h-3.5 shrink-0" />
                <span>Ruhezeit</span>
              </span>
            )}
          </div>
        </div>
      )}

      {/* Progressiv aufklappbares Block-Formular */}
      {formOpen && (
        <form
          onSubmit={handleSaveForm}
          data-testid="weekly-plan-form"
          className="p-4 rounded-2xl bg-[#1C2028] border border-[#3B8B9E]/35 space-y-3 shadow-lg"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-[#F1F5F9]">
              {editingId ? 'Wochenblock bearbeiten' : 'Neuer Wochenblock'}
            </h4>
            <button
              type="button"
              onClick={closeForm}
              className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-[#94A3B8] hover:text-white bg-[#14171D] border border-white/10 cursor-pointer"
            >
              Abbrechen
            </button>
          </div>

          <div className="space-y-2.5">
            <div>
              <label
                htmlFor="weekly-form-weekday"
                className="block text-xs text-[#94A3B8] mb-1 font-medium"
              >
                Wochentag
              </label>
              <select
                id="weekly-form-weekday"
                data-testid="weekly-form-weekday"
                value={formWeekday}
                onChange={(e) => setFormWeekday(e.target.value as WeekdayId)}
                className="w-full min-h-[44px] px-3 py-2 rounded-2xl bg-[#14171D] text-sm text-[#F1F5F9] border border-white/10"
              >
                {WEEKDAY_ORDER.map((day) => (
                  <option key={day} value={day}>
                    {WEEKDAY_FULL_LABELS[day]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="min-w-0">
                <label
                  htmlFor="weekly-form-start"
                  className="block text-xs text-[#94A3B8] mb-1 font-medium"
                >
                  Startzeit
                </label>
                <input
                  id="weekly-form-start"
                  data-testid="weekly-form-start"
                  type="time"
                  value={formStartTime}
                  onChange={(e) => setFormStartTime(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-2xl bg-[#14171D] text-sm font-mono text-[#F1F5F9] border border-white/10"
                />
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="weekly-form-end"
                  className="block text-xs text-[#94A3B8] mb-1 font-medium"
                >
                  Endzeit
                </label>
                <input
                  id="weekly-form-end"
                  data-testid="weekly-form-end"
                  type="time"
                  value={formEndTime}
                  onChange={(e) => setFormEndTime(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-2xl bg-[#14171D] text-sm font-mono text-[#F1F5F9] border border-white/10"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="weekly-form-title"
                className="block text-xs text-[#94A3B8] mb-1 font-medium"
              >
                Titel
              </label>
              <input
                id="weekly-form-title"
                data-testid="weekly-form-title"
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="z. B. Werkstatt-Block, Fokuszeit, Feierabend"
                className="w-full min-h-[44px] px-3 py-2 rounded-2xl bg-[#14171D] text-sm text-[#F1F5F9] placeholder-[#64748B] border border-white/10"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="min-w-0">
                <label
                  htmlFor="weekly-form-project"
                  className="block text-xs text-[#94A3B8] mb-1 font-medium"
                >
                  Projekt (optional)
                </label>
                <select
                  id="weekly-form-project"
                  data-testid="weekly-form-project"
                  value={formProjectId}
                  onChange={(e) => setFormProjectId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-2xl bg-[#14171D] text-xs text-[#F1F5F9] border border-white/10"
                >
                  <option value="">Kein Projekt</option>
                  {activeProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="weekly-form-mode"
                  className="block text-xs text-[#94A3B8] mb-1 font-medium"
                >
                  Betriebs-Modus
                </label>
                <select
                  id="weekly-form-mode"
                  data-testid="weekly-form-mode"
                  value={formTargetMode}
                  onChange={(e) =>
                    setFormTargetMode(e.target.value as '' | CompanionOperatingMode)
                  }
                  className="w-full min-h-[44px] px-3 py-2 rounded-2xl bg-[#14171D] text-xs text-[#F1F5F9] border border-white/10"
                >
                  <option value="">Kein Wechsel</option>
                  <option value="workshop">Werkstatt</option>
                  <option value="drive">Antrieb</option>
                  <option value="feierabend">Feierabend</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={formAutoQuiet}
              data-testid="weekly-form-auto-quiet"
              onClick={() => setFormAutoQuiet((prev) => !prev)}
              className={`w-full min-h-[44px] px-3 py-2 rounded-2xl border flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                formAutoQuiet
                  ? 'bg-[#2E9E6B]/12 border-[#34D399]/40 text-[#F1F5F9]'
                  : 'bg-[#14171D] border-white/10 text-[#94A3B8]'
              }`}
            >
              <span className="text-xs font-medium flex items-center gap-2 min-w-0">
                <BellOff className="w-4 h-4 text-[#E5A93C] shrink-0" />
                <span>Erinnerungen während Block stummschalten (Ruhezeit)</span>
              </span>
              <span
                className={`px-2.5 py-1 rounded-xl text-xs font-bold shrink-0 border ${
                  formAutoQuiet
                    ? 'bg-[#2E9E6B] text-white border-[#34D399]/60'
                    : 'bg-[#2C3340] text-[#CBD5E1] border-white/10'
                }`}
              >
                {formAutoQuiet ? 'An' : 'Aus'}
              </span>
            </button>

            <div>
              <label
                htmlFor="weekly-form-notes"
                className="block text-xs text-[#94A3B8] mb-1 font-medium"
              >
                Notiz (optional)
              </label>
              <input
                id="weekly-form-notes"
                data-testid="weekly-form-notes"
                type="text"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Kurzer Hinweis für diesen Block"
                className="w-full min-h-[44px] px-3 py-2 rounded-2xl bg-[#14171D] text-xs text-[#F1F5F9] placeholder-[#64748B] border border-white/10"
              />
            </div>

            <button
              type="submit"
              data-testid="weekly-form-save-btn"
              className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl text-sm font-bold text-white border border-[#3B8B9E]/40 shadow-sm active:scale-95 transition cursor-pointer"
              style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
            >
              {editingId ? 'Änderungen speichern' : 'Wochenblock speichern'}
            </button>
          </div>
        </form>
      )}

      {/* Zugeklappte Google-Kalender-Termine (nächste 7 Tage) */}
      {googleCalendarSyncEnabled && (
        <div className="rounded-2xl bg-[#1C2028] border border-white/[0.07] overflow-hidden shadow-md">
          <button
            type="button"
            data-testid="weekly-plan-gcal-events-accordion"
            aria-expanded={gcalAccordionOpen}
            onClick={() => setGcalAccordionOpen((prev) => !prev)}
            className="w-full min-h-[44px] p-3.5 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Calendar className="w-4 h-4 text-[#3B8B9E] shrink-0" />
              <span className="text-sm font-semibold text-[#F1F5F9] break-words">
                Google-Kalender-Termine (nächste 7 Tage)
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-mono px-2 py-0.5 rounded-lg bg-[#14171D] text-[#3B8B9E] border border-[#3B8B9E]/35">
                {nextSevenGoogleEvents.length}
              </span>
              {gcalAccordionOpen ? (
                <ChevronUp className="w-4 h-4 text-[#94A3B8]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#94A3B8]" />
              )}
            </div>
          </button>

          {gcalAccordionOpen && (
            <div
              data-testid="weekly-plan-gcal-events-panel"
              className="px-3.5 pb-3.5 pt-2 border-t border-white/[0.06] space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-mono text-[#94A3B8]">
                  {googleCalendarCache?.lastSyncedAt
                    ? `Stand: ${new Date(googleCalendarCache.lastSyncedAt).toLocaleTimeString(
                        'de-DE',
                        { hour: '2-digit', minute: '2-digit' }
                      )}`
                    : 'Noch nicht synchronisiert'}
                </span>
                <button
                  type="button"
                  data-testid="weekly-plan-gcal-refresh-btn"
                  disabled={gcalBusy !== null}
                  onClick={() => void handleRefreshGoogleEvents()}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold bg-[#14171D] hover:bg-[#252A34] text-[#3B8B9E] border border-white/10 disabled:opacity-50 flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 shrink-0 ${gcalBusy === 'sync' ? 'animate-spin' : ''}`}
                  />
                  <span>Aktualisieren</span>
                </button>
              </div>

              {nextSevenGoogleEvents.length === 0 ? (
                <div className="p-3 rounded-2xl bg-[#14171D] border border-white/[0.07] text-xs text-[#94A3B8] leading-relaxed">
                  Keine anstehenden Google-Kalender-Termine in den nächsten 7 Tagen im Cache.
                </div>
              ) : (
                <div className="space-y-2">
                  {nextSevenGoogleEvents.map((ev) => (
                    <div
                      key={ev.id}
                      data-testid="weekly-plan-gcal-event-item"
                      className="p-3 rounded-2xl bg-[#14171D] border border-white/10 space-y-1"
                    >
                      <div className="text-xs font-mono font-bold text-[#3B8B9E]">
                        {formatGoogleEventWindow(ev)}
                      </div>
                      <div className="text-sm font-semibold text-[#F1F5F9] leading-snug break-words">
                        {ev.summary}
                      </div>
                      {ev.location && (
                        <div className="text-xs text-[#94A3B8] break-words">
                          Ort: {ev.location}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Wochentags-Streifen */}
      <div
        data-testid="weekly-plan-day-filter"
        className="p-3 rounded-2xl bg-[#1C2028] border border-white/[0.07] flex flex-wrap gap-1.5"
      >
        <button
          type="button"
          data-testid="weekly-day-filter-ALL"
          onClick={() => setDayFilter('ALL')}
          className={`min-h-[44px] px-3 py-1.5 rounded-2xl text-xs font-bold border transition cursor-pointer ${
            dayFilter === 'ALL'
              ? 'bg-[#163A44] text-white border-[#3B8B9E]'
              : 'bg-[#14171D] text-[#94A3B8] hover:text-white border-white/10'
          }`}
        >
          Alle
        </button>
        {WEEKDAY_ORDER.map((day) => {
          const isSelected = dayFilter === day;
          const isToday = todayId === day;
          const countForDay = blocks.filter((b) => b.weekday === day).length;
          return (
            <button
              key={day}
              type="button"
              data-testid={`weekly-day-filter-${day}`}
              onClick={() => setDayFilter(day)}
              className={`min-h-[44px] min-w-[44px] px-2.5 py-1.5 rounded-2xl text-xs font-bold border transition cursor-pointer flex items-center justify-center gap-1 ${
                isSelected
                  ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                  : isToday
                    ? 'bg-[#14171D] text-[#E5A93C] border-[#E5A93C]/40'
                    : 'bg-[#14171D] text-[#94A3B8] hover:text-white border-white/10'
              }`}
            >
              <span>{WEEKDAY_SHORT_LABELS[day]}</span>
              {countForDay > 0 && (
                <span className="font-mono opacity-80">{countForDay}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Block-Liste */}
      {visibleBlocks.length === 0 ? (
        <div
          data-testid="weekly-plan-empty"
          className="p-6 rounded-2xl bg-[#1C2028] border border-white/[0.07] text-center space-y-2"
        >
          <p className="text-sm font-semibold text-[#F1F5F9]">
            Noch keine Blöcke in dieser Ansicht
          </p>
          <p className="text-xs text-[#94A3B8]">
            Lege feste Zeiten über „Block“ oder per Sprache (z. B. „Leg Donnerstag 14 bis 18 Uhr Fokus fest“) an.
          </p>
        </div>
      ) : (
        <div ref={listRef} className="space-y-2.5">
          {visibleBlocks.map((block) => {
            const proj = block.projectId ? projectById.get(block.projectId) : undefined;
            const accentColor = proj
              ? resolveProjectThemeColors(proj, proj.domain).primary
              : themeColors.primary || DESIGN_TOKENS.neptune.base;
            const isCurrentlyActive = activeMatch?.block.id === block.id;
            return (
              <div
                key={block.id}
                data-testid="weekly-plan-card"
                className={`p-3.5 rounded-2xl bg-[#1C2028] border space-y-2.5 transition ${
                  block.enabled === false
                    ? 'opacity-60 border-white/[0.06]'
                    : isCurrentlyActive
                      ? 'border-[#E5A93C]/50'
                      : 'border-white/[0.07]'
                }`}
                style={
                  proj
                    ? { borderLeftWidth: '3px', borderLeftColor: accentColor }
                    : undefined
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-lg text-xs font-bold bg-[#14171D] text-[#F1F5F9] border border-white/10">
                        {WEEKDAY_SHORT_LABELS[block.weekday]}
                      </span>
                      <span className="text-xs font-mono font-bold text-[#E5A93C]">
                        {block.startTime}–{block.endTime}
                      </span>
                      {isCurrentlyActive && (
                        <span className="px-2 py-0.5 rounded-lg text-xs font-bold bg-[#E5A93C]/15 text-[#E5A93C] border border-[#E5A93C]/35">
                          Aktiv
                        </span>
                      )}
                    </div>
                    <h4 className="text-[15px] font-semibold text-[#F1F5F9] leading-snug break-words">
                      {block.title}
                    </h4>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={block.enabled !== false}
                    data-testid="weekly-block-toggle-btn"
                    onClick={() => handleToggleEnabled(block)}
                    className={`min-h-[44px] px-3 rounded-2xl text-xs font-bold border shrink-0 cursor-pointer transition ${
                      block.enabled !== false
                        ? 'bg-[#2E9E6B] text-white border-[#34D399]/60'
                        : 'bg-[#2C3340] text-[#CBD5E1] border-white/10'
                    }`}
                  >
                    {block.enabled !== false ? 'Aktiv' : 'Pause'}
                  </button>
                </div>

                {(proj || block.targetMode || block.autoQuiet || block.notes) && (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {proj && (
                        <span className="text-xs px-2 py-0.5 rounded-lg bg-[#14171D] text-[#F1F5F9] border border-white/10">
                          {proj.name}
                        </span>
                      )}
                      {block.targetMode && (
                        <span className="text-xs px-2 py-0.5 rounded-lg bg-[#14171D] text-[#E5A93C] border border-[#E5A93C]/25">
                          {MODE_LABELS[block.targetMode]}
                        </span>
                      )}
                      {block.autoQuiet && (
                        <span className="text-xs px-2 py-0.5 rounded-lg bg-[#14171D] text-[#E5A93C] border border-[#E5A93C]/25 flex items-center gap-1">
                          <BellOff className="w-3.5 h-3.5 shrink-0" />
                          <span>Ruhezeit</span>
                        </span>
                      )}
                    </div>
                    {block.notes && (
                      <p className="text-xs text-[#CBD5E1] break-words">{block.notes}</p>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1 border-t border-white/[0.06] flex-wrap">
                  <button
                    type="button"
                    data-testid="weekly-block-edit-btn"
                    aria-label={`${block.title} bearbeiten`}
                    onClick={() => openEditForm(block)}
                    className="min-h-[44px] min-w-[44px] px-3 rounded-2xl text-xs font-semibold bg-[#14171D] hover:bg-[#252A34] text-[#94A3B8] hover:text-white border border-white/10 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4 shrink-0" />
                    <span>Bearbeiten</span>
                  </button>
                  <button
                    type="button"
                    data-testid="weekly-block-delete-btn"
                    aria-label={`${block.title} löschen`}
                    onClick={() => handleDeleteBlock(block)}
                    className="min-h-[44px] min-w-[44px] px-3 rounded-2xl text-xs font-semibold bg-[#EF4444]/10 hover:bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/25 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>Löschen</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
