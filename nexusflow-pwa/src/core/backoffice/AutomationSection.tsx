import React, { useState } from 'react';
import {
  Bell,
  BrainCircuit,
  Calendar,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Plus,
  Receipt,
  RefreshCw,
  Scale,
  ShoppingCart,
  Sparkles,
  Trash2,
  Unlink,
  Webhook,
  Zap
} from 'lucide-react';
import {
  BanditUserPreferences,
  GoogleCalendarCacheState,
  SmartHomeSwitchItem
} from '../../types';
import { requestPushNotificationPermission } from '../../services/cloudSyncAndPush';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { getActiveBrandMeta } from '../../config/brandConfig';
import {
  AutoAuditSettings,
  loadAuditSettings,
  saveAuditSettings
} from '../../services/deepResearchAndScanner';
import {
  buildTsaDefaultSwitches,
  triggerSmartHomeSwitch
} from '../../services/smartHomeBridge';
import { gleicheAb, pruefeAdresse } from '../../services/wandtablet';
import { ZentraleAccordion, ZentraleAdvanced, ZentraleToggleRow } from './ZentralePrimitives';

/** Welcher Teil gezeigt wird; die Klappkarte drumherum baut die Einstellungsseite */
export type AutomationPart = 'routine' | 'routine-advanced' | 'connections' | 'apps' | 'background';

interface AutomationSectionProps {
  part: AutomationPart;
  remindersEnabled: boolean;
  onToggleRemindersEnabled?: (enabled: boolean) => void;
  prefs: BanditUserPreferences;
  onUpdatePrefs: (patch: Partial<BanditUserPreferences>) => void;
  haWebhookUrl?: string;
  wallTabletUrl?: string;
  onChangeHaWebhook?: (url: string) => void;
  onChangeWallTabletUrl?: (url: string) => void;
  smartHomeSwitches?: SmartHomeSwitchItem[];
  onUpdateSmartHomeSwitches?: (items: SmartHomeSwitchItem[]) => void;
  googleCalendarCache?: GoogleCalendarCacheState;
  googleCalendarTokenValid?: boolean;
  onConnectGoogleCalendar?: () => Promise<boolean | void> | void;
  onSyncGoogleCalendar?: () => Promise<boolean | void> | void;
  onDisconnectGoogleCalendar?: () => Promise<void> | void;
  onNotify: (msg: string) => void;
}

/**
 * Bereich 4 der Zentrale: Proaktive Erinnerungen, Push-Freigabe, Vorschriften-Wächter & Smart Home.
 */
