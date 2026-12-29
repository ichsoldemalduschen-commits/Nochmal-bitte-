import React, { Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { CheckCircle2, Clock, Info, X } from 'lucide-react';
import {
  AiExecutedAction,
  AiLogEntry,
  AiVoiceSettings,
  AmbientLightMode,
  AppFeedbackEntry,
  AppStateSnapshot,
  Attachment,
  BanditUserPreferences,
  CartItem,
  CompanionOperatingMode,
  SchubsIdea,
  SchubsOutcome,
  SchubsState,
  CompanionRule,
  DomainType,
  ForemanProposal,
  GoogleCalendarCacheState,
  InventoryItem,
  NotizReiter,
  KnowledgeItem,
  KnowledgeKind,
  InboxItem,
  OfflineAudioMemo,
  Project,
  ProjectTabId,
  ReminderRecurrence,
  SmartHomeSwitchItem,
  SubTaskItem,
  TaskItem,
  THEME,
  ThinkingDepth,
  VoiceInteractionMode,
  WeekChange,
  RoundsState,
  WeekdayId,
  WeeklyPlanBlock
} from './types';
import {
  BRAND_CONFIG,
  NEUTRAL_BRAND_META,
  getActiveBrandMeta,
  resolveProjectThemeColors,
  findPrivateDefaultProject
} from './config/brandConfig';
import { DESIGN_TOKENS } from './config/designTokens';
import { FloatingLayer, getFloatingLayers, subscribeFloatingLayers } from './services/floatingLayers';
import { FloatingWindow } from './core/front/FloatingWindow';
import { scopedKey } from './config/previewScope';
import { UNDO_TOAST_MS } from './config/runtimeConfig';
import { countLabel } from './services/germanCount';
import { resolveNoticeDurationMs, resolveNoticeTone } from './services/noticeTone';
import { INITIAL_APP_SNAPSHOT } from './data/pizzaBanditTsaSeed';
import {
  createNeutralStarterProjects,
  createNeutralStarterSnapshot,
  isNeutralStarterRequested
} from './services/neutralStarterSeed';
import {
  DEFAULT_AI_VOICE_SETTINGS,
  appendChangeLogEntry,
  downloadFullBackupV2,
  downloadNeutralStarterBackupJson,
  formatNow,
  hasPersistedState,
  STORAGE_HEALTH_EVENT,
  loadAiVoiceSettings,
  loadPersistedState,
  migrateAppState,
  savePreRestoreBackup,
  loadUserPrefs,
  loadUserPrefsAsync,
  saveAiVoiceSettings,
  savePersistedState,
  saveUserPrefs,
  requestStoragePersistence,
  migrateLocalStorageToIDB,
  loadIdbItem,
  saveIdbItem,
  saveThumbHubPosition,
  loadAmbientLightMode,
  saveAmbientLightMode,
  loadForemanProposals,
  loadForemanProposalsAsync,
  saveForemanProposals,
  loadDismissedThinkerIds,
  loadDismissedThinkerIdsAsync,
  saveDismissedThinkerIds,
  loadOfflineAudioMemos,
  loadOfflineAudioMemosAsync,
  saveOfflineAudioMemos,
  loadSmartHomeSwitches,
  loadSmartHomeSwitchesAsync,
  saveSmartHomeSwitches,
  loadAppFeedbackLog,
  loadAppFeedbackLogAsync,
  saveAppFeedbackLog,
  loadInventoryItems,
  loadInventoryItemsAsync,
  saveInventoryItems,
  loadCompanionRules,
  loadCompanionRulesAsync,
  saveCompanionRules,
  loadWeeklyPlanBlocks,
  loadWeeklyPlanBlocksAsync,
  saveWeeklyPlanBlocks,
  loadGoogleCalendarCache,
  loadGoogleCalendarCacheAsync,
  saveGoogleCalendarCache,
  STORAGE_KEYS
} from './services/storage';
import {
  buildLocalReminderPlan,
  compressImageFile,
  enforceMaxSixWords,
  routeVoiceCommand,
  stopAllSpeech,
  StructuredAiResponse
} from './services/aiRouter';
import {
  findBestInventoryMatch,
  pickInventoryProject,
  upsertInventoryByName
} from './services/inventoryManager';
import {
  deleteWeeklyBlock,
  getWeekdayLabel,
  parseWeekdayToken,
  upsertWeeklyBlock
} from './services/weeklyPlanManager';
import {
  addDays,
  applyDayChange,
  cleanClockTime,
  getActiveWeeklyBlock,
  buildDayTimeline,
  buildTodayCards,
  getDueLeadNudges,
  parseDateKey,
  shiftEnd,
  toDateKey
} from './services/weekSchedule';
import { ergaenzeWissen } from './services/masse';
import { findeZiel, leseOeffnenWunsch, leseSeite, OeffnenZiel } from './services/oeffnen';
import { haengeAn, LEERER_NOTIZBLOCK, leseNotizWunsch } from './services/notizblock';
import { takeVoiceDraft } from './core/companion/voiceHelpers';
import { useNudges } from './hooks/useNudges';
import { useWandtablet } from './hooks/useWandtablet';
import { isWithinQuietHours } from './services/adhsDriveEngine';
import { NudgeBanner } from './core/front/NudgeBanner';
import { getDueRoundNudges, resolveTaskPlan } from './services/rounds';
import { useRounds } from './hooks/useRounds';
import type { WheelTargetId } from './core/front/ThumbWheel';
import type { InboxListProps } from './core/front/InboxSheet';
import type { RoundActions, TaskPatch } from './core/front/rounds/roundTypes';
import {
  GoogleCalendarAuthError,
  buildGoogleEventPayloadFromDateAndTime,
  createOrUpdateGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  fetchUpcomingGoogleEvents,
  hasValidGoogleCalendarToken,
  requestGoogleCalendarToken,
  revokeGoogleCalendarToken,
  syncWeeklyPlanToGoogleCalendar
} from './services/googleCalendarBridge';
import { buildProcurementCheck } from './plugins/procurementCheck';
import { SelfCheckModal } from './plugins/mindfulChecks';
import { setSpeechSpeed } from './services/azureSpeech';
import { VoiceModal, VoiceModalProps } from './core/VoiceModal';
import { FrontWorkspace } from './core/FrontWorkspace';
import { HexThumbHub } from './core/front/HexThumbHub';
import { BottomBar, type BottomBarTarget } from './core/front/BottomBar';
import { AppDeckMiniAppId } from './core/front';
import { Rundgang, type RundgangResult } from './core/front/Rundgang';
import {
  computeNextRecurrenceReminder,
  DEFAULT_CLOUD_CONFIG,
  formatReminderBadge,
  loadCloudConfig,
  pushStateToCloud,
  toLocalDateTimeInputValue
} from './services/cloudSyncAndPush';
import { buildCalendarEventUrl, moveAllDayEvent } from './services/calendarLink';
import {
  claimsUnsavedDate,
  decideThoughtOutcome,
  describeKeptThought,
  isThoughtWorthKeeping,
  stripThoughtCommand,
  ThoughtOutcome
} from './services/inbox';
import { describeReminder } from './services/reminderText';
import { splitOfflineCartItem } from './services/offlineQuantity';
import { getWeekHost, isOpenNow, isWeekItem, moveToList, WEEK_LIST_ID } from './services/shopping';
import { ThoughtResult, useInbox } from './hooks/useInbox';
import type { CommandResult } from './core/companion/useVoiceSession';
import { LateLoadingHint } from './components/LateLoadingHint';
import { ModalPresence } from './components/ModalPresence';
import { useReminderEngine } from './hooks/useReminderEngine';
import { AndroidBackLayer, useAndroidBackHandler } from './hooks/useAndroidBackHandler';
import {
  describeSchubsLog,
  getDueSchubsNudges,
  getFinishedRunNudges,
  getRun,
  ideaForTask,
  logOutcome,
  outcomeText,
  parseOutcome,
  pickSchubs,
  SCHUBS_WISH_REGEX,
  startRun
} from './services/schubs';
import {
  inspectAndQueueCriticalTopic
} from './services/deepResearchAndScanner';
import type { ZentraleSectionId } from './core/BackofficeWorkspace';
import type { BlueprintTemplate } from './core/backoffice/SystemAndBackupSection';
import type { CartReconcileMatch } from './services/receiptForeman';
import type { SavedScannedReceipt } from './services/storage';

/** Merkt sich, dass Pizza Bandit einmal auf Patina umgestellt wurde */
const PATINA_MIGRATION_KEY = 'bandit.patina-farbe.v1';

/** Schwebende Fenster, die sich für die Zurück-Taste angemeldet haben */
function useFloatingLayers(): FloatingLayer[] {
  return useSyncExternalStore(subscribeFloatingLayers, getFloatingLayers, getFloatingLayers);
}

const BackofficeWorkspace = React.lazy(() =>
  import('./core/BackofficeWorkspace').then((m) => ({ default: m.BackofficeWorkspace }))
);
const DeepResearchAndAuditModal = React.lazy(() =>
  import('./components/DeepResearchAndAuditModal').then((m) => ({
    default: m.DeepResearchAndAuditModal
  }))
);
const SchubsView = React.lazy(() =>
  import('./core/front/SchubsView').then((m) => ({ default: m.SchubsView }))
);
const InboxSheet = React.lazy(() =>
  import('./core/front/InboxSheet').then((m) => ({ default: m.InboxSheet }))
);
const Flip7CoverView = React.lazy(() =>
  import('./core/Flip7CoverView').then((m) => ({ default: m.Flip7CoverView }))
);

const LazyFullScreenFallback = <LateLoadingHint className="min-h-screen bg-[#14171D]" />;

const LazyOverlayFallback = <LateLoadingHint className="fixed inset-0 z-50 bg-[#14171D]/90" />;

const AUTO_FEIERABEND_DATE_KEY = scopedKey('banditos_auto_feierabend_date');

const NO_WEEK_CHANGES: WeekChange[] = [];
const NO_ROUNDS: RoundsState = {};
const NO_SCHUBS: SchubsState = {};

function readAutoFeierabendDate(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (
      window.localStorage?.getItem(AUTO_FEIERABEND_DATE_KEY) ||
      window.sessionStorage?.getItem(AUTO_FEIERABEND_DATE_KEY) ||
      ''
    );
  } catch {
    return '';
  }
}

function writeAutoFeierabendDate(dateKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(AUTO_FEIERABEND_DATE_KEY, dateKey);
  } catch {
    // ignore storage quota errors
  }
  try {
    window.sessionStorage?.setItem(AUTO_FEIERABEND_DATE_KEY, dateKey);
  } catch {
    // ignore sessionStorage errors
  }
}

interface PhotoMeasurePin {
  id: string;
  xPercent: number;
  yPercent: number;
  label: string;
}

function normalizeMatchText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-zäöüß0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const MATCH_STOP_WORDS = new Set([
  'der',
  'die',
  'das',
  'ein',
  'eine',
  'einen',
  'und',
  'oder',
  'für',
  'mit',
  'von',
  'aus',
  'auf',
  'in',
  'im',
  'dem',
  'den',
  'bitte',
  'mal',
  'noch',
  'lösche',
  'entferne',
  'streiche',
  'hake',
  'ab',
  'aufgabe',
  'task',
  'einkauf',
  'einkaufswagen',
  'einkaufsliste',
  'artikel',
  'gelöscht',
  'abgehakt',
  'verschiebe'
]);

const formatClock = (iso: string): string =>
  new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

function findBestItemMatch<T extends { id: string; title: string; completed?: boolean; checked?: boolean }>(
  projects: Project[],
  selectList: (p: Project) => T[],
  preferredProjectId: string,
  targetItemId?: string,
  queryTitle?: string
):
  | { status: 'matched'; project: Project; item: T; index: number }
  | { status: 'ambiguous'; candidates: Array<{ project: Project; item: T }> }
  | { status: 'none' } {
  const activeProjects = projects.filter((p) => !p.archived);
  const orderedProjects = [
    ...activeProjects.filter((p) => p.id === preferredProjectId),
    ...activeProjects.filter((p) => p.id !== preferredProjectId)
  ];

  // 1. Exakter ID-Treffer hat höchste Priorität
  if (targetItemId) {
    for (const proj of orderedProjects) {
      const list = selectList(proj);
      const idx = list.findIndex((it) => it.id === targetItemId);
      if (idx !== -1) {
        return { status: 'matched', project: proj, item: list[idx], index: idx };
      }
    }
  }

  const cleanQuery = normalizeMatchText(queryTitle || '');
  if (!cleanQuery) return { status: 'none' };

  const queryTokens = cleanQuery
    .split(' ')
    .filter((tok) => tok.length >= 2 && !MATCH_STOP_WORDS.has(tok));
  const cleanedCoreQuery = queryTokens.join(' ') || cleanQuery;

  interface ScoredCandidate {
    project: Project;
    item: T;
    index: number;
    score: number;
    rankScore: number;
    isOpen: boolean;
    isPreferredProject: boolean;
  }

  const candidates: ScoredCandidate[] = [];
  for (const proj of orderedProjects) {
    const list = selectList(proj);
    const isPref = proj.id === preferredProjectId;
    list.forEach((item, index) => {
      const normTitle = normalizeMatchText(item.title);
      if (!normTitle) return;
      let score = 0;
      if (normTitle === cleanQuery || normTitle === cleanedCoreQuery) {
        score = 100;
      } else if (cleanedCoreQuery.length >= 3 && normTitle.includes(cleanedCoreQuery)) {
        score = 80;
      } else if (normTitle.length >= 3 && cleanedCoreQuery.includes(normTitle)) {
        score = 72;
      } else if (queryTokens.length > 0) {
        const titleTokens = normTitle.split(' ').filter((t) => t.length >= 2);
        const hits = queryTokens.filter((qt) =>
          titleTokens.some((tt) => tt === qt || tt.includes(qt) || qt.includes(tt))
        );
        if (hits.length > 0) {
          score = Math.round((hits.length / Math.max(queryTokens.length, titleTokens.length)) * 65);
          if (hits.length === queryTokens.length) score = Math.max(score, 62);
        }
      }
      if (score >= 30) {
        const isOpen = item.completed !== true && item.checked !== true;
        candidates.push({
          project: proj,
          item,
          index,
          score,
          rankScore: score + (isOpen ? 35 : 0),
          isOpen,
          isPreferredProject: isPref
        });
      }
    });
  }

  if (candidates.length === 0) return { status: 'none' };

  candidates.sort((a, b) => {
    if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore;
    if (b.score !== a.score) return b.score - a.score;
    if (a.isPreferredProject !== b.isPreferredProject) return a.isPreferredProject ? -1 : 1;
    return 0;
  });

  const best = candidates[0];
  const closeCompetitors = candidates.filter(
    (c, idx) =>
      idx > 0 &&
      (!best.isOpen || c.isOpen) &&
      c.score >= best.score - 5 &&
      (c.isPreferredProject === best.isPreferredProject || best.score < 85)
  );

  if (closeCompetitors.length > 0 && best.score < 95) {
    return {
      status: 'ambiguous',
      candidates: [best, ...closeCompetitors].map((c) => ({ project: c.project, item: c.item }))
    };
  }

  return { status: 'matched', project: best.project, item: best.item, index: best.index };
}

/** Anhänge liegen im Haupt-Snapshot, der bei jeder Änderung komplett gespeichert wird. */
const MAX_KNOWLEDGE_FILE_BYTES = 5 * 1024 * 1024;

function isCoverScreenEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  if (new URLSearchParams(window.location.search).get('mode') === 'cover') {
    return true;
  }
  return window.innerHeight <= 470 && window.innerWidth <= 520;
}

