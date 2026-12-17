import { DESIGN_TOKENS } from '../config/designTokens';
import { AppStateSnapshot, Project } from '../types';

function formatNeutralTimestamp(): string {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${d}.${m}.${y}, ${hh}:${mm} Uhr`;
}

/**
 * Prüft browser-sicher, ob das neutrale Open-Source-/BYOK-Starter-Profil
 * per Build-Umgebung (`VITE_STARTER_PROFILE=neutral`) oder URL (`?starter=neutral`) angefordert wurde.
 */
export function isNeutralStarterRequested(search?: string): boolean {
  try {
    const envProfile =
      typeof import.meta !== 'undefined' &&
      (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_STARTER_PROFILE;
    if (typeof envProfile === 'string' && envProfile.trim().toLowerCase() === 'neutral') {
      return true;
    }
  } catch {
    // Env-Zugriff außerhalb von Vite ignorieren
  }

  const queryString =
    typeof search === 'string'
      ? search
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  if (!queryString) return false;

  try {
    const params = new URLSearchParams(queryString);
    return params.get('starter')?.trim().toLowerCase() === 'neutral';
  } catch {
    return false;
  }
}

/**
 * Leerer Start für andere: „Zuhause“ für den Wocheneinkauf und ein Beispielprojekt zum Ausprobieren.
 */
export function createNeutralStarterProjects(): Project[] {
  const ts = formatNeutralTimestamp();
  const task = (id: string, title: string, description = '') => ({
    id,
    title,
    ...(description ? { description } : {}),
    completed: false,
    priority: 'Mittel' as const,
    estimatedMinutes: 5,
    dayBlock: null,
    reminderAt: '',
    aiTouched: false,
    lastModified: ts,
    changeReason: 'Beispiel',
    source: 'Starter',
    customMeta: {}
  });

  return [
    {
      id: 'proj-private',
      domain: 'private',
      businessDomain: 'private',
      lifecycle: 'permanent',
      name: 'Zuhause',
      subtitle: 'Alltag und Wocheneinkauf',
      icon: 'Home',
      customLogoUrl: null,
      accentColor: DESIGN_TOKENS.projectPresets.privat,
      archived: false,
      customMeta: {},
      enabledPlugins: [],
      enabledTabs: ['tasks', 'cart', 'knowledge', 'extras'],
      tasks: [],
      cart: [],
      knowledge: []
    },
    {
      id: 'proj-work',
      domain: 'business',
      businessDomain: 'business',
      lifecycle: 'permanent',
      name: 'Beispielprojekt',
      subtitle: 'Zum Ausprobieren, darf weg',
      icon: 'Briefcase',
      customLogoUrl: null,
      accentColor: DESIGN_TOKENS.projectPresets.pizzaBandit,
      archived: false,
      customMeta: {},
      enabledPlugins: [],
      enabledTabs: ['tasks', 'cart', 'knowledge', 'extras'],
      tasks: [
        task('neutral-work-t1', 'Tipp mich an', 'Hier stehen Einzelheiten. Unten kannst du Arbeitsschritte anlegen.'),
        task('neutral-work-t2', 'Wisch zur nächsten Karte'),
        task('neutral-work-t3', 'Hak mich ab')
      ],
      cart: [],
      knowledge: []
    }
  ];
}

/**
 * Liefert ein valides Schema-v2-AppStateSnapshot mit den 2 neutralen Starter-Projekten.
 */
export function createNeutralStarterSnapshot(): AppStateSnapshot {
  return {
    schemaVersion: 2,
    projects: createNeutralStarterProjects(),
    aiLogs: [],
    selfChecks: [],
    eventSalesLogs: [],
    userApiKey: '',
    haWebhookUrl: '',
    haEmbedUrl: '',
    thumbHubEnabled: true,
    thumbHubPosition: 'center',
    ambientLightMode: 'shimmer',
    remindersEnabled: true
  };
}