export const AutomationSection: React.FC<AutomationSectionProps> = ({
  part,
  remindersEnabled,
  onToggleRemindersEnabled,
  prefs,
  onUpdatePrefs,
  haWebhookUrl = '',
  wallTabletUrl = '',
  onChangeHaWebhook,
  onChangeWallTabletUrl,
  smartHomeSwitches = [],
  onUpdateSmartHomeSwitches,
  googleCalendarCache = { events: [] },
  googleCalendarTokenValid = false,
  onConnectGoogleCalendar,
  onSyncGoogleCalendar,
  onDisconnectGoogleCalendar,
  onNotify
}) => {
  const [pushGranted, setPushGranted] = useState<boolean>(
    typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
  );
  const [auditSettings, setAuditSettings] = useState<AutoAuditSettings>(loadAuditSettings);
  const [newSwitchLabel, setNewSwitchLabel] = useState('');
  const [newSwitchUrl, setNewSwitchUrl] = useState('');
  const [newSwitchMethod, setNewSwitchMethod] = useState<'POST' | 'GET'>('POST');
  const [switchStatusMsg, setSwitchStatusMsg] = useState<string | null>(null);
  const [tabletStatus, setTabletStatus] = useState<string | null>(null);
  const handleCheckTablet = async () => {
    const problem = pruefeAdresse(wallTabletUrl);
    if (problem) return setTabletStatus(problem);
    setTabletStatus('Einen Moment …');
    try {
      await gleicheAb(wallTabletUrl, null, []);
      setTabletStatus('Verbunden. Das Tablet bekommt deinen Tag, solange die App offen ist.');
    } catch {
      setTabletStatus('Keine Antwort. Läuft Home Assistant und ist die Adresse ganz kopiert?');
    }
  };
  const [gcalHelpOpen, setGcalHelpOpen] = useState(false);
  const [gcalOriginCopied, setGcalOriginCopied] = useState(false);
  const [gcalBusy, setGcalBusy] = useState<'connect' | 'sync' | 'disconnect' | null>(null);
  const [gcalStatusMsg, setGcalStatusMsg] = useState<{
    text: string;
    tone: 'petrol' | 'honey';
  } | null>(null);

  const currentOriginUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://localhost';

  const handleCopyOrigin = async () => {
    try {
      await navigator.clipboard?.writeText(currentOriginUrl);
      setGcalOriginCopied(true);
      onNotify('Herkunfts-URL (Origin) kopiert.');
      window.setTimeout(() => setGcalOriginCopied(false), 2200);
    } catch {
      onNotify('Bitte Herkunfts-URL manuell markieren und kopieren.');
    }
  };

  const handleGcalConnect = async () => {
    if (!onConnectGoogleCalendar) return;
    setGcalBusy('connect');
    setGcalStatusMsg(null);
    try {
      const ok = await onConnectGoogleCalendar();
      if (ok !== false) {
        setGcalStatusMsg({
          text: 'Mit Google Kalender verbunden und Termine abgerufen.',
          tone: 'petrol'
        });
      }
    } catch (err: any) {
      setGcalStatusMsg({
        text: err?.message || 'Google-Verbindung fehlgeschlagen.',
        tone: 'honey'
      });
    } finally {
      setGcalBusy(null);
    }
  };

  const handleGcalSync = async () => {
    if (!onSyncGoogleCalendar) return;
    setGcalBusy('sync');
    setGcalStatusMsg(null);
    try {
      const ok = await onSyncGoogleCalendar();
      if (ok !== false) {
        setGcalStatusMsg({
          text: 'Google-Kalender-Termine aktualisiert.',
          tone: 'petrol'
        });
      }
    } catch (err: any) {
      setGcalStatusMsg({
        text: err?.message || 'Termine konnten nicht abgerufen werden.',
        tone: 'honey'
      });
    } finally {
      setGcalBusy(null);
    }
  };

  const handleGcalDisconnect = async () => {
    if (!onDisconnectGoogleCalendar) return;
    setGcalBusy('disconnect');
    try {
      await onDisconnectGoogleCalendar();
      setGcalStatusMsg({
        text: 'Google-Kalender-Verbindung getrennt.',
        tone: 'honey'
      });
    } finally {
      setGcalBusy(null);
    }
  };

  const formattedLastSync = googleCalendarCache?.lastSyncedAt
    ? (() => {
        const dt = new Date(googleCalendarCache.lastSyncedAt);
        return Number.isNaN(dt.getTime())
          ? googleCalendarCache.lastSyncedAt
          : dt.toLocaleString('de-DE', {
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit'
            });
      })()
    : null;

  const handleAddSmartSwitch = () => {
    const cleanLabel = newSwitchLabel.trim();
    const cleanUrl = newSwitchUrl.trim();
    if (!cleanLabel || !cleanUrl) return;
    const nextItem: SmartHomeSwitchItem = {
      id: `sw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: cleanLabel,
      endpointUrl: cleanUrl,
      method: newSwitchMethod
    };
    onUpdateSmartHomeSwitches?.([...smartHomeSwitches, nextItem]);
    setNewSwitchLabel('');
    setNewSwitchUrl('');
    setNewSwitchMethod('POST');
    setSwitchStatusMsg(`Schalter „${cleanLabel}“ angelegt.`);
    onNotify(`Schnellschalter „${cleanLabel}“ gespeichert.`);
  };

  const handleDeleteSmartSwitch = (id: string) => {
    onUpdateSmartHomeSwitches?.(smartHomeSwitches.filter((s) => s.id !== id));
    onNotify('Schnellschalter entfernt.');
  };

  const handleTestSmartSwitch = async (item: SmartHomeSwitchItem) => {
    const res = await triggerSmartHomeSwitch(item, haWebhookUrl);
    const updated = smartHomeSwitches.map((s) =>
      s.id === item.id ? { ...s, lastTriggeredAt: res.triggeredAt } : s
    );
    onUpdateSmartHomeSwitches?.(updated);
    setSwitchStatusMsg(`${item.label}: ${res.statusText}`);
  };

  const handleInsertTsaTemplates = () => {
    const next = buildTsaDefaultSwitches(smartHomeSwitches);
    onUpdateSmartHomeSwitches?.(next);
    setSwitchStatusMsg('TSA-Vorlagen eingefügt.');
    onNotify('TSA-Schnellschalter-Vorlagen eingefügt.');
  };

  const notificationStatusText =
    typeof Notification !== 'undefined'
      ? Notification.permission === 'granted'
        ? 'Desktop-Push erlaubt (granted)'
        : Notification.permission === 'denied'
          ? 'Desktop-Push blockiert (denied) – In-App-Banner aktiv'
          : 'Browser-Freigabe noch offen (default) – In-App-Banner aktiv'
      : 'Nur In-App-Banner';

  const foremanEnabled = prefs.receiptForemanEnabled !== false;
  const sectionStatusText = remindersEnabled ? 'Aktiv' : 'Pausiert';

  return (
    <>
      {part === 'routine' && (<>
      {/* Proaktive Erinnerungen */}
      {onToggleRemindersEnabled && (
        <ZentraleToggleRow
          title="Erinnerungen"
          description={`Status: ${notificationStatusText}`}
          checked={remindersEnabled}
          onToggle={() => onToggleRemindersEnabled(!remindersEnabled)}
          onLabel="Erinnerungen An"
          offLabel="Erinnerungen Aus"
          icon={<Bell className="w-4 h-4 text-[#E5A93C] shrink-0" />}
          testId="toggle-reminders-enabled"
        />
      )}

      {/* Sonntagsrunde und Tagesabschluss */}
      <div className="space-y-2.5">
        <ZentraleToggleRow
          title="Sonntagsrunde und Tagesabschluss"
          description="Ein Hinweis am Sonntag und einer nach der Arbeit. Beides ist freiwillig."
          checked={prefs.roundsEnabled !== false}
          onToggle={() => onUpdatePrefs({ roundsEnabled: prefs.roundsEnabled === false })}
          onLabel="An"
          offLabel="Aus"
          icon={<CalendarCheck className="w-4 h-4 text-[#E5A93C] shrink-0" />}
          testId="toggle-rounds"
        />
        {prefs.roundsEnabled !== false && (
          <label className="px-1 flex items-center justify-between gap-3 text-sm text-[#CBD5E1]">
            Sonntags ab
            <input
              type="time"
              data-testid="input-week-round-time"
              value={prefs.weekRoundTime || '18:00'}
              onChange={(e) => e.target.value && onUpdatePrefs({ weekRoundTime: e.target.value })}
              className="min-h-[44px] px-3 py-2 rounded-xl text-sm tabular-nums bg-[#14171D] text-[#F1F5F9] border border-white/10"
            />
          </label>
        )}

        <ZentraleToggleRow
          title="Schieb mich von selbst"
          description="Höchstens einmal am Tag eine kleine Sache. Nie während der Arbeit oder an freien Tagen, und erst wenn deine Grundwoche steht."
          checked={prefs.schubsEnabled !== false}
          onToggle={() => onUpdatePrefs({ schubsEnabled: prefs.schubsEnabled === false })}
          onLabel="An"
          offLabel="Aus"
          icon={<Zap className="w-4 h-4 text-[#E5A93C] shrink-0" />}
          testId="toggle-schubs"
        />
        {prefs.schubsEnabled !== false && (
          <div className="px-1 grid grid-cols-2 gap-2 text-sm text-[#CBD5E1]">
            {(
              [
                { key: 'schubsFrom', label: 'Frühestens', fallback: '10:00' },
                { key: 'schubsUntil', label: 'Spätestens', fallback: '20:00' }
              ] as const
            ).map(({ key, label, fallback }) => (
              <label key={key} className="min-w-0 space-y-1">
                <span className="block">{label}</span>
                <input
                  type="time"
                  data-testid={`input-${key}`}
                  value={prefs[key] || fallback}
                  onChange={(e) => e.target.value && onUpdatePrefs({ [key]: e.target.value })}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl text-sm tabular-nums bg-[#14171D] text-[#F1F5F9] border border-white/10"
                />
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Browser-Push-Freigabe (390-px-Fix mit flex-wrap) */}
      <div className="p-3.5 rounded-2xl bg-[#252A34] border border-white/[0.07] flex items-center justify-between gap-2 flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-[#F1F5F9]">
            Browser-Push-Benachrichtigungen
          </div>
          <div className="text-xs text-[#94A3B8] leading-snug">
            {pushGranted
              ? 'Freigabe erteilt – fällige Aufgaben melden sich direkt'
              : 'Freigeben, um Erinnerungen auch im Hintergrund zu erhalten'}
          </div>
        </div>
        <button
          type="button"
          onClick={async () => {
            const ok = await requestPushNotificationPermission();
            setPushGranted(ok);
            onNotify(
              ok
                ? 'Push-Benachrichtigungen sind aktiviert!'
                : 'Bitte Benachrichtigungen in den Browser-Einstellungen erlauben.'
            );
          }}
          className="min-h-[44px] px-3.5 py-1.5 rounded-xl text-xs font-bold text-white border shrink-0 active:scale-95 transition cursor-pointer"
          style={{
            backgroundColor: pushGranted
              ? DESIGN_TOKENS.toggleSage
              : DESIGN_TOKENS.toggleOff,
            borderColor: pushGranted
              ? 'rgba(52, 211, 153, 0.55)'
              : 'rgba(255, 255, 255, 0.1)'
          }}
        >
          {pushGranted ? 'Push Aktiv' : 'Freigeben'}
        </button>
      </div>

      </>)}
      {part === 'connections' && (<>
      {/* Google Kalender (2-Wege-Sync, geschlossene Schublade) */}
      <div className="space-y-2.5">
        <ZentraleToggleRow
          title="Google Kalender verbinden"
          description={
            prefs.googleCalendarSyncEnabled === true
              ? `Browser-OAuth2 aktiv: ${getActiveBrandMeta(prefs.starterProfile).companionName} liest Termine & Wochenplan kann zurückschreiben`
              : 'Geschlossene Schublade – Google Kalender (OAuth2 ohne Server) bei Bedarf aktivieren'
          }
          checked={prefs.googleCalendarSyncEnabled === true}
          onToggle={() => {
            const next = !(prefs.googleCalendarSyncEnabled === true);
            onUpdatePrefs({ googleCalendarSyncEnabled: next });
            onNotify(
              next
                ? 'Google Kalender 2-Wege-Anbindung eingeblendet.'
                : 'Google Kalender-Schublade geschlossen.'
            );
          }}
          onLabel="An"
          offLabel="Aus"
          icon={<Calendar className="w-4 h-4 text-[#E5A93C] shrink-0" />}
          testId="toggle-google-calendar-sync"
        />

        {prefs.googleCalendarSyncEnabled === true && (
          <div
            data-testid="google-calendar-settings-drawer"
            className="p-3.5 rounded-2xl bg-[#252A34] border border-white/[0.07] space-y-3 animate-fadeIn"
          >
            <div className="space-y-1">
              <label
                htmlFor="google-calendar-client-id-input"
                className="text-xs text-[#94A3B8] block font-medium"
              >
                Google OAuth Client-ID
              </label>
              <input
                id="google-calendar-client-id-input"
                type="text"
                data-testid="google-calendar-client-id-input"
                value={prefs.googleCalendarClientId || ''}
                onChange={(e) => onUpdatePrefs({ googleCalendarClientId: e.target.value })}
                placeholder="123456789-xxxx.apps.googleusercontent.com"
                className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs tabular-nums bg-[#14171D] text-[#F1F5F9] placeholder-[#64748B] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="google-calendar-id-input"
                className="text-xs text-[#94A3B8] block font-medium"
              >
                Kalender-ID (Standard: primary)
              </label>
              <input
                id="google-calendar-id-input"
                type="text"
                data-testid="google-calendar-id-input"
                value={prefs.googleCalendarId ?? 'primary'}
                onChange={(e) => onUpdatePrefs({ googleCalendarId: e.target.value })}
                onBlur={() => {
                  if (!(prefs.googleCalendarId || '').trim()) {
                    onUpdatePrefs({ googleCalendarId: 'primary' });
                  }
                }}
                placeholder="primary"
                className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs tabular-nums bg-[#14171D] text-[#F1F5F9] placeholder-[#64748B] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
              />
            </div>

            {/* Aufklappbare 3-Schritte-Kurzhilfe & Origin */}
            <div className="rounded-xl bg-[#14171D] border border-white/10 overflow-hidden">
              <button
                type="button"
                aria-expanded={gcalHelpOpen}
                data-testid="google-calendar-help-toggle"
                onClick={() => setGcalHelpOpen((prev) => !prev)}
                className="w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-left text-xs font-semibold text-[#F1F5F9] hover:bg-white/5 transition cursor-pointer"
              >
                <span className="min-w-0 break-words">Einrichtungs-Hilfe &amp; Herkunfts-URL</span>
                {gcalHelpOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#94A3B8] shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0" />
                )}
              </button>

              {gcalHelpOpen && (
                <div className="px-3 pb-3 pt-1 border-t border-white/10 space-y-2.5 text-xs text-[#94A3B8]">
                  <ol className="list-decimal pl-4 space-y-1 leading-relaxed">
                    <li>In der Google Cloud Console die Google Calendar API aktivieren.</li>
                    <li>Unter Anmeldedaten eine OAuth-Client-ID vom Typ „Webanwendung“ anlegen.</li>
                    <li>Unten stehende Herkunfts-URL unter „Autorisierte JavaScript-Quellen“ eintragen.</li>
                  </ol>
                  <div className="p-2.5 rounded-xl bg-[#1C2028] border border-white/[0.07] space-y-2">
                    <div className="text-xs tabular-nums text-[#F1F5F9] break-all">
                      {currentOriginUrl}
                    </div>
                    <button
                      type="button"
                      data-testid="google-calendar-copy-origin-btn"
                      onClick={() => void handleCopyOrigin()}
                      className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold bg-[#252A34] hover:bg-[#2C3340] text-[#3B8B9E] border border-[#3B8B9E]/35 flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
                    >
                      {gcalOriginCopied ? (
                        <Check className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{gcalOriginCopied ? 'Origin kopiert ✓' : 'Origin kopieren'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Verbindungs-Status */}
            <div
              data-testid="google-calendar-status-box"
              className={`p-3 rounded-xl border space-y-1 ${
                googleCalendarTokenValid
                  ? 'bg-[#2E9E6B]/12 border-[#34D399]/35'
                  : 'bg-[#E5A93C]/10 border-[#E5A93C]/35'
              }`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span
                  className={`text-xs font-bold ${
                    googleCalendarTokenValid ? 'text-[#34D399]' : 'text-[#E5A93C]'
                  }`}
                >
                  {googleCalendarTokenValid
                    ? 'Verbunden (Browser-OAuth2 aktiv)'
                    : 'Nicht verbunden oder Token abgelaufen'}
                </span>
                <span className="text-xs tabular-nums text-[#F1F5F9]">
                  {googleCalendarCache?.events?.length || 0} Termine
                </span>
              </div>
              {(formattedLastSync || googleCalendarCache?.accountEmail) && (
                <div className="text-xs tabular-nums text-[#94A3B8] break-all">
                  {googleCalendarCache?.accountEmail
                    ? `${googleCalendarCache.accountEmail} · `
                    : ''}
                  {formattedLastSync ? `Letzter Sync: ${formattedLastSync}` : ''}
                </div>
              )}
            </div>

            {/* Aktions-Buttons */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="google-calendar-connect-btn"
                disabled={gcalBusy !== null}
                onClick={() => void handleGcalConnect()}
                className="flex-1 min-w-[140px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold text-white border border-[#3B8B9E]/40 disabled:opacity-50 flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
              >
                <Calendar className="w-4 h-4 shrink-0" />
                <span>{gcalBusy === 'connect' ? 'Verbindet...' : 'Mit Google verbinden'}</span>
              </button>

              <button
                type="button"
                data-testid="google-calendar-sync-btn"
                disabled={gcalBusy !== null}
                onClick={() => void handleGcalSync()}
                className="flex-1 min-w-[140px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold text-[#F1F5F9] bg-[#163A44] border border-[#3B8B9E] disabled:opacity-50 flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
              >
                <RefreshCw
                  className={`w-4 h-4 shrink-0 ${gcalBusy === 'sync' ? 'animate-spin' : ''}`}
                />
                <span>{gcalBusy === 'sync' ? 'Lädt...' : 'Termine jetzt abrufen'}</span>
              </button>

              <button
                type="button"
                data-testid="google-calendar-disconnect-btn"
                disabled={gcalBusy !== null}
                onClick={() => void handleGcalDisconnect()}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#14171D] hover:bg-[#1C2028] text-[#94A3B8] hover:text-[#E5A93C] border border-white/10 disabled:opacity-50 flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
              >
                <Unlink className="w-4 h-4 shrink-0" />
                <span>Verbindung trennen</span>
              </button>
            </div>

            {gcalStatusMsg && (
              <div
                data-testid="google-calendar-feedback-msg"
                className={`text-xs font-medium leading-snug break-words ${
                  gcalStatusMsg.tone === 'petrol' ? 'text-[#34D399]' : 'text-[#E5A93C]'
                }`}
              >
                {gcalStatusMsg.text}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Smart Home / Home Assistant (Prinzip der geschlossenen Schublade) */}
      <div className="space-y-2.5">
        <ZentraleToggleRow
          title="Smart Home / Home Assistant"
          description={
            prefs.smartHomeEnabled === true
              ? 'Wandtablet und Schnellschalter einrichten'
              : 'Wandtablet und Schnellschalter, ausgeschaltet'
          }
          checked={prefs.smartHomeEnabled === true}
          onToggle={() => {
            const next = !(prefs.smartHomeEnabled === true);
            onUpdatePrefs({ smartHomeEnabled: next });
            onNotify(
              next
                ? 'Smart-Home-Konfiguration eingeblendet.'
                : 'Smart-Home-Schublade geschlossen.'
            );
          }}
          onLabel="An"
          offLabel="Aus"
          icon={<Webhook className="w-4 h-4 text-[#3B8B9E] shrink-0" />}
          testId="toggle-smart-home"
        />

        {prefs.smartHomeEnabled === true && (
          <div className="p-3.5 rounded-2xl bg-[#252A34] border border-white/[0.07] space-y-3 animate-fadeIn">
            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8] block font-medium">
                Home-Assistant Webhook URL:
              </label>
              <input
                type="url"
                value={haWebhookUrl}
                onChange={(e) => onChangeHaWebhook?.(e.target.value)}
                placeholder="http://homeassistant.local:8123/api/webhook/..."
                data-testid="input-ha-webhook-url"
                className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs tabular-nums bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="wall-tablet-url" className="text-[15px] text-[#F1F5F9] block font-semibold">
                Wandtablet
              </label>
              <p className="text-sm text-[#94A3B8] leading-snug">
                Adresse aus der Integration in Home Assistant. Dein Plan, Aufgaben und Einkauf erscheinen dann auf dem
                Tablet. Private Termine und Google-Termine bleiben hier.
              </p>
              <input
                id="wall-tablet-url"
                type="password"
                autoComplete="off"
                value={wallTabletUrl}
                onChange={(e) => {
                  setTabletStatus(null);
                  onChangeWallTabletUrl?.(e.target.value.trim());
                }}
                placeholder="Adresse einfügen"
                data-testid="input-wall-tablet"
                className="w-full min-w-0 min-h-[48px] px-3.5 rounded-xl text-[15px] bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
              />
              {wallTabletUrl && (
                <button
                  type="button"
                  data-testid="btn-check-wall-tablet"
                  onClick={() => void handleCheckTablet()}
                  className="w-full min-h-[48px] rounded-xl text-[15px] font-semibold bg-[#14171D] text-[#F1F5F9] border border-white/10 active:scale-[0.98] transition cursor-pointer"
                >
                  Verbindung prüfen
                </button>
              )}
              {tabletStatus && (
                <p data-testid="wall-tablet-status" role="status" className="text-sm text-[#CBD5E1] leading-snug">
                  {tabletStatus}
                </p>
              )}
            </div>

            {/* Schnellschalter verwalten */}
            <div className="pt-2 border-t border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#F1F5F9]">
                  <Zap className="w-4 h-4 text-[#E5A93C] shrink-0" />
                  <span>Schnellschalter verwalten</span>
                </div>
                <button
                  type="button"
                  data-testid="btn-insert-tsa-switches"
                  onClick={handleInsertTsaTemplates}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold bg-[#14171D] hover:bg-[#1C2028] text-[#3B8B9E] border border-[#3B8B9E]/35 active:scale-95 transition cursor-pointer"
                >
                  TSA-Vorlagen einfügen
                </button>
              </div>

              {smartHomeSwitches.length > 0 && (
                <div className="space-y-2">
                  {smartHomeSwitches.map((sw) => (
                    <div
                      key={sw.id}
                      data-testid={`manage-smart-switch-${sw.id}`}
                      className="p-2.5 rounded-xl bg-[#14171D] border border-white/10 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[#F1F5F9] break-words">
                            {sw.label}
                          </div>
                          <div className="text-xs tabular-nums text-[#94A3B8] break-all">
                            {sw.method} · {sw.endpointUrl}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleTestSmartSwitch(sw)}
                          className="flex-1 min-w-[100px] min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold bg-[#252A34] hover:bg-[#2C3340] text-[#3B8B9E] border border-white/10 active:scale-95 transition cursor-pointer"
                        >
                          Testen
                        </button>
                        <button
                          type="button"
                          aria-label={`Schalter ${sw.label} löschen`}
                          onClick={() => handleDeleteSmartSwitch(sw.id)}
                          className="min-h-[44px] min-w-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#252A34] hover:bg-[#EF4444]/15 text-[#94A3B8] hover:text-[#EF4444] border border-white/10 flex items-center justify-center gap-1 active:scale-95 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Löschen</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Neuen Schalter anlegen */}
              <div className="p-2.5 rounded-xl bg-[#1C2028] border border-white/10 space-y-2">
                <input
                  type="text"
                  data-testid="input-smart-switch-label"
                  value={newSwitchLabel}
                  onChange={(e) => setNewSwitchLabel(e.target.value)}
                  placeholder="Name (z. B. TSA Arbeitslicht)"
                  className="w-full min-w-0 min-h-[44px] px-3 py-2 rounded-xl text-xs bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
                />
                <input
                  type="text"
                  data-testid="input-smart-switch-url"
                  value={newSwitchUrl}
                  onChange={(e) => setNewSwitchUrl(e.target.value)}
                  placeholder="URL / Webhook-Pfad (z. B. http://shelly.local/relay/0?turn=toggle)"
                  className="w-full min-w-0 min-h-[44px] px-3 py-2 rounded-xl text-xs tabular-nums bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
                />
                <div className="flex flex-wrap gap-2">
                  <select
                    aria-label="HTTP-Methode"
                    data-testid="select-smart-switch-method"
                    value={newSwitchMethod}
                    onChange={(e) =>
                      setNewSwitchMethod(e.target.value === 'GET' ? 'GET' : 'POST')
                    }
                    className="min-h-[44px] px-3 py-2 rounded-xl text-xs tabular-nums bg-[#14171D] text-[#F1F5F9] border border-white/10"
                  >
                    <option value="POST">POST</option>
                    <option value="GET">GET</option>
                  </select>
                  <button
                    type="button"
                    data-testid="btn-add-smart-switch"
                    disabled={!newSwitchLabel.trim() || !newSwitchUrl.trim()}
                    onClick={handleAddSmartSwitch}
                    className="flex-1 min-w-[140px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold text-white border border-[#3B8B9E]/40 disabled:opacity-50 flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                    style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>Schalter anlegen</span>
                  </button>
                </div>
              </div>

              {switchStatusMsg && (
                <div className="text-xs font-medium text-[#E5A93C] leading-snug break-words">
                  {switchStatusMsg}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      </>)}
      {part === 'routine-advanced' && (<>
      {/* System-Push zusätzlich zum In-App-Banner */}
      <ZentraleToggleRow
        title="Auch als Handy-Mitteilung"
        description={
          prefs.reminderSystemPushEnabled !== false
            ? 'Sendet bei Fälligkeit zusätzlich eine System-Notification'
            : 'Nur ruhiges Honig-Gold-In-App-Banner ohne System-Notification'
        }
        checked={prefs.reminderSystemPushEnabled !== false}
        onToggle={() => {
          const next = !(prefs.reminderSystemPushEnabled !== false);
          onUpdatePrefs({ reminderSystemPushEnabled: next });
          onNotify(
            next
              ? 'System-Benachrichtigungen für Erinnerungen aktiviert.'
              : 'Nur In-App-Banner für Erinnerungen aktiv.'
          );
        }}
        onLabel="An"
        offLabel="Aus"
        testId="toggle-reminder-system-push"
      />

      {/* Hartnäckig erinnern (Standard aus) */}
      <div className="space-y-2.5">
        <ZentraleToggleRow
          title="Hartnäckig erinnern"
          description="Fällige Erinnerungen kommen bis zu viermal wieder. Nie in deiner Ruhezeit."
          checked={prefs.shoulderTapEnabled === true}
          onToggle={() => {
            const next = !(prefs.shoulderTapEnabled === true);
            onUpdatePrefs({ shoulderTapEnabled: next });
            onNotify(
              next
                ? 'Hartnäckig erinnern ist an.'
                : 'Hartnäckig erinnern ist aus.'
            );
          }}
          onLabel="An"
          offLabel="Aus"
          icon={<Clock className="w-4 h-4 text-[#E5A93C] shrink-0" />}
          testId="toggle-shoulder-tap"
        />

        {prefs.shoulderTapEnabled === true && (
          <div
            data-testid="shoulder-tap-settings-drawer"
            className="p-3.5 rounded-2xl bg-[#252A34] border border-white/[0.07] space-y-3 animate-fadeIn"
          >
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1 min-w-0">
                <label className="text-xs text-[#94A3B8] block font-medium">
                  Ruhezeit von
                </label>
                <input
                  type="time"
                  data-testid="input-quiet-start"
                  value={prefs.shoulderTapQuietStart || '22:00'}
                  onChange={(e) => onUpdatePrefs({ shoulderTapQuietStart: e.target.value })}
                  className="w-full min-w-0 min-h-[44px] px-3 py-2 rounded-xl text-xs tabular-nums bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E] [color-scheme:dark]"
                />
              </div>
              <div className="space-y-1 min-w-0">
                <label className="text-xs text-[#94A3B8] block font-medium">
                  Ruhezeit bis
                </label>
                <input
                  type="time"
                  data-testid="input-quiet-end"
                  value={prefs.shoulderTapQuietEnd || '08:00'}
                  onChange={(e) => onUpdatePrefs({ shoulderTapQuietEnd: e.target.value })}
                  className="w-full min-w-0 min-h-[44px] px-3 py-2 rounded-xl text-xs tabular-nums bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E] [color-scheme:dark]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#94A3B8] block font-medium">
                Tonfall-Wahl:
              </label>
              <div className="flex flex-wrap gap-2">
                {([
                  { id: 'calm', label: 'Ruhig' },
                  { id: 'direct', label: 'Direkt' }
                ] as const).map((toneOpt) => {
                  const isActive = (prefs.shoulderTapTone || 'calm') === toneOpt.id;
                  return (
                    <button
                      key={toneOpt.id}
                      type="button"
                      data-testid={`shoulder-tap-tone-${toneOpt.id}`}
                      onClick={() => onUpdatePrefs({ shoulderTapTone: toneOpt.id })}
                      className={`flex-1 min-w-[130px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
                        isActive
                          ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                          : 'bg-[#14171D] text-[#94A3B8] hover:text-[#F1F5F9] border-white/10'
                      }`}
                    >
                      {toneOpt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      </>)}
      {part === 'background' && (<>
      {/* Vorschriften-Wächter (AUDIT_SETTINGS) */}
      <ZentraleToggleRow
        title="Vorschriften-Wächter & Auto-Watchlist"
        description={
          auditSettings.weeklyAutoAuditEnabled
            ? 'Automatische Prüfung & Watchlist für kritische Normen aktiv'
            : 'Automatische Prüfungen & Watchlist-Erkennung pausiert'
        }
        checked={auditSettings.weeklyAutoAuditEnabled}
        onToggle={() => {
          const next: AutoAuditSettings = {
            ...auditSettings,
            weeklyAutoAuditEnabled: !auditSettings.weeklyAutoAuditEnabled
          };
          setAuditSettings(next);
          saveAuditSettings(next);
          onNotify(
            next.weeklyAutoAuditEnabled
              ? 'Vorschriften-Wächter Auto-Watchlist aktiviert.'
              : 'Vorschriften-Wächter Auto-Watchlist pausiert.'
          );
        }}
        onLabel="An"
        offLabel="Aus"
        icon={<Scale className="w-4 h-4 text-[#3B8B9E] shrink-0" />}
        testId="toggle-audit-settings"
      />

      </>)}
      {part === 'apps' && (<>
      {/* Belege automatisch prüfen */}
      <ZentraleToggleRow
        title="Belege automatisch prüfen"
        description="Prüft Belege auf Dubletten/Lücken, schlägt Einkaufs-Abgleich per 1-Tipp vor und erstellt das Steuerberater-Monatspaket."
        checked={foremanEnabled}
        onToggle={() => {
          const next = !foremanEnabled;
          onUpdatePrefs({ receiptForemanEnabled: next });
          onNotify(
            next
              ? 'Belege automatisch prüfen aktiviert.'
              : 'Belege automatisch prüfen ausgeblendet.'
          );
        }}
        onLabel="An"
        offLabel="Aus"
        icon={<Receipt className="w-4 h-4 text-[#3B8B9E] shrink-0" />}
        testId="toggle-receipt-foreman"
      />

      </>)}
      {part === 'background' && (<>
      {/* Auf Widersprüche achten */}
      <ZentraleToggleRow
        title="Auf Widersprüche achten"
        description="Meldet doppelte Einkäufe, Maße, die nicht zusammenpassen, und Einkäufe zu Aufgaben, die schon erledigt sind."
        checked={prefs.silentThinkerEnabled !== false}
        onToggle={() => {
          const next = !(prefs.silentThinkerEnabled !== false);
          onUpdatePrefs({ silentThinkerEnabled: next });
          onNotify(
            next
              ? 'Widerspruchs-Hinweise sind an.'
              : 'Widerspruchs-Hinweise sind aus.'
          );
        }}
        onLabel="An"
        offLabel="Aus"
        icon={<BrainCircuit className="w-4 h-4 text-[#E5A93C] shrink-0" />}
        testId="toggle-silent-thinker"
      />

      {/* Recherche im Hintergrund */}
      <ZentraleToggleRow
        title="Recherche im Hintergrund"
        description={`${getActiveBrandMeta(prefs.starterProfile).companionName} prüft Fragen nebenbei und legt dir das Ergebnis als Karte mit Ja, Nein oder Später hin.`}
        checked={prefs.murmurAutopilotEnabled !== false}
        onToggle={() => {
          const next = !(prefs.murmurAutopilotEnabled !== false);
          onUpdatePrefs({ murmurAutopilotEnabled: next });
          onNotify(
            next
              ? 'Recherche im Hintergrund ist an.'
              : 'Recherche im Hintergrund ist aus.'
          );
        }}
        onLabel="An"
        offLabel="Aus"
        icon={<Sparkles className="w-4 h-4 text-[#E5A93C] shrink-0" />}
        testId="toggle-murmur-autopilot"
      />

      </>)}
      {part === 'apps' && (<>
      {/* Verbrauch auf die Einkaufsliste (Foodtruck) */}
      <ZentraleToggleRow
        title="Verbrauch auf die Einkaufsliste"
        description="Beim Foodtruck: Verkauftes und Zutaten aus dem Teigrechner mit einem Tipp auf die Einkaufsliste."
        checked={prefs.gastroCartBridgeEnabled !== false}
        onToggle={() => {
          const next = !(prefs.gastroCartBridgeEnabled !== false);
          onUpdatePrefs({ gastroCartBridgeEnabled: next });
          onNotify(
            next
              ? 'Verbrauch auf die Einkaufsliste ist an.'
              : 'Verbrauch auf die Einkaufsliste ist aus.'
          );
        }}
        onLabel="An"
        offLabel="Aus"
        icon={<ShoppingCart className="w-4 h-4 text-[#E5A93C] shrink-0" />}
        testId="toggle-gastro-cart-bridge"
      />
      </>)}
    </>
  );
};