export default function App() {
  const [state, setState] = useState<AppStateSnapshot>(() =>
    isNeutralStarterRequested() ? createNeutralStarterSnapshot() : INITIAL_APP_SNAPSHOT
  );
  const [hydrated, setHydrated] = useState(false);
  const [storageReadFailed, setStorageReadFailed] = useState(false);
  const [storageWriteFailed, setStorageWriteFailed] = useState(false);

  const [isBackoffice, setIsBackoffice] = useState(false);
  const [zentraleSection, setZentraleSection] = useState<ZentraleSectionId | null>(null);
  const [flip7CoverMode, setFlip7CoverMode] = useState<boolean>(isCoverScreenEnvironment);

  const [activeDomain, setActiveDomain] = useState<DomainType>('business');
  const [selectedProjectId, setSelectedProjectId] = useState<string>(() =>
    isNeutralStarterRequested() ? NEUTRAL_BRAND_META.defaultProjectId : BRAND_CONFIG.defaultProjectId
  );
  const [activeProjectTab, setActiveProjectTab] = useState<ProjectTabId>('tasks');
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);

  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const voiceModalOpenRef = useRef(false);
  voiceModalOpenRef.current = voiceModalOpen;
  const [companionStage, setCompanionStage] = useState<1 | 2>(1);
  /** Liste, mit der der Einkauf aufgeht (Sprung aus dem Verlauf). Ohne Angabe wählt er selbst. */
  const [cartListId, setCartListId] = useState<string | null>(null);
  const [isHomeScreen, setIsHomeScreen] = useState(true);
  const [appDeckState, setAppDeckState] = useState<'closed' | 'home' | AppDeckMiniAppId>('closed');
  const [appDeckOrigin, setAppDeckOrigin] = useState<'home' | 'deck'>('deck');
  /** Projekt kam aus der Projektliste: Zurück öffnet wieder die Liste */
  const [projectFromList, setProjectFromList] = useState(false);
  const [projectSettingsOpen, setProjectSettingsOpen] = useState(false);
  const [foremanSheetOpen, setForemanSheetOpen] = useState(false);
  const [coldStartPulseActive, setColdStartPulseActive] = useState(false);
  const initialUrlSkippedPulseRef = useRef<boolean>(
    typeof window !== 'undefined' &&
      (() => {
        const sp = new URLSearchParams(window.location.search);
        return (
          sp.get('mode') === 'cover' ||
          sp.has('action') ||
          sp.has('share_title') ||
          sp.has('share_text') ||
          sp.has('share_url')
        );
      })()
  );
  const coldStartCheckedRef = useRef(false);
  const [audioGuideOpen, setAudioGuideOpen] = useState(false);
  const audioGuideCloseRef = useRef<(() => void) | null>(null);
  const [quickFanOpen, setQuickFanOpen] = useState(false);
  const wheelPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [deepResearchModalOpen, setDeepResearchModalOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [autoStartMicOnOpen, setAutoStartMicOnOpen] = useState(true);
  const [voiceLatchOnOpen, setVoiceLatchOnOpen] = useState(false);
  const [voicePrefillText, setVoicePrefillText] = useState('');
  const urlIntakeHandledRef = useRef(false);
  const [selfCheckModalOpen, setSelfCheckModalOpen] = useState(false);
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [newProjDomain, setNewProjDomain] = useState<DomainType>('business');
  const [newProjName, setNewProjName] = useState('');
  const [newProjSubtitle, setNewProjSubtitle] = useState('');
  const [previewAttachment, setPreviewAttachment] = useState<Attachment | null>(null);
  const [photoPins, setPhotoPins] = useState<Record<string, PhotoMeasurePin[]>>({});
  const [newPinLabel, setNewPinLabel] = useState('');
  const [notepadDictate, setNotepadDictate] = useState(false);
  const [schubsOpen, setSchubsOpen] = useState(false);
  const [schubsIdea, setSchubsIdea] = useState<SchubsIdea | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [externalUndoAction, setExternalUndoAction] = useState<{
    message: string;
    undo: () => void;
  } | null>(null);
  const externalUndoTimerRef = useRef<number | null>(null);
  const [companionIsListening, setCompanionIsListening] = useState(false);
  const [companionIsProcessing, setCompanionIsProcessing] = useState(false);
  const [companionIsSpeaking, setCompanionIsSpeaking] = useState(false);
  const [prefs, setPrefs] = useState<BanditUserPreferences>(loadUserPrefs);
  const [foremanProposals, setForemanProposals] = useState<ForemanProposal[]>(loadForemanProposals);
  const [dismissedThinkerIds, setDismissedThinkerIds] = useState<string[]>(loadDismissedThinkerIds);
  const [offlineAudioMemos, setOfflineAudioMemos] = useState<OfflineAudioMemo[]>(
    loadOfflineAudioMemos
  );
  const [smartHomeSwitches, setSmartHomeSwitches] = useState<SmartHomeSwitchItem[]>(
    loadSmartHomeSwitches
  );
  const [appFeedbackLog, setAppFeedbackLog] = useState<AppFeedbackEntry[]>(loadAppFeedbackLog);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>(loadInventoryItems);
  const [companionRules, setCompanionRules] = useState<CompanionRule[]>(loadCompanionRules);
  const [weeklyPlanBlocks, setWeeklyPlanBlocks] = useState<WeeklyPlanBlock[]>(loadWeeklyPlanBlocks);
  const [googleCalendarCache, setGoogleCalendarCache] = useState<GoogleCalendarCacheState>(
    loadGoogleCalendarCache
  );
  const [googleCalendarTokenValid, setGoogleCalendarTokenValid] = useState<boolean>(
    hasValidGoogleCalendarToken
  );
  const stateRef = useRef<AppStateSnapshot>(state);
  stateRef.current = state;
  const isHomeScreenRef = useRef(isHomeScreen);
  isHomeScreenRef.current = isHomeScreen;
  const [inboxOpen, setInboxOpen] = useState(false);
  /** Gedanke aus dem Eingang, der gerade mit dem Begleiter geklärt wird */
  const [voiceThoughtId, setVoiceThoughtId] = useState<string | null>(null);
  /** Von der Heute-Karte: Begleiter gehört zu diesem Projekt, Foto schon angehängt */
  const [voiceProjectOverride, setVoiceProjectOverride] = useState<string | null>(null);
  const [voiceAttachment, setVoiceAttachment] = useState<Attachment | null>(null);
  const prefsRef = useRef<BanditUserPreferences>(prefs);
  prefsRef.current = prefs;
  const appFeedbackLogRef = useRef<AppFeedbackEntry[]>(appFeedbackLog);
  appFeedbackLogRef.current = appFeedbackLog;
  const inventoryItemsRef = useRef<InventoryItem[]>(inventoryItems);
  inventoryItemsRef.current = inventoryItems;
  const companionRulesRef = useRef<CompanionRule[]>(companionRules);
  companionRulesRef.current = companionRules;
  const weeklyPlanBlocksRef = useRef<WeeklyPlanBlock[]>(weeklyPlanBlocks);
  weeklyPlanBlocksRef.current = weeklyPlanBlocks;
  const googleCalendarCacheRef = useRef<GoogleCalendarCacheState>(googleCalendarCache);
  googleCalendarCacheRef.current = googleCalendarCache;
  const feierabendAutoTriggeredDateRef = useRef<string>('');
  const lastAppliedBlockKeyRef = useRef<string>('');
  const actionUndoRegistryRef = useRef<Map<string, () => void>>(new Map());
  const pendingBulkClearRef = useRef<{
    projectId?: string;
    count: number;
    weekOnly?: boolean;
    createdAt: number;
  } | null>(null);
  const skipNextAutoSyncRef = useRef<boolean>(true);
  const autoSyncTimerRef = useRef<number | null>(null);
  const cloudConflictNotifiedRef = useRef(false);
  const activeBrandMeta = getActiveBrandMeta(prefs.starterProfile);

  const handleUpdatePrefs = (patch: Partial<BanditUserPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      void saveUserPrefs(next);
      return next;
    });
  };

  const handleUpdateInventoryItems = (next: InventoryItem[]) => {
    inventoryItemsRef.current = next;
    setInventoryItems(next);
    void saveInventoryItems(next);
  };

  const handleUpdateCompanionRules = (next: CompanionRule[]) => {
    companionRulesRef.current = next;
    setCompanionRules(next);
    void saveCompanionRules(next);
  };

  const handleUpdateWeeklyPlanBlocks = (next: WeeklyPlanBlock[]) => {
    weeklyPlanBlocksRef.current = next;
    setWeeklyPlanBlocks(next);
    void saveWeeklyPlanBlocks(next);
  };

  const weekChanges = state.weekChanges || NO_WEEK_CHANGES;
  const rounds = state.rounds || NO_ROUNDS;
  const schubs = state.schubs || NO_SCHUBS;
  const schubsRun = getRun(schubs, new Date());
  const weekChangesRef = useRef<WeekChange[]>(weekChanges);
  weekChangesRef.current = weekChanges;

  const handleUpdateWeekChanges = (next: WeekChange[]) => {
    weekChangesRef.current = next;
    setState((prev) => ({ ...prev, weekChanges: next }));
  };

  const handleUpdateGoogleCalendarCache = (next: GoogleCalendarCacheState) => {
    googleCalendarCacheRef.current = next;
    setGoogleCalendarCache(next);
    void saveGoogleCalendarCache(next);
  };

  const handleSyncGoogleCalendar = async (): Promise<boolean> => {
    if (!hasValidGoogleCalendarToken()) {
      setGoogleCalendarTokenValid(false);
      notify('Google Kalender ist noch nicht verbunden.');
      return false;
    }
    try {
      const calId = (prefsRef.current.googleCalendarId || 'primary').trim() || 'primary';
      const res = await fetchUpcomingGoogleEvents(calId);
      handleUpdateGoogleCalendarCache({
        events: res.events,
        lastSyncedAt: res.syncedAt,
        accountEmail: res.accountEmail || googleCalendarCacheRef.current.accountEmail
      });
      setGoogleCalendarTokenValid(true);
      notify(`${countLabel(res.events.length, 'Google-Kalender-Termin', 'Google-Kalender-Termine')} abgerufen.`);
      return true;
    } catch (err: any) {
      if (err instanceof GoogleCalendarAuthError || err?.needsReauth) {
        setGoogleCalendarTokenValid(false);
      }
      notify(err?.message || 'Google Kalender konnte nicht abgerufen werden.');
      throw err;
    }
  };

  const handleConnectGoogleCalendar = async (): Promise<boolean> => {
    const clientId = (prefsRef.current.googleCalendarClientId || '').trim();
    if (!clientId) {
      const msg = 'Bitte zuerst eine Google OAuth Client-ID in den Einstellungen eintragen.';
      notify(msg);
      throw new Error(msg);
    }
    await requestGoogleCalendarToken(clientId);
    setGoogleCalendarTokenValid(true);
    try {
      await handleSyncGoogleCalendar();
    } catch {
      // Token ist gültig; eventueller Abruf-Fehler wurde bereits gemeldet
    }
    return true;
  };

  const handleDisconnectGoogleCalendar = async (): Promise<void> => {
    await revokeGoogleCalendarToken();
    setGoogleCalendarTokenValid(false);
    handleUpdateGoogleCalendarCache({ events: [] });
    notify('Google Kalender-Verbindung getrennt.');
  };

  const handlePushWeeklyPlanToGoogle = async (): Promise<{
    created: number;
    updated: number;
  } | null> => {
    if (!hasValidGoogleCalendarToken()) {
      setGoogleCalendarTokenValid(false);
      return null;
    }
    try {
      const calId = (prefsRef.current.googleCalendarId || 'primary').trim() || 'primary';
      const res = await syncWeeklyPlanToGoogleCalendar(
        calId,
        weeklyPlanBlocksRef.current,
        stateRef.current.projects,
        googleCalendarCacheRef.current.events
      );
      const syncedIds = new Set(res.syncedEvents.map((ev) => ev.id));
      const syncedBlockIds = new Set(
        res.syncedEvents
          .map((ev) => ev.banditBlockId)
          .filter((id): id is string => Boolean(id))
      );
      const mergedEvents = [
        ...googleCalendarCacheRef.current.events.filter(
          (ev) => !syncedIds.has(ev.id) && (!ev.banditBlockId || !syncedBlockIds.has(ev.banditBlockId))
        ),
        ...res.syncedEvents
      ];
      handleUpdateGoogleCalendarCache({
        ...googleCalendarCacheRef.current,
        events: mergedEvents,
        lastSyncedAt: new Date().toISOString()
      });
      setGoogleCalendarTokenValid(true);
      return { created: res.created, updated: res.updated };
    } catch (err: any) {
      if (err instanceof GoogleCalendarAuthError || err?.needsReauth) {
        setGoogleCalendarTokenValid(false);
      }
      throw err;
    }
  };

  const handleChangeCompanionMode = (mode: CompanionOperatingMode) => {
    handleUpdatePrefs({ companionMode: mode });
    notify(
      mode === 'feierabend'
        ? 'Feierabend-Modus aktiv.'
        : 'Arbeitsmodus aktiv.'
    );
  };

  const handleSetQuietUntilIso = (iso: string) => {
    handleUpdatePrefs({ quietUntilIso: iso });
    if (!iso) {
      notify('Ruhezeit beendet.');
      return;
    }
    const dt = new Date(iso);
    const label = !Number.isNaN(dt.getTime())
      ? dt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
      : '';
    notify(label ? `Ruhezeit aktiv bis ${label} Uhr.` : 'Ruhezeit aktiviert.');
  };

  const aiVoiceSettings: AiVoiceSettings = state.aiVoiceSettings || DEFAULT_AI_VOICE_SETTINGS;
  const aiVoiceSettingsRef = useRef<AiVoiceSettings>(aiVoiceSettings);
  aiVoiceSettingsRef.current = aiVoiceSettings;

  const handleUpdateAiVoiceSettings = (patch: Partial<AiVoiceSettings>) => {
    if (patch.ttsEnabled === false) {
      stopAllSpeech();
    }
    const next: AiVoiceSettings = { ...aiVoiceSettingsRef.current, ...patch };
    aiVoiceSettingsRef.current = next;
    void saveAiVoiceSettings(next);
    setState((prev) => ({
      ...prev,
      aiVoiceSettings: { ...(prev.aiVoiceSettings || DEFAULT_AI_VOICE_SETTINGS), ...patch }
    }));
  };

  const handleOpenVoice = (stage?: 1 | 2, autoStart = true, latchMode = false) => {
    const resolvedStage: 1 | 2 = stage ?? (prefs.companionStartExpanded ? 2 : 1);
    setCompanionStage(resolvedStage);
    setAutoStartMicOnOpen(autoStart);
    setVoiceLatchOnOpen(Boolean(latchMode));
    setVoiceModalOpen(true);
  };

  const openBackoffice = (section: ZentraleSectionId | null = null) => {
    audioGuideCloseRef.current = null;
    setAudioGuideOpen(false);
    setZentraleSection(section);
    setIsBackoffice(true);
  };

  const handleExportFullBackup = () => {
    downloadFullBackupV2(state).catch(console.warn);
  };

  const handleOnboardingSkip = () => {
    if (prefs.onboardingCompleted !== true) {
      handleUpdatePrefs({ onboardingCompleted: true });
    }
    setOnboardingOpen(false);
  };

  const handleRundgangDone = (result: RundgangResult) => {
    const nextPrefs: BanditUserPreferences = {
      ...prefs,
      onboardingCompleted: true,
      userName: result.userName
    };
    setPrefs(nextPrefs);
    void saveUserPrefs(nextPrefs);

    if (result.geminiApiKey && result.geminiApiKey !== state.userApiKey) {
      setState((prev) => {
        const nextState: AppStateSnapshot = { ...prev, userApiKey: result.geminiApiKey };
        void savePersistedState(nextState);
        return nextState;
      });
    }

    setOnboardingOpen(false);
    if (result.completed) {
      notify(result.userName ? `Schön, dass du da bist, ${result.userName}.` : 'Rundgang fertig.');
    }
  };

  const handleSwitchToNeutralStarter = () => {
    const neutralProjects = createNeutralStarterProjects();
    const nextPrefs: BanditUserPreferences = {
      ...prefs,
      starterProfile: 'neutral',
      onboardingCompleted: true
    };
    setPrefs(nextPrefs);
    void saveUserPrefs(nextPrefs);

    setState((prev) => {
      const nextState: AppStateSnapshot = {
        ...prev,
        projects: neutralProjects
      };
      void savePersistedState(nextState);
      return nextState;
    });

    setActiveDomain('private');
    setSelectedProjectId(NEUTRAL_BRAND_META.defaultProjectId);
    setActiveProjectTab('tasks');
    notify('Leerer Start eingerichtet (Zuhause und Beispielprojekt).');
  };

  const handleExportNeutralStarterJson = () => {
    downloadNeutralStarterBackupJson();
    notify('Leere Startdatei exportiert.');
  };


  const handleChangeThumbHubPosition = (pos: 'left' | 'center' | 'right') => {
    setState((prev) => ({ ...prev, thumbHubPosition: pos }));
    saveThumbHubPosition(pos);
    notify(`Parkplatz auf ${pos === 'left' ? 'Links' : pos === 'right' ? 'Rechts' : 'Mitte'} gesetzt.`);
  };

  const handleChangeAmbientLightMode = (mode: AmbientLightMode) => {
    setState((prev) => ({ ...prev, ambientLightMode: mode }));
    saveAmbientLightMode(mode);
    notify(
      mode === 'off'
        ? 'Hintergrundbeleuchtung deaktiviert.'
        : mode === 'static'
          ? 'Statische Hintergrundbeleuchtung aktiviert.'
          : 'Sanftes Schimmern aktiviert.'
    );
  };

  const notify = (msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, resolveNoticeDurationMs(msg));
  };

  const registerExternalUndo = (action: { message: string; undo: () => void }) => {
    if (externalUndoTimerRef.current !== null) {
      window.clearTimeout(externalUndoTimerRef.current);
    }
    setExternalUndoAction(action);
    externalUndoTimerRef.current = window.setTimeout(() => {
      setExternalUndoAction(null);
      externalUndoTimerRef.current = null;
    }, UNDO_TOAST_MS);
  };

  const handleMarkReminderFired = (
    projId: string,
    taskId: string,
    firedIso: string,
    shoulderTapStage?: number
  ) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id !== projId
          ? p
          : {
            ...p,
            tasks: p.tasks.map((t) =>
              t.id === taskId
                ? {
                  ...t,
                  lastReminderFiredAt: firedIso,
                  ...(typeof shoulderTapStage === 'number'
                    ? { lastShoulderTapStage: shoulderTapStage }
                    : {})
                }
                : t
            )
          }
      )
    }));
  };

  const { activeReminder, dismissActiveReminder } = useReminderEngine({
    projects: state.projects,
    enabled: state.remindersEnabled !== false,
    systemPushEnabled: prefs.reminderSystemPushEnabled !== false,
    shoulderTapEnabled: prefs.shoulderTapEnabled === true,
    shoulderTapQuietStart: prefs.shoulderTapQuietStart || '22:00',
    shoulderTapQuietEnd: prefs.shoulderTapQuietEnd || '08:00',
    shoulderTapTone: prefs.shoulderTapTone || 'calm',
    quietUntilIso: prefs.quietUntilIso || '',
    onQuietExpired: () => {
      handleUpdatePrefs({ quietUntilIso: '' });
    },
    hydrated,
    onMarkReminderFired: handleMarkReminderFired
  });

  const getSchubsContext = (now: Date) => ({
    schubs,
    blocks: weeklyPlanBlocks,
    changes: weekChanges,
    projects: state.projects,
    now
  });

  const { activeNudge, dismissNudge } = useNudges({
    enabled: hydrated && state.remindersEnabled !== false,
    systemPushEnabled: prefs.reminderSystemPushEnabled !== false,
    isQuiet: (now) =>
      Date.parse(prefs.quietUntilIso || '') > now.getTime() ||
      isWithinQuietHours(
        now,
        prefs.shoulderTapQuietStart || '22:00',
        prefs.shoulderTapQuietEnd || '08:00'
      ),
    getDue: (now) => [
      ...getDueLeadNudges(weeklyPlanBlocks, weekChanges, now),
      ...(schubsOpen ? [] : getFinishedRunNudges(schubs, now)),
      ...(prefs.roundsEnabled === false
        ? []
        : getDueRoundNudges(
          {
            rounds,
            blocks: weeklyPlanBlocks,
            changes: weekChanges,
            projects: state.projects,
            roundTime: prefs.weekRoundTime || '18:00',
            feierabendTime: prefs.feierabendAutoTime || ''
          },
          now
        )),
      ...(prefs.schubsEnabled === false || prefs.companionMode === 'feierabend' || schubsOpen
        ? []
        : getDueSchubsNudges(getSchubsContext(now), {
          from: prefs.schubsFrom || '10:00',
          until: prefs.schubsUntil || '20:00'
        }))
    ]
  });

  const openSchubs = (idea: SchubsIdea | null = null) => {
    setVoiceModalOpen(false);
    setSchubsIdea(idea);
    setSchubsOpen(true);
  };

  /** Merkt sich das Ergebnis und hakt bei „geschafft“ auch die Aufgabe ab. */
  const finishSchubs = (idea: SchubsIdea, outcome: SchubsOutcome): string => {
    const before = stateRef.current.schubs || NO_SCHUBS;
    const next = logOutcome(before, idea, outcome, new Date());
    const text = outcomeText(next, outcome, new Date());
    const { projectId, taskId, subTaskId } = idea;
    const task = stateRef.current.projects
      .find((p) => p.id === projectId)
      ?.tasks.find((t) => t.id === taskId);
    const isOpen = subTaskId
      ? task?.subTasks?.some((s) => s.id === subTaskId && !s.completed)
      : task && !task.completed;
    const tick = () => {
      if (!projectId || !taskId) return;
      if (subTaskId) handleToggleSubTask(projectId, taskId, subTaskId);
      else handleToggleTask(projectId, taskId);
    };
    const ticks = outcome === 'done' && Boolean(isOpen);
    if (ticks) tick();
    setState((prev) => ({ ...prev, schubs: next }));
    setSchubsOpen(false);
    registerExternalUndo({
      message: text,
      undo: () => {
        if (ticks) tick();
        setState((prev) => ({ ...prev, schubs: before }));
      }
    });
    return text;
  };

  const patchRounds = (patch: Partial<RoundsState>) =>
    setState((prev) => ({ ...prev, rounds: { ...prev.rounds, ...patch } }));

  useRounds({
    hydrated,
    prefs,
    rounds,
    blocks: weeklyPlanBlocks,
    changes: weekChanges,
    onPatchRounds: patchRounds,
    onEndFeierabend: () => handleUpdatePrefs({ companionMode: 'workshop' })
  });

  const openRound = (round: 'week-round' | 'day-close') => {
    setIsBackoffice(false);
    setVoiceModalOpen(false);
    setAppDeckOrigin('home');
    setAppDeckState(round);
  };

  useEffect(() => {
    if (!hydrated) return;
    const autoTime = (prefs.feierabendAutoTime || '').trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(autoTime)) return;

    const checkAutoFeierabend = () => {
      const now = new Date();
      const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;
      const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      if (nowHHMM < autoTime) return;
      if (feierabendAutoTriggeredDateRef.current === todayKey || readAutoFeierabendDate() === todayKey) {
        feierabendAutoTriggeredDateRef.current = todayKey;
        return;
      }

      feierabendAutoTriggeredDateRef.current = todayKey;
      writeAutoFeierabendDate(todayKey);

      const activeBlockHasTargetMode =
        prefsRef.current.weeklyPlanAutoModeEnabled === true &&
        Boolean(
          getActiveWeeklyBlock(weeklyPlanBlocksRef.current, now, weekChangesRef.current)?.block.targetMode
        );
      if (prefsRef.current.companionMode !== 'feierabend' && !activeBlockHasTargetMode) {
        handleUpdatePrefs({ companionMode: 'feierabend' });
        notify('Feierabend-Modus automatisch aktiviert.');
      }
    };

    checkAutoFeierabend();
    const timer = window.setInterval(checkAutoFeierabend, 30000);
    return () => window.clearInterval(timer);
  }, [hydrated, prefs.feierabendAutoTime]);

  useEffect(() => {
    if (!hydrated) return;
    if (prefs.weeklyPlanAutoModeEnabled !== true) {
      lastAppliedBlockKeyRef.current = '';
      return;
    }

    const applyActiveWeeklyBlock = () => {
      const match = getActiveWeeklyBlock(
        weeklyPlanBlocksRef.current,
        new Date(),
        weekChangesRef.current
      );
      if (!match) {
        lastAppliedBlockKeyRef.current = '';
        return;
      }
      if (match.blockKey === lastAppliedBlockKeyRef.current) {
        return;
      }
      lastAppliedBlockKeyRef.current = match.blockKey;

      const patch: Partial<BanditUserPreferences> = {};
      if (match.block.targetMode && match.block.targetMode !== prefsRef.current.companionMode) {
        patch.companionMode = match.block.targetMode;
      }
      if (match.block.autoQuiet) {
        const newEndsMs = Date.parse(match.endsAtIso);
        const existingQuietMs = Date.parse(prefsRef.current.quietUntilIso || '');
        const effectiveQuietMs =
          Number.isFinite(existingQuietMs) && existingQuietMs > Date.now()
            ? Math.max(existingQuietMs, Number.isFinite(newEndsMs) ? newEndsMs : 0)
            : newEndsMs;
        if (Number.isFinite(effectiveQuietMs) && effectiveQuietMs > Date.now()) {
          const nextIso = new Date(effectiveQuietMs).toISOString();
          if (nextIso !== prefsRef.current.quietUntilIso) {
            patch.quietUntilIso = nextIso;
          }
        }
      }
      if (Object.keys(patch).length > 0) {
        handleUpdatePrefs(patch);
        notify(`„${match.block.title}“ läuft.`);
      }
    };

    applyActiveWeeklyBlock();
    const timer = window.setInterval(applyActiveWeeklyBlock, 60000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        applyActiveWeeklyBlock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [hydrated, prefs.weeklyPlanAutoModeEnabled, weeklyPlanBlocks, weekChanges]);

  useEffect(() => {
    if (!hydrated || prefs.googleCalendarSyncEnabled !== true) {
      setGoogleCalendarTokenValid(false);
      return;
    }

    const syncTokenValidity = () => {
      setGoogleCalendarTokenValid(hasValidGoogleCalendarToken());
    };

    syncTokenValidity();
    const timer = window.setInterval(syncTokenValidity, 60000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncTokenValidity();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [hydrated, prefs.googleCalendarSyncEnabled]);

  useEffect(() => {
    document.documentElement.dataset.density = prefs.uiDensity || 'standard';
  }, [prefs.uiDensity]);

  useEffect(() => {
    setSpeechSpeed(prefs.voiceSpeed);
  }, [prefs.voiceSpeed]);

  useEffect(() => {
    document.documentElement.dataset.organicMotion =
      prefs.organicMotion !== false ? 'on' : 'off';
  }, [prefs.organicMotion]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    const originalVibrate = navigator.vibrate.bind(navigator);
    try {
      navigator.vibrate = ((pattern: VibratePattern) => {
        if (loadUserPrefs().hapticsEnabled === false) {
          return false;
        }
        return originalVibrate(pattern);
      }) as typeof navigator.vibrate;
    } catch {
      return;
    }
    return () => {
      try {
        navigator.vibrate = originalVibrate;
      } catch {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    const onResize = () => {
      // Only auto-update cover mode when ?mode=cover is NOT explicitly set in the URL.
      const urlForcedCover =
        new URLSearchParams(window.location.search).get('mode') === 'cover';
      if (urlForcedCover) {
        setFlip7CoverMode(true);
        return;
      }
      if (prefs.flipCoverAutoDetect === false) {
        return;
      }
      setFlip7CoverMode(isCoverScreenEnvironment());
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [prefs.flipCoverAutoDetect]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title =
      prefs.starterProfile === 'neutral'
        ? `${activeBrandMeta.appName} • ${activeBrandMeta.subtitle}`
        : `NexusFlow • ${activeBrandMeta.appName} & Workflow PWA`;
  }, [prefs.starterProfile, activeBrandMeta]);

  useEffect(() => {
    const onStorageHealth = (ev: Event) => {
      setStorageWriteFailed((ev as CustomEvent<{ ok: boolean }>).detail?.ok === false);
    };
    window.addEventListener(STORAGE_HEALTH_EVENT, onStorageHealth);
    return () => window.removeEventListener(STORAGE_HEALTH_EVENT, onStorageHealth);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const neutralRequested = isNeutralStarterRequested();
      const hasStarterParam =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).has('starter');

      if (hasStarterParam && typeof window !== 'undefined') {
        try {
          const url = new URL(window.location.href);
          if (url.searchParams.has('starter')) {
            url.searchParams.delete('starter');
            const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
            window.history.replaceState(window.history.state, '', cleanUrl);
          }
        } catch {
          // ignore invalid URL state
        }
      }

      // 1. Silent IDB migration & request storage persistence BEFORE loading settings
      requestStoragePersistence();
      await migrateLocalStorageToIDB();
      const [
        pins,
        loadedPrefs,
        loadedProposals,
        loadedDismissedIds,
        loadedAudioMemos,
        loadedSmartSwitches,
        loadedFeedbackLog,
        loadedInventoryItems,
        loadedCompanionRules,
        loadedWeeklyPlanBlocks,
        loadedGoogleCalendarCache
      ] = await Promise.all([
        loadIdbItem<Record<string, PhotoMeasurePin[]>>(STORAGE_KEYS.PHOTO_PINS, {}),
        loadUserPrefsAsync(),
        loadForemanProposalsAsync(),
        loadDismissedThinkerIdsAsync(),
        loadOfflineAudioMemosAsync(),
        loadSmartHomeSwitchesAsync(),
        loadAppFeedbackLogAsync(),
        loadInventoryItemsAsync(),
        loadCompanionRulesAsync(),
        loadWeeklyPlanBlocksAsync(),
        loadGoogleCalendarCacheAsync(),
        loadIdbItem(STORAGE_KEYS.CLOUD_SYNC, DEFAULT_CLOUD_CONFIG),
        loadIdbItem(STORAGE_KEYS.AUDIT_SETTINGS, { weeklyAutoAuditEnabled: true, lastRunIso: null }),
        loadIdbItem(STORAGE_KEYS.BLUEPRINTS, [])
      ]);
      if (!cancelled && pins && Object.keys(pins).length > 0) {
        setPhotoPins(pins);
      }

      // Der Starter-Link richtet nur ein leeres Gerät ein und ersetzt niemals vorhandene Projekte
      const deviceHasData = neutralRequested ? await hasPersistedState() : false;
      const shouldInitNeutralStarter = neutralRequested && !deviceHasData;
      const effectivePrefs: BanditUserPreferences = shouldInitNeutralStarter
        ? {
          ...loadedPrefs,
          starterProfile: 'neutral',
          onboardingCompleted: false
        }
        : loadedPrefs;

      if (!cancelled) {
        setPrefs(effectivePrefs);
        if (shouldInitNeutralStarter) {
          void saveUserPrefs(effectivePrefs);
        }
        setForemanProposals(loadedProposals);
        setDismissedThinkerIds(loadedDismissedIds);
        setOfflineAudioMemos(loadedAudioMemos);
        setSmartHomeSwitches(loadedSmartSwitches);
        setAppFeedbackLog(loadedFeedbackLog);
        inventoryItemsRef.current = loadedInventoryItems;
        setInventoryItems(loadedInventoryItems);
        companionRulesRef.current = loadedCompanionRules;
        setCompanionRules(loadedCompanionRules);
        weeklyPlanBlocksRef.current = loadedWeeklyPlanBlocks;
        setWeeklyPlanBlocks(loadedWeeklyPlanBlocks);
        googleCalendarCacheRef.current = loadedGoogleCalendarCache;
        setGoogleCalendarCache(loadedGoogleCalendarCache);
        setGoogleCalendarTokenValid(hasValidGoogleCalendarToken());
      }

      // 2. Load persisted app state & unified AI/Voice settings
      const baseSnapshot =
        shouldInitNeutralStarter || effectivePrefs.starterProfile === 'neutral' || neutralRequested
          ? createNeutralStarterSnapshot()
          : INITIAL_APP_SNAPSHOT;
      const loaded = shouldInitNeutralStarter
        ? baseSnapshot
        : await loadPersistedState(baseSnapshot);
      const [savedAmbientMode, loadedAiVoiceSettings] = await Promise.all([
        loadAmbientLightMode(),
        loadAiVoiceSettings(loaded)
      ]);
      if (cancelled) return;

      const seedProjectNames = new Map(INITIAL_APP_SNAPSHOT.projects.map((p) => [p.id, p.name]));
      // Einmalig: Pizza Bandit bekommt Patina, danach gilt wieder die eigene Wahl
      let patinaDone = true;
      try {
        patinaDone = localStorage.getItem(PATINA_MIGRATION_KEY) === '1';
        if (!patinaDone) localStorage.setItem(PATINA_MIGRATION_KEY, '1');
      } catch {
        patinaDone = true;
      }
      const normalizedProjects = (loaded.projects || baseSnapshot.projects).map((p) => {
        const brandProj = (BRAND_CONFIG.projects as Record<string, any>)[p.id];
        const toPatina =
          !patinaDone && !p.archived && (p.id === 'proj-foodtruck' || /pizza\s*bandit/i.test(p.name || ''));
        return {
          ...p,
          // Nur der unveränderte Startname wird durch den Markennamen ersetzt, eigene Namen bleiben
          name: (seedProjectNames.get(p.id) === p.name && brandProj?.name) || p.name,
          subtitle: p.subtitle || brandProj?.subtitle,
          accentColor: (toPatina && DESIGN_TOKENS.projectPresets.patina) || p.accentColor || brandProj?.accentColor,
          customLogoUrl: p.customLogoUrl || (p.id === BRAND_CONFIG.defaultProjectId ? './raccoon-logo.png' : null),
          enabledPlugins: Array.isArray(p.enabledPlugins) ? p.enabledPlugins : [],
          enabledTabs: (Array.isArray(p.enabledTabs) && p.enabledTabs.length > 0
            ? (p.enabledTabs as ('tasks' | 'cart' | 'knowledge' | 'extras')[])
            : ['tasks', 'cart', 'knowledge', 'extras']) as ('tasks' | 'cart' | 'knowledge' | 'extras')[],
          knowledge: Array.isArray(p.knowledge) ? p.knowledge : []
        };
      });

      aiVoiceSettingsRef.current = loadedAiVoiceSettings;
      skipNextAutoSyncRef.current = true;
      setState({
        ...baseSnapshot,
        ...loaded,
        schemaVersion: 2,
        ambientLightMode: savedAmbientMode || (loaded as any).ambientLightMode || 'shimmer',
        thumbHubEnabled: typeof (loaded as any).thumbHubEnabled === 'boolean' ? (loaded as any).thumbHubEnabled : true,
        thumbHubPosition: (loaded as any).thumbHubPosition || 'center',
        aiVoiceSettings: loadedAiVoiceSettings,
        projects: normalizedProjects,
        eventSalesLogs: Array.isArray(loaded.eventSalesLogs) ? loaded.eventSalesLogs : [],
        aiLogs: Array.isArray(loaded.aiLogs) ? loaded.aiLogs : [],
        selfChecks: Array.isArray(loaded.selfChecks) ? loaded.selfChecks : []
      });

      if (shouldInitNeutralStarter) {
        setActiveDomain('private');
        setSelectedProjectId(NEUTRAL_BRAND_META.defaultProjectId);
        setActiveProjectTab('tasks');
        setOnboardingOpen(true);
      } else {
        const firstActiveProj =
          normalizedProjects.find((p) => !p.archived && p.domain === 'business') ||
          normalizedProjects.find((p) => !p.archived);
        if (
          firstActiveProj &&
          !normalizedProjects.some((p) => !p.archived && p.id === selectedProjectId)
        ) {
          setSelectedProjectId(firstActiveProj.id);
        }
        if (effectivePrefs.starterProfile === 'neutral' && effectivePrefs.onboardingCompleted === false) {
          setOnboardingOpen(true);
        }
      }

      setHydrated(true);
      if (hasStarterParam && deviceHasData && effectivePrefs.starterProfile !== 'neutral') {
        notify('Deine vorhandenen Projekte bleiben erhalten. Profilwechsel: Einstellungen, Sicherung & Daten.');
      }
    })().catch((err) => {
      // Nicht hydrieren: sonst würde das Autosave echte Daten mit Beispieldaten überschreiben
      console.warn('[Start] Datenstand nicht lesbar:', err);
      if (!cancelled) setStorageReadFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onProposalsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (Array.isArray(detail)) {
        setForemanProposals(detail);
      }
    };
    const onDismissedUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (Array.isArray(detail)) {
        setDismissedThinkerIds(detail);
      }
    };
    const onOfflineAudioUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (Array.isArray(detail)) {
        setOfflineAudioMemos(detail);
      }
    };
    const onFeedbackUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (Array.isArray(detail)) {
        setAppFeedbackLog(detail);
      }
    };
    const onInventoryUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (Array.isArray(detail)) {
        inventoryItemsRef.current = detail;
        setInventoryItems(detail);
      }
    };
    const onRulesUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (Array.isArray(detail)) {
        companionRulesRef.current = detail;
        setCompanionRules(detail);
      }
    };
    const onWeeklyPlanUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (Array.isArray(detail)) {
        weeklyPlanBlocksRef.current = detail;
        setWeeklyPlanBlocks(detail);
      }
    };
    const onGoogleCalendarCacheUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (detail && typeof detail === 'object' && Array.isArray(detail.events)) {
        googleCalendarCacheRef.current = detail;
        setGoogleCalendarCache(detail);
      }
    };
    window.addEventListener('banditos:foreman-proposals-updated', onProposalsUpdated);
    window.addEventListener('banditos:dismissed-thinker-updated', onDismissedUpdated);
    window.addEventListener('banditos:offline-audio-memos-updated', onOfflineAudioUpdated);
    window.addEventListener('banditos:app-feedback-updated', onFeedbackUpdated);
    window.addEventListener('banditos:inventory-items-updated', onInventoryUpdated);
    window.addEventListener('banditos:companion-rules-updated', onRulesUpdated);
    window.addEventListener('banditos:weekly-plan-updated', onWeeklyPlanUpdated);
    window.addEventListener(
      'banditos:google-calendar-cache-updated',
      onGoogleCalendarCacheUpdated
    );
    return () => {
      window.removeEventListener('banditos:foreman-proposals-updated', onProposalsUpdated);
      window.removeEventListener('banditos:dismissed-thinker-updated', onDismissedUpdated);
      window.removeEventListener('banditos:offline-audio-memos-updated', onOfflineAudioUpdated);
      window.removeEventListener('banditos:app-feedback-updated', onFeedbackUpdated);
      window.removeEventListener('banditos:inventory-items-updated', onInventoryUpdated);
      window.removeEventListener('banditos:companion-rules-updated', onRulesUpdated);
      window.removeEventListener('banditos:weekly-plan-updated', onWeeklyPlanUpdated);
      window.removeEventListener(
        'banditos:google-calendar-cache-updated',
        onGoogleCalendarCacheUpdated
      );
    };
  }, []);

  useEffect(() => {
    if (!hydrated || urlIntakeHandledRef.current) return;
    urlIntakeHandledRef.current = true;
    if (typeof window === 'undefined') return;

    try {
      const url = new URL(window.location.href);
      const params = url.searchParams;
      const hasActionParam = params.has('action');
      const hasShareParam =
        params.has('share_title') || params.has('share_text') || params.has('share_url');

      if (!hasActionParam && !hasShareParam) return;

      const shareTitle = params.get('share_title')?.trim() || '';
      const shareText = params.get('share_text')?.trim() || '';
      const shareUrl = params.get('share_url')?.trim() || '';
      const rawShareParts = [shareTitle, shareText, shareUrl].filter(Boolean);
      const dedupedShareParts: string[] = [];
      for (const part of rawShareParts) {
        if (!dedupedShareParts.some((existing) => existing.includes(part))) {
          dedupedShareParts.push(part);
        }
      }
      const combinedShareText = dedupedShareParts.join(' · ').trim();
      const actionParam = params.get('action')?.trim().toLowerCase() || '';

      if (combinedShareText) {
        if (prefs.shareTargetEnabled !== false) {
          setIsBackoffice(false);
          setVoicePrefillText(combinedShareText);
          handleOpenVoice(1, false);
        }
      } else if (actionParam) {
        if (prefs.appShortcutsEnabled !== false) {
          if (actionParam === 'voice') {
            setIsBackoffice(false);
            handleOpenVoice(prefs.companionStartExpanded ? 2 : 1, true);
          } else if (actionParam === 'receipt') {
            setIsBackoffice(false);
            setAppDeckOrigin('home');
            setAppDeckState('receipt');
          } else if (actionParam === 'cart') {
            setIsBackoffice(false);
            setCartListId(null);
            setAppDeckOrigin('home');
            setAppDeckState('cart');
          }
        }
      }

      params.delete('action');
      params.delete('share_title');
      params.delete('share_text');
      params.delete('share_url');
      const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, '', cleanUrl);
    } catch {
      // ignore invalid URL state
    }
  }, [hydrated, prefs]);

  // Angefangener Satz von vorhin, falls das Handy die App im Hintergrund weggeräumt hat
  useEffect(() => {
    if (!hydrated) return;
    const draft = takeVoiceDraft();
    if (draft) handleKeepUnsentThought(draft, 'voice');
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated || coldStartCheckedRef.current) return;
    coldStartCheckedRef.current = true;
    if (
      flip7CoverMode ||
      !isHomeScreen ||
      prefs.organicMotion === false ||
      initialUrlSkippedPulseRef.current ||
      typeof window === 'undefined'
    ) {
      return;
    }
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reducedMotion) return;
    try {
      if (window.sessionStorage?.getItem('nf_cold_start_pulse_done') === '1') {
        return;
      }
      window.sessionStorage?.setItem('nf_cold_start_pulse_done', '1');
    } catch {
      // ignoriere sessionStorage-Fehler
    }
    setColdStartPulseActive(true);
    const timer = window.setTimeout(() => {
      setColdStartPulseActive(false);
    }, 420);
    return () => window.clearTimeout(timer);
  }, [hydrated, flip7CoverMode, isHomeScreen, prefs.organicMotion]);

  useEffect(() => {
    if (!hydrated) return;
    savePersistedState(state);

    if (skipNextAutoSyncRef.current) {
      skipNextAutoSyncRef.current = false;
      return;
    }

    const cloudCfg = loadCloudConfig();
    if (!cloudCfg.enabled || !cloudCfg.autoSyncOnChange || !cloudCfg.endpointUrl.trim()) {
      return;
    }

    if (autoSyncTimerRef.current !== null) {
      window.clearTimeout(autoSyncTimerRef.current);
    }

    const snapshotToPush = state;
    autoSyncTimerRef.current = window.setTimeout(() => {
      autoSyncTimerRef.current = null;
      void pushStateToCloud(snapshotToPush)
        .then((res) => {
          if (res.ok) {
            cloudConflictNotifiedRef.current = false;
          } else if (res.conflict && navigator.onLine !== false && !cloudConflictNotifiedRef.current) {
            cloudConflictNotifiedRef.current = true;
            notify('Cloud-Sync wartet: bitte Einstellungen, Sicherung & Daten prüfen.');
          }
        })
        .catch(() => {
          // Ruhige, stille Fehlerbehandlung im Offline-Betrieb
        });
    }, 5000);

    return () => {
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
        autoSyncTimerRef.current = null;
      }
    };
  }, [state, hydrated]);

  const toggleCoverMode = (enable: boolean) => {
    setFlip7CoverMode(enable);
    try {
      const url = new URL(window.location.href);
      if (enable) url.searchParams.set('mode', 'cover');
      else url.searchParams.delete('mode');
      window.history.replaceState(window.history.state, '', url.toString());
    } catch {
      // ignore
    }
  };

  const floatingLayers = useFloatingLayers();
  const androidBackLayers = useMemo<AndroidBackLayer[]>(() => {
    if (flip7CoverMode) return [];
    const layers: AndroidBackLayer[] = [];
    if (!isHomeScreen) {
      layers.push({
        id: 'project-stage',
        onClose: () => {
          setIsHomeScreen(true);
          if (projectFromList) {
            setProjectFromList(false);
            setAppDeckOrigin('home');
            setAppDeckState('projects');
          }
        }
      });
      if (activeProjectTab !== 'tasks') {
        layers.push({ id: 'project-section', onClose: () => setActiveProjectTab('tasks') });
      }
    }
    if (appDeckState !== 'closed') {
      if (appDeckOrigin === 'home' && appDeckState !== 'home') {
        layers.push({ id: 'appdeck-from-home', onClose: () => setAppDeckState('closed') });
      } else {
        layers.push({ id: 'appdeck-home', onClose: () => setAppDeckState('closed') });
        if (appDeckState !== 'home') {
          layers.push({ id: 'appdeck-sub', onClose: () => setAppDeckState('home') });
        }
      }
    }
    if (isBackoffice) {
      layers.push({
        id: 'zentrale',
        onClose: () => {
          setIsBackoffice(false);
          setZentraleSection(null);
        }
      });
    }
    if (foremanSheetOpen) {
      layers.push({ id: 'foreman-sheet', onClose: () => setForemanSheetOpen(false) });
    }
    if (projectSettingsOpen) {
      layers.push({ id: 'project-settings', onClose: () => setProjectSettingsOpen(false) });
    }
    if (quickFanOpen) {
      layers.push({ id: 'quick-fan', onClose: () => setQuickFanOpen(false) });
    }
    if (voiceModalOpen) {
      layers.push({
        id: 'voice',
        onClose: () => {
          setVoiceModalOpen(false);
          setVoicePrefillText('');
          setVoiceThoughtId(null);
          setVoiceLatchOnOpen(false);
          setVoiceProjectOverride(null);
          setVoiceAttachment(null);
        }
      });
    }
    if (schubsOpen) {
      layers.push({ id: 'schubs', onClose: () => setSchubsOpen(false) });
    }
    if (audioGuideOpen) {
      layers.push({
        id: 'audio-guide',
        onClose: () => {
          audioGuideCloseRef.current?.();
        }
      });
    }
    if (deepResearchModalOpen) {
      layers.push({ id: 'deep-research', onClose: () => setDeepResearchModalOpen(false) });
    }
    if (selfCheckModalOpen) {
      layers.push({ id: 'self-check', onClose: () => setSelfCheckModalOpen(false) });
    }
    if (onboardingOpen) {
      layers.push({ id: 'onboarding', onClose: handleOnboardingSkip });
    }
    // „Neues Projekt“ meldet sich als schwebendes Fenster selbst an
    if (inboxOpen) {
      layers.push({ id: 'inbox', onClose: () => setInboxOpen(false) });
    }
    if (previewAttachment) {
      layers.push({ id: 'preview-attachment', onClose: () => setPreviewAttachment(null) });
    }
    // Schwebende Fenster liegen immer ganz oben
    layers.push(...floatingLayers);
    return layers;
  }, [
    floatingLayers,
    flip7CoverMode,
    isHomeScreen,
    projectFromList,
    activeProjectTab,
    appDeckState,
    appDeckOrigin,
    isBackoffice,
    foremanSheetOpen,
    projectSettingsOpen,
    quickFanOpen,
    voiceModalOpen,
    schubsOpen,
    audioGuideOpen,
    deepResearchModalOpen,
    selfCheckModalOpen,
    onboardingOpen,
    newProjectModalOpen,
    inboxOpen,
    previewAttachment
  ]);

  useAndroidBackHandler(androidBackLayers, hydrated && !flip7CoverMode);

  const isPrivateDomain = (d?: DomainType) => d === 'private';

  const domainProjects = useMemo(
    () => state.projects.filter((p) => !p.archived && isPrivateDomain(p.domain) === isPrivateDomain(activeDomain)),
    [state.projects, activeDomain]
  );

  const activeProject = useMemo(
    () =>
      domainProjects.find((p) => p.id === selectedProjectId) ||
      domainProjects[0] ||
      state.projects.find((p) => !p.archived),
    [domainProjects, selectedProjectId, state.projects]
  );

  const activeVisualTheme = useMemo(
    () => resolveProjectThemeColors(activeProject, activeDomain),
    [activeDomain, activeProject]
  );

  /** Außendisplay: heutiger Ablauf, Privates nur als „Termin“ */
  const flipToday = useMemo(() => {
    if (!flip7CoverMode) return { timeline: [], focusProjectId: null as string | null };
    const now = new Date();
    const { entries, cards, currentIndex } = buildTodayCards(state.projects, weeklyPlanBlocks, weekChanges, now);
    const events = prefs.googleCalendarSyncEnabled ? googleCalendarCache?.events || [] : [];
    const privateIds = new Set(entries.filter(({ block }) => block.isPrivate).map(({ block }) => block.id));
    const timeline = buildDayTimeline(entries, events, now).map((item) =>
      privateIds.has(item.id) ? { ...item, title: 'Termin' } : item
    );
    return { timeline, focusProjectId: cards[currentIndex]?.block?.projectId || null };
  }, [flip7CoverMode, state.projects, weeklyPlanBlocks, weekChanges, prefs.googleCalendarSyncEnabled, googleCalendarCache]);

  const topThreeOpenTasks = useMemo(() => {
    const list: Array<{ projectId: string; projectName: string; task: any }> = [];
    for (const proj of state.projects.filter((p) => !p.archived)) {
      for (const t of proj.tasks) {
        if (!t.completed) {
          list.push({ projectId: proj.id, projectName: proj.name, task: t });
        }
        if (list.length >= 3) break;
      }
      if (list.length >= 3) break;
    }
    return list;
  }, [state.projects]);

  useWandtablet(hydrated && prefs.smartHomeEnabled === true, state, weeklyPlanBlocks, setState, notify);

  const updateProject = (projectId: string, updater: (p: Project) => Project) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? updater(p) : p))
    }));
  };

  const handleToggleTabForProject = (projId: string, tab: 'tasks' | 'cart' | 'knowledge' | 'extras') => {
    const targetProj = stateRef.current.projects.find((p) => p.id === projId);
    if (!targetProj) return;
    const currentTabs = targetProj.enabledTabs || ['tasks', 'cart', 'knowledge', 'extras'];
    const coreTabs: Array<'tasks' | 'knowledge' | 'extras'> = ['tasks', 'knowledge', 'extras'];
    const previewNext = currentTabs.includes(tab)
      ? currentTabs.filter((t) => t !== tab)
      : [...currentTabs, tab];
    if (!coreTabs.some((t) => previewNext.includes(t))) {
      notify('Mindestens ein Hauptmodul muss aktiv bleiben.');
      return;
    }

    updateProject(projId, (p) => {
      const current = p.enabledTabs || ['tasks', 'cart', 'knowledge', 'extras'];
      const next = current.includes(tab)
        ? current.filter((t) => t !== tab)
        : [...current, tab];
      const hasCoreRemaining = coreTabs.some((t) => next.includes(t));
      if (!hasCoreRemaining) {
        return { ...p, enabledTabs: current };
      }
      return {
        ...p,
        enabledTabs: next
      };
    });
    notify('Modul-Einstellung aktualisiert.');
  };

  const handleToggleTask = (projId: string, taskId: string) => {
    const ts = formatNow();
    updateProject(projId, (p) => ({
      ...p,
      tasks: p.tasks.map((t) =>
        t.id === taskId
          ? {
            ...t,
            completed: !t.completed,
            completedAt: t.completed ? undefined : new Date().toISOString(),
            lastModified: ts
          }
          : t
      )
    }));
  };

  const handleAddSubTask = (projId: string, taskId: string, title: string) => {
    const clean = title.trim();
    if (!clean) return;
    const ts = formatNow();
    updateProject(projId, (p) => ({
      ...p,
      tasks: p.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const existing = Array.isArray(t.subTasks) ? t.subTasks : [];
        const maxOrder = existing.reduce((max, st) => Math.max(max, st.order), -1);
        const newSub: SubTaskItem = {
          id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: clean,
          completed: false,
          order: maxOrder + 1
        };
        return {
          ...t,
          completed: false,
          subTasks: [...existing, newSub],
          lastModified: ts
        };
      })
    }));
  };

  const handleToggleSubTask = (projId: string, taskId: string, subTaskId: string) => {
    const ts = formatNow();
    updateProject(projId, (p) => ({
      ...p,
      tasks: p.tasks.map((t) => {
        if (t.id !== taskId || !Array.isArray(t.subTasks) || t.subTasks.length === 0) return t;
        const nextSubs = t.subTasks.map((st) =>
          st.id === subTaskId
            ? {
              ...st,
              completed: !st.completed,
              completedAt: !st.completed ? ts : undefined
            }
            : st
        );
        const allDone = nextSubs.length > 0 && nextSubs.every((st) => st.completed);
        return {
          ...t,
          subTasks: nextSubs,
          completed: allDone ? true : false,
          completedAt: allDone ? t.completedAt || new Date().toISOString() : undefined,
          lastModified: ts
        };
      })
    }));
  };

  const handleDeleteSubTask = (projId: string, taskId: string, subTaskId: string) => {
    const ts = formatNow();
    updateProject(projId, (p) => ({
      ...p,
      tasks: p.tasks.map((t) => {
        if (t.id !== taskId || !Array.isArray(t.subTasks)) return t;
        const remaining = t.subTasks.filter((st) => st.id !== subTaskId);
        return {
          ...t,
          subTasks: remaining.length > 0 ? remaining : undefined,
          lastModified: ts
        };
      })
    }));
  };

  const handleUpdateTask = (projId: string, taskId: string, patch: Partial<TaskItem>) => {
    const ts = formatNow();
    const nowIso = new Date().toISOString();
    updateProject(projId, (p) => ({
      ...p,
      tasks: p.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const changes: string[] = [];
        if (patch.title !== undefined && patch.title !== t.title) changes.push('Titel');
        if (patch.priority !== undefined && patch.priority !== t.priority) changes.push('Priorität');
        if (patch.estimatedMinutes !== undefined && patch.estimatedMinutes !== t.estimatedMinutes) {
          changes.push('Dauer');
        }
        if (patch.dayBlock !== undefined && patch.dayBlock !== t.dayBlock) changes.push('Block');
        if (patch.assemblyGroup !== undefined && patch.assemblyGroup !== t.assemblyGroup) {
          changes.push('Thema');
        }
        if (patch.reminderAt !== undefined && patch.reminderAt !== t.reminderAt) {
          changes.push('Erinnerung');
        }
        if (patch.isHurdleTask !== undefined && patch.isHurdleTask !== t.isHurdleTask) {
          changes.push('Schweinehund');
        }
        let summary: string | null = null;
        if (changes.length > 0) {
          summary = `Bearbeitet: ${changes.join(' / ')}`;
        } else if (patch.completed !== undefined && patch.completed !== t.completed) {
          summary = patch.completed ? 'Als erledigt markiert' : 'Wieder geöffnet';
        }
        return {
          ...t,
          ...patch,
          ...(patch.completed !== undefined && patch.completed !== t.completed
            ? { completedAt: patch.completed ? nowIso : undefined }
            : {}),
          lastModified: ts,
          ...(summary
            ? {
              updatedAt: nowIso,
              changeLog: appendChangeLogEntry(t.changeLog, {
                at: nowIso,
                actor: 'user',
                summary
              })
            }
            : {})
        };
      })
    }));
    notify('Aufgabe aktualisiert.');
  };

  const handleMoveTask = (fromProjId: string, toProjId: string, taskId: string) => {
    if (fromProjId === toProjId) return;
    const ts = formatNow();
    const fromProj = state.projects.find((p) => p.id === fromProjId);
    const taskToMove = fromProj?.tasks.find((t) => t.id === taskId);
    if (!taskToMove) return;

    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id === fromProjId) {
          return { ...p, tasks: p.tasks.filter((t) => t.id !== taskId) };
        }
        if (p.id === toProjId) {
          return {
            ...p,
            tasks: [{ ...taskToMove, lastModified: ts, changeReason: 'Verschoben' }, ...p.tasks]
          };
        }
        return p;
      })
    }));
    notify('Aufgabe in anderes Projekt verschoben.');
  };

  const handleUpdateCartItem = (projId: string, cartId: string, patch: Partial<CartItem>) => {
    const ts = formatNow();
    updateProject(projId, (p) => ({
      ...p,
      cart: p.cart.map((c) => (c.id === cartId ? { ...c, ...patch, lastModified: ts } : c))
    }));
  };

  const handleToggleCartItem = (projId: string, cartId: string) => {
    const ts = formatNow();
    updateProject(projId, (p) => ({
      ...p,
      cart: p.cart.map((c) =>
        c.id === cartId
          ? {
            ...c,
            completed: !c.completed,
            boughtAt: !c.completed ? new Date().toISOString() : undefined,
            lastModified: ts
          }
          : c
      )
    }));
  };

  const handleDeleteCartItem = (projId: string, cartId: string) => {
    updateProject(projId, (p) => ({
      ...p,
      cart: p.cart.filter((c) => c.id !== cartId)
    }));
  };

  const handleClearBoughtCartItems = (targets: Array<{ projectId: string; cartId: string }>) => {
    if (targets.length === 0) return;
    const byProject = new Map<string, Set<string>>();
    for (const t of targets) {
      const set = byProject.get(t.projectId) || new Set<string>();
      set.add(t.cartId);
      byProject.set(t.projectId, set);
    }
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        const removeIds = byProject.get(p.id);
        if (!removeIds) return p;
        return {
          ...p,
          cart: p.cart.filter((c) => !removeIds.has(c.id))
        };
      })
    }));
  };

  const handleRestoreCartItems = (projId: string, itemsToRestore: CartItem[]) => {
    if (itemsToRestore.length === 0) return;
    updateProject(projId, (p) => {
      const existingIds = new Set(p.cart.map((c) => c.id));
      const uniqueRestore = itemsToRestore.filter((it) => !existingIds.has(it.id));
      return {
        ...p,
        cart: [...uniqueRestore, ...p.cart]
      };
    });
  };

  const handleAddCartItems = (
    projId: string,
    items: Array<{
      title: string;
      quantity: string;
      price?: string;
      reason?: string;
      list?: 'week';
      later?: boolean;
      store?: string;
    }>
  ) => {
    const ts = formatNow();
    updateProject(projId, (p) => ({
      ...p,
      cart: [
        ...items.map((it) => ({
          id: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: it.title,
          quantity: it.quantity || '1x',
          price: it.price || '',
          completed: false,
          ...(it.list ? { list: it.list } : {}),
          ...(it.later ? { later: true } : {}),
          ...(it.store ? { store: it.store } : {}),
          aiTouched: false,
          lastModified: ts,
          changeReason: it.reason || 'Hinzugefügt',
          source: 'Manuell' as const,
          procurementCheck: buildProcurementCheck(it.title),
          customMeta: {}
        })),
        ...p.cart
      ]
    }));
  };

  const handleConfirmRedDot = (
    projId: string,
    section: 'tasks' | 'cart' | 'knowledge',
    itemId: string
  ) => {
    const ts = formatNow();
    updateProject(projId, (p) => ({
      ...p,
      [section]: (((p as any)[section] as any[]) || []).map((it) =>
        it.id === itemId
          ? { ...it, aiTouched: false, lastModified: ts, changeReason: 'Bestätigt' }
          : it
      )
    }));
  };

  const handleMoveCartItem = (fromProjId: string, cartId: string, listId: string) =>
    setState((prev) => ({
      ...prev,
      projects: moveToList(prev.projects, fromProjId, cartId, listId)
    }));

  const handleMoveKnowledge = (fromProjId: string, toProjId: string, itemId: string) => {
    if (fromProjId === toProjId) return;
    const ts = formatNow();
    const fromProj = state.projects.find((p) => p.id === fromProjId);
    const itemToMove = fromProj?.knowledge?.find((k) => k.id === itemId);
    if (!itemToMove) return;

    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id === fromProjId) {
          const nextK = (p.knowledge || []).filter((k) => k.id !== itemId);
          return {
            ...p,
            knowledge: nextK
          };
        }
        if (p.id === toProjId) {
          const nextK = [{ ...itemToMove, lastModified: ts, changeReason: 'Verschoben' }, ...(p.knowledge || [])];
          return {
            ...p,
            knowledge: nextK
          };
        }
        return p;
      })
    }));
    notify('Wissenseintrag in anderes Projekt verschoben.');
  };

  const handleCreateProject = (input: {
    name: string;
    subtitle?: string;
    domain: DomainType;
    accentColor?: string;
  }) => {
    const cleanName = input.name.trim();
    if (!cleanName) return;
    const id = `proj-${Date.now()}`;
    const defaultColor =
      input.accentColor ||
      (input.domain === 'private'
        ? DESIGN_TOKENS.projectPresets.privat
        : DESIGN_TOKENS.projectPresets.pizzaBandit);
    setState((prev) => ({
      ...prev,
      projects: [
        ...prev.projects,
        {
          id,
          domain: input.domain,
          businessDomain: input.domain,
          lifecycle: 'project',
          name: cleanName,
          subtitle: input.subtitle?.trim() || 'Eigenes Projekt',
          icon: 'FolderKanban',
          customLogoUrl: null,
          accentColor: defaultColor,
          archived: false,
          customMeta: {},
          enabledPlugins: [],
          enabledTabs: ['tasks', 'cart', 'knowledge', 'extras'],
          tasks: [],
          knowledge: [],
          cart: []
        }
      ]
    }));
    setActiveDomain(input.domain);
    setSelectedProjectId(id);
    setIsHomeScreen(false);
    setAppDeckState('closed');
    notify(`Projekt "${cleanName}" angelegt.`);
  };

  const handleUpdateProject = (projId: string, patch: Partial<Project>) => {
    updateProject(projId, (p) => {
      let nextCustomMeta = patch.customMeta ?? p.customMeta;
      if (patch.accentColor && nextCustomMeta && 'customAccentColor' in nextCustomMeta) {
        const cleanedMeta = { ...nextCustomMeta };
        delete cleanedMeta.customAccentColor;
        nextCustomMeta = cleanedMeta;
      }
      return {
        ...p,
        ...patch,
        ...(patch.domain ? { businessDomain: patch.domain } : {}),
        customMeta: nextCustomMeta
      };
    });
    if (patch.domain && (projId === selectedProjectId || projId === activeProject?.id)) {
      setSelectedProjectId(projId);
      setActiveDomain(patch.domain);
    }
    notify('Projektdaten gespeichert.');
  };

  const handleSaveDossierToProject = (
    projectId: string,
    title: string,
    markdownContent: string,
    followUpTasks: string[]
  ) => {
    const nowIso = new Date().toISOString();
    updateProject(projectId, (p) => {
      const newK: KnowledgeItem = {
        id: `k-dossier-${Date.now()}`,
        title: enforceMaxSixWords(title, 'Recherche-Bericht'),
        kind: 'reference',
        content: markdownContent,
        attachments: [],
        capturedAt: nowIso,
        captureContext: `Recherche · ${p.name}`,
        lastModified: formatNow(),
        changeReason: 'Beleg aus Recherche',
        source: 'KI-Recherche',
        aiTouched: true,
        updatedAt: nowIso,
        changeLog: [{ at: nowIso, actor: 'ai', summary: 'Beleg aus Recherche' }],
        customMeta: {}
      };
      const newTasks: TaskItem[] = (followUpTasks || []).map((tText, idx) => ({
        id: `task-dossier-${Date.now()}-${idx}`,
        title: enforceMaxSixWords(tText, 'Recherche-Aufgabe'),
        completed: false,
        priority: 'Hoch',
        estimatedMinutes: 0,
        dayBlock: null,
        reminderAt: '',
        aiTouched: true,
        capturedAt: nowIso,
        captureContext: `Recherche · ${p.name}`,
        lastModified: formatNow(),
        updatedAt: nowIso,
        changeReason: 'Aus Recherche abgeleitet',
        source: 'Recherche',
        assemblyGroup: '',
        customMeta: {}
      }));
      return {
        ...p,
        knowledge: [newK, ...(p.knowledge || [])],
        tasks: [...newTasks, ...p.tasks]
      };
    });
    notify('Bericht und Aufgaben im Projekt gespeichert.');
  };

  const handleReconcileReceiptWithCart = (
    projectId: string,
    storeName: string,
    purchaseDate: string,
    totalAmount: string,
    items: Array<{ title: string; quantity: string; price: string }>
  ) => {
    updateProject(projectId, (p) => {
      let updatedCart = [...p.cart];
      const unmatchedItems: Array<{ title: string; quantity: string; price: string }> = [];

      for (const item of items) {
        const itemTitleLower = item.title.toLowerCase();
        const foundIdx = updatedCart.findIndex(
          (c) =>
            !c.completed &&
            (c.title.toLowerCase().includes(itemTitleLower) ||
              itemTitleLower.includes(c.title.toLowerCase()))
        );
        if (foundIdx !== -1) {
          updatedCart[foundIdx] = {
            ...updatedCart[foundIdx],
            completed: true,
            boughtAt: updatedCart[foundIdx].boughtAt || new Date().toISOString(),
            price: item.price ? `${item.price} €` : updatedCart[foundIdx].price,
            lastModified: formatNow(),
            changeReason: `Kassenbon ${storeName} (${purchaseDate})`
          };
        } else {
          unmatchedItems.push(item);
        }
      }

      const newCartItems = unmatchedItems.map((item, idx) => ({
        id: `cart-receipt-${Date.now()}-${idx}`,
        title: enforceMaxSixWords(item.title, 'Beleg-Artikel'),
        quantity: item.quantity || '1x',
        price: item.price ? `${item.price} €` : '',
        completed: true,
        boughtAt: new Date().toISOString(),
        lastModified: formatNow(),
        changeReason: `Aus Kassenbon ${storeName}`,
        source: 'Beleg-Scanner',
        aiTouched: true,
        customMeta: {}
      }));

      const receiptContent = `Kassenbon / Rechnung von ${storeName}\nDatum: ${purchaseDate}\nGesamtbetrag: ${totalAmount} €\n\nErfasste Positionen:\n${items
        .map((it) => `- ${it.quantity} ${it.title}: ${it.price} €`)
        .join('\n')}`;

      const nowIso = new Date().toISOString();
      const receiptK: KnowledgeItem = {
        id: `k-receipt-${Date.now()}`,
        title: enforceMaxSixWords(`Beleg ${storeName} ${totalAmount} €`, 'Kassenbon'),
        kind: 'info',
        content: receiptContent,
        attachments: [],
        capturedAt: nowIso,
        captureContext: `Beleg-Scanner · ${storeName || p.name}`,
        lastModified: formatNow(),
        updatedAt: nowIso,
        changeReason: 'Kassenbon gescannt & abgeglichen',
        source: 'Beleg-Scanner',
        aiTouched: true,
        customMeta: { totalAmount, storeName, purchaseDate }
      };

      return {
        ...p,
        knowledge: [receiptK, ...(p.knowledge || [])],
        cart: [...newCartItems, ...updatedCart]
      };
    });
    notify(`Kassenbon (${totalAmount} €) verbucht & Einkauf abgeglichen!`);
  };

  const handleReconcileCartItems = (
    matches: CartReconcileMatch[],
    receipt: SavedScannedReceipt
  ) => {
    if (!matches.length) return;
    const boughtIso = new Date().toISOString();
    const ts = formatNow();
    const previousSnapshots: Array<{
      projectId: string;
      cartId: string;
      completed: boolean;
      boughtAt?: string;
      price: string;
      lastModified: string;
      changeReason: string;
    }> = [];

    for (const m of matches) {
      const proj = state.projects.find((p) => p.id === m.projectId);
      const item = proj?.cart.find((c) => c.id === m.cartItemId);
      if (item) {
        previousSnapshots.push({
          projectId: m.projectId,
          cartId: m.cartItemId,
          completed: item.completed,
          boughtAt: item.boughtAt,
          price: item.price,
          lastModified: item.lastModified,
          changeReason: item.changeReason
        });
      }
    }

    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        const projMatches = matches.filter((m) => m.projectId === p.id);
        if (projMatches.length === 0) return p;
        const byId = new Map(projMatches.map((m) => [m.cartItemId, m]));
        return {
          ...p,
          cart: p.cart.map((c) => {
            const m = byId.get(c.id);
            if (!m) return c;
            return {
              ...c,
              completed: true,
              boughtAt: c.boughtAt || boughtIso,
              price: m.receiptPrice ? `${m.receiptPrice} €` : c.price,
              lastModified: ts,
              changeReason: `Beleg ${receipt.storeName || 'Scan'} (${receipt.purchaseDate || ''})`
            };
          })
        };
      })
    }));

    registerExternalUndo({
      message: `${matches.length} Artikel abgehakt`,
      undo: () => {
        setState((prev) => ({
          ...prev,
          projects: prev.projects.map((p) => {
            const snaps = previousSnapshots.filter((s) => s.projectId === p.id);
            if (snaps.length === 0) return p;
            const byId = new Map(snaps.map((s) => [s.cartId, s]));
            return {
              ...p,
              cart: p.cart.map((c) => {
                const s = byId.get(c.id);
                if (!s) return c;
                return {
                  ...c,
                  completed: s.completed,
                  boughtAt: s.boughtAt,
                  price: s.price,
                  lastModified: s.lastModified,
                  changeReason: s.changeReason
                };
              })
            };
          })
        }));
        notify('Einkaufs-Abgleich rückgängig gemacht.');
      }
    });
    notify(`${matches.length} Artikel auf der Einkaufsliste abgehakt ✓`);
  };

  const handleParkForemanProposal = (proposal: ForemanProposal) => {
    setForemanProposals((prev) => {
      const next = [proposal, ...prev.filter((p) => p.id !== proposal.id)];
      void saveForemanProposals(next);
      return next;
    });
  };

  const handleSnoozeForemanProposal = (proposal: ForemanProposal) => {
    const snoozedUntil = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
    setForemanProposals((prev) => {
      const exists = prev.some((p) => p.id === proposal.id);
      const next = exists
        ? prev.map((p) =>
          p.id === proposal.id ? { ...p, status: 'snoozed' as const, snoozedUntil } : p
        )
        : [{ ...proposal, status: 'snoozed' as const, snoozedUntil }, ...prev];
      void saveForemanProposals(next);
      return next;
    });
    notify('Für 4 Stunden zurückgestellt.');
  };

  const handleDismissForemanProposal = (proposal: ForemanProposal) => {
    if (proposal.kind === 'thinker-contradiction') {
      setDismissedThinkerIds((prev) => {
        if (prev.includes(proposal.id)) return prev;
        const next = [...prev, proposal.id];
        void saveDismissedThinkerIds(next);
        return next;
      });
      setForemanProposals((prev) => {
        if (!prev.some((p) => p.id === proposal.id)) return prev;
        const next = prev.filter((p) => p.id !== proposal.id);
        void saveForemanProposals(next);
        return next;
      });
    } else {
      setForemanProposals((prev) => {
        const next = prev.map((p) =>
          p.id === proposal.id ? { ...p, status: 'dismissed' as const } : p
        );
        void saveForemanProposals(next);
        return next;
      });
    }
    notify('Vorschlag verworfen.');
  };

  const handleAcceptForemanProposal = (proposal: ForemanProposal) => {
    const ts = formatNow();
    const nowIso = new Date().toISOString();
    const stamp = Date.now();
    const prevProjectsSnapshot = state.projects.map((p) => ({
      ...p,
      tasks: [...p.tasks],
      cart: [...p.cart],
      knowledge: [...(p.knowledge || [])]
    }));
    const prevProposalsSnapshot = [...foremanProposals];
    const prevDismissedSnapshot = [...dismissedThinkerIds];

    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        const projActions = proposal.actions.filter((a) => (a.projectId || proposal.projectId) === p.id);
        if (projActions.length === 0) return p;

        let nextTasks = [...p.tasks];
        let nextCart = [...p.cart];
        let nextKnowledge = [...(p.knowledge || [])];

        projActions.forEach((act, idx) => {
          if (act.type === 'dedupe-cart') {
            const removeSet = new Set(act.payload.removeCartItemIds || []);
            if (removeSet.size > 0) {
              nextCart = nextCart.filter((c) => !removeSet.has(c.id));
            }
          } else if (act.type === 'mark-cart-bought') {
            const targetId = act.payload.cartItemId;
            if (targetId) {
              nextCart = nextCart.map((c) =>
                c.id === targetId
                  ? {
                    ...c,
                    completed: true,
                    boughtAt: c.boughtAt || new Date().toISOString(),
                    lastModified: ts,
                    changeReason: 'Vorschlag übernommen'
                  }
                  : c
              );
            }
          } else if (act.type === 'add-task') {
            const taskTitle = (act.payload.title || proposal.title).trim();
            if (taskTitle) {
              nextTasks = [
                {
                  id: `t-foreman-${stamp}-${idx}`,
                  title: taskTitle,
                  completed: false,
                  priority: 'Mittel',
                  estimatedMinutes: 0,
                  dayBlock: null,
                  reminderAt: '',
                  aiTouched: true,
                  capturedAt: nowIso,
                  captureContext: `Vorschlag · ${p.name}`,
                  lastModified: ts,
                  updatedAt: nowIso,
                  changeReason: act.payload.notes || 'Vorschlag übernommen',
                  source: 'Vorschlag',
                  customMeta: {}
                },
                ...nextTasks
              ];
            }
          } else if (act.type === 'add-cart') {
            const itemTitle = (act.payload.title || proposal.title).trim();
            if (itemTitle) {
              nextCart = [
                {
                  id: `c-foreman-${stamp}-${idx}`,
                  title: itemTitle,
                  quantity: act.payload.quantity || '1x',
                  price: '',
                  completed: false,
                  aiTouched: true,
                  lastModified: ts,
                  changeReason: act.payload.notes || 'Vorschlag übernommen',
                  source: 'Vorschlag',
                  procurementCheck: buildProcurementCheck(itemTitle),
                  customMeta: {}
                },
                ...nextCart
              ];
            }
          } else if (act.type === 'add-knowledge') {
            const kTitle = enforceMaxSixWords(
              act.payload.title || proposal.title,
              'Beleg'
            );
            nextKnowledge = [
              {
                id: `k-foreman-${stamp}-${idx}`,
                kind: 'reference',
                title: kTitle,
                content: act.payload.content || proposal.detail || proposal.summary,
                attachments: [],
                capturedAt: nowIso,
                captureContext: `Vorschlag · ${p.name}`,
                lastModified: ts,
                updatedAt: nowIso,
                changeReason: act.payload.notes || 'Vorschlag übernommen',
                source: 'Vorschlag',
                aiTouched: true,
                customMeta: {}
              },
              ...nextKnowledge
            ];
          }
        });

        return {
          ...p,
          tasks: nextTasks,
          cart: nextCart,
          knowledge: nextKnowledge
        };
      })
    }));

    if (proposal.kind === 'murmur-research') {
      setForemanProposals((prev) => {
        const next = prev.map((p) =>
          p.id === proposal.id ? { ...p, status: 'accepted' as const } : p
        );
        void saveForemanProposals(next);
        return next;
      });
    } else {
      // Auch bei Prüf-Aufgabe oder direkter Annahme nicht sofort wieder einblenden
      setDismissedThinkerIds((prev) => {
        if (prev.includes(proposal.id)) return prev;
        const next = [...prev, proposal.id];
        void saveDismissedThinkerIds(next);
        return next;
      });
      setForemanProposals((prev) => {
        if (!prev.some((p) => p.id === proposal.id)) return prev;
        const next = prev.filter((p) => p.id !== proposal.id);
        void saveForemanProposals(next);
        return next;
      });
    }

    registerExternalUndo({
      message: 'Vorschlag übernommen',
      undo: () => {
        setState((prev) => ({
          ...prev,
          projects: prevProjectsSnapshot
        }));
        setForemanProposals(prevProposalsSnapshot);
        void saveForemanProposals(prevProposalsSnapshot);
        setDismissedThinkerIds(prevDismissedSnapshot);
        void saveDismissedThinkerIds(prevDismissedSnapshot);
        notify('Freigabe rückgängig gemacht.');
      }
    });
    notify('Vorschlag übernommen ✓');
  };

  const handleReplaceFullStateFromCloud = async (incoming: AppStateSnapshot): Promise<boolean> => {
    try {
      const current = stateRef.current;
      // Cloud-Dienste lassen leere Listen weg: erst vervollständigen, dann übernehmen
      const { state: migrated } = migrateAppState(incoming);
      await savePreRestoreBackup(current);
      skipNextAutoSyncRef.current = true;
      setState({
        ...current,
        ...migrated,
        userApiKey: current.userApiKey,
        wallTablet: current.wallTablet,
        // Ein älterer Stand kennt den Notizblock noch nicht: dann bleibt das Geschriebene stehen
        notepad: incoming.notepad ? migrated.notepad : current.notepad,
        aiVoiceSettings: current.aiVoiceSettings
      });
      notify('Datenstand aus der Cloud übernommen.');
      return true;
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cloud-Stand konnte nicht übernommen werden.');
      return false;
    }
  };

  const handleApplyBlueprint = (projectId: string, blueprint: BlueprintTemplate) => {
    const targetProj =
      state.projects.find((p) => p.id === projectId) ||
      state.projects.find((p) => !p.archived) ||
      state.projects[0];
    if (!targetProj) return;

    const ts = formatNow();
    const nowIso = new Date().toISOString();
    const stamp = Date.now();
    const newTasks: TaskItem[] = (blueprint.tasks || [])
      .map((raw) => raw.trim())
      .filter(Boolean)
      .map((raw, idx) => {
        const bracketMatch = raw.match(/^\[([^\]]+)\]\s*(.+)$/);
        return {
          id: `t-bp-${stamp}-${idx}`,
          title: bracketMatch ? bracketMatch[2].trim() : raw,
          completed: false,
          priority: 'Mittel',
          estimatedMinutes: 0,
          dayBlock: null,
          reminderAt: '',
          aiTouched: false,
          capturedAt: nowIso,
          captureContext: `Vorlage · ${blueprint.name}`,
          lastModified: ts,
          updatedAt: nowIso,
          changeReason: `Aus Vorlage: ${blueprint.name}`,
          source: 'Vorlage',
          assemblyGroup: bracketMatch ? bracketMatch[1].trim() : undefined,
          customMeta: {}
        };
      });

    const newCart: CartItem[] = (blueprint.cart || [])
      .map((raw) => raw.trim())
      .filter(Boolean)
      .map((title, idx) => ({
        id: `c-bp-${stamp}-${idx}`,
        title,
        quantity: '1x',
        price: '',
        completed: false,
        aiTouched: false,
        lastModified: ts,
        changeReason: `Aus Vorlage: ${blueprint.name}`,
        source: 'Vorlage',
        procurementCheck: buildProcurementCheck(title),
        customMeta: {}
      }));

    const infoSummaryParts: string[] = [];
    if (newTasks.length > 0) {
      infoSummaryParts.push(`Aufgaben:\n${blueprint.tasks.map((t) => `- ${t}`).join('\n')}`);
    }
    if (newCart.length > 0) {
      infoSummaryParts.push(`Einkauf:\n${blueprint.cart.map((c) => `- ${c}`).join('\n')}`);
    }

    const newInfo: KnowledgeItem = {
      id: `k-bp-${stamp}`,
      title: enforceMaxSixWords(blueprint.name, 'Vorlage'),
      kind: 'info',
      content: infoSummaryParts.join('\n\n') || blueprint.name,
      attachments: [],
      capturedAt: nowIso,
      captureContext: `Vorlage · ${blueprint.name}`,
      lastModified: ts,
      updatedAt: nowIso,
      changeReason: 'Vorlage eingespielt',
      source: 'Vorlage',
      aiTouched: false,
      customMeta: {}
    };

    updateProject(targetProj.id, (p) => ({
      ...p,
      tasks: [...newTasks, ...p.tasks],
      cart: [...newCart, ...p.cart],
      knowledge: [newInfo, ...(p.knowledge || [])]
    }));

    notify(
      `Vorlage "${blueprint.name}" eingespielt (${newTasks.length} Aufgaben, ${newCart.length} Einkäufe).`
    );
  };

  const handleAddKnowledge = (
    projId: string,
    kind: KnowledgeKind,
    title: string,
    content: string,
    attachments: Attachment[] = [],
    captureMeta?: { capturedAt?: string; captureContext?: string }
  ) => {
    const ts = formatNow();
    const nowIso = new Date().toISOString();
    updateProject(projId, (p) => {
      const newItem: KnowledgeItem = {
        id: `k-${Date.now()}`,
        title,
        kind,
        content,
        stepsText: kind === 'explanation' ? content : undefined,
        attachments: attachments || [],
        capturedAt: captureMeta?.capturedAt || nowIso,
        captureContext: captureMeta?.captureContext || `Manuell · ${p.name}`,
        lastModified: ts,
        changeReason: captureMeta?.captureContext || 'Manuell erstellt',
        source: captureMeta?.captureContext ? activeBrandMeta.companionName : 'Manuell',
        aiTouched: Boolean(captureMeta?.captureContext),
        updatedAt: nowIso,
        customMeta: {}
      };
      const nextKnowledge = [newItem, ...(p.knowledge || [])];

      return {
        ...p,
        knowledge: nextKnowledge
      };
    });
    notify(kind === 'explanation' ? 'Ablauf angelegt.' : 'Wissen/Info angelegt.');
  };

  const handleUpdateKnowledge = (
    projId: string,
    itemId: string,
    title: string,
    content: string
  ) => {
    const ts = formatNow();
    const nowIso = new Date().toISOString();
    updateProject(projId, (p) => {
      const nextKnowledge = (p.knowledge || []).map((k) => {
        if (k.id !== itemId) return k;
        const changes: string[] = [];
        if (title !== k.title) changes.push('Titel');
        if (content !== k.content) changes.push('Inhalt');
        const summary =
          changes.length > 0 ? `Bearbeitet: ${changes.join(' / ')}` : 'Bearbeitet';
        return {
          ...k,
          title,
          content,
          stepsText: k.kind === 'explanation' ? content : k.stepsText,
          lastModified: ts,
          changeReason: 'Bearbeitet',
          updatedAt: nowIso,
          changeLog: appendChangeLogEntry(k.changeLog, {
            at: nowIso,
            actor: 'user',
            summary
          })
        };
      });
      return {
        ...p,
        knowledge: nextKnowledge
      };
    });
    notify('Eintrag aktualisiert.');
  };

  const handleDeleteKnowledge = (projectId: string, knowledgeId: string) => {
    updateProject(projectId, (p) => ({
      ...p,
      knowledge: (p.knowledge || []).filter((k) => k.id !== knowledgeId)
    }));
  };

  const handleRestoreKnowledge = (
    projectId: string,
    item: KnowledgeItem,
    insertIndex?: number
  ) => {
    updateProject(projectId, (p) => {
      const baseKnowledge = Array.isArray(p.knowledge) ? p.knowledge : [];
      const currentKnowledge = baseKnowledge.filter((k) => k.id !== item.id);
      const idx =
        typeof insertIndex === 'number' && insertIndex >= 0 && insertIndex <= currentKnowledge.length
          ? insertIndex
          : 0;
      const nextKnowledge = [
        ...currentKnowledge.slice(0, idx),
        item,
        ...currentKnowledge.slice(idx)
      ];
      return {
        ...p,
        knowledge: nextKnowledge
      };
    });
  };

  const handleUploadKnowledgeAttachment = async (projId: string, itemId: string, file: File) => {
    const isImage = file.type.startsWith('image/');
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isText = file.type.startsWith('text/') || /\.(txt|md|json|csv)$/i.test(file.name);

    if (isImage) {
      const { dataUrl, sizeKB } = await compressImageFile(file);
      const newAtt: Attachment = {
        id: `att-${Date.now()}`,
        name: file.name,
        type: 'image',
        mimeType: 'image/jpeg',
        size: sizeKB,
        dataUrl,
        textContent: null
      };
      const nowIso = new Date().toISOString();
      updateProject(projId, (p) => ({
        ...p,
        knowledge: (p.knowledge || []).map((k) =>
          k.id === itemId
            ? {
              ...k,
              attachments: [...(k.attachments || []), newAtt],
              lastModified: formatNow(),
              changeReason: `Foto ${file.name} komprimiert gespeichert`,
              updatedAt: nowIso,
              changeLog: appendChangeLogEntry(k.changeLog, {
                at: nowIso,
                actor: 'user',
                summary: `Foto angehängt: ${file.name}`
              })
            }
            : k
        )
      }));
      notify(`Foto "${file.name}" (${sizeKB}) gespeichert.`);
      return;
    }

    if (file.size > MAX_KNOWLEDGE_FILE_BYTES) {
      notify('Datei ist größer als 5 MB und wurde nicht gespeichert.');
      return;
    }
    const sizeKB = `${Math.max(1, Math.round(file.size / 1024))} KB`;
    const reader = new FileReader();
    reader.onerror = () => notify(`Datei "${file.name}" konnte nicht gelesen werden.`);
    reader.onload = (ev) => {
      const res = ev.target?.result;
      const newAtt: Attachment = {
        id: `att-${Date.now()}`,
        name: file.name,
        type: isPdf ? 'pdf' : 'text',
        mimeType: file.type || 'application/octet-stream',
        size: sizeKB,
        dataUrl: isPdf ? String(res) : null,
        textContent: isText ? String(res) : null
      };
      const nowIso = new Date().toISOString();
      updateProject(projId, (p) => ({
        ...p,
        knowledge: (p.knowledge || []).map((k) =>
          k.id === itemId
            ? {
              ...k,
              attachments: [...(k.attachments || []), newAtt],
              lastModified: formatNow(),
              changeReason: `Anhang ${file.name}`,
              updatedAt: nowIso,
              changeLog: appendChangeLogEntry(k.changeLog, {
                at: nowIso,
                actor: 'user',
                summary: `Anhang: ${file.name}`
              })
            }
            : k
        )
      }));
      notify(`Datei "${file.name}" gespeichert.`);
    };
    if (isText && !isPdf) reader.readAsText(file);
    else reader.readAsDataURL(file);
  };

  const applyAiPlanToAppState = (
    rawText: string,
    plan: StructuredAiResponse,
    engine: string,
    attachment: Attachment | null,
    autoUpscaledToPro?: boolean,
    contextProjectId?: string,
    /** Nachträglich im Hintergrund: nicht ins Projekt springen, keine eigene Meldung */
    quiet = false
  ) => {
    const currentSnapshot = stateRef.current;
    // Offline-Memos gehören zum Projekt ihrer Aufnahme, nicht zum gerade geöffneten
    const contextProject =
      currentSnapshot.projects.find(
        (p) => p.id === (contextProjectId || getEffectiveDefaultProjectId()) && !p.archived
      ) || activeProject;
    const defaultProjId =
      currentSnapshot.projects.find((p) => !p.archived)?.id || activeBrandMeta.defaultProjectId;
    const timestamp = formatNow();
    const nowIso = new Date().toISOString();
    const executedActions: AiExecutedAction[] = [];
    const logId = `log-${Date.now()}`;
    let firstTargetProjectId = contextProject?.id || defaultProjId;
    if (!plan.isErrorFallback) {
      inspectAndQueueCriticalTopic(
        rawText,
        firstTargetProjectId,
        contextProject?.name ||
        currentSnapshot.projects[0]?.name ||
        activeBrandMeta.defaultProjectName,
        currentSnapshot.projects
      );
    }
    let shouldSwitchProjectView = false;
    let overrideReplyText: string | undefined;
    let overrideSpokenText: string | undefined;
    let overrideNeedsClarification = Boolean(plan.needsClarification);
    let overrideExpectFollowUp = plan.expectFollowUp;

    const currentScreenLabel = flip7CoverMode
      ? 'Cover-Display'
      : isBackoffice
        ? 'Einstellungen'
        : appDeckState === 'cart'
          ? 'Einkauf'
          : schubsOpen
            ? 'Schieb mich'
            : deepResearchModalOpen
              ? 'Recherche / Scanner'
              : `Front: ${activeProjectTab}`;
    const buildCommitStr =
      typeof __BUILD_COMMIT__ !== 'undefined' ? __BUILD_COMMIT__ : 'local';

    if (plan.actions && plan.actions.length > 0) {
      let nextProjects = currentSnapshot.projects.map((p) => ({
        ...p,
        tasks: [...p.tasks],
        knowledge: [...(p.knowledge || [])],
        cart: [...p.cart]
      }));

      let didMutateProjects = false;
      let latestUndoToast: { message: string; undo: () => void } | null = null;

      /** Was bei Terminen wirklich gespeichert wurde */
      const savedDates: string[] = [];
      let openAfterwards: (() => void) | null = null;

      plan.actions.forEach((act, idx) => {
        const target =
          nextProjects.find((p) => p.id === act.targetProjectId) ||
          nextProjects.find((p) => p.id === (contextProject?.id || defaultProjId)) ||
          nextProjects[0];

        if (!target) return;

        const itemId = `ai-${Date.now()}-${idx}`;
        const actionId = `act-${itemId}`;
        const registryKey = `${logId}:${actionId}`;
        const actionType = String(act.actionType || 'ADD_TASK').trim().toUpperCase();
        const safeTitle = enforceMaxSixWords(act.shortCheckableTitle, 'Neuer Eintrag');
        const safeNote = enforceMaxSixWords(
          act.changeFooterNote || 'Durch KI zugeordnet',
          'Durch KI zugeordnet'
        );

        if (actionType === 'LOG_APP_FEEDBACK') {
          const feedbackEntry: AppFeedbackEntry = {
            id: `fb-${Date.now()}-${idx}`,
            createdAt: timestamp,
            category:
              act.feedbackCategory === 'idea' || act.feedbackCategory === 'ux'
                ? act.feedbackCategory
                : 'bug',
            title: safeTitle,
            details: act.detailedExplanation || rawText,
            screen: currentScreenLabel,
            projectName: activeProject?.name || target.name,
            buildCommit: buildCommitStr,
            status: 'open'
          };
          const nextFeedback = [feedbackEntry, ...appFeedbackLogRef.current];
          appFeedbackLogRef.current = nextFeedback;
          setAppFeedbackLog(nextFeedback);
          void saveAppFeedbackLog(nextFeedback);

          const undoFn = () => {
            const reverted = appFeedbackLogRef.current.filter((e) => e.id !== feedbackEntry.id);
            appFeedbackLogRef.current = reverted;
            setAppFeedbackLog(reverted);
            void saveAppFeedbackLog(reverted);
          };
          actionUndoRegistryRef.current.set(registryKey, undoFn);
          latestUndoToast = {
            message: `App-Feedback „${feedbackEntry.title}“ notiert`,
            undo: undoFn
          };

          executedActions.push({
            actionId,
            actionType: 'LOG_APP_FEEDBACK',
            targetProjectId: target.id,
            targetProjectName: 'Fehler & Ideen',
            targetSubTab: 'feedback',
            targetItemId: feedbackEntry.id,
            shortCheckableTitle: feedbackEntry.title,
            detailedExplanation: feedbackEntry.details,
            changeFooterNote: safeNote,
            feedbackCategory: feedbackEntry.category,
            undone: false
          });
          return;
        }

        if (actionType === 'UPSERT_INVENTORY_ITEM') {
          const prevInventorySnapshot = [...inventoryItemsRef.current];
          const rawName = (act.inventoryName || act.shortCheckableTitle || rawText).trim();
          const invMode = act.inventoryMode === 'delta' ? 'delta' : 'set';
          const rawQty =
            typeof act.inventoryQuantity === 'number' && Number.isFinite(act.inventoryQuantity)
              ? act.inventoryQuantity
              : 1;
          const existingMatch = findBestInventoryMatch(prevInventorySnapshot, {
            id: act.targetItemId,
            name: rawName,
            preferredProjectId: target.id
          });
          // Neues ohne genanntes Projekt gehört zum Verkaufswagen, egal was gerade offen ist
          const spoken = rawText.toLowerCase();
          const targetNamed = target.name
            .toLowerCase()
            .split(/[^a-zäöüß0-9]+/)
            .some((word) => word.length >= 4 && spoken.includes(word));
          const resolvedProjectId =
            invMode === 'delta' && existingMatch
              ? existingMatch.projectId
              : targetNamed
                ? target.id
                : pickInventoryProject(nextProjects)?.id || target.id;
          const upsertRes = upsertInventoryByName(prevInventorySnapshot, {
            id: existingMatch?.id,
            name: existingMatch?.name || rawName,
            quantity: rawQty,
            unit: act.inventoryUnit,
            mode: invMode,
            minQuantity: act.inventoryMinQuantity,
            projectId: resolvedProjectId,
            category: act.inventoryCategory,
            notes: act.inventoryNotes
          });
          handleUpdateInventoryItems(upsertRes.nextItems);

          const undoFn = () => {
            handleUpdateInventoryItems(prevInventorySnapshot);
          };
          actionUndoRegistryRef.current.set(registryKey, undoFn);
          latestUndoToast = {
            message: `Bestand „${upsertRes.item.name}“: ${upsertRes.item.quantity} ${upsertRes.item.unit}`,
            undo: undoFn
          };

          const matchedProj =
            nextProjects.find((p) => p.id === upsertRes.item.projectId) || target;
          executedActions.push({
            actionId,
            actionType: 'UPSERT_INVENTORY_ITEM',
            targetProjectId: matchedProj.id,
            targetProjectName: matchedProj.name,
            targetSubTab: 'inventory',
            targetItemId: upsertRes.item.id,
            shortCheckableTitle: enforceMaxSixWords(
              `${upsertRes.item.name} (${upsertRes.item.quantity} ${upsertRes.item.unit})`,
              upsertRes.item.name
            ),
            detailedExplanation: act.detailedExplanation || rawText,
            quantityOrMeasure: `${upsertRes.item.quantity} ${upsertRes.item.unit}`,
            changeFooterNote: safeNote,
            undone: false
          });
          return;
        }

        if (actionType === 'DELETE_INVENTORY_ITEM') {
          const prevInventorySnapshot = [...inventoryItemsRef.current];
          const queryName = (act.inventoryName || act.shortCheckableTitle || rawText).trim();
          const match = findBestInventoryMatch(prevInventorySnapshot, {
            id: act.targetItemId,
            name: queryName,
            preferredProjectId: target.id
          });
          if (!match) {
            overrideReplyText = 'Diesen Artikel habe ich im Bestand nicht gefunden.';
            overrideSpokenText = overrideReplyText;
            return;
          }
          handleUpdateInventoryItems(
            prevInventorySnapshot.filter((it) => it.id !== match.id)
          );
          const undoFn = () => {
            handleUpdateInventoryItems(prevInventorySnapshot);
          };
          actionUndoRegistryRef.current.set(registryKey, undoFn);
          latestUndoToast = {
            message: `Bestand „${match.name}“ gelöscht`,
            undo: undoFn
          };

          const matchedProj = nextProjects.find((p) => p.id === match.projectId) || target;
          executedActions.push({
            actionId,
            actionType: 'DELETE_INVENTORY_ITEM',
            targetProjectId: matchedProj.id,
            targetProjectName: matchedProj.name,
            targetSubTab: 'inventory',
            targetItemId: match.id,
            shortCheckableTitle: enforceMaxSixWords(
              `Gelöscht: ${match.name}`,
              'Bestand gelöscht'
            ),
            detailedExplanation: act.detailedExplanation || rawText,
            changeFooterNote: safeNote,
            undone: false
          });
          return;
        }

        if (actionType === 'SET_COMPANION_MODE') {
          const nextMode: CompanionOperatingMode =
            act.companionMode === 'feierabend' ? 'feierabend' : 'workshop';
          let nextQuietIso: string | undefined;
          if (typeof act.quietHours === 'number' && Number.isFinite(act.quietHours) && act.quietHours > 0) {
            nextQuietIso = new Date(Date.now() + act.quietHours * 3600_000).toISOString();
          } else if (
            typeof act.quietUntilHour === 'number' &&
            Number.isFinite(act.quietUntilHour) &&
            act.quietUntilHour >= 0 &&
            act.quietUntilHour <= 23
          ) {
            const targetDt = new Date();
            if (targetDt.getHours() >= act.quietUntilHour) {
              targetDt.setDate(targetDt.getDate() + 1);
            }
            targetDt.setHours(Math.floor(act.quietUntilHour), 0, 0, 0);
            nextQuietIso = targetDt.toISOString();
          }

          const prevSnapshot = {
            companionMode: prefs.companionMode || ('workshop' as CompanionOperatingMode),
            quietUntilIso: prefs.quietUntilIso || ''
          };
          handleUpdatePrefs({
            companionMode: nextMode,
            ...(nextQuietIso !== undefined ? { quietUntilIso: nextQuietIso } : {})
          });

          const undoFn = () => {
            handleUpdatePrefs(prevSnapshot);
          };
          actionUndoRegistryRef.current.set(registryKey, undoFn);
          const modeLabel =
            nextMode === 'feierabend'
              ? 'Feierabend'
              : 'Arbeit';
          latestUndoToast = {
            message: `Modus „${modeLabel}“ aktiviert`,
            undo: undoFn
          };

          executedActions.push({
            actionId,
            actionType: 'SET_COMPANION_MODE',
            targetProjectId: target.id,
            targetProjectName: activeBrandMeta.companionName,
            targetSubTab: 'companion',
            targetItemId: `mode-${nextMode}`,
            shortCheckableTitle: `Modus: ${modeLabel}`,
            detailedExplanation: act.detailedExplanation || rawText,
            changeFooterNote: safeNote,
            undone: false
          });
          return;
        }

        if (actionType === 'SAVE_COMPANION_RULE') {
          const prevRules = [...companionRulesRef.current];
          const cleanRuleText = (
            act.ruleText ||
            act.detailedExplanation ||
            act.shortCheckableTitle ||
            rawText
          ).trim();
          const ruleScope: CompanionRule['scope'] =
            act.ruleScope === 'workshop' ||
              act.ruleScope === 'feierabend'
              ? act.ruleScope
              : 'always';
          const newRule: CompanionRule = {
            id: `rule-${Date.now()}-${idx}`,
            text: cleanRuleText,
            scope: ruleScope,
            enabled: true,
            createdAt: nowIso
          };
          handleUpdateCompanionRules([newRule, ...prevRules]);
          const undoFn = () => {
            handleUpdateCompanionRules(prevRules);
          };
          actionUndoRegistryRef.current.set(registryKey, undoFn);
          latestUndoToast = {
            message: `Regel gemerkt`,
            undo: undoFn
          };

          executedActions.push({
            actionId,
            actionType: 'SAVE_COMPANION_RULE',
            targetProjectId: target.id,
            targetProjectName: 'Regel',
            targetSubTab: 'companion',
            targetItemId: newRule.id,
            shortCheckableTitle: enforceMaxSixWords(cleanRuleText, 'Regel gemerkt'),
            detailedExplanation: cleanRuleText,
            changeFooterNote: safeNote,
            undone: false
          });
          return;
        }

        if (actionType === 'DELETE_COMPANION_RULE') {
          const prevRules = [...companionRulesRef.current];
          const query = (act.ruleQuery || act.shortCheckableTitle || rawText)
            .toLowerCase()
            .trim();
          const matchedRule =
            (act.targetItemId && prevRules.find((r) => r.id === act.targetItemId)) ||
            prevRules.find((r) => r.text.toLowerCase().includes(query)) ||
            prevRules.find((r) => query.includes(r.text.toLowerCase()));
          if (!matchedRule) {
            overrideReplyText = 'Keine passende Regel zum Löschen gefunden.';
            overrideSpokenText = overrideReplyText;
            return;
          }
          handleUpdateCompanionRules(prevRules.filter((r) => r.id !== matchedRule.id));
          const undoFn = () => {
            handleUpdateCompanionRules(prevRules);
          };
          actionUndoRegistryRef.current.set(registryKey, undoFn);
          latestUndoToast = {
            message: `Regel gelöscht`,
            undo: undoFn
          };

          executedActions.push({
            actionId,
            actionType: 'DELETE_COMPANION_RULE',
            targetProjectId: target.id,
            targetProjectName: 'Regel',
            targetSubTab: 'companion',
            targetItemId: matchedRule.id,
            shortCheckableTitle: enforceMaxSixWords(
              `Gelöscht: ${matchedRule.text}`,
              'Regel gelöscht'
            ),
            detailedExplanation: matchedRule.text,
            changeFooterNote: safeNote,
            undone: false
          });
          return;
        }

        if (actionType === 'OPEN_ITEM') {
          const ziel = listOpenTargets(nextProjects).find((z) => z.id === act.targetItemId);
          if (!ziel) {
            overrideReplyText = 'Den Eintrag finde ich nicht. Sag mir bitte den Titel.';
            overrideSpokenText = overrideReplyText;
            return;
          }
          overrideReplyText = `„${ziel.titel}“ ist offen.`;
          overrideSpokenText = overrideReplyText;
          openAfterwards = () => openTarget(ziel);
          return;
        }

        // Ein Termin nur für einen Tag bleibt einer, auch wenn Gisela ihn für die Grundwoche hält
        const wantedBlockId = act.targetItemId || act.blockId;
        const onceEntry =
          actionType === 'UPSERT_WEEKLY_BLOCK' && !weeklyPlanBlocksRef.current.some((b) => b.id === wantedBlockId)
            ? weekChangesRef.current.find((c) => c.kind === 'extra' && c.block?.id === wantedBlockId)
            : undefined;

        if (actionType === 'UPSERT_WEEKLY_BLOCK' && !onceEntry) {
          const prevBlocksSnapshot = [...weeklyPlanBlocksRef.current];
          const spokenWeekday = parseWeekdayToken(String(act.weeklyWeekday || ''));
          const spokenTitle = (act.weeklyTitle || '').trim().toLowerCase();
          const known =
            prevBlocksSnapshot.find((b) => b.id === wantedBlockId) ||
            prevBlocksSnapshot.find(
              (b) => Boolean(spokenTitle) && b.weekday === spokenWeekday && b.title.trim().toLowerCase() === spokenTitle
            );
          const weekdayId: WeekdayId = spokenWeekday || known?.weekday || 'mon';
          const blockTitle = (
            act.weeklyTitle ||
            known?.title ||
            act.shortCheckableTitle ||
            'Wochenblock'
          ).trim();
          const resolvedProjId =
            act.weeklyProjectId && nextProjects.some((p) => p.id === act.weeklyProjectId)
              ? act.weeklyProjectId
              : undefined;
          const resolvedMode: CompanionOperatingMode | undefined =
            act.weeklyTargetMode === 'workshop' ||
              act.weeklyTargetMode === 'feierabend'
              ? act.weeklyTargetMode
              : undefined;
          const startTime = cleanClockTime(act.weeklyStartTime || undefined) || known?.startTime || '09:00';
          // Was nicht genannt wurde, bleibt bei einem vorhandenen Block, wie es war
          const res = upsertWeeklyBlock(prevBlocksSnapshot, {
            // Gisela nennt die vorhandene ID manchmal „blockId“
            id: known?.id || wantedBlockId,
            weekday: weekdayId,
            startTime,
            endTime:
              cleanClockTime(act.weeklyEndTime || undefined) ||
              (known ? shiftEnd(known.startTime, known.endTime, startTime) : '17:00'),
            title: blockTitle,
            projectId: resolvedProjId ?? known?.projectId,
            targetMode: resolvedMode ?? known?.targetMode,
            autoQuiet: act.weeklyAutoQuiet ?? Boolean(known?.autoQuiet),
            notes: act.weeklyNotes ?? known?.notes,
            theme: act.weeklyTheme ?? known?.theme,
            leadMinutes: act.weeklyLeadMinutes ?? known?.leadMinutes,
            takeAlong: act.weeklyTakeAlong ?? known?.takeAlong,
            isPrivate: act.weeklyPrivate ?? known?.isPrivate,
            everyTwoWeeks: act.weeklyEveryTwoWeeks ?? known?.everyTwoWeeks,
            rhythmStart: parseDateKey(act.dateIso)
              ? act.dateIso
              : known?.rhythmStart || toDateKey(new Date())
          });
          savedDates.push(
            `${res.block.everyTwoWeeks ? 'Alle zwei Wochen am' : 'Jeden'} ${getWeekdayLabel(res.block.weekday, true)} ${res.block.startTime}–${res.block.endTime}: ${res.block.title}.`
          );
          handleUpdateWeeklyPlanBlocks(res.nextBlocks);

          const savedBlockId = res.block.id;
          const prevBlockCopy = res.previousBlock;
          const undoFn = () => {
            const cur = weeklyPlanBlocksRef.current;
            if (res.action === 'updated' && prevBlockCopy) {
              handleUpdateWeeklyPlanBlocks(
                cur.map((b) => (b.id === savedBlockId ? prevBlockCopy : b))
              );
            } else {
              handleUpdateWeeklyPlanBlocks(cur.filter((b) => b.id !== savedBlockId));
            }
          };
          actionUndoRegistryRef.current.set(registryKey, undoFn);
          latestUndoToast = {
            message: `Grundwoche: ${getWeekdayLabel(res.block.weekday)} ${res.block.startTime}–${res.block.endTime}`,
            undo: undoFn
          };

          executedActions.push({
            actionId,
            actionType: 'UPSERT_WEEKLY_BLOCK',
            targetProjectId: resolvedProjId || target.id,
            targetProjectName: 'Grundwoche',
            targetSubTab: 'weekly-plan',
            targetItemId: res.block.id,
            shortCheckableTitle: enforceMaxSixWords(
              `${getWeekdayLabel(res.block.weekday)} ${res.block.startTime}: ${res.block.title}`,
              res.block.title
            ),
            detailedExplanation: act.detailedExplanation || rawText,
            quantityOrMeasure: `${res.block.startTime}–${res.block.endTime}`,
            changeFooterNote: safeNote,
            undone: false
          });
          return;
        }

        if (actionType === 'CHANGE_DAY' || onceEntry) {
          const dayKind = onceEntry ? 'set' : act.dayChange;
          const dayIso = onceEntry ? onceEntry.date : act.dateIso;
          const before = weekChangesRef.current;
          const isPast = Boolean(dayIso) && String(dayIso) < toDateKey(new Date());
          const result = isPast
            ? null
            : applyDayChange(
                weeklyPlanBlocksRef.current,
                before,
                {
                  dateIso: dayIso,
                  kind: dayKind,
                  blockId: act.blockId || act.targetItemId,
                  query: act.weeklyQuery,
                  startTime: act.weeklyStartTime || act.startTime,
                  endTime: act.weeklyEndTime || act.endTime,
                  title: act.weeklyTitle || (dayKind === 'set' ? act.title : undefined),
                  projectId: nextProjects.some((p) => p.id === act.weeklyProjectId)
                    ? act.weeklyProjectId
                    : undefined,
                  theme: act.weeklyTheme,
                  leadMinutes: act.weeklyLeadMinutes,
                  takeAlong: act.weeklyTakeAlong,
                  isPrivate: act.weeklyPrivate
                },
                new Date()
              );
          if (!result) {
            overrideReplyText = 'Den Tag oder Eintrag habe ich nicht gefunden. Es ist alles so wie vorher.';
            overrideSpokenText = overrideReplyText;
            return;
          }
          handleUpdateWeekChanges(result.changes);
          const changedDate = result.dateKey;
          // Gesagt wird, was wirklich im Plan steht, nicht was sich Gisela vorgenommen hat
          if (dayKind === 'set') savedDates.push(result.message);
          const undoFn = () =>
            handleUpdateWeekChanges([
              ...weekChangesRef.current.filter((c) => c.date !== changedDate),
              ...before.filter((c) => c.date === changedDate)
            ]);
          actionUndoRegistryRef.current.set(registryKey, undoFn);
          latestUndoToast = { message: result.message, undo: undoFn };
          executedActions.push({
            actionId,
            actionType: 'CHANGE_DAY',
            targetProjectId: target.id,
            targetProjectName: 'Diese Woche',
            targetSubTab: 'weekly-plan',
            targetItemId: String(changedDate),
            shortCheckableTitle: result.message,
            detailedExplanation: act.detailedExplanation || rawText,
            changeFooterNote: safeNote,
            undone: false
          });
          return;
        }

        if (actionType === 'DELETE_WEEKLY_BLOCK') {
          const prevBlocksSnapshot = [...weeklyPlanBlocksRef.current];
          const weekdayFilter = act.weeklyWeekday
            ? parseWeekdayToken(String(act.weeklyWeekday)) || undefined
            : undefined;
          const delRes = deleteWeeklyBlock(prevBlocksSnapshot, {
            blockId: act.blockId,
            id: act.targetItemId,
            weekday: weekdayFilter,
            startTime: act.weeklyStartTime || act.startTime,
            endTime: act.weeklyEndTime || act.endTime,
            query: act.weeklyQuery || act.weeklyTitle || act.shortCheckableTitle || ''
          });
          if (!delRes.removed) {
            const rawDirect = String(plan.directAnswer || '').trim();
            const rawSpoken = String(plan.spokenFeedback || '').trim();
            const claimsDeletion = /(?:entfernt|gelöscht|gestrichen)/i.test(
              `${rawDirect} ${rawSpoken}`
            );
            const isNormalConversation =
              !claimsDeletion &&
              Boolean(rawDirect || rawSpoken) &&
              Boolean(
                plan.isQuestion || !/\b(?:lösche|entferne|streiche)\b/i.test(rawText)
              );
            if (!isNormalConversation) {
              overrideReplyText = 'Keinen passenden Wochenblock zum Löschen gefunden.';
              overrideSpokenText = overrideReplyText;
            }
            return;
          }
          handleUpdateWeeklyPlanBlocks(delRes.nextBlocks);
          const removedBlock = delRes.removed;
          const undoFn = () => {
            const cur = weeklyPlanBlocksRef.current;
            if (!cur.some((b) => b.id === removedBlock.id)) {
              handleUpdateWeeklyPlanBlocks([...cur, removedBlock]);
            }
          };
          actionUndoRegistryRef.current.set(registryKey, undoFn);
          latestUndoToast = {
            message: `Wochenblock „${removedBlock.title}“ gelöscht`,
            undo: undoFn
          };

          executedActions.push({
            actionId,
            actionType: 'DELETE_WEEKLY_BLOCK',
            targetProjectId: removedBlock.projectId || target.id,
            targetProjectName: 'Grundwoche',
            targetSubTab: 'weekly-plan',
            targetItemId: removedBlock.id,
            shortCheckableTitle: enforceMaxSixWords(
              `Gelöscht: ${removedBlock.title}`,
              'Block gelöscht'
            ),
            detailedExplanation: removedBlock.title,
            changeFooterNote: safeNote,
            undone: false
          });
          return;
        }

        if (actionType === 'DELETE_CART_ITEM') {
          const match = findBestItemMatch(
            nextProjects,
            (p) => p.cart,
            target.id,
            act.targetItemId,
            act.shortCheckableTitle || rawText
          );
          if (match.status === 'ambiguous') {
            const candNames = match.candidates
              .slice(0, 3)
              .map((c) => c.item.title)
              .join(', ');
            overrideNeedsClarification = true;
            overrideExpectFollowUp = true;
            overrideReplyText = `Mehrere Einkaufsartikel gefunden (${candNames}). Welchen genau soll ich löschen?`;
            overrideSpokenText = overrideReplyText;
            return;
          }
          if (match.status === 'none') {
            overrideReplyText = 'Diesen Artikel habe ich auf der Einkaufsliste nicht gefunden.';
            overrideSpokenText = overrideReplyText;
            return;
          }

          const { project: matchedProj, item: removedItem, index: removedIdx } = match;
          matchedProj.cart = matchedProj.cart.filter((c) => c.id !== removedItem.id);
          didMutateProjects = true;
          if (idx === 0) {
            firstTargetProjectId = matchedProj.id;
            shouldSwitchProjectView = true;
          }

          const undoFn = () => {
            setState((prev) => ({
              ...prev,
              projects: prev.projects.map((p) => {
                if (p.id !== matchedProj.id) return p;
                const withoutDup = p.cart.filter((c) => c.id !== removedItem.id);
                const insertAt = Math.min(removedIdx, withoutDup.length);
                return {
                  ...p,
                  cart: [
                    ...withoutDup.slice(0, insertAt),
                    removedItem,
                    ...withoutDup.slice(insertAt)
                  ]
                };
              })
            }));
          };
          actionUndoRegistryRef.current.set(registryKey, undoFn);
          latestUndoToast = {
            message: `„${removedItem.title}“ gelöscht`,
            undo: undoFn
          };

          executedActions.push({
            actionId,
            actionType: 'DELETE_CART_ITEM',
            targetProjectId: matchedProj.id,
            targetProjectName: matchedProj.name,
            targetSubTab: 'cart',
            targetItemId: removedItem.id,
            shortCheckableTitle: enforceMaxSixWords(
              `Gelöscht: ${removedItem.title}`,
              'Artikel gelöscht'
            ),
            detailedExplanation: act.detailedExplanation,
            changeFooterNote: safeNote,
            undone: false
          });
          return;
        }

        if (actionType === 'CLEAR_BOUGHT_CART_ITEMS') {
          // „Wocheneinkauf“ gesagt: nur den räumen, nicht die Liste des privaten Projekts
          const weekOnly =
            /wocheneinkauf/i.test(rawText) ||
            (pendingBulkClearRef.current?.weekOnly === true &&
              Date.now() - pendingBulkClearRef.current.createdAt < 60000);
          const isCleared = (c: CartItem) => c.completed && (!weekOnly || isWeekItem(c));
          const targetBought = target.cart.filter(isCleared);
          const scopeProjects =
            targetBought.length > 0
              ? [target]
              : nextProjects.filter((p) => !p.archived && p.cart.some(isCleared));
          const boughtTotal = scopeProjects.reduce(
            (sum, p) => sum + p.cart.filter(isCleared).length,
            0
          );
          if (boughtTotal === 0) {
            overrideReplyText = 'Es sind aktuell keine abgehakten Einkaufsartikel zum Leeren vorhanden.';
            overrideSpokenText = overrideReplyText;
            return;
          }

          const isConfirmed =
            Boolean(act.confirmed) ||
            Boolean(
              pendingBulkClearRef.current &&
              Date.now() - pendingBulkClearRef.current.createdAt < 60000 &&
              /^(ja|ok|okay|bestätig|löschen|leeren|mach|weg\s*damit|bitte)/i.test(
                rawText.trim()
              )
            );

          if (!isConfirmed) {
            pendingBulkClearRef.current = {
              projectId: targetBought.length > 0 ? target.id : undefined,
              count: boughtTotal,
              weekOnly,
              createdAt: Date.now()
            };
            overrideNeedsClarification = true;
            overrideExpectFollowUp = true;
            overrideReplyText = `Soll ich ${boughtTotal} erledigte Einkaufsartikel wirklich entfernen?`;
            overrideSpokenText = `Soll ich die ${boughtTotal} abgehakten Artikel wirklich entfernen?`;
            executedActions.push({
              actionId,
              actionType: 'CLEAR_BOUGHT_CART_ITEMS',
              targetProjectId: target.id,
              targetProjectName:
                weekOnly
                  ? 'Wocheneinkauf'
                  : scopeProjects.length === 1
                    ? scopeProjects[0].name
                    : 'Alle Projekte',
              targetSubTab: 'cart',
              targetItemId: `pending-clear-${Date.now()}`,
              shortCheckableTitle: `${boughtTotal} erledigte Artikel leeren?`,
              detailedExplanation: 'Sammel-Löschung wartet auf Bestätigung.',
              changeFooterNote: 'Bestätigung nötig',
              confirmationPending: true,
              pendingConfirmCount: boughtTotal,
              undone: false
            });
            return;
          }

          pendingBulkClearRef.current = null;
          const removedByProject = new Map<string, CartItem[]>();
          scopeProjects.forEach((p) => {
            const removed = p.cart.filter(isCleared);
            if (removed.length > 0) {
              removedByProject.set(p.id, removed);
              p.cart = p.cart.filter((c) => !isCleared(c));
            }
          });
          didMutateProjects = true;
          if (idx === 0) {
            firstTargetProjectId = scopeProjects[0].id;
            shouldSwitchProjectView = true;
          }

          const undoFn = () => {
            setState((prev) => ({
              ...prev,
              projects: prev.projects.map((p) => {
                const restore = removedByProject.get(p.id);
                if (!restore || restore.length === 0) return p;
                const existingIds = new Set(p.cart.map((c) => c.id));
                return {
                  ...p,
                  cart: [...p.cart, ...restore.filter((r) => !existingIds.has(r.id))]
                };
              })
            }));
          };
          actionUndoRegistryRef.current.set(registryKey, undoFn);
          latestUndoToast = {
            message: `${boughtTotal} abgehakte Artikel geleert`,
            undo: undoFn
          };

          executedActions.push({
            actionId,
            actionType: 'CLEAR_BOUGHT_CART_ITEMS',
            targetProjectId: scopeProjects[0].id,
            targetProjectName:
              scopeProjects.length === 1 ? scopeProjects[0].name : 'Alle Projekte',
            targetSubTab: 'cart',
            targetItemId: `cleared-${Date.now()}`,
            shortCheckableTitle: `${boughtTotal} Artikel geleert`,
            detailedExplanation: act.detailedExplanation,
            changeFooterNote: safeNote,
            undone: false
          });
          return;
        }

        if (actionType === 'DELETE_TASK') {
          const match = findBestItemMatch(
            nextProjects,
            (p) => p.tasks,
            target.id,
            act.targetItemId,
            act.shortCheckableTitle || rawText
          );
          if (match.status === 'ambiguous') {
            const candNames = match.candidates
              .slice(0, 3)
              .map((c) => c.item.title)
              .join(', ');
            overrideNeedsClarification = true;
            overrideExpectFollowUp = true;
            overrideReplyText = `Mehrere passende Aufgaben gefunden (${candNames}). Welche genau soll ich löschen?`;
            overrideSpokenText = overrideReplyText;
            return;
          }
          if (match.status === 'none') {
            overrideReplyText = 'Ich habe keine passende Aufgabe zum Löschen gefunden.';
            overrideSpokenText = overrideReplyText;
            return;
          }

          const { project: matchedProj, item: removedTask, index: removedIdx } = match;
          matchedProj.tasks = matchedProj.tasks.filter((t) => t.id !== removedTask.id);
          didMutateProjects = true;
          if (idx === 0) {
            firstTargetProjectId = matchedProj.id;
            shouldSwitchProjectView = true;
          }

          const undoFn = () => {
            setState((prev) => ({
              ...prev,
              projects: prev.projects.map((p) => {
                if (p.id !== matchedProj.id) return p;
                const withoutDup = p.tasks.filter((t) => t.id !== removedTask.id);
                const insertAt = Math.min(removedIdx, withoutDup.length);
                return {
                  ...p,
                  tasks: [
                    ...withoutDup.slice(0, insertAt),
                    removedTask,
                    ...withoutDup.slice(insertAt)
                  ]
                };
              })
            }));
          };
          actionUndoRegistryRef.current.set(registryKey, undoFn);
          latestUndoToast = {
            message: `Aufgabe „${removedTask.title}“ gelöscht`,
            undo: undoFn
          };

          executedActions.push({
            actionId,
            actionType: 'DELETE_TASK',
            targetProjectId: matchedProj.id,
            targetProjectName: matchedProj.name,
            targetSubTab: 'tasks',
            targetItemId: removedTask.id,
            shortCheckableTitle: enforceMaxSixWords(
              `Gelöscht: ${removedTask.title}`,
              'Aufgabe gelöscht'
            ),
            detailedExplanation: act.detailedExplanation,
            changeFooterNote: safeNote,
            undone: false
          });
          return;
        }

        if (actionType === 'MOVE_TASK') {
          const match = findBestItemMatch(
            nextProjects,
            (p) => p.tasks,
            target.id,
            act.targetItemId,
            act.shortCheckableTitle || rawText
          );
          if (match.status !== 'matched') {
            overrideReplyText =
              match.status === 'ambiguous'
                ? 'Mehrere passende Aufgaben gefunden – welche soll verschoben werden?'
                : 'Ich habe keine passende Aufgabe zum Verschieben gefunden.';
            overrideSpokenText = overrideReplyText;
            if (match.status === 'ambiguous') {
              overrideNeedsClarification = true;
              overrideExpectFollowUp = true;
            }
            return;
          }
          const { project: fromProj, item: taskToMove, index: fromIdx } = match;
          const destProj =
            (act.destinationProjectId &&
              nextProjects.find((p) => !p.archived && p.id === act.destinationProjectId)) ||
            (target.id !== fromProj.id ? target : undefined);
          if (!destProj || destProj.id === fromProj.id) {
            overrideNeedsClarification = true;
            overrideExpectFollowUp = true;
            overrideReplyText = 'In welches Zielprojekt soll ich diese Aufgabe verschieben?';
            overrideSpokenText = overrideReplyText;
            return;
          }

          const movedTask: TaskItem = {
            ...taskToMove,
            lastModified: timestamp,
            updatedAt: nowIso,
            changeReason: `Verschoben nach ${destProj.name}`,
            changeLog: appendChangeLogEntry(taskToMove.changeLog, {
              at: nowIso,
              actor: 'ai',
              summary: `Verschoben nach ${destProj.name}`
            })
          };
          fromProj.tasks = fromProj.tasks.filter((t) => t.id !== taskToMove.id);
          destProj.tasks.unshift(movedTask);
          didMutateProjects = true;
          if (idx === 0) {
            firstTargetProjectId = destProj.id;
            shouldSwitchProjectView = true;
          }

          const undoFn = () => {
            setState((prev) => ({
              ...prev,
              projects: prev.projects.map((p) => {
                if (p.id === destProj.id) {
                  return { ...p, tasks: p.tasks.filter((t) => t.id !== taskToMove.id) };
                }
                if (p.id === fromProj.id) {
                  const withoutDup = p.tasks.filter((t) => t.id !== taskToMove.id);
                  const insertAt = Math.min(fromIdx, withoutDup.length);
                  return {
                    ...p,
                    tasks: [
                      ...withoutDup.slice(0, insertAt),
                      taskToMove,
                      ...withoutDup.slice(insertAt)
                    ]
                  };
                }
                return p;
              })
            }));
          };
          actionUndoRegistryRef.current.set(registryKey, undoFn);
          latestUndoToast = {
            message: `„${taskToMove.title}“ → ${destProj.name}`,
            undo: undoFn
          };

          executedActions.push({
            actionId,
            actionType: 'MOVE_TASK',
            targetProjectId: destProj.id,
            targetProjectName: destProj.name,
            targetSubTab: 'tasks',
            targetItemId: taskToMove.id,
            destinationProjectId: destProj.id,
            shortCheckableTitle: enforceMaxSixWords(
              `Verschoben: ${taskToMove.title}`,
              taskToMove.title
            ),
            detailedExplanation: act.detailedExplanation,
            changeFooterNote: safeNote,
            undone: false
          });
          return;
        }

        if (actionType === 'UPDATE_TASK' || actionType === 'CHECK_OFF_TASK') {
          const match = findBestItemMatch(
            nextProjects,
            (p) => p.tasks,
            target.id,
            act.targetItemId,
            act.shortCheckableTitle || rawText
          );
          if (match.status === 'ambiguous') {
            const candNames = match.candidates
              .slice(0, 3)
              .map((c) => c.item.title)
              .join(', ');
            overrideNeedsClarification = true;
            overrideExpectFollowUp = true;
            overrideReplyText = `Mehrere Aufgaben passen (${candNames}). Welche genau meinst du?`;
            overrideSpokenText = overrideReplyText;
            return;
          }
          if (match.status === 'matched') {
            const { project: matchedProj, item: prevTask } = match;
            const nextCompleted =
              actionType === 'CHECK_OFF_TASK'
                ? true
                : typeof act.completed === 'boolean'
                  ? act.completed
                  : prevTask.completed;
            const summaryNote =
              actionType === 'CHECK_OFF_TASK'
                ? 'Per Sprache abgehakt'
                : safeNote || 'Per Sprache aktualisiert';
            const updatedTask: TaskItem = {
              ...prevTask,
              ...(actionType === 'UPDATE_TASK' &&
                act.shortCheckableTitle &&
                safeTitle !== 'Neuer Punkt' &&
                safeTitle !== 'Neuer Eintrag'
                ? { title: safeTitle }
                : {}),
              ...(actionType === 'UPDATE_TASK' && act.priority ? { priority: act.priority } : {}),
              ...(actionType === 'UPDATE_TASK' &&
                typeof act.estimatedMinutes === 'number' &&
                act.estimatedMinutes > 0
                ? { estimatedMinutes: act.estimatedMinutes }
                : {}),
              ...(actionType === 'UPDATE_TASK' && act.assemblyGroup
                ? { assemblyGroup: act.assemblyGroup }
                : {}),
              ...(actionType === 'UPDATE_TASK' && act.reminderAt
                ? {
                  reminderAt: act.reminderAt === 'none' ? '' : act.reminderAt,
                  reminderRecurrence: act.reminderRecurrence || 'none',
                  lastReminderFiredAt: undefined,
                  lastShoulderTapStage: 0
                }
                : {}),
              completed: nextCompleted,
              completedAt: nextCompleted ? prevTask.completedAt || nowIso : undefined,
              ...(act.planTask ? resolveTaskPlan(act.planTask, new Date()) : {}),
              aiTouched: true,
              lastModified: timestamp,
              updatedAt: nowIso,
              changeReason: summaryNote,
              changeLog: appendChangeLogEntry(prevTask.changeLog, {
                at: nowIso,
                actor: 'ai',
                summary: summaryNote
              })
            };
            matchedProj.tasks = matchedProj.tasks.map((t) =>
              t.id === prevTask.id ? updatedTask : t
            );
            didMutateProjects = true;
            if (idx === 0) {
              firstTargetProjectId = matchedProj.id;
              shouldSwitchProjectView = true;
            }

            const undoFn = () => {
              setState((prev) => ({
                ...prev,
                projects: prev.projects.map((p) =>
                  p.id !== matchedProj.id
                    ? p
                    : {
                      ...p,
                      tasks: p.tasks.map((t) => (t.id === prevTask.id ? prevTask : t))
                    }
                )
              }));
            };
            actionUndoRegistryRef.current.set(registryKey, undoFn);
            latestUndoToast = {
              message:
                actionType === 'CHECK_OFF_TASK'
                  ? `„${prevTask.title}“ abgehakt`
                  : `„${updatedTask.title}“ aktualisiert`,
              undo: undoFn
            };

            executedActions.push({
              actionId,
              actionType: actionType === 'CHECK_OFF_TASK' ? 'CHECK_OFF_TASK' : 'UPDATE_TASK',
              targetProjectId: matchedProj.id,
              targetProjectName: matchedProj.name,
              targetSubTab: 'tasks',
              targetItemId: prevTask.id,
              shortCheckableTitle:
                actionType === 'CHECK_OFF_TASK'
                  ? enforceMaxSixWords(`Abgehakt: ${prevTask.title}`, prevTask.title)
                  : updatedTask.title,
              detailedExplanation: act.detailedExplanation,
              ...(actionType === 'UPDATE_TASK'
                ? describeReminder(act.reminderAt, act.reminderRecurrence)
                : {}),
              changeFooterNote: safeNote,
              undone: false
            });
            return;
          }

          if (actionType === 'UPDATE_TASK') {
            overrideReplyText = 'Keine passende bestehende Aufgabe zum Aktualisieren gefunden.';
            overrideSpokenText = overrideReplyText;
            return;
          }
          // Wenn CHECK_OFF_TASK ohne vorhandenen Treffer kommt, ehrlich melden statt Geister-Task anlegen
          overrideReplyText = 'Keine passende offene Aufgabe zum Abhaken gefunden.';
          overrideSpokenText = overrideReplyText;
          return;
        }

        if (idx === 0) {
          firstTargetProjectId = target.id;
          shouldSwitchProjectView = true;
        }
        didMutateProjects = true;

        // Vorhandenen Wissenseintrag ergänzen statt einen zweiten anzulegen
        const knownKnowledge =
          (actionType === 'ADD_INFO' || actionType === 'ADD_KNOWLEDGE') && act.targetItemId
            ? nextProjects
                .map((p) => ({ host: p, item: p.knowledge.find((k) => k.id === act.targetItemId) }))
                .find((hit) => Boolean(hit.item))
            : undefined;
        if (knownKnowledge?.item) {
          const { host, item: before } = knownKnowledge;
          const content = ergaenzeWissen(before.content || before.stepsText || '', act.detailedExplanation || rawText);
          host.knowledge = host.knowledge.map((k) =>
            k.id !== before.id
              ? k
              : {
                  ...before,
                  content,
                  ...(before.stepsText ? { stepsText: content } : {}),
                  lastModified: timestamp,
                  changeReason: safeNote,
                  aiTouched: true,
                  updatedAt: nowIso,
                  changeLog: appendChangeLogEntry(before.changeLog, { at: nowIso, actor: 'ai', summary: safeNote })
                }
          );
          if (idx === 0) firstTargetProjectId = host.id;
          const undoFn = () => {
            setState((prev) => ({
              ...prev,
              projects: prev.projects.map((p) =>
                p.id !== host.id
                  ? p
                  : { ...p, knowledge: (p.knowledge || []).map((k) => (k.id === before.id ? before : k)) }
              )
            }));
          };
          actionUndoRegistryRef.current.set(registryKey, undoFn);
          latestUndoToast = { message: `„${before.title}“ ergänzt`, undo: undoFn };
          executedActions.push({
            actionId,
            actionType: 'UPDATE_EXPLANATION',
            targetProjectId: host.id,
            targetProjectName: host.name,
            targetSubTab: 'knowledge',
            targetItemId: before.id,
            shortCheckableTitle: before.title,
            detailedExplanation: act.detailedExplanation,
            changeFooterNote: safeNote,
            undone: false
          });
          return;
        }

        if (actionType === 'ADD_KNOWLEDGE') {
          const kKind: KnowledgeKind = (act.knowledgeKind as KnowledgeKind) || 'info';
          const kItem: KnowledgeItem = {
            id: itemId,
            title: safeTitle,
            kind: kKind,
            content: act.detailedExplanation || rawText,
            stepsText: kKind === 'explanation' ? act.detailedExplanation || rawText : undefined,
            attachments: attachment ? [attachment] : [],
            capturedAt: nowIso,
            captureContext: `${attachment ? 'Foto' : 'Sprachnotiz'} · ${target.name}`,
            lastModified: timestamp,
            changeReason: safeNote,
            source: 'KI-Zuordnung',
            aiTouched: true,
            updatedAt: nowIso,
            changeLog: [{ at: nowIso, actor: 'ai', summary: safeNote }],
            customMeta: {}
          };
          target.knowledge.unshift(kItem);
          executedActions.push({
            actionId,
            actionType: 'ADD_KNOWLEDGE',
            targetProjectId: target.id,
            targetProjectName: target.name,
            targetSubTab: 'knowledge',
            targetItemId: itemId,
            shortCheckableTitle: safeTitle,
            detailedExplanation: act.detailedExplanation,
            changeFooterNote: safeNote,
            undone: false
          });
        } else if (actionType === 'ADD_CART_ITEM') {
          const later = act.shoppingWhen === 'later';
          const existingHost = act.targetItemId
            ? nextProjects.find((p) => p.cart.some((c) => c.id === act.targetItemId && !c.completed))
            : undefined;
          if (existingHost) {
            // Steht schon auf einer Liste: umsortieren statt doppelt anlegen
            const before = existingHost.cart.find((c) => c.id === act.targetItemId)!;
            const previousList = before.list === 'week' ? WEEK_LIST_ID : existingHost.id;
            const listId =
              act.shoppingList === 'week'
                ? WEEK_LIST_ID
                : act.shoppingList === 'project'
                  ? target.id
                  : previousList;
            const relocate = (projects: Project[], from: string, list: string, whenLater?: boolean) =>
              moveToList(projects, from, before.id, list).map((p) => ({
                ...p,
                cart: p.cart.map((c) =>
                  c.id === before.id ? { ...c, later: whenLater ? true : undefined } : c
                )
              }));
            nextProjects = relocate(
              nextProjects,
              existingHost.id,
              listId,
              act.shoppingWhen ? later : before.later
            );
            const newStore = act.shoppingStore?.trim();
            if (newStore) {
              nextProjects = nextProjects.map((p) => ({
                ...p,
                cart: p.cart.map((c) => (c.id === before.id ? { ...c, store: newStore } : c))
              }));
            }
            didMutateProjects = true;
            const host = nextProjects.find((p) => p.cart.some((c) => c.id === before.id))!;
            const undoFn = () =>
              setState((prev) => ({
                ...prev,
                projects: relocate(prev.projects, host.id, previousList, before.later)
              }));
            actionUndoRegistryRef.current.set(registryKey, undoFn);
            latestUndoToast = { message: `„${before.title}“ umsortiert`, undo: undoFn };
            executedActions.push({
              actionId,
              actionType: 'ADD_CART_ITEM',
              targetProjectId: host.id,
              targetProjectName: listId === WEEK_LIST_ID ? 'Wocheneinkauf' : host.name,
              targetSubTab: 'cart',
              targetItemId: before.id,
              shortCheckableTitle: before.title,
              detailedExplanation: act.detailedExplanation,
              quantityOrMeasure: before.quantity,
              changeFooterNote: safeNote,
              undone: false
            });
            return;
          }
          const onWeekList = act.shoppingList === 'week';
          const cartHost = (onWeekList && getWeekHost(nextProjects)) || target;
          cartHost.cart.unshift({
            id: itemId,
            title: safeTitle,
            quantity: act.quantityOrMeasure || '1x',
            price: act.estimatedPrice || '',
            completed: false,
            ...(onWeekList ? { list: 'week' as const } : {}),
            ...(later ? { later: true } : {}),
            ...(act.shoppingStore?.trim() ? { store: act.shoppingStore.trim() } : {}),
            aiTouched: true,
            lastModified: timestamp,
            changeReason: safeNote,
            source: 'KI-Zuordnung',
            procurementCheck: buildProcurementCheck(safeTitle),
            customMeta: {}
          });
          executedActions.push({
            actionId,
            actionType: 'ADD_CART_ITEM',
            targetProjectId: cartHost.id,
            targetProjectName: onWeekList ? 'Wocheneinkauf' : cartHost.name,
            targetSubTab: 'cart',
            targetItemId: itemId,
            shortCheckableTitle: safeTitle,
            detailedExplanation: act.detailedExplanation,
            quantityOrMeasure: act.quantityOrMeasure || '1x',
            changeFooterNote: safeNote,
            undone: false
          });
        } else if (actionType === 'UPDATE_EXPLANATION') {
          const existingExpMatch = findBestItemMatch(
            [target],
            (p) => (p.knowledge || []).filter((k) => k.kind === 'explanation'),
            target.id,
            act.targetItemId,
            safeTitle
          );
          if (existingExpMatch.status === 'matched') {
            const prevExp = existingExpMatch.item;
            const updatedExp: KnowledgeItem = {
              ...prevExp,
              content: act.detailedExplanation || rawText,
              stepsText: act.detailedExplanation || rawText,
              lastModified: timestamp,
              changeReason: safeNote,
              aiTouched: true,
              updatedAt: nowIso,
              changeLog: appendChangeLogEntry(prevExp.changeLog, {
                at: nowIso,
                actor: 'ai',
                summary: safeNote
              })
            };
            target.knowledge = target.knowledge.map((k) =>
              k.id === prevExp.id ? updatedExp : k
            );
            const undoFn = () => {
              setState((prev) => ({
                ...prev,
                projects: prev.projects.map((p) =>
                  p.id !== target.id
                    ? p
                    : {
                      ...p,
                      knowledge: (p.knowledge || []).map((k) =>
                        k.id === prevExp.id ? prevExp : k
                      )
                    }
                )
              }));
            };
            actionUndoRegistryRef.current.set(registryKey, undoFn);
            latestUndoToast = {
              message: `Ablauf „${prevExp.title}“ aktualisiert`,
              undo: undoFn
            };
            executedActions.push({
              actionId,
              actionType: 'UPDATE_EXPLANATION',
              targetProjectId: target.id,
              targetProjectName: target.name,
              targetSubTab: 'knowledge',
              targetItemId: prevExp.id,
              shortCheckableTitle: prevExp.title,
              detailedExplanation: act.detailedExplanation,
              changeFooterNote: safeNote,
              undone: false
            });
            return;
          }
          target.knowledge.unshift({
            id: itemId,
            title: safeTitle,
            kind: 'explanation',
            content: act.detailedExplanation || rawText,
            stepsText: act.detailedExplanation || rawText,
            attachments: [],
            capturedAt: nowIso,
            captureContext: `Sprachnotiz · ${target.name}`,
            lastModified: timestamp,
            changeReason: safeNote,
            source: 'KI-Zuordnung',
            aiTouched: true,
            updatedAt: nowIso,
            changeLog: [{ at: nowIso, actor: 'ai', summary: safeNote }],
            customMeta: {}
          });
          executedActions.push({
            actionId,
            actionType: 'UPDATE_EXPLANATION',
            targetProjectId: target.id,
            targetProjectName: target.name,
            targetSubTab: 'knowledge',
            targetItemId: itemId,
            shortCheckableTitle: safeTitle,
            detailedExplanation: act.detailedExplanation,
            changeFooterNote: safeNote,
            undone: false
          });
        } else if (actionType === 'ADD_INFO') {
          target.knowledge.unshift({
            id: itemId,
            title: safeTitle,
            kind: 'info',
            content: act.detailedExplanation || rawText,
            attachments: attachment ? [attachment] : [],
            capturedAt: nowIso,
            captureContext: `${attachment ? 'Foto' : 'Sprachnotiz'} · ${target.name}`,
            lastModified: timestamp,
            changeReason: safeNote,
            source: 'KI-Zuordnung',
            aiTouched: true,
            updatedAt: nowIso,
            changeLog: [{ at: nowIso, actor: 'ai', summary: safeNote }],
            customMeta: {}
          });
          executedActions.push({
            actionId,
            actionType: 'ADD_INFO',
            targetProjectId: target.id,
            targetProjectName: target.name,
            targetSubTab: 'knowledge',
            targetItemId: itemId,
            shortCheckableTitle: safeTitle,
            detailedExplanation: act.detailedExplanation,
            changeFooterNote: safeNote,
            undone: false
          });
        } else {
          const cleanTaskDesc =
            typeof act.detailedExplanation === 'string' &&
            act.detailedExplanation.trim() &&
            act.detailedExplanation.trim().toLowerCase() !== safeTitle.trim().toLowerCase()
              ? act.detailedExplanation.trim()
              : undefined;
          target.tasks.unshift({
            id: itemId,
            title: safeTitle,
            completed: false,
            priority: act.priority || 'Mittel',
            estimatedMinutes: act.estimatedMinutes || 0,
            dayBlock: null,
            reminderAt: act.reminderAt && act.reminderAt !== 'none' ? act.reminderAt : '',
            ...(act.reminderAt && act.reminderRecurrence
              ? { reminderRecurrence: act.reminderRecurrence }
              : {}),
            aiTouched: true,
            ...(cleanTaskDesc ? { description: cleanTaskDesc } : {}),
            capturedAt: nowIso,
            captureContext: `${attachment ? 'Foto' : 'Sprachnotiz'} · ${target.name}`,
            lastModified: timestamp,
            changeReason: safeNote,
            source: 'KI-Zuordnung',
            assemblyGroup: act.assemblyGroup,
            ...(act.planTask ? resolveTaskPlan(act.planTask, new Date()) : {}),
            updatedAt: nowIso,
            changeLog: [{ at: nowIso, actor: 'ai', summary: safeNote }],
            customMeta: {}
          });
          executedActions.push({
            actionId,
            actionType: 'ADD_TASK',
            targetProjectId: target.id,
            targetProjectName: target.name,
            targetSubTab: 'tasks',
            targetItemId: itemId,
            shortCheckableTitle: safeTitle,
            detailedExplanation: act.detailedExplanation,
            ...describeReminder(act.reminderAt, act.reminderRecurrence),
            changeFooterNote: safeNote,
            undone: false
          });
        }
      });

      if (savedDates.length > 0 && savedDates.length === executedActions.length && !overrideReplyText) {
        overrideReplyText = savedDates.join('\n');
        overrideSpokenText = savedDates.join(' ');
      }
      if (openAfterwards && !quiet) window.setTimeout(openAfterwards, 0);

      const newLog: AiLogEntry = {
        id: logId,
        timestamp,
        rawTranscript: rawText,
        rawInput: rawText,
        summary: overrideReplyText || plan.summary,
        engineUsed: engine,
        engine: engine,
        undone: false,
        actions: executedActions
      };

      setState((prev) => ({
        ...prev,
        ...(didMutateProjects ? { projects: nextProjects } : {}),
        aiLogs: [newLog, ...prev.aiLogs]
      }));

      // Im geöffneten Begleiter bietet die Bestätigungskachel das Rückgängig an
      if (latestUndoToast && !quiet && !voiceModalOpenRef.current) {
        registerExternalUndo(latestUndoToast);
      }

      if (shouldSwitchProjectView && !quiet) {
        const targetProj = nextProjects.find((p) => p.id === firstTargetProjectId);
        if (targetProj && !targetProj.archived) {
          setActiveDomain(targetProj.domain);
          setSelectedProjectId(targetProj.id);
          if (targetProj.id !== activeProject?.id) setActiveProjectTab('tasks');
        }
      }
    }

    return {
      replyText: overrideReplyText || plan.directAnswer || plan.summary,
      spokenText: overrideSpokenText || plan.spokenFeedback || plan.summary,
      needsClarification: overrideNeedsClarification,
      detectedMode: plan.detectedMode,
      expectFollowUp: overrideExpectFollowUp,
      engine,
      logId,
      actions: executedActions,
      autoUpscaledToPro,
      isErrorFallback: plan.isErrorFallback,
      errorReason: plan.errorReason,
      thoughtOutcome: decideThoughtOutcome(
        plan,
        executedActions.length,
        `${overrideSpokenText || plan.spokenFeedback || ''} ${overrideReplyText || plan.directAnswer || ''}`
      ) as ThoughtOutcome
    };
  };

  const getEffectiveDefaultProjectId = (
    contextProjectId?: string,
    noOpenProject = isHomeScreenRef.current
  ) => {
    const activeProjects = stateRef.current.projects.filter((p) => !p.archived);
    const contextProject = activeProjects.find((p) => p.id === contextProjectId);
    if (contextProject) return contextProject.id;
    // Startseite: kein Projekt ist offen, also keins still unterstellen. Ohne Hinweis gehört es zu Privat.
    if (noOpenProject) {
      const neutral = findPrivateDefaultProject(activeProjects);
      if (neutral) return neutral.id;
    }
    const defaultProjId = activeBrandMeta.defaultProjectId;
    return (!activeProject || activeProject.archived)
      ? (activeProjects.find((p) => p.id === defaultProjId)?.id || activeProjects[0]?.id || defaultProjId)
      : activeProject.id;
  };

  /** Alles, was sich per Sprache öffnen lässt */
  const listOpenTargets = (projects: Project[]): OeffnenZiel[] => [
    ...projects
      .filter((p) => !p.archived)
      .flatMap((p) => [
        { art: 'projekt' as const, projektId: p.id, id: p.id, titel: p.name },
        ...p.tasks
          .filter((t) => !t.completed)
          .map((t) => ({ art: 'aufgabe' as const, projektId: p.id, id: t.id, titel: t.title })),
        ...(p.knowledge || []).map((k) => ({ art: 'wissen' as const, projektId: p.id, id: k.id, titel: k.title })),
        ...p.cart
          .filter((c) => !c.completed)
          .map((c) => ({ art: 'einkauf' as const, projektId: p.id, id: c.id, titel: c.title }))
      ]),
    ...inventoryItemsRef.current.map((i) => ({
      art: 'bestand' as const,
      projektId: i.projectId,
      id: i.id,
      titel: i.name
    }))
  ];

  const openTarget = (ziel: OeffnenZiel) => {
    closeVoiceModal();
    const areas = { aufgabe: 'tasks', wissen: 'knowledge', einkauf: 'cart', bestand: 'inventory', projekt: 'tasks' } as const;
    handleJumpToAction({
      actionId: '',
      actionType: 'OPEN_ITEM',
      targetProjectId: ziel.projektId,
      targetSubTab: areas[ziel.art],
      targetItemId: ziel.id,
      shortCheckableTitle: ziel.titel,
      detailedExplanation: '',
      changeFooterNote: '',
      undone: false
    });
  };

  const appendNote = (reiter: NotizReiter, text: string) =>
    setState((prev) => {
      const pad = prev.notepad || LEERER_NOTIZBLOCK;
      return { ...prev, notepad: { ...pad, [reiter]: haengeAn(pad[reiter], text) } };
    });

  const tryHandleNavigationVoiceCommand = (
    rawText: string,
    attachment: Attachment | null
  ) => {
    if (attachment) return null;
    const normalizedNav = rawText.trim().toLowerCase();
    const answerLocally = (text: string) => ({
      replyText: text,
      spokenText: text,
      needsClarification: false,
      expectFollowUp: false,
      engine: 'Lokal (Navigation)',
      actions: []
    });
    if (SCHUBS_WISH_REGEX.test(normalizedNav)) {
      openSchubs();
      return answerLocally('Na dann. Eine Sache, zehn Minuten.');
    }
    const note = leseNotizWunsch(rawText);
    if (note) {
      appendNote(note.reiter, note.text);
      return answerLocally(`Steht auf dem Notizblock${note.reiter === 'privat' ? ', Reiter Privat' : ''}.`);
    }
    const page = leseSeite(rawText);
    if (page) {
      setVoiceModalOpen(false);
      if (page === 'home') handleBarTarget('today');
      else {
        setIsBackoffice(false);
        setNotepadDictate(false);
        setAppDeckOrigin(isHomeScreen ? 'home' : 'deck');
        setAppDeckState(page);
      }
      return answerLocally('Ist offen.');
    }
    const outcome = schubsRun && parseOutcome(rawText);
    if (schubsRun && outcome) return answerLocally(finishSchubs(schubsRun, outcome));
    const isExplicitOpen =
      /^(?:bitte\s+)?(?:öffne|oeffne|zeige?|mach(?:e)?(?:\s+mal)?\s+auf|gehe?\s+zu|starte)\s+/.test(
        normalizedNav
      ) ||
      /^(?:bitte\s+)?mach(?:e)?\s.+\sauf[.!]?$/.test(normalizedNav) ||
      /^(?:die\s+|den\s+|das\s+)?(?:app[\s-]?deck|apps|werkzeuge|einstellungen|zentrale|fehler\s+(?:und|&)\s+ideen|beleg[\s-]?(?:scanner|scan)|rechnungsscanner|einkauf(?:swagen|sliste)?|bestandsverwaltung|bestand|lager|wochenplan|(?:diese\s+|grund)?woche|sonntagsrunde|wochenbesprechung|wochenrunde|tagesabschluss|feierabend|tag abschließen)(?:\s+(?:öffnen|oeffnen|zeigen|machen|starten))?[.!]?$/i.test(
        normalizedNav
      );
    if (!isExplicitOpen) return null;

    // Ein bestimmter Eintrag geht vor: „Öffne die Aufgabe Einkauf planen“ meint nicht den Einkauf
    const wish = leseOeffnenWunsch(rawText);
    const wanted = wish && findeZiel(wish, listOpenTargets(stateRef.current.projects));
    const openWanted = (ziel: OeffnenZiel) => {
      openTarget(ziel);
      return answerLocally(`„${ziel.titel}“ ist offen.`);
    };
    if (wanted && (wish.art || wanted.titel.trim().toLowerCase() === wish.name)) return openWanted(wanted);

    const round = /\b(?:sonntagsrunde|wochenbesprechung|wochenrunde)\b/.test(normalizedNav)
      ? 'week-round'
      : /\b(?:tagesabschluss|feierabend|tag abschließen)\b/.test(normalizedNav)
        ? 'day-close'
        : null;
    if (round) {
      openRound(round);
      const text = round === 'week-round' ? 'Dann schauen wir auf die Woche.' : 'Kurz sortieren, dann ist Schluss.';
      return {
        replyText: text,
        spokenText: text,
        needsClarification: false,
        expectFollowUp: false,
        engine: 'Lokal (Navigation)',
        actions: []
      };
    }

    if (/\b(?:wochenplan|(?:diese\s+|grund)?woche)\b/.test(normalizedNav)) {
      setIsBackoffice(false);
      setAppDeckOrigin(isHomeScreen ? 'home' : 'deck');
      setAppDeckState('weekly-plan');
      setVoiceModalOpen(false);
      notify('Woche geöffnet.');
      return {
        replyText: 'Hier ist deine Woche.',
        spokenText: 'Wochenplan ist geöffnet.',
        needsClarification: false,
        expectFollowUp: false,
        engine: 'Lokal (Navigation)',
        actions: []
      };
    }

    if (/\b(?:bestandsverwaltung|bestand|lager)\b/.test(normalizedNav)) {
      setIsBackoffice(false);
      setAppDeckOrigin(isHomeScreen ? 'home' : 'deck');
      setAppDeckState('inventory');
      setVoiceModalOpen(false);
      notify('Bestandsverwaltung geöffnet.');
      return {
        replyText: 'Ich habe die Bestandsverwaltung für dich geöffnet.',
        spokenText: 'Bestandsverwaltung ist geöffnet.',
        needsClarification: false,
        expectFollowUp: false,
        engine: 'Lokal (Navigation)',
        actions: []
      };
    }

    if (/\b(?:einstellungen|zentrale)\b/.test(normalizedNav)) {
      setVoiceModalOpen(false);
      openBackoffice(null);
      return {
        replyText: 'Ich habe die Einstellungen geöffnet.',
        spokenText: 'Einstellungen sind geöffnet.',
        needsClarification: false,
        expectFollowUp: false,
        engine: 'Lokal (Navigation)',
        actions: []
      };
    }

    if (/\bfehler\s+(?:und|&)\s+ideen\b/.test(normalizedNav)) {
      setIsBackoffice(false);
      setAppDeckOrigin(isHomeScreen ? 'home' : 'deck');
      setAppDeckState('workshop');
      setVoiceModalOpen(false);
      return {
        replyText: 'Ich habe „Fehler & Ideen“ geöffnet.',
        spokenText: 'Fehler und Ideen ist geöffnet.',
        needsClarification: false,
        expectFollowUp: false,
        engine: 'Lokal (Navigation)',
        actions: []
      };
    }

    if (/\b(?:app[\s-]?deck|apps|werkzeuge)\b/.test(normalizedNav)) {
      setIsBackoffice(false);
      setAppDeckOrigin('deck');
      setAppDeckState('home');
      setVoiceModalOpen(false);
      notify('Werkzeuge geöffnet.');
      return {
        replyText: 'Ich habe die Werkzeuge für dich geöffnet.',
        spokenText: 'Werkzeuge sind geöffnet.',
        needsClarification: false,
        expectFollowUp: false,
        engine: 'Lokal (Navigation)',
        actions: []
      };
    }

    if (/\b(?:beleg[\s-]?(?:scanner|scan)|rechnungsscanner)\b/.test(normalizedNav)) {
      setIsBackoffice(false);
      setAppDeckOrigin(isHomeScreen ? 'home' : 'deck');
      setAppDeckState('receipt');
      setVoiceModalOpen(false);
      notify('Belegscanner geöffnet.');
      return {
        replyText: 'Beleg- & Rechnungsscanner ist geöffnet.',
        spokenText: 'Belegscanner ist geöffnet.',
        needsClarification: false,
        expectFollowUp: false,
        engine: 'Lokal (Navigation)',
        actions: []
      };
    }

    if (/\beinkauf(?:swagen|sliste)?\b/.test(normalizedNav)) {
      setIsBackoffice(false);
      setCartListId(null);
      setAppDeckOrigin(isHomeScreen ? 'home' : 'deck');
      setAppDeckState('cart');
      setVoiceModalOpen(false);
      return {
        replyText: 'Hier ist dein Einkauf.',
        spokenText: 'Einkauf ist offen.',
        needsClarification: false,
        expectFollowUp: false,
        engine: 'Lokal (Navigation)',
        actions: []
      };
    }

    return wanted ? openWanted(wanted) : null;
  };

  const handleDistributeVoiceCommand = async (
    rawText: string,
    attachment: Attachment | null,
    requestedMode?: 'flash' | 'research',
    chatHistory?: Array<{ role: 'user' | 'assistant'; text: string }>,
    options?: {
      signal?: AbortSignal;
      settings?: AiVoiceSettings;
      hintMode?: VoiceInteractionMode;
      previousMode?: VoiceInteractionMode | null;
      overrideAiMode?: 'flash' | 'research';
      thinkingDepth?: ThinkingDepth;
      targetProjectId?: string;
      /** Gesetzt, wenn der Gedanke nachträglich im Hintergrund einsortiert wird */
      capturedAt?: string;
    }
  ): Promise<CommandResult | undefined> => {
    const quiet = Boolean(options?.capturedAt);
    const noOpenProject = !options?.targetProjectId && (quiet || isHomeScreenRef.current);
    const navResult = quiet ? null : tryHandleNavigationVoiceCommand(rawText, attachment);
    if (navResult) {
      return navResult;
    }
    if (navigator.onLine === false && !attachment) {
      // Funkloch: nur die Erinnerung klappt sofort, alles andere wartet sicher im Eingang
      const reminderPlan = buildLocalReminderPlan(
        rawText,
        getEffectiveDefaultProjectId(options?.targetProjectId),
        stateRef.current.projects
      );
      if (reminderPlan) {
        return applyAiPlanToAppState(
          rawText,
          reminderPlan,
          'Lokal (Erinnerung)',
          null,
          false,
          options?.targetProjectId
        );
      }
      if (stateRef.current.userApiKey.trim()) {
        const text = describeKeptThought('network');
        return {
          replyText: text,
          spokenText: text,
          needsClarification: false,
          expectFollowUp: false,
          engine: 'Kein Netz',
          actions: [],
          isErrorFallback: true,
          errorReason: 'network',
          thoughtOutcome: 'waiting'
        };
      }
    }
    const activeProjects = stateRef.current.projects.filter((p) => !p.archived);
    const effectiveDefaultProjId = getEffectiveDefaultProjectId(
      options?.targetProjectId,
      noOpenProject
    );
    const baseSettings = options?.settings || aiVoiceSettingsRef.current;
    const effectiveRequestSettings: AiVoiceSettings = options?.overrideAiMode
      ? { ...baseSettings, activeAiMode: options.overrideAiMode }
      : baseSettings;
    const askCompanion = (text: string) => routeVoiceCommand(
      text,
      stateRef.current.userApiKey,
      effectiveDefaultProjId,
      activeProjects,
      chatHistory,
      attachment,
      options?.overrideAiMode || requestedMode,
      {
        signal: options?.signal,
        settings: effectiveRequestSettings,
        hintMode: options?.hintMode,
        previousMode: options?.previousMode,
        thinkingDepth: options?.thinkingDepth,
        inventoryItems: inventoryItemsRef.current,
        companionRules: companionRulesRef.current,
        companionMode: prefs.companionMode || 'workshop',
        schubsLog: describeSchubsLog(stateRef.current.schubs || NO_SCHUBS),
        weeklyPlanBlocks: weeklyPlanBlocksRef.current,
        weekChanges: weekChangesRef.current,
        googleCalendarSyncEnabled: prefsRef.current.googleCalendarSyncEnabled === true,
        googleCalendarEvents: googleCalendarCacheRef.current.events,
        noOpenProject,
        capturedAt: options?.capturedAt
      }
    );
    let answer = await askCompanion(rawText);
    // Gisela sagt „ist geändert“, hat aber nichts mitgegeben: einmal nachhaken, dann ehrlich sein
    if (!answer.aborted && !quiet && claimsUnsavedDate(rawText, answer.plan)) {
      const second = await askCompanion(
        `${rawText}\n\n[Hinweis der App: Es wurde nichts gespeichert, weil die Aktion fehlte. Gib jetzt CHANGE_DAY, UPSERT_WEEKLY_BLOCK, CREATE_GOOGLE_CALENDAR_EVENT oder UPDATE_TASK mit aus oder frage nach.]`
      );
      answer = second.aborted || second.plan.isErrorFallback ? answer : second;
      if (claimsUnsavedDate(rawText, answer.plan)) {
        const text = 'Das ist noch nicht gespeichert. Sag mir bitte noch einmal, welcher Termin an welchem Tag gemeint ist.';
        answer = {
          ...answer,
          plan: { ...answer.plan, directAnswer: text, spokenFeedback: text, needsClarification: true, expectFollowUp: true }
        };
      }
    }
    const { plan, engine, autoUpscaledToPro, aborted } = answer;

    if (aborted || options?.signal?.aborted) {
      return;
    }

    const gcalActions = (plan.actions || []).filter(
      (a) => String(a.actionType || '').trim().toUpperCase() === 'CREATE_GOOGLE_CALENDAR_EVENT'
    );
    const nonGcalActions = (plan.actions || []).filter(
      (a) => String(a.actionType || '').trim().toUpperCase() !== 'CREATE_GOOGLE_CALENDAR_EVENT'
    );

    const baseResult: CommandResult = applyAiPlanToAppState(
      rawText,
      { ...plan, actions: nonGcalActions },
      engine,
      attachment,
      autoUpscaledToPro,
      options?.targetProjectId || (quiet ? effectiveDefaultProjId : undefined),
      quiet
    );
    // Ohne Zugang zur KI wartet der Gedanke und wird einsortiert, sobald einer hinterlegt ist
    if (
      baseResult.thoughtOutcome === 'unclear' &&
      !plan.needsClarification &&
      !stateRef.current.userApiKey.trim()
    ) {
      baseResult.thoughtOutcome = 'waiting';
    }

    if (baseResult.thoughtOutcome === 'unclear' && baseResult.actions.length > 0) {
      baseResult.inboxNote = `${baseResult.actions.length} davon schon einsortiert. Offen: ${baseResult.replyText}`;
    }

    if (gcalActions.length === 0) {
      return baseResult;
    }

    // Googles Verbindung läuft nach etwa einer Stunde ab. Statt den Termin abzulehnen, gibt es ihn fertig
    // ausgefüllt zum Antippen. Er bleibt so lange im Eingang, bis er wirklich gespeichert ist.
    const findChangedEvent = (act: (typeof gcalActions)[number]) =>
      act.targetItemId
        ? googleCalendarCacheRef.current.events.find((ev) => ev.id === act.targetItemId)
        : undefined;
    const offerCalendarLinks = (): CommandResult => {
      const calendarLinks = gcalActions.map((act) => {
        const known = findChangedEvent(act);
        if (known?.htmlLink) return { title: known.summary, url: known.htmlLink };
        const title = act.title || act.shortCheckableTitle || 'Termin';
        return {
          title,
          url: buildCalendarEventUrl({
            title,
            dateIso: act.dateIso,
            startTime: act.startTime,
            endTime: act.endTime,
            description: act.description
          })
        };
      });
      const hint = gcalActions.some((act) => findChangedEvent(act)?.htmlLink)
        ? 'Google ist gerade nicht verbunden, geändert ist noch nichts. Tipp drauf und ändere den Termin dort, oder verbinde Google neu.'
        : calendarLinks.length === 1
          ? 'Der Termin ist vorbereitet. Tipp drauf, dann steht er im Kalender.'
          : `${calendarLinks.length} Termine sind vorbereitet. Tipp drauf, dann stehen sie im Kalender.`;
      return {
        ...baseResult,
        replyText: baseResult.actions.length > 0 ? `${baseResult.replyText}\n${hint}` : hint,
        spokenText: baseResult.actions.length > 0 ? `${baseResult.spokenText} ${hint}` : hint,
        needsClarification: false,
        expectFollowUp: false,
        calendarLinks,
        thoughtOutcome: 'unclear',
        inboxNote: 'Noch nicht im Kalender gespeichert.'
      };
    };
    if (quiet) return offerCalendarLinks();

    if (prefsRef.current.googleCalendarSyncEnabled !== true) return offerCalendarLinks();
    if (!hasValidGoogleCalendarToken()) {
      setGoogleCalendarTokenValid(false);
      return offerCalendarLinks();
    }

    const calId = (prefsRef.current.googleCalendarId || 'primary').trim() || 'primary';
    const createdActions: AiExecutedAction[] = [];
    const createdSummaries: string[] = [];
    const gcalLogId = baseResult.logId || `log-gcal-${Date.now()}`;

    try {
      for (let i = 0; i < gcalActions.length; i += 1) {
        const act = gcalActions[i];
        const known = findChangedEvent(act);
        const knownStart = known && !known.allDay ? formatClock(known.startIso) : undefined;
        const knownEnd = known && !known.allDay ? formatClock(known.endIso) : undefined;
        const startTime = cleanClockTime(act.startTime || act.weeklyStartTime || undefined) || knownStart;
        const endTime =
          cleanClockTime(act.endTime || act.weeklyEndTime || undefined) ||
          (knownStart && knownEnd && startTime ? shiftEnd(knownStart, knownEnd, startTime) : undefined);
        const title = act.title || known?.summary || act.shortCheckableTitle || 'Termin';
        const payload =
          known?.allDay && !startTime
            ? moveAllDayEvent(known, title, act.dateIso)
            : buildGoogleEventPayloadFromDateAndTime({
                title,
                dateIso: act.dateIso || (known ? toDateKey(new Date(known.startIso)) : undefined),
                startTime,
                endTime,
                description: known ? act.description : act.description || act.detailedExplanation || rawText
              });
        const res = await createOrUpdateGoogleCalendarEvent(calId, payload, {
          existingEvents: googleCalendarCacheRef.current.events,
          targetEventId: known?.id,
          wasAllDay: known ? Boolean(known.allDay) : undefined
        });
        const nextEvents = [
          res.item,
          ...googleCalendarCacheRef.current.events.filter((ev) => ev.id !== res.item.id)
        ];
        handleUpdateGoogleCalendarCache({
          ...googleCalendarCacheRef.current,
          events: nextEvents,
          lastSyncedAt: new Date().toISOString()
        });

        const actionId = `act-gcal-${Date.now()}-${i}`;
        const undoFn = () => {
          const others = googleCalendarCacheRef.current.events.filter((ev) => ev.id !== res.item.id);
          handleUpdateGoogleCalendarCache({
            ...googleCalendarCacheRef.current,
            events: known ? [known, ...others] : others
          });
          if (known) {
            void createOrUpdateGoogleCalendarEvent(
              calId,
              { summary: known.summary, startIso: known.startIso, endIso: known.endIso, allDay: known.allDay },
              { targetEventId: known.id, wasAllDay: Boolean(payload.allDay) }
            ).catch(() => {});
          } else {
            void deleteGoogleCalendarEvent(calId, res.item.id).catch(() => {});
          }
        };
        actionUndoRegistryRef.current.set(`${gcalLogId}:${actionId}`, undoFn);
        registerExternalUndo({
          message: `Termin „${res.item.summary}“ im Google Kalender`,
          undo: undoFn
        });

        createdActions.push({
          actionId,
          actionType: 'CREATE_GOOGLE_CALENDAR_EVENT',
          targetProjectId: act.targetProjectId || effectiveDefaultProjId,
          targetProjectName: 'Google Kalender',
          targetSubTab: 'weekly-plan',
          targetItemId: res.item.id,
          shortCheckableTitle: enforceMaxSixWords(res.item.summary, 'Kalender-Termin'),
          detailedExplanation: act.detailedExplanation || rawText,
          quantityOrMeasure: startTime && endTime ? `${startTime}–${endTime}` : act.dateIso,
          changeFooterNote: enforceMaxSixWords(
            act.changeFooterNote || 'Google Kalender',
            'Google Kalender'
          ),
          undone: false
        });
        createdSummaries.push(
          known && startTime && endTime ? `${res.item.summary}, ${startTime}–${endTime}` : res.item.summary
        );
      }

      setGoogleCalendarTokenValid(true);
      setState((prev) => {
        const hasLog = prev.aiLogs.some((l) => l.id === gcalLogId);
        if (hasLog) {
          return {
            ...prev,
            aiLogs: prev.aiLogs.map((l) =>
              l.id === gcalLogId
                ? { ...l, actions: [...l.actions, ...createdActions] }
                : l
            )
          };
        }
        const gcalLogEntry: AiLogEntry = {
          id: gcalLogId,
          timestamp: formatNow(),
          rawTranscript: rawText,
          rawInput: rawText,
          summary: `Google Kalender: ${createdSummaries.join(', ')}`,
          engineUsed: engine,
          engine,
          undone: false,
          actions: createdActions
        };
        return {
          ...prev,
          aiLogs: [gcalLogEntry, ...prev.aiLogs]
        };
      });

      const okMsg = `Im Google Kalender eingetragen: ${createdSummaries.join(', ')}.`;
      notify(okMsg);
      return {
        ...baseResult,
        logId: gcalLogId,
        replyText:
          nonGcalActions.length > 0 ? `${baseResult.replyText}\n${okMsg}` : okMsg,
        spokenText:
          nonGcalActions.length > 0
            ? baseResult.spokenText
            : `Ich habe „${createdSummaries[0] || 'den Termin'}“ in deinen Google Kalender eingetragen.`,
        actions: [...baseResult.actions, ...createdActions],
        thoughtOutcome: baseResult.thoughtOutcome === 'unclear' && plan.openThought === true ? 'unclear' : 'done'
      };
    } catch (err: any) {
      if (err instanceof GoogleCalendarAuthError || err?.needsReauth) {
        setGoogleCalendarTokenValid(false);
      }
      // Schon gespeicherte Termine nicht noch einmal anbieten
      gcalActions.splice(0, createdActions.length);
      return offerCalendarLinks();
    }
  };

  const sortInboxThought = async (item: InboxItem): Promise<ThoughtResult> => {
    if (item.attachment) {
      return { outcome: 'unclear', note: 'Das Foto braucht dich kurz dabei.' };
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 45_000);
    try {
      const result = await handleDistributeVoiceCommand(item.text, null, undefined, undefined, {
        signal: controller.signal,
        targetProjectId: item.projectId,
        capturedAt: item.createdAt
      });
      if (!result || result.thoughtOutcome === 'waiting') return { outcome: 'waiting' };
      const { logId, actions, calendarLinks } = result;
      // Wer nicht im Gespräch ist, hat die Antwort nie gesehen: dann bleibt sie beim Gedanken stehen
      const unseen = actions.length === 0 || result.thoughtOutcome === 'unclear';
      return {
        outcome: unseen ? 'unclear' : 'done',
        note: unseen ? result.inboxNote || result.replyText : undefined,
        logId,
        actions,
        calendarLinks
      };
    } finally {
      window.clearTimeout(timer);
    }
  };

  const inbox = state.inbox || [];
  const { captureThought, claimThought, settleThought, removeThought, restoreThought, editThought } = useInbox({
    hydrated,
    userApiKey: state.userApiKey,
    inbox,
    memos: offlineAudioMemos,
    updateInbox: (change) => setState((prev) => ({ ...prev, inbox: change(prev.inbox || []) })),
    saveMemos: (next) => {
      setOfflineAudioMemos(next);
      void saveOfflineAudioMemos(next);
    },
    sortThought: sortInboxThought,
    undoAction: (logId, actionId) => handleUndoAiAction(logId, actionId),
    offerUndo: registerExternalUndo
  });

  const getOpenProjectId = () => (isHomeScreenRef.current ? undefined : activeProject?.id);

  const inboxListProps: InboxListProps = {
    items: inbox,
    memos: offlineAudioMemos,
    projects: state.projects.filter((p) => !p.archived),
    hasAiAccess: Boolean(state.userApiKey.trim()),
    onFile: (item, kind, projectId) => handleFileInboxThought(item, kind, projectId),
    onAskCompanion: (item) => {
      setInboxOpen(false);
      setVoicePrefillText(item.text);
      setVoiceThoughtId(item.id);
      handleOpenVoice(1, false);
    },
    onCalendarSaved: (item) => {
      removeThought(item.id);
      registerExternalUndo({
        message: 'Termin im Kalender geöffnet',
        undo: () => restoreThought(item)
      });
    },
    onDelete: (item) => {
      removeThought(item.id);
      registerExternalUndo({
        message: 'Gedanke gelöscht',
        undo: () => restoreThought(item)
      });
    },
    onDeleteMemo: (memo) => {
      const next = offlineAudioMemos.filter((m) => m.id !== memo.id);
      setOfflineAudioMemos(next);
      void saveOfflineAudioMemos(next);
      registerExternalUndo({
        message: 'Aufnahme gelöscht',
        undo: () => {
          const restored = [memo, ...next];
          setOfflineAudioMemos(restored);
          void saveOfflineAudioMemos(restored);
        }
      });
    }
  };

  const patchTasks = (patches: TaskPatch[]) => {
    const ts = formatNow();
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        const own = patches.filter((entry) => entry.projectId === p.id);
        if (own.length === 0) return p;
        return {
          ...p,
          tasks: p.tasks.map((t) => {
            const patch = own.find((entry) => entry.taskId === t.id)?.patch;
            return patch ? { ...t, ...patch, lastModified: ts } : t;
          })
        };
      })
    }));
  };

  const roundActions: RoundActions = {
    state: rounds,
    inbox: inboxListProps,
    userApiKey: state.userApiKey,
    onPatchTasks: patchTasks,
    onApplyThemes: (themes) => {
      patchTasks(themes.map(({ theme, ...task }) => ({ ...task, patch: { assemblyGroup: theme } })));
      registerExternalUndo({
        message: countLabel(themes.length, 'Aufgabe', 'Aufgaben') + ' sortiert',
        undo: () =>
          patchTasks(themes.map(({ projectId, taskId }) => ({ projectId, taskId, patch: { assemblyGroup: undefined } })))
      });
    },
    onToggleTask: handleToggleTask,
    onCaptureThought: (text) => {
      captureThought(text, { source: 'typed' }, false);
    },
    onFinishWeek: (weekKey) => {
      patchRounds({ weekDone: weekKey });
      notify('Die Woche steht.');
    },
    onCloseDay: (quietUntilMorning) => {
      patchRounds({ dayClosed: toDateKey(new Date()) });
      const morning = addDays(new Date(), 1);
      morning.setHours(7);
      handleUpdatePrefs({
        companionMode: 'feierabend',
        ...(quietUntilMorning ? { quietUntilIso: morning.toISOString() } : {})
      });
      notify('Schönen Feierabend!');
    }
  };

  /** Leiste unten: jeder Bereich an einem festen Platz */
  const handleBarTarget = (target: BottomBarTarget) => {
    setProjectFromList(false);
    setIsBackoffice(false);
    setQuickFanOpen(false);
    if (target === 'today') {
      setAppDeckState('closed');
      setIsHomeScreen(true);
      return;
    }
    if (target === 'tools') {
      setAppDeckOrigin('deck');
      setAppDeckState('home');
      return;
    }
    if (target === 'cart') setCartListId(null);
    setNotepadDictate(false);
    setAppDeckOrigin('home');
    setAppDeckState(target);
  };
  const bottomBarActive: BottomBarTarget | null =
    appDeckState === 'cart'
      ? 'cart'
      : appDeckState === 'projects' || appDeckState === 'notes'
        ? appDeckState
        : appDeckState === 'week-round' || appDeckState === 'day-close'
          ? null
          : appDeckState !== 'closed'
            ? 'tools'
            : isHomeScreen
              ? 'today'
              : 'projects';

  const handleWheelTarget = (target: WheelTargetId) => {
    if (target === 'schubs') {
      openSchubs();
      return;
    }
    if (target === 'note') {
      setNotepadDictate(true);
      setAppDeckOrigin(isHomeScreen ? 'home' : appDeckOrigin);
      setAppDeckState('notes');
      return;
    }
    if (target === 'shopping' || target === 'receipt') {
      setAppDeckOrigin(isHomeScreen ? 'home' : appDeckOrigin);
      setAppDeckState(target === 'shopping' ? 'cart' : 'receipt');
      return;
    }
    // Ein Foto für alles: Gisela erkennt, ob es ein Beleg, ein Typenschild oder die Baustelle ist
    wheelPhotoInputRef.current?.click();
  };

  /** Nicht abgeschickter Text beim Schließen: behalten, aber nicht ungefragt einsortieren. */
  const handleKeepUnsentThought = (text: string, source: InboxItem['source'], thoughtId?: string) => {
    if (!isThoughtWorthKeeping(text)) return;
    if (thoughtId && inbox.some((i) => i.id === thoughtId)) {
      editThought(thoughtId, text);
      return;
    }
    const id = captureThought(
      text,
      { source, status: 'unclear', projectId: getOpenProjectId(), note: 'Nicht abgeschickt.' },
      false
    );
    registerExternalUndo({
      message: 'Nicht abgeschickt: liegt im Eingang',
      undo: () => {
        removeThought(id);
      }
    });
  };

  const handleFileInboxThought = (item: InboxItem, kind: 'task' | 'cart' | 'knowledge', projectId: string) => {
    const project = stateRef.current.projects.find((p) => p.id === projectId);
    if (!project) return;
    const title = enforceMaxSixWords(stripThoughtCommand(item.text), 'Eintrag');
    const nowIso = new Date().toISOString();
    const stamp = formatNow();
    const itemId = `in-${Date.now()}`;
    const longText = item.text.trim() !== title ? item.text.trim() : undefined;
    const attachments = item.attachment ? [item.attachment] : [];
    const shared = {
      id: itemId,
      title,
      aiTouched: false,
      lastModified: stamp,
      changeReason: 'Aus dem Eingang',
      source: 'Eingang',
      customMeta: {}
    };
    updateProject(projectId, (p) => {
      if (kind === 'cart') {
        const entry = splitOfflineCartItem(stripThoughtCommand(item.text));
        return {
          ...p,
          cart: [
            {
              ...shared,
              title: enforceMaxSixWords(entry.title, title),
              quantity: entry.quantity,
              price: '',
              completed: false,
              procurementCheck: buildProcurementCheck(entry.title)
            },
            ...p.cart
          ]
        };
      }
      if (kind === 'knowledge') {
        return {
          ...p,
          knowledge: [
            {
              ...shared,
              kind: 'info' as const,
              content: item.text,
              attachments,
              capturedAt: item.createdAt,
              updatedAt: nowIso
            },
            ...(p.knowledge || [])
          ]
        };
      }
      return {
        ...p,
        tasks: [
          {
            ...shared,
            completed: false,
            priority: 'Mittel' as const,
            estimatedMinutes: 0,
            dayBlock: null,
            reminderAt: '',
            ...(longText ? { description: longText } : {}),
            ...(attachments.length ? { attachments } : {}),
            capturedAt: item.createdAt,
            updatedAt: nowIso
          },
          ...p.tasks
        ]
      };
    });
    removeThought(item.id);
    registerExternalUndo({
      message: `„${title}“ einsortiert: ${project.name}`,
      undo: () => {
        const listKey = kind === 'cart' ? 'cart' : kind === 'knowledge' ? 'knowledge' : 'tasks';
        updateProject(projectId, (p) => ({
          ...p,
          [listKey]: ((p[listKey] || []) as Array<{ id: string }>).filter((e) => e.id !== itemId)
        }));
        restoreThought(item);
      }
    });
  };

  const handleUndoAiAction = (logId: string, actionId: string) => {
    const customUndo = actionUndoRegistryRef.current.get(`${logId}:${actionId}`);
    if (customUndo) {
      customUndo();
      actionUndoRegistryRef.current.delete(`${logId}:${actionId}`);
      setState((prev) => ({
        ...prev,
        aiLogs: prev.aiLogs.map((l) =>
          l.id !== logId
            ? l
            : {
              ...l,
              actions: l.actions.map((a) =>
                a.actionId === actionId ? { ...a, undone: true } : a
              )
            }
        )
      }));
      notify('Aktion rückgängig gemacht.');
      return;
    }

    setState((prev) => {
      const log = prev.aiLogs.find((l) => l.id === logId);
      const act = log?.actions.find((a) => a.actionId === actionId);
      if (
        !act ||
        act.undone ||
        act.targetSubTab === 'feedback' ||
        act.targetSubTab === 'inventory' ||
        act.targetSubTab === 'companion' ||
        act.targetSubTab === 'weekly-plan'
      ) {
        return prev;
      }
      const subTab = (
        act.targetSubTab === 'explanations' || act.targetSubTab === 'infos'
          ? 'knowledge'
          : act.targetSubTab
      ) as 'tasks' | 'cart' | 'knowledge';
      return {
        ...prev,
        projects: prev.projects.map((p) =>
          p.id !== act.targetProjectId
            ? p
            : {
              ...p,
              [subTab]: ((p[subTab] as any[]) || []).filter(
                (it) => it.id !== act.targetItemId
              )
            }
        ),
        aiLogs: prev.aiLogs.map((l) =>
          l.id !== logId
            ? l
            : {
              ...l,
              actions: l.actions.map((a) =>
                a.actionId === actionId ? { ...a, undone: true } : a
              )
            }
        )
      };
    });
    notify('Aktion rückgängig gemacht.');
  };

  const handleConfirmAiAction = (logId: string, actionId: string) => {
    const currentSnapshot = stateRef.current;
    const log = currentSnapshot.aiLogs.find((l) => l.id === logId);
    const act = log?.actions.find((a) => a.actionId === actionId);
    if (!act || act.undone || !act.confirmationPending) return;

    if (act.actionType === 'CLEAR_BOUGHT_CART_ITEMS') {
      const weekOnly = act.targetProjectName === 'Wocheneinkauf';
      const isCleared = (c: CartItem) => c.completed && (!weekOnly || isWeekItem(c));
      const scopeProj =
        weekOnly || act.targetProjectName === 'Alle Projekte'
          ? currentSnapshot.projects.filter((p) => !p.archived)
          : currentSnapshot.projects.filter((p) => !p.archived && p.id === act.targetProjectId);
      const removedByProject = new Map<string, CartItem[]>();
      let removedCount = 0;
      const nextProjects = currentSnapshot.projects.map((p) => {
        if (!scopeProj.some((sp) => sp.id === p.id)) return p;
        const removed = p.cart.filter(isCleared);
        if (removed.length > 0) {
          removedByProject.set(p.id, removed);
          removedCount += removed.length;
        }
        return { ...p, cart: p.cart.filter((c) => !isCleared(c)) };
      });
      pendingBulkClearRef.current = null;

      const undoFn = () => {
        setState((prev) => ({
          ...prev,
          projects: prev.projects.map((p) => {
            const restore = removedByProject.get(p.id);
            if (!restore || restore.length === 0) return p;
            const existingIds = new Set(p.cart.map((c) => c.id));
            return {
              ...p,
              cart: [...p.cart, ...restore.filter((r) => !existingIds.has(r.id))]
            };
          })
        }));
      };
      actionUndoRegistryRef.current.set(`${logId}:${actionId}`, undoFn);
      if (removedCount > 0) {
        registerExternalUndo({
          message: `${removedCount} abgehakte Artikel geleert`,
          undo: undoFn
        });
      }
      setState((prev) => ({
        ...prev,
        projects: nextProjects,
        aiLogs: prev.aiLogs.map((l) =>
          l.id !== logId
            ? l
            : {
              ...l,
              actions: l.actions.map((a) =>
                a.actionId === actionId
                  ? {
                    ...a,
                    confirmationPending: false,
                    shortCheckableTitle: `${removedCount} Artikel geleert`
                  }
                  : a
              )
            }
        )
      }));
      notify(`${removedCount} abgehakte Artikel geleert ✓`);
    }
  };

  const handleMoveAiAction = (logId: string, actionId: string, newProjId: string) => {
    setState((prev) => {
      const log = prev.aiLogs.find((l) => l.id === logId);
      const act = log?.actions.find((a) => a.actionId === actionId);
      if (!act || act.targetProjectId === newProjId) return prev;
      const subTab = (
        act.targetSubTab === 'explanations' || act.targetSubTab === 'infos'
          ? 'knowledge'
          : act.targetSubTab
      ) as 'tasks' | 'cart' | 'knowledge';
      let movedItem: any = null;
      const removed = prev.projects.map((p) => {
        if (p.id !== act.targetProjectId) return p;
        const list = (p[subTab] as any[]) || [];
        movedItem = list.find((it) => it.id === act.targetItemId);
        // Auf ein Projekt verschoben steht der Artikel nicht mehr auf dem Wocheneinkauf
        if (subTab === 'cart' && movedItem?.list) movedItem = { ...movedItem, list: undefined };
        return {
          ...p,
          [subTab]: list.filter((it) => it.id !== act.targetItemId)
        };
      });
      const added = removed.map((p) => {
        if (p.id !== newProjId || !movedItem) return p;
        return {
          ...p,
          [subTab]: [movedItem, ...((p[subTab] as any[]) || [])]
        };
      });
      const targetProjObj = prev.projects.find((p) => p.id === newProjId);
      return {
        ...prev,
        projects: added,
        aiLogs: prev.aiLogs.map((l) =>
          l.id !== logId
            ? l
            : {
              ...l,
              actions: l.actions.map((a) =>
                a.actionId === actionId
                  ? {
                      ...a,
                      targetProjectId: newProjId,
                      ...(targetProjObj ? { targetProjectName: targetProjObj.name } : {})
                    }
                  : a
              )
            }
        )
      };
    });
    notify('Eintrag verschoben.');
  };

  const handleJumpToAction = (act: AiExecutedAction) => {
    if (act.targetSubTab === 'feedback') {
      setIsBackoffice(false);
      setVoiceModalOpen(false);
      setAppDeckOrigin('deck');
      setAppDeckState('workshop');
      return;
    }
    if (act.targetSubTab === 'inventory') {
      setIsBackoffice(false);
      setVoiceModalOpen(false);
      setAppDeckOrigin('deck');
      setAppDeckState('inventory');
      return;
    }
    if (act.targetSubTab === 'weekly-plan') {
      setIsBackoffice(false);
      setVoiceModalOpen(false);
      setAppDeckOrigin('deck');
      setAppDeckState('weekly-plan');
      return;
    }
    if (act.targetSubTab === 'companion') {
      setVoiceModalOpen(false);
      openBackoffice('ai');
      return;
    }
    const targetProj = state.projects.find((p) => p.id === act.targetProjectId);
    if (act.targetSubTab === 'cart') {
      setIsBackoffice(false);
      setVoiceModalOpen(false);
      if (targetProj) {
        setActiveDomain(targetProj.domain);
        setSelectedProjectId(targetProj.id);
      }
      const jumpItem = targetProj?.cart.find((c) => c.id === act.targetItemId);
      setCartListId(jumpItem?.list === 'week' ? WEEK_LIST_ID : targetProj?.id || null);
      setAppDeckOrigin(isHomeScreen ? 'home' : 'deck');
      setAppDeckState('cart');
      setHighlightedItemId(act.targetItemId);
      setTimeout(() => setHighlightedItemId(null), 2400);
      return;
    }
    if (!targetProj) return;
    setIsBackoffice(false);
    setAppDeckState('closed');
    setIsHomeScreen(false);
    setActiveDomain(targetProj.domain);
    setSelectedProjectId(targetProj.id);
    setActiveProjectTab(
      act.targetSubTab === 'explanations' || act.targetSubTab === 'infos'
        ? 'knowledge'
        : act.targetSubTab
    );
    setHighlightedItemId(act.targetItemId);
    setTimeout(() => setHighlightedItemId(null), 2400);
  };

  // Vor-Ort Foto-Maßband (Direktes Anpinnen von Maßen auf Fotos)
  const handleImageClickForMeasurePin = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!previewAttachment || !newPinLabel.trim()) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPercent = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const yPercent = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    const pin: PhotoMeasurePin = {
      id: `pin-${Date.now()}`,
      xPercent,
      yPercent,
      label: newPinLabel.trim()
    };
    const current = photoPins[previewAttachment.id] || [];
    const next = { ...photoPins, [previewAttachment.id]: [...current, pin] };
    setPhotoPins(next);
    saveIdbItem(STORAGE_KEYS.PHOTO_PINS, next);
    setNewPinLabel('');
    notify('Maß-Pin auf dem Foto verankert.');
  };

  const storageAlerts = (
    <>
      {storageReadFailed && (
        <div
          role="alertdialog"
          aria-label="Gespeicherte Daten nicht lesbar"
          data-testid="storage-read-failed"
          className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-[#14171D]"
        >
          <div className="w-full max-w-[360px] space-y-4 text-center">
            <div className="text-base font-bold text-[#F1F5F9]">
              Deine Daten konnten gerade nicht geladen werden
            </div>
            <div className="text-sm text-[#CBD5E1] leading-relaxed">
              Es wurde nichts überschrieben. Schließe andere Fenster dieser App und versuche es
              erneut. Hilft das nicht, starte das Gerät neu.
            </div>
            <button
              type="button"
              data-testid="storage-read-retry"
              onClick={() => window.location.reload()}
              className="w-full min-h-[48px] px-4 rounded-2xl text-sm font-bold text-white active:scale-95 transition cursor-pointer"
              style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
            >
              Erneut versuchen
            </button>
          </div>
        </div>
      )}

      {storageWriteFailed && !storageReadFailed && (
        <div
          role="alert"
          data-testid="storage-write-failed"
          className="fixed top-[calc(env(safe-area-inset-top)+1rem)] left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-24px)] max-w-[440px] rounded-2xl border border-[#E5A93C]/50 p-3.5 shadow-2xl space-y-2.5"
          style={{ backgroundColor: DESIGN_TOKENS.surface }}
        >
          <div className="text-sm font-semibold text-[#E5A93C] leading-snug">
            Speichern fehlgeschlagen. Neue Änderungen gehen beim Schließen verloren.
          </div>
          <div className="text-xs text-[#CBD5E1] leading-relaxed">
            Meist ist der Speicher voll. Sichere jetzt ein Backup und lösche große Anhänge.
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              data-testid="storage-write-backup"
              onClick={handleExportFullBackup}
              className="flex-1 min-h-[44px] px-3 rounded-xl text-xs font-bold bg-[#E5A93C] text-[#14171D] active:scale-95 transition cursor-pointer"
            >
              Backup speichern
            </button>
            <button
              type="button"
              onClick={() => setStorageWriteFailed(false)}
              className="min-h-[44px] px-4 rounded-xl text-xs font-bold bg-[#14171D] text-[#F1F5F9] border border-white/15 active:scale-95 transition cursor-pointer"
            >
              Schließen
            </button>
          </div>
        </div>
      )}
    </>
  );

  const closeVoiceModal = () => {
    setVoiceModalOpen(false);
    setVoicePrefillText('');
    setVoiceThoughtId(null);
    setVoiceLatchOnOpen(false);
    setVoiceProjectOverride(null);
    setVoiceAttachment(null);
  };

  /** Foto oder Notiz von der Heute-Karte: Begleiter direkt beim Projekt der Karte */
  const openCompanionFor = async (project?: Project, photo?: File) => {
    setVoiceProjectOverride(project?.id || null);
    if (!photo) {
      setVoiceAttachment(null);
      handleOpenVoice();
      return;
    }
    const { dataUrl, sizeKB } = await compressImageFile(photo);
    setVoiceAttachment({
      id: `att-${Date.now()}`,
      name: photo.name || 'Foto.jpg',
      type: 'image',
      mimeType: 'image/jpeg',
      size: sizeKB,
      dataUrl,
      textContent: null
    });
    handleOpenVoice(1, false);
  };

  // Auf der Startseite ist kein Projekt offen: dann gehört Gespeichertes zu Privat, nicht zum zuletzt besuchten
  const voiceProject =
    (voiceProjectOverride && state.projects.find((p) => p.id === voiceProjectOverride)) ||
    state.projects.find((p) => p.id === getEffectiveDefaultProjectId()) ||
    activeProject;

  const voiceModalProps: VoiceModalProps = {
    open: voiceModalOpen,
    autoStartMic: autoStartMicOnOpen,
    initialListenLock: voiceLatchOnOpen,
    wakeLockEnabled: prefs.wakeLockEnabled !== false,
    companionMessageToolsEnabled: prefs.companionMessageToolsEnabled !== false,
    companionQuickChipsEnabled: prefs.companionQuickChipsEnabled !== false,
    activeProjectId: voiceProject?.id || activeBrandMeta.defaultProjectId,
    activeProjectName: voiceProject?.name || activeBrandMeta.defaultProjectName,
    openProjectId: voiceProjectOverride || (isHomeScreen ? undefined : activeProject?.id),
    userApiKey: state.userApiKey,
    offlineAudioMemos,
    onUpdateOfflineAudioMemos: (next) => {
      setOfflineAudioMemos(next);
      void saveOfflineAudioMemos(next);
    },
    initialPrefillText: voicePrefillText,
    initialAttachment: voiceAttachment,
    initialThoughtId: voiceThoughtId,
    openThoughtIds: inbox.map((i) => i.id),
    onCaptureThought: captureThought,
    onClaimThought: claimThought,
    onSettleThought: settleThought,
    onKeepUnsentThought: handleKeepUnsentThought,
    onOpenInbox: () => {
      closeVoiceModal();
      setInboxOpen(true);
    },
    projects: state.projects,
    aiVoiceSettings,
    onUpdateAiVoiceSettings: handleUpdateAiVoiceSettings,
    defaultThinkingDepth: prefs.defaultThinkingDepth || 'standard',
    onUpdateThinkingDepth: (depth) => handleUpdatePrefs({ defaultThinkingDepth: depth }),
    onClose: closeVoiceModal,
    onExecuteCommand: handleDistributeVoiceCommand,
    onSaveAnswerToInfos: (q, ans, att) => {
        if (!voiceProject) return false;
        const nowIso = new Date().toISOString();
        const newAtts = att ? [att] : [];
        const newK: KnowledgeItem = {
          id: `k-qa-${Date.now()}`,
          title: enforceMaxSixWords(q, 'KI-Notiz'),
          kind: 'info',
          content: ans,
          attachments: newAtts,
          capturedAt: nowIso,
          captureContext: `Antwort aus dem Chat · ${voiceProject.name}`,
          lastModified: formatNow(),
          changeReason: 'Aus KI-Verlauf gespeichert',
          source: 'KI-Zuordnung',
          aiTouched: true,
          updatedAt: nowIso,
          changeLog: [{ at: nowIso, actor: 'ai', summary: 'Aus KI-Verlauf gespeichert' }],
          customMeta: {}
        };
        updateProject(voiceProject.id, (p) => ({
          ...p,
          knowledge: [newK, ...(p.knowledge || [])]
        }));
        notify('Unter Wissen & Infos gespeichert.');
        return true;
      },
    onJumpToAction: handleJumpToAction,
    onUndoAiAction: handleUndoAiAction,
    onConfirmAiAction: handleConfirmAiAction,
    onMoveAiAction: handleMoveAiAction,
    onSaveChatAsKnowledge: (title, content, captureContext) => {
        if (!voiceProject) return false;
        handleAddKnowledge(voiceProject.id, 'info', title, content, [], {
          capturedAt: new Date().toISOString(),
          captureContext: captureContext || `Chat-Sicherung · ${voiceProject.name}`
        });
        return true;
      },
    onAddVisionTask: (projId, title) => {
        const ts = formatNow();
        const nowIso = new Date().toISOString();
        updateProject(projId, (p) => ({
          ...p,
          tasks: [
            {
              id: `t-vis-${Date.now()}`,
              title,
              completed: false,
              priority: 'Mittel',
              estimatedMinutes: 0,
              dayBlock: null,
              reminderAt: '',
              aiTouched: true,
              capturedAt: nowIso,
              captureContext: `Chat-Foto · ${p.name}`,
              lastModified: ts,
              updatedAt: nowIso,
              changeReason: 'Aus Chat-Foto erstellt',
              source: 'KI-Zuordnung',
              customMeta: {}
            },
            ...p.tasks
          ]
        }));
        notify(`Aufgabe „${title}“ angelegt.`);
      },
    onAddVisionCartItems: (projId, titles) => {
        handleAddCartItems(
          projId,
          titles.map((title) => ({
            title,
            quantity: '1x',
            reason: 'Aus Chat-Foto'
          }))
        );
      },
    onNotifyMessage: notify
  };

  if (flip7CoverMode) {
    return (
      <>
        <Suspense fallback={LazyFullScreenFallback}>
          <Flip7CoverView
            projects={state.projects}
            timeline={flipToday.timeline}
            focusProjectId={flipToday.focusProjectId}
            companionName={activeBrandMeta.companionName}
            notice={toast}
            onDismissNotice={() => setToast(null)}
            onToggleTask={handleToggleTask}
            onToggleCartItem={handleToggleCartItem}
            onOpenVoice={() => {
              setAutoStartMicOnOpen(true);
              setVoiceModalOpen(true);
            }}
            onExitCoverMode={() => toggleCoverMode(false)}
          />
        </Suspense>
        <VoiceModal
          {...voiceModalProps}
          onClose={closeVoiceModal}
        />
        {storageAlerts}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#14171D] flex justify-center">
      <div
        className="w-full max-w-[440px] min-h-screen pt-[env(safe-area-inset-top)] flex flex-col relative sm:border-x sm:border-white/5 sm:shadow-2xl"
        style={{ backgroundColor: THEME.bgMain, color: THEME.textMain }}
      >
        {/* Deckt beim Scrollen den Bereich hinter der Statusleiste ab */}
        <div
          className="fixed inset-x-0 top-0 z-30 h-[env(safe-area-inset-top)] bg-[#14171D] pointer-events-none"
          aria-hidden="true"
        />

        <div
          className="h-1 w-full transition-colors duration-500"
          style={{
            backgroundColor:
              isHomeScreen || appDeckState !== 'closed'
                ? DESIGN_TOKENS.neptune.base
                : activeVisualTheme.primary
          }}
        />

        <main className="flex-1 w-full px-3 pt-3 pb-32">
          {!isBackoffice ? (
            <FrontWorkspace
              activeDomain={activeDomain}
              allProjects={state.projects}
              domainProjects={domainProjects}
              activeProject={activeProject}
              activeTab={activeProjectTab}
              highlightedItemId={highlightedItemId}
              userApiKey={state.userApiKey}
              onSwitchDomain={(d) => {
                setActiveDomain(d);
                const firstInDomain = state.projects.find(
                  (p) => !p.archived && isPrivateDomain(p.domain) === isPrivateDomain(d)
                );
                if (firstInDomain) setSelectedProjectId(firstInDomain.id);
              }}
              onSelectProject={(id) => {
                setSelectedProjectId(id);
                setIsHomeScreen(false);
              }}
              onChangeTab={(tab) => setActiveProjectTab(tab)}
              onOpenNewProjectModal={(dom) => {
                setNewProjDomain(dom || activeDomain);
                setNewProjectModalOpen(true);
              }}
              onOpenDeepResearchModal={() => setDeepResearchModalOpen(true)}
              onUploadProjectLogo={async (projId, file) => {
                const { dataUrl } = await compressImageFile(file);
                updateProject(projId, (p) => ({
                  ...p,
                  customLogoUrl: dataUrl
                }));
                notify('Projekt-Logo aktualisiert.');
              }}
              onResetProjectLogo={(projId) => {
                updateProject(projId, (p) => ({ ...p, customLogoUrl: './raccoon-logo.png' }));
                notify('Standard-Logo gesetzt.');
              }}
              onConfirmRedDot={handleConfirmRedDot}
              onAddTask={(
                projId,
                title,
                prio = 'Mittel',
                mins = 0,
                assemblyGroup,
                reminderAt,
                reminderRecurrence,
                extra?: { isHurdleTask?: boolean }
              ) => {
                const ts = formatNow();
                const nowIso = new Date().toISOString();
                updateProject(projId, (p) => ({
                  ...p,
                  tasks: [
                    {
                      id: `t-${Date.now()}`,
                      title,
                      completed: false,
                      priority: prio,
                      estimatedMinutes: mins,
                      dayBlock: null,
                      reminderAt: reminderAt || '',
                      reminderRecurrence: reminderAt ? reminderRecurrence || 'none' : undefined,
                      ...(extra?.isHurdleTask ? { isHurdleTask: true } : {}),
                      aiTouched: false,
                      capturedAt: nowIso,
                      captureContext: `Manuell · ${p.name}`,
                      lastModified: ts,
                      updatedAt: nowIso,
                      changeReason: 'Manuell angelegt',
                      source: 'Manuell',
                      assemblyGroup: assemblyGroup || undefined,
                      customMeta: {}
                    },
                    ...p.tasks
                  ]
                }));
              }}
              inboxCount={inbox.length + offlineAudioMemos.length}
              inboxOpen={inboxOpen}
              onOpenInbox={() => setInboxOpen(true)}
              externalUndoAction={externalUndoAction}
              onClearExternalUndo={() => setExternalUndoAction(null)}
              onToggleTask={handleToggleTask}
              onAddSubTask={handleAddSubTask}
              onToggleSubTask={handleToggleSubTask}
              onDeleteSubTask={handleDeleteSubTask}
              onDeleteTask={(projId, taskId) =>
                updateProject(projId, (p) => ({
                  ...p,
                  tasks: p.tasks.filter((t) => t.id !== taskId)
                }))
              }
              onRestoreTask={(projId, task, index) =>
                updateProject(projId, (p) => {
                  if (p.tasks.some((t) => t.id === task.id)) return p;
                  const tasks = [...p.tasks];
                  tasks.splice(Math.max(0, index), 0, task);
                  return { ...p, tasks };
                })
              }
              schubsRun={schubsRun}
              onOpenCompanionFor={(project, photo) => void openCompanionFor(project, photo)}
              onOpenSchubs={(project, taskId) => {
                const task = project?.tasks.find((t) => t.id === taskId);
                openSchubs(project && task ? ideaForTask(project, task, schubs, new Date()) : null);
              }}
              onUpdateTask={handleUpdateTask}
              onMoveTask={handleMoveTask}
              onResetChecklistForDeployment={(projId) => {
                const ts = formatNow();
                const doneBefore = state.projects
                  .find((p) => p.id === projId)
                  ?.tasks.filter((t) => t.completed || t.subTasks?.some((s) => s.completed));
                if (!doneBefore?.length) return;
                updateProject(projId, (p) => ({
                  ...p,
                  tasks: p.tasks.map((t) =>
                    doneBefore.some((d) => d.id === t.id)
                      ? {
                          ...t,
                          completed: false,
                          subTasks: t.subTasks?.map((s) => ({ ...s, completed: false })),
                          lastModified: ts
                        }
                      : t
                  )
                }));
                registerExternalUndo({
                  message: 'Checkliste zurückgesetzt',
                  undo: () =>
                    updateProject(projId, (p) => ({
                      ...p,
                      tasks: p.tasks.map((t) => {
                        const before = doneBefore.find((d) => d.id === t.id);
                        return before
                          ? {
                              ...t,
                              completed: before.completed,
                              subTasks: before.subTasks,
                              lastModified: before.lastModified
                            }
                          : t;
                      })
                    }))
                });
              }}
              onAddKnowledge={handleAddKnowledge}
              onUpdateKnowledge={handleUpdateKnowledge}
              onDeleteKnowledge={handleDeleteKnowledge}
              onRestoreKnowledge={handleRestoreKnowledge}
              onUploadKnowledgeAttachment={handleUploadKnowledgeAttachment}
              onPreviewAttachment={(att) => setPreviewAttachment(att)}
              onAddCartItems={handleAddCartItems}
              onToggleCartItem={handleToggleCartItem}
              onDeleteCartItem={handleDeleteCartItem}
              onClearBoughtCartItems={handleClearBoughtCartItems}
              onRestoreCartItems={handleRestoreCartItems}
              onUpdateCartItem={handleUpdateCartItem}
              onMoveCartItem={handleMoveCartItem}
              cartListId={cartListId}
              onMoveKnowledge={handleMoveKnowledge}
              onUpdateProjectMeta={(projId, patch) =>
                updateProject(projId, (p) => ({
                  ...p,
                  customMeta: { ...p.customMeta, ...patch }
                }))
              }
              onRecordEventSale={(entry) =>
                setState((prev) => ({
                  ...prev,
                  eventSalesLogs: [entry, ...prev.eventSalesLogs]
                }))
              }
              onOpenAddonsBackoffice={(section?: ZentraleSectionId) => {
                openBackoffice(section || null);
              }}
              prefs={prefs}
              nowStageEnabled={prefs.nowStageEnabled === true}
              onUpdatePrefs={handleUpdatePrefs}
              foremanProposals={foremanProposals}
              dismissedThinkerIds={dismissedThinkerIds}
              onAcceptForemanProposal={handleAcceptForemanProposal}
              onSnoozeForemanProposal={handleSnoozeForemanProposal}
              onDismissForemanProposal={handleDismissForemanProposal}
              onParkForemanProposal={handleParkForemanProposal}
              smartHomeSwitches={smartHomeSwitches}
              haWebhookUrl={state.haWebhookUrl}
              onTriggerSmartHomeSwitch={(switchId, triggeredAt) => {
                setSmartHomeSwitches((prev) => {
                  const next = prev.map((sw) =>
                    sw.id === switchId ? { ...sw, lastTriggeredAt: triggeredAt } : sw
                  );
                  void saveSmartHomeSwitches(next);
                  return next;
                });
              }}
              onHighlightItem={(itemId) => {
                setHighlightedItemId(itemId);
                window.setTimeout(() => setHighlightedItemId(null), 2400);
              }}
              isHomeScreen={isHomeScreen}
              onChangeIsHomeScreen={setIsHomeScreen}
              onOpenedProjectFromList={setProjectFromList}
              coldStartPulseActive={coldStartPulseActive}
              ambientLightMode={state.ambientLightMode || 'shimmer'}
              onSaveDossierToProject={handleSaveDossierToProject}
              onReconcileReceiptWithCart={handleReconcileReceiptWithCart}
              onReconcileCartItems={handleReconcileCartItems}
              appDeckState={appDeckState}
              appDeckOrigin={appDeckOrigin}
              onChangeAppDeckState={(next) => {
                if (next === 'home') setAppDeckOrigin('deck');
                setAppDeckState(next);
              }}
              onOpenMiniAppFromHome={(miniId) => {
                setAppDeckOrigin('home');
                setAppDeckState(miniId);
              }}
              projectSettingsOpen={projectSettingsOpen}
              onChangeProjectSettingsOpen={setProjectSettingsOpen}
              foremanSheetOpen={foremanSheetOpen}
              onChangeForemanSheetOpen={setForemanSheetOpen}
              onAudioGuideOpenChange={(isOpen, closeFn) => {
                audioGuideCloseRef.current = closeFn;
                setAudioGuideOpen(isOpen);
              }}
              appFeedbackLog={appFeedbackLog}
              onUpdateAppFeedbackLog={(entries) => {
                setAppFeedbackLog(entries);
                void saveAppFeedbackLog(entries);
              }}
              inventoryItems={inventoryItems}
              onUpdateInventoryItems={handleUpdateInventoryItems}
              weeklyPlanBlocks={weeklyPlanBlocks}
              onUpdateWeeklyPlanBlocks={handleUpdateWeeklyPlanBlocks}
              weekChanges={weekChanges}
              onUpdateWeekChanges={handleUpdateWeekChanges}
              notepad={state.notepad}
              onUpdateNotepad={(notepad) => setState((prev) => ({ ...prev, notepad }))}
              onAppendNote={appendNote}
              onSortNote={(text) => {
                captureThought(text, { source: 'typed' }, false);
                notify(state.userApiKey.trim() ? 'Wird einsortiert. Das Blatt bleibt, wie es ist.' : 'Liegt im Eingang.');
              }}
              notepadDictate={notepadDictate}
              roundActions={roundActions}
              googleCalendarCache={googleCalendarCache}
              googleCalendarTokenValid={googleCalendarTokenValid}
              onPushWeeklyPlanToGoogle={handlePushWeeklyPlanToGoogle}
              onSyncGoogleEvents={handleSyncGoogleCalendar}
              onConnectGoogleCalendar={handleConnectGoogleCalendar}
              onChangeCompanionMode={handleChangeCompanionMode}
              onSetQuietUntilIso={handleSetQuietUntilIso}
              onUpdateProject={handleUpdateProject}
              onToggleArchiveProject={(projId) => {
                const ts = formatNow();
                updateProject(projId, (p) => ({
                  ...p,
                  archived: !p.archived,
                  archivedAt: !p.archived ? ts : undefined
                }));
                notify('Archiv-Status aktualisiert.');
              }}
              onTogglePluginForProject={(projId, pluginId) =>
                updateProject(projId, (p) => ({
                  ...p,
                  enabledPlugins: (p.enabledPlugins || []).includes(pluginId)
                    ? (p.enabledPlugins || []).filter((id) => id !== pluginId)
                    : [...(p.enabledPlugins || []), pluginId],
                  ...(pluginId === 'haccp-protocol'
                    ? { customMeta: { ...p.customMeta, haccpProtocolSeeded: true } }
                    : {})
                }))
              }
              onToggleTabForProject={handleToggleTabForProject}
              onNotify={notify}
            />
          ) : (
            <Suspense fallback={LazyFullScreenFallback}>
              <BackofficeWorkspace
                projects={state.projects}
              selfChecks={state.selfChecks}
              eventSalesLogs={state.eventSalesLogs}
              userApiKey={state.userApiKey}
              haWebhookUrl={state.haWebhookUrl}
              wallTabletUrl={state.wallTablet?.url || ''}
              initialSection={zentraleSection}
              ambientLightMode={state.ambientLightMode || 'shimmer'}
              onChangeAmbientLightMode={handleChangeAmbientLightMode}
              fullState={state}
              onReplaceFullStateFromCloud={handleReplaceFullStateFromCloud}
              onCloseBackoffice={() => { setIsBackoffice(false); setZentraleSection(null); }}
              onToggleArchiveProject={(projId) => {
                const ts = formatNow();
                updateProject(projId, (p) => ({
                  ...p,
                  archived: !p.archived,
                  archivedAt: !p.archived ? ts : undefined
                }));
                notify('Archiv-Status aktualisiert.');
              }}
              onUpdateProject={handleUpdateProject}
              onOpenProjectSettings={(projId) => {
                setSelectedProjectId(projId);
                setIsHomeScreen(false);
                setAppDeckState('closed');
                setIsBackoffice(false);
                setZentraleSection(null);
                setProjectSettingsOpen(true);
              }}
              onSaveScratchpadToProject={(projId, title, content) => {
                handleAddKnowledge(projId, 'info', title, content);
              }}
              onApplyBlueprint={handleApplyBlueprint}
              onChangeApiKey={(key) => setState((prev) => ({ ...prev, userApiKey: key }))}
              onChangeHaWebhook={(url) => setState((prev) => ({ ...prev, haWebhookUrl: url }))}
              onChangeWallTabletUrl={(url) =>
                setState((prev) => ({ ...prev, wallTablet: { url, seen: prev.wallTablet?.seen || [] } }))
              }
              onOpenFlip7Cover={() => toggleCoverMode(true)}
              onOpenSelfCheckModal={() => setSelfCheckModalOpen(true)}
              onCreateProject={handleCreateProject}
              onResetProjectStructure={async () => {
                try {
                  await savePreRestoreBackup(stateRef.current);
                } catch (err) {
                  notify(err instanceof Error ? err.message : 'Sicherheitskopie nicht möglich.');
                  return;
                }
                setState((prev) => ({
                  ...INITIAL_APP_SNAPSHOT,
                  userApiKey: prev.userApiKey,
                  wallTablet: prev.wallTablet,
                  aiVoiceSettings: prev.aiVoiceSettings,
                  aiLogs: prev.aiLogs,
                  selfChecks: prev.selfChecks,
                  eventSalesLogs: prev.eventSalesLogs
                }));
                notify('Beispieldaten geladen. Der alte Stand ist unter „Sicherung & Daten“ zurückholbar.');
              }}
              aiVoiceSettings={aiVoiceSettings}
              onUpdateAiVoiceSettings={handleUpdateAiVoiceSettings}
              prefs={prefs}
              onUpdatePrefs={handleUpdatePrefs}
              onClearAiLogs={() => {
                setState((prev) => ({ ...prev, aiLogs: [] }));
                notify('KI-Protokoll geleert.');
              }}
              smartHomeSwitches={smartHomeSwitches}
              onUpdateSmartHomeSwitches={(next) => {
                setSmartHomeSwitches(next);
                void saveSmartHomeSwitches(next);
              }}
              onExportFullBackup={handleExportFullBackup}
              onImportFullBackup={(snap) => {
                skipNextAutoSyncRef.current = true;
                setState(snap);
                const importedActive = snap.projects.filter((p) => !p.archived);
                const keepProj =
                  importedActive.find((p) => p.id === selectedProjectId) ||
                  importedActive[0] ||
                  snap.projects[0];
                if (keepProj) {
                  setSelectedProjectId(keepProj.id);
                  setActiveDomain(keepProj.domain);
                }
                void loadAiVoiceSettings(snap).then((loadedVoice) => {
                  aiVoiceSettingsRef.current = loadedVoice;
                  setState((prev) => ({
                    ...prev,
                    aiVoiceSettings: loadedVoice
                  }));
                });
                void loadIdbItem<Record<string, PhotoMeasurePin[]>>(STORAGE_KEYS.PHOTO_PINS, {}).then(
                  setPhotoPins
                );
                void loadUserPrefsAsync().then(setPrefs);
                void loadForemanProposalsAsync().then(setForemanProposals);
                void loadDismissedThinkerIdsAsync().then(setDismissedThinkerIds);
                void loadOfflineAudioMemosAsync().then(setOfflineAudioMemos);
                void loadSmartHomeSwitchesAsync().then(setSmartHomeSwitches);
                void loadAppFeedbackLogAsync().then(setAppFeedbackLog);
                void loadInventoryItemsAsync().then((rows) => {
                  inventoryItemsRef.current = rows;
                  setInventoryItems(rows);
                });
                void loadCompanionRulesAsync().then((rows) => {
                  companionRulesRef.current = rows;
                  setCompanionRules(rows);
                });
                void loadWeeklyPlanBlocksAsync().then((rows) => {
                  weeklyPlanBlocksRef.current = rows;
                  setWeeklyPlanBlocks(rows);
                });
                void loadGoogleCalendarCacheAsync().then((cache) => {
                  googleCalendarCacheRef.current = cache;
                  setGoogleCalendarCache(cache);
                });
                notify('Backup geladen.');
              }}
              companionRules={companionRules}
              onUpdateCompanionRules={handleUpdateCompanionRules}
              googleCalendarCache={googleCalendarCache}
              googleCalendarTokenValid={googleCalendarTokenValid}
              onConnectGoogleCalendar={handleConnectGoogleCalendar}
              onSyncGoogleCalendar={handleSyncGoogleCalendar}
              onDisconnectGoogleCalendar={handleDisconnectGoogleCalendar}
              thumbHubPosition={state.thumbHubPosition || 'center'}
              onChangeThumbHubPosition={handleChangeThumbHubPosition}
              remindersEnabled={state.remindersEnabled !== false}
              onToggleRemindersEnabled={(enabled) => {
                setState((prev) => ({ ...prev, remindersEnabled: enabled }));
                notify(enabled ? 'Erinnerungen aktiviert.' : 'Erinnerungen pausiert.');
              }}
              onOpenRundgang={() => {
                setIsBackoffice(false);
                setOnboardingOpen(true);
              }}
              onSwitchToNeutralStarter={handleSwitchToNeutralStarter}
              onExportNeutralStarterJson={handleExportNeutralStarterJson}
              onNotify={notify}
            />
            </Suspense>
          )}
        </main>

        {/* UNTERE HAUPTSTEUERUNG: Sechskant-Daumenmodul (hinter Feature-Flag) ODER Klassische Leiste */}
        <input
          ref={wheelPhotoInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          data-testid="wheel-photo-input"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void openCompanionFor(isHomeScreen || appDeckState !== 'closed' ? undefined : activeProject, file);
          }}
        />
        {!isBackoffice && !voiceModalOpen && (
          <BottomBar
            position={state.thumbHubPosition || 'center'}
            active={bottomBarActive}
            onSelect={handleBarTarget}
            cartCount={state.projects.filter((p) => !p.archived).flatMap((p) => p.cart || []).filter(isOpenNow).length}
          />
        )}
        {!isBackoffice && (
            <HexThumbHub
              position={state.thumbHubPosition || 'center'}
              organicMotion={prefs.organicMotion !== false}
              onSelectTarget={handleWheelTarget}
              wheelTargets={prefs.wheelTargets}
              mayShowHint={isHomeScreen && hydrated && !onboardingOpen && appDeckState === 'closed'}
              onOpenVoice={(stage, latchMode) =>
                handleOpenVoice(prefs.companionStartExpanded ? 2 : (stage || 1), true, Boolean(latchMode))
              }
              isCompanionActive={voiceModalOpen}
              isFanOpen={quickFanOpen}
              onToggleFan={setQuickFanOpen}
              onCloseCompanion={closeVoiceModal}
              companionIsListening={companionIsListening}
              companionIsProcessing={companionIsProcessing}
              companionIsSpeaking={companionIsSpeaking}
              ringColor={
                isHomeScreen || appDeckState !== 'closed'
                  ? DESIGN_TOKENS.neptune.highlight
                  : activeVisualTheme.primary
              }
            />
        )}

        <ModalPresence open={schubsOpen}>
          <Suspense fallback={LazyOverlayFallback}>
            <SchubsView
              projects={state.projects}
              run={schubsRun}
              firstIdea={schubsIdea}
              onPick={(skip) => pickSchubs(getSchubsContext(new Date()), skip)}
              onStart={(idea) =>
                setState((prev) => ({ ...prev, schubs: { ...prev.schubs, run: startRun(idea, new Date()) } }))
              }
              onFinish={finishSchubs}
              onClose={() => setSchubsOpen(false)}
            />
          </Suspense>
        </ModalPresence>

        {/* LEBENDIGER SECHSECK-BEGLEITER (3-STUFEN-MORPHING) */}
        <VoiceModal
          {...voiceModalProps}
          stage={companionStage}
          onStageChange={(newStage) => {
            if (newStage === 0) closeVoiceModal();
            else setCompanionStage(newStage);
          }}
          themeColors={{
            primary: activeVisualTheme.primary,
            highlight: activeVisualTheme.highlight,
            glow: activeVisualTheme.glow
          }}
          onOpenQuickFan={() => {
            closeVoiceModal();
            setQuickFanOpen(true);
          }}
          onListeningChange={setCompanionIsListening}
          onProcessingChange={setCompanionIsProcessing}
          onSpeakingChange={setCompanionIsSpeaking}
        />
        <ModalPresence open={inboxOpen}>
          <Suspense fallback={LazyOverlayFallback}>
            <InboxSheet
              {...inboxListProps}
              onClose={() => setInboxOpen(false)}
            />
          </Suspense>
        </ModalPresence>

        <ModalPresence open={deepResearchModalOpen}>
          <Suspense fallback={LazyOverlayFallback}>
            <DeepResearchAndAuditModal
              open={deepResearchModalOpen}
              projects={state.projects}
              activeProject={activeProject}
              starterProfile={prefs.starterProfile === 'neutral' ? 'neutral' : 'bandit'}
              userApiKey={state.userApiKey}
              fullState={state}
              themeColors={{
                primary: activeVisualTheme.primary,
                highlight: activeVisualTheme.highlight,
                label: activeDomain.toUpperCase()
              }}
              onClose={() => setDeepResearchModalOpen(false)}
              onSaveDossierToProject={handleSaveDossierToProject}
              onReconcileReceiptWithCart={handleReconcileReceiptWithCart}
              onAddTask={(projId, title, prio = 'Mittel', mins = 0) => {
                const ts = formatNow();
                const nowIso = new Date().toISOString();
                updateProject(projId, (p) => ({
                  ...p,
                  tasks: [
                    {
                      id: `t-${Date.now()}`,
                      title,
                      completed: false,
                      priority: prio,
                      estimatedMinutes: mins,
                      dayBlock: null,
                      reminderAt: '',
                      aiTouched: false,
                      capturedAt: nowIso,
                      captureContext: `Recherche · ${p.name}`,
                      lastModified: ts,
                      updatedAt: nowIso,
                      changeReason: 'Aus Recherche übernommen',
                      source: 'Recherche',
                      customMeta: {}
                    },
                    ...p.tasks
                  ]
                }));
              }}
              onAddKnowledge={handleAddKnowledge}
              onOpenSettings={(sec) => {
                openBackoffice(sec || 'ai');
              }}
              onReplaceFullStateFromCloud={handleReplaceFullStateFromCloud}
              onNotify={notify}
            />
          </Suspense>
        </ModalPresence>

        <SelfCheckModal
          open={selfCheckModalOpen}
          onClose={() => setSelfCheckModalOpen(false)}
          onSave={(entry) => {
            setState((prev) => ({ ...prev, selfChecks: [entry, ...prev.selfChecks] }));
            notify('Selbst-Check gespeichert.');
          }}
        />

        <Rundgang
          open={onboardingOpen}
          companionName={activeBrandMeta.companionName}
          appName={activeBrandMeta.appName}
          initialName={prefs.userName || ''}
          initialGeminiKey={state.userApiKey}
          thumbPosition={state.thumbHubPosition || 'center'}
          onChangeThumbPosition={(pos) => {
            setState((prev) => ({ ...prev, thumbHubPosition: pos }));
            saveThumbHubPosition(pos);
          }}
          onDone={handleRundgangDone}
        />

        <FloatingWindow
          open={newProjectModalOpen}
          title="Neues Projekt"
          subtitle={newProjDomain === 'private' ? 'Privat' : 'Business'}
          testId="new-project-window"
          onClose={() => setNewProjectModalOpen(false)}
        >
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'business', label: 'Business' },
                    { id: 'private', label: 'Privat' }
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setNewProjDomain(opt.id)}
                    className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      newProjDomain === opt.id
                        ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                        : 'bg-[#14171D] text-[#94A3B8] border-white/10 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={newProjName}
                onChange={(e) => setNewProjName(e.target.value)}
                placeholder="Projektname..."
                className="w-full min-h-[44px] px-3 py-2 rounded-xl text-xs bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
              />
              <input
                type="text"
                value={newProjSubtitle}
                onChange={(e) => setNewProjSubtitle(e.target.value)}
                placeholder="Kurzbeschreibung..."
                className="w-full min-h-[44px] px-3 py-2 rounded-xl text-xs bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewProjectModalOpen(false)}
                  className="min-h-[44px] px-3 py-1.5 text-xs text-[#94A3B8] hover:text-white cursor-pointer"
                >
                  Abbrechen
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!newProjName.trim()) return;
                    handleCreateProject({
                      name: newProjName,
                      subtitle: newProjSubtitle,
                      domain: newProjDomain
                    });
                    setNewProjName('');
                    setNewProjSubtitle('');
                    setNewProjectModalOpen(false);
                  }}
                  className="min-h-[44px] px-4 py-1.5 rounded-xl text-xs font-bold text-white border border-[#3B8B9E]/40 cursor-pointer"
                  style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
                >
                  Anlegen
                </button>
              </div>
            </div>
        </FloatingWindow>

        <ModalPresence open={Boolean(previewAttachment)}>
          {previewAttachment && (
            <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[3px] flex items-center justify-center p-4 bandit-overlay bandit-safe">
              <div
                className="max-w-2xl w-full rounded-3xl border border-white/15 overflow-hidden shadow-2xl flex flex-col max-h-[min(90vh,100%)] bandit-float"
                style={{ backgroundColor: THEME.bgCard }}
              >
                <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                  <span className="text-xs font-bold text-white truncate">
                    {previewAttachment.name} ({previewAttachment.size})
                  </span>
                  <button
                    type="button"
                    aria-label="Vorschau schließen"
                    onClick={() => setPreviewAttachment(null)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9CA3AF] hover:text-white cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {previewAttachment.type === 'image' && (
                  <div className="px-4 py-2 border-b border-white/10 bg-[#14171D] flex items-center gap-2">
                    <input
                      type="text"
                      value={newPinLabel}
                      onChange={(e) => setNewPinLabel(e.target.value)}
                      placeholder="Maß-Label (z.B. 'Breite: 85cm')... dann Foto anklicken"
                      className="flex-1 px-3 py-1.5 rounded-lg text-xs bg-[#252A34] text-white border border-white/10 placeholder-[#94A3B8]"
                    />
                    <span className="text-xs text-[#9CA3AF] shrink-0">Klick = Pin setzen</span>
                  </div>
                )}

                <div className="p-4 overflow-y-auto flex-1">
                  {previewAttachment.type === 'image' && previewAttachment.dataUrl && (
                    <div
                      className="relative inline-block mx-auto cursor-crosshair select-none"
                      onClick={handleImageClickForMeasurePin}
                    >
                      <img
                        src={previewAttachment.dataUrl}
                        alt={previewAttachment.name}
                        className="max-h-[60vh] mx-auto rounded-lg block"
                      />
                      {(photoPins[previewAttachment.id] || []).map((pin) => (
                        <div
                          key={pin.id}
                          className="absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md text-xs font-bold text-white shadow-lg flex items-center gap-1 border border-white/30"
                          style={{
                            left: `${pin.xPercent}%`,
                            top: `${pin.yPercent}%`,
                            backgroundColor: activeVisualTheme.primary
                          }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span>{pin.label}</span>
                          <button
                            type="button"
                            aria-label={`Pin ${pin.label} entfernen`}
                            onClick={(e) => {
                              e.stopPropagation();
                              const current = photoPins[previewAttachment.id] || [];
                              const next = {
                                ...photoPins,
                                [previewAttachment.id]: current.filter((p) => p.id !== pin.id)
                              };
                              setPhotoPins(next);
                              saveIdbItem(STORAGE_KEYS.PHOTO_PINS, next);
                              notify('Pin entfernt.');
                            }}
                            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-white/80 hover:text-white ml-0.5 cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {previewAttachment.type === 'pdf' && previewAttachment.dataUrl && (
                    <iframe
                      src={previewAttachment.dataUrl}
                      title={previewAttachment.name}
                      className="w-full h-[65vh] rounded-lg border border-white/10"
                    />
                  )}
                  {previewAttachment.type === 'text' && (
                    <pre className="p-3 rounded-lg bg-[#14171D] text-xs tabular-nums text-[#F1F5F9] whitespace-pre-wrap">
                      {previewAttachment.textContent || 'Kein Textinhalt.'}
                    </pre>
                  )}
                </div>
              </div>
            </div>
          )}
        </ModalPresence>

        {activeReminder && (
          <div
            role="alertdialog"
            aria-label="Aufgaben-Erinnerung"
            data-testid="in-app-reminder-banner"
            className="reminder-banner fixed left-1/2 -translate-x-1/2 z-[48] w-[calc(100%-24px)] max-w-[440px] rounded-2xl border p-3.5 shadow-2xl space-y-3 animate-fadeIn backdrop-blur-md"
            style={{
              backgroundColor: DESIGN_TOKENS.surface,
              borderColor: `${DESIGN_TOKENS.accentHoney}66`,
              boxShadow: '0 12px 36px rgba(0,0,0,0.7), 0 0 20px rgba(229,169,60,0.16)'
            }}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
                style={{
                  backgroundColor: `${DESIGN_TOKENS.accentHoney}1A`,
                  borderColor: `${DESIGN_TOKENS.accentHoney}44`
                }}
              >
                <Clock className="w-4 h-4" style={{ color: DESIGN_TOKENS.accentHoney }} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-[#E5A93C]">
                    {activeReminder.projectName}
                  </span>
                  <span className="text-xs tabular-nums text-[#94A3B8]">
                    ⏰ {formatReminderBadge(activeReminder.task.reminderAt)}
                  </span>
                  {activeReminder.shoulderTapLabel && (
                    <span
                      data-testid="shoulder-tap-stage-badge"
                      className="text-xs tabular-nums font-bold px-2 py-0.5 rounded-md border"
                      style={{
                        color: DESIGN_TOKENS.accentHoney,
                        backgroundColor: `${DESIGN_TOKENS.accentHoney}1A`,
                        borderColor: `${DESIGN_TOKENS.accentHoney}33`
                      }}
                    >
                      {activeReminder.shoulderTapLabel}
                    </span>
                  )}
                </div>
                <p className="text-sm font-semibold text-[#F1F5F9] leading-snug break-words mt-0.5">
                  {activeReminder.task.title}
                </p>
                {activeReminder.shoulderTapMessage && (
                  <p
                    data-testid="shoulder-tap-message"
                    className="text-xs text-[#94A3B8] leading-snug break-words mt-1"
                  >
                    {activeReminder.shoulderTapMessage}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  const { projectId, task, firedKey } = activeReminder;
                  const rec: ReminderRecurrence = task.reminderRecurrence || 'none';
                  const nowIso = new Date().toISOString();
                  if (rec === 'daily' || rec === 'weekly') {
                    const nextAt = computeNextRecurrenceReminder(task.reminderAt, rec);
                    handleUpdateTask(projectId, task.id, {
                      reminderAt: nextAt,
                      lastReminderFiredAt: nowIso,
                      lastShoulderTapStage: 0
                    });
                    notify(`Für heute erledigt – nächste Erinnerung ${formatReminderBadge(nextAt)}`);
                  } else {
                    handleUpdateTask(projectId, task.id, {
                      completed: true,
                      lastReminderFiredAt: nowIso,
                      lastShoulderTapStage: 0
                    });
                    registerExternalUndo({
                      message: `„${task.title}“ erledigt`,
                      undo: () => handleToggleTask(projectId, task.id)
                    });
                  }
                  dismissActiveReminder(firedKey);
                }}
                className="min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-bold text-[#14171D] active:scale-95 transition cursor-pointer flex items-center justify-center"
                style={{ backgroundColor: DESIGN_TOKENS.accentHoney }}
              >
                Erledigt ✓
              </button>
              <button
                type="button"
                onClick={() => {
                  const { projectId, task, firedKey } = activeReminder;
                  const snoozed = toLocalDateTimeInputValue(new Date(Date.now() + 30 * 60 * 1000));
                  handleUpdateTask(projectId, task.id, {
                    reminderAt: snoozed,
                    lastReminderFiredAt: undefined,
                    lastShoulderTapStage: 0
                  });
                  dismissActiveReminder(firedKey);
                  notify(`Erinnerung verschoben auf ${formatReminderBadge(snoozed)}.`);
                }}
                className="min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold bg-[#14171D] hover:bg-[#252A34] text-[#F1F5F9] border border-white/10 active:scale-95 transition cursor-pointer flex items-center justify-center"
              >
                +30 Min
              </button>
              <button
                type="button"
                onClick={() => {
                  const { projectId, task, firedKey } = activeReminder;
                  const rec: ReminderRecurrence = task.reminderRecurrence || 'none';
                  const nowIso = new Date().toISOString();
                  if (rec === 'daily' || rec === 'weekly') {
                    const nextAt = computeNextRecurrenceReminder(task.reminderAt, rec);
                    handleUpdateTask(projectId, task.id, {
                      reminderAt: nextAt,
                      lastReminderFiredAt: nowIso,
                      lastShoulderTapStage: 0
                    });
                  } else {
                    handleUpdateTask(projectId, task.id, {
                      lastReminderFiredAt: nowIso,
                      ...(activeReminder.shoulderTapStage ? { lastShoulderTapStage: 4 } : {})
                    });
                  }
                  dismissActiveReminder(firedKey);
                }}
                className="min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold bg-[#14171D] hover:bg-[#252A34] text-[#94A3B8] hover:text-[#F1F5F9] border border-white/10 active:scale-95 transition cursor-pointer flex items-center justify-center"
              >
                OK
              </button>
            </div>
          </div>
        )}

        {activeNudge && !activeReminder && (
          <NudgeBanner
            nudge={activeNudge}
            actionLabel={
              !activeNudge.target ? undefined : activeNudge.urgent ? 'Antworten' : activeNudge.idea ? 'Zeig her' : 'Los geht’s'
            }
            onAction={() => {
              if (activeNudge.target === 'schubs') openSchubs(activeNudge.idea);
              else if (activeNudge.target) openRound(activeNudge.target);
              dismissNudge();
            }}
            onDismiss={dismissNudge}
          />
        )}

        {storageAlerts}

        {toast && (
          // Sitzt unter dem Kopf, damit der Projektname lesbar bleibt, und lässt Tipps durch
          <div className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+6.75rem)] z-50 px-4 flex justify-center pointer-events-none">
            <div
              role="status"
              data-testid="app-notice"
              data-tone={resolveNoticeTone(toast)}
              className={`max-w-[360px] px-4 py-2.5 rounded-[20px] text-white text-sm font-semibold leading-snug flex items-start gap-2 border animate-fadeIn ${
                resolveNoticeTone(toast) === 'hint' ? 'border-[#E5A93C]/60' : ''
              }`}
              style={{
                backgroundColor: DESIGN_TOKENS.notice.background,
                ...(resolveNoticeTone(toast) === 'hint' ? {} : { borderColor: DESIGN_TOKENS.notice.border }),
                boxShadow: DESIGN_TOKENS.notice.shadow
              }}
            >
              {resolveNoticeTone(toast) === 'hint' ? (
                <Info className="w-4 h-4 shrink-0 text-[#E5A93C]" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span className="min-w-0 break-words">{toast}</span>
            </div>
          </div>
        )}
      </div>
    </div >
  );
}
