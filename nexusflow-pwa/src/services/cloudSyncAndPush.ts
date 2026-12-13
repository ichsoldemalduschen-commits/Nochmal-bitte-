import { AppStateSnapshot, ReminderRecurrence, TaskItem } from '../types';
import { BRAND_CONFIG, getActiveBrandMeta } from '../config/brandConfig';
import { IS_PREVIEW } from '../config/previewScope';
import {
  STORAGE_KEYS,
  getIdbItemSync,
  loadUserPrefs,
  saveIdbItem,
  stripSecretsFromSnapshot,
  triggerHapticFeedback
} from './storage';

export interface CloudSyncConfig {
  enabled: boolean;
  endpointUrl: string; // Supabase REST / Firebase Realtime DB (.json) / Eigener Webhook
  apiKeyOrToken: string;
  workspaceId: string;
  autoSyncOnChange: boolean;
  lastSyncedAt: string | null;
  /** `updatedAt` des Cloud-Stands, den dieses Gerät zuletzt gesendet oder übernommen hat */
  remoteUpdatedAt?: string;
}

export interface CloudPushResult {
  ok: boolean;
  message: string;
  timestamp?: string;
  /** Cloud enthält einen Stand, den dieses Gerät nicht kennt: nicht ohne Rückfrage überschreiben */
  conflict?: boolean;
}

export const DEFAULT_CLOUD_CONFIG: CloudSyncConfig = {
  enabled: false,
  endpointUrl: '',
  apiKeyOrToken: '',
  workspaceId: BRAND_CONFIG.defaultWorkspaceId,
  autoSyncOnChange: true,
  lastSyncedAt: null
};

export function loadCloudConfig(): CloudSyncConfig {
  const prefs = loadUserPrefs();
  const brandMeta = getActiveBrandMeta(prefs.starterProfile);
  const cfg = getIdbItemSync<CloudSyncConfig>(STORAGE_KEYS.CLOUD_SYNC, {
    ...DEFAULT_CLOUD_CONFIG,
    workspaceId: brandMeta.defaultWorkspaceId
  });
  return IS_PREVIEW ? { ...cfg, enabled: false } : cfg;
}

export function saveCloudConfig(cfg: CloudSyncConfig): void {
  saveIdbItem(STORAGE_KEYS.CLOUD_SYNC, cfg);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('banditos:cloud-config-updated', { detail: cfg }));
  }
}

/** Merkt sich den Cloud-Stand, mit dem dieses Gerät jetzt übereinstimmt. */
export function markCloudSynced(remoteUpdatedAt: string | undefined): string {
  const nowStr = new Date().toLocaleString('de-DE');
  saveCloudConfig({ ...loadCloudConfig(), lastSyncedAt: nowStr, remoteUpdatedAt });
  return nowStr;
}

/** Liest nur den Zeitstempel des Cloud-Stands. `null`: dort liegt noch nichts Lesbares. */
async function readRemoteUpdatedAt(
  endpointUrl: string,
  headers: Record<string, string>
): Promise<string | null> {
  const res = await fetch(endpointUrl, { method: 'GET', headers, cache: 'no-store' });
  if (res.status >= 500) throw new Error(`HTTP ${res.status}`);
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  return typeof data?.updatedAt === 'string' ? data.updatedAt : null;
}

let pushQueue: Promise<unknown> = Promise.resolve();

/**
 * Update 1: Echtzeit-Cloud-Sync (Push & Pull zwischen Galaxy Z Flip 7 und PC).
 * Uploads laufen nacheinander, damit ein Gerät nicht mit sich selbst in Konflikt gerät.
 */
export function pushStateToCloud(
  state: AppStateSnapshot,
  options: { force?: boolean } = {}
): Promise<CloudPushResult> {
  const run = pushQueue.then(() => pushStateNow(state, options.force === true));
  pushQueue = run.catch(() => undefined);
  return run;
}

async function pushStateNow(state: AppStateSnapshot, force: boolean): Promise<CloudPushResult> {
  // Eine geladene Sicherung bringt die echte Cloud-Adresse mit: die Testkopie darf sie nie überschreiben
  if (IS_PREVIEW) {
    return { ok: false, message: 'Vorschau: Es wird nichts in die Cloud hochgeladen.' };
  }
  const cfg = loadCloudConfig();
  if (!cfg.endpointUrl.trim()) {
    return { ok: false, message: 'Keine Cloud-Endpunkt-URL hinterlegt.' };
  }

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (cfg.apiKeyOrToken.trim()) {
      headers['apikey'] = cfg.apiKeyOrToken.trim();
      headers['Authorization'] = `Bearer ${cfg.apiKeyOrToken.trim()}`;
    }

    if (!force) {
      let remoteUpdatedAt: string | null;
      try {
        remoteUpdatedAt = await readRemoteUpdatedAt(cfg.endpointUrl.trim(), headers);
      } catch {
        return {
          ok: false,
          conflict: true,
          message: 'Der Cloud-Stand konnte nicht geprüft werden. Es wurde nichts hochgeladen.'
        };
      }
      if (remoteUpdatedAt && remoteUpdatedAt !== cfg.remoteUpdatedAt) {
        const label = new Date(remoteUpdatedAt).toLocaleString('de-DE');
        return {
          ok: false,
          conflict: true,
          message: `In der Cloud liegt ein anderer Stand (${label}). Es wurde nichts überschrieben.`
        };
      }
    }

    const updatedAt = new Date().toISOString();
    const payload = {
      workspaceId: cfg.workspaceId || getActiveBrandMeta(loadUserPrefs().starterProfile).defaultWorkspaceId,
      updatedAt,
      snapshot: stripSecretsFromSnapshot(state)
    };

    const res = await fetch(cfg.endpointUrl.trim(), {
      method: 'PUT',
      headers,
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      return { ok: false, message: `Cloud-Push fehlgeschlagen (HTTP ${res.status}).` };
    }

    const nowStr = markCloudSynced(updatedAt);
    return { ok: true, message: `Synchronisiert (${nowStr})`, timestamp: nowStr };
  } catch (err: any) {
    return {
      ok: false,
      message: `Netzwerkfehler beim Cloud-Sync: ${err?.message || 'Offline'}`
    };
  }
}

export async function pullStateFromCloud(): Promise<{
  ok: boolean;
  snapshot?: AppStateSnapshot;
  remoteUpdatedAt?: string;
  message: string;
}> {
  const cfg = loadCloudConfig();
  if (!cfg.endpointUrl.trim()) {
    return { ok: false, message: 'Keine Cloud-Endpunkt-URL hinterlegt.' };
  }

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json'
    };
    if (cfg.apiKeyOrToken.trim()) {
      headers['apikey'] = cfg.apiKeyOrToken.trim();
      headers['Authorization'] = `Bearer ${cfg.apiKeyOrToken.trim()}`;
    }

    const res = await fetch(cfg.endpointUrl.trim(), {
      method: 'GET',
      headers
    });

    if (!res.ok) {
      return { ok: false, message: `Cloud-Abruf fehlgeschlagen (HTTP ${res.status}).` };
    }

    const data = await res.json();
    const incoming: AppStateSnapshot | undefined = Array.isArray(data?.projects)
      ? data
      : data?.snapshot;

    if (!incoming || !Array.isArray(incoming.projects) || incoming.projects.length === 0) {
      const appName = getActiveBrandMeta(loadUserPrefs().starterProfile).appName;
      return { ok: false, message: `Keine gültigen ${appName} Projektdaten in der Cloud gefunden.` };
    }

    return {
      ok: true,
      snapshot: incoming,
      remoteUpdatedAt: typeof data?.updatedAt === 'string' ? data.updatedAt : undefined,
      message: 'Cloud-Stand gefunden.'
    };
  } catch (err: any) {
    return {
      ok: false,
      message: `Verbindungsfehler beim Cloud-Abruf: ${err?.message || 'Offline'}`
    };
  }
}

/**
 * Update 3: 2-Wege-Kalender-Link & Native Smartphone Push-Erinnerungen
 */
export async function requestPushNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  const perm = await Notification.requestPermission();
  return perm === 'granted';
}

export function parseReminderDate(
  reminderAt?: string,
  referenceNow: Date = new Date()
): Date | null {
  const raw = (reminderAt || '').trim();
  if (!raw) return null;

  // Format 1: "HH:mm" (Seed-Daten ohne Datum -> heute)
  const hhmmMatch = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (hhmmMatch) {
    const h = parseInt(hhmmMatch[1], 10);
    const m = parseInt(hhmmMatch[2], 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return new Date(
        referenceNow.getFullYear(),
        referenceNow.getMonth(),
        referenceNow.getDate(),
        h,
        m,
        0,
        0
      );
    }
    return null;
  }

  // Format 2: "YYYY-MM-DDTHH:mm" (lokaler datetime-local Wert)
  const localMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (localMatch) {
    const y = parseInt(localMatch[1], 10);
    const mo = parseInt(localMatch[2], 10) - 1;
    const d = parseInt(localMatch[3], 10);
    const h = parseInt(localMatch[4], 10);
    const mi = parseInt(localMatch[5], 10);
    const s = localMatch[6] ? parseInt(localMatch[6], 10) : 0;
    const dt = new Date(y, mo, d, h, mi, s, 0);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  // Format 3: Vollständiger ISO-Timestamp mit Zeitzone
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function toLocalDateTimeInputValue(date: Date): string {
  const y = date.getFullYear();
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${mo}-${d}T${h}:${mi}`;
}

export function formatReminderBadge(reminderAt?: string): string {
  const dt = parseReminderDate(reminderAt);
  if (!dt) return '';
  const now = new Date();
  const isToday =
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate();
  const timePart = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
  if (isToday) return timePart;
  const datePart = `${String(dt.getDate()).padStart(2, '0')}.${String(dt.getMonth() + 1).padStart(2, '0')}.`;
  return `${datePart} ${timePart}`;
}

export function computeNextRecurrenceReminder(
  reminderAt: string,
  recurrence: ReminderRecurrence = 'none',
  now: Date = new Date()
): string {
  if (recurrence !== 'daily' && recurrence !== 'weekly') return reminderAt;
  const stepDays = recurrence === 'weekly' ? 7 : 1;
  const next = parseReminderDate(reminderAt, now) || new Date(now.getTime());
  do {
    next.setDate(next.getDate() + stepDays);
  } while (next.getTime() <= now.getTime());
  return toLocalDateTimeInputValue(next);
}

export function isReminderDueForWindow(task: TaskItem, now: Date = new Date()): boolean {
  if (task.completed || !task.reminderAt || !task.reminderAt.trim()) return false;
  const raw = task.reminderAt.trim();
  const isTimeOnly = /^\d{1,2}:\d{2}$/.test(raw);
  const dueDate = parseReminderDate(raw, now);
  if (!dueDate) return false;

  if (isTimeOnly) {
    // Seed-Zeiten ("HH:mm") nur im passenden 60-Sekunden-Fenster und max. 1x pro Tag auslösen
    const diffMs = now.getTime() - dueDate.getTime();
    if (diffMs < 0 || diffMs >= 60_000) return false;
    const todayPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (task.lastReminderFiredAt && task.lastReminderFiredAt.slice(0, 10) === todayPrefix) {
      return false;
    }
    return true;
  }

  // Expliziter YYYY-MM-DDTHH:mm oder ISO-Zeitstempel
  if (dueDate.getTime() > now.getTime()) return false;
  if (task.lastReminderFiredAt) {
    const firedDt = new Date(task.lastReminderFiredAt);
    if (!Number.isNaN(firedDt.getTime()) && firedDt.getTime() >= dueDate.getTime()) {
      return false;
    }
  }
  return true;
}

export async function triggerDesktopReminderNotification(
  projectName: string,
  taskTitle: string
): Promise<void> {
  triggerHapticFeedback([100, 50, 100]);

  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const appName = getActiveBrandMeta(loadUserPrefs().starterProfile).appName;
  const title = `${appName} • ${projectName}`;
  const options: NotificationOptions = {
    body: taskTitle,
    icon: './pwa-192x192.png'
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return;
      }
    }
  } catch {
    // fallback to Notification API
  }

  try {
    new Notification(title, options);
  } catch {
    // ignore
  }
}

export function buildGoogleCalendarTemplateUrl(
  task: TaskItem,
  projectName: string
): string {
  const now = new Date();
  const parsed = parseReminderDate(task.reminderAt, now);
  const start =
    parsed ||
    new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0);
  const durationMs = (task.estimatedMinutes || 30) * 60 * 1000;
  const end = new Date(start.getTime() + durationMs);

  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}/, '');

  const appName = getActiveBrandMeta(loadUserPrefs().starterProfile).appName;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `[${projectName}] ${task.title}`,
    details: `${appName} Projekt: ${projectName}\nPriorität: ${task.priority}${
      task.estimatedMinutes > 0 ? `\nGeplante Dauer: ${task.estimatedMinutes} Min.` : ''
    }`,
    dates: `${fmt(start)}/${fmt(end)}`
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
