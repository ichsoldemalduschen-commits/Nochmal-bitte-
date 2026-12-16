import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Crosshair,
  RotateCcw,
  Sparkles,
  X
} from 'lucide-react';
import {
  AppFeedbackEntry,
  Attachment,
  BanditUserPreferences,
  CartItem,
  CompanionOperatingMode,
  SchubsRun,
  CustomMeta,
  DomainType,
  EventSalesLog,
  ForemanProposal,
  GoogleCalendarCacheState,
  InventoryItem,
  KnowledgeItem,
  KnowledgeKind,
  PriorityType,
  Project,
  ProjectTabId,
  ReminderRecurrence,
  SmartHomeSwitchItem,
  TaskItem,
  AmbientLightMode,
  WeekChange,
  WeeklyPlanBlock
} from '../types';
import { resolveProjectThemeColors } from '../config/brandConfig';
import { DESIGN_TOKENS } from '../config/designTokens';
import { LateLoadingHint } from '../components/LateLoadingHint';
import { ModalPresence } from '../components/ModalPresence';
import { StepByStepAudioGuide } from '../components/StepByStepAudioGuide';
import { useViewScroll } from '../hooks/useViewScroll';
import { PLUGIN_REGISTRY } from '../plugins/registry';
import {
  loadUserPrefs,
  saveUserPrefs,
  triggerHapticFeedback
} from '../services/storage';
import { UNDO_TOAST_MS } from '../config/runtimeConfig';
import type { ZentraleSectionId } from './BackofficeWorkspace';
import type { CartReconcileMatch } from '../services/receiptForeman';
import type { SavedScannedReceipt } from '../services/storage';
import { analyzeProjectConsistency } from '../services/silentThinker';
import {
  NavigationDrawer,
  FrontHeader,
  HomeScreenView,
  TasksView,
  KnowledgeView,
  ExtrasView,
  ForemanInboxCard,
  AppDeckView,
  AppDeckMiniAppId
} from './front';

import { ProjectTiles } from './front/ProjectTiles';
import type { RoundActions } from './front/rounds/roundTypes';

const CartView = React.lazy(() => import('./front/CartView').then((m) => ({ default: m.CartView })));
const ReceiptScanView = React.lazy(() =>
  import('./front/ReceiptScanView').then((m) => ({ default: m.ReceiptScanView }))
);
const DeepResearchView = React.lazy(() =>
  import('./front/DeepResearchView').then((m) => ({ default: m.DeepResearchView }))
);
const ProjectSettingsSheet = React.lazy(() =>
  import('./front/ProjectSettingsSheet').then((m) => ({ default: m.ProjectSettingsSheet }))
);

const LazyPanelFallback = <LateLoadingHint className="min-h-[180px] rounded-2xl bg-[#14171D]" />;

interface FrontWorkspaceProps {
  activeDomain: DomainType;
  allProjects?: Project[];
  domainProjects: Project[];
  activeProject?: Project;
  activeTab: ProjectTabId;
  highlightedItemId: string | null;
  userApiKey?: string;
  ambientLightMode?: AmbientLightMode;
  onSaveDossierToProject?: (
    projectId: string,
    title: string,
    markdownContent: string,
    followUpTasks: string[]
  ) => void;
  onReconcileReceiptWithCart?: (
    projectId: string,
    storeName: string,
    purchaseDate: string,
    totalAmount: string,
    items: Array<{ title: string; quantity: string; price: string }>
  ) => void;
  onReconcileCartItems?: (
    matches: CartReconcileMatch[],
    receipt: SavedScannedReceipt
  ) => void;
  onSwitchDomain: (d: DomainType) => void;
  onSelectProject: (id: string) => void;
  onChangeTab: (tab: ProjectTabId) => void;
  onOpenNewProjectModal: (domain?: DomainType) => void;
  onUploadProjectLogo?: (projectId: string, file: File) => void;
  onResetProjectLogo?: (projectId: string) => void;
  onOpenDeepResearchModal?: () => void;
  onConfirmRedDot: (
    projectId: string,
    section: 'tasks' | 'cart' | 'knowledge',
    itemId: string
  ) => void;
  onResetChecklist?: (projectId: string) => void;
  onResetChecklistForDeployment?: (projectId: string) => void;
  onToggleTask: (projectId: string, taskId: string) => void;
  onAddSubTask?: (projectId: string, taskId: string, title: string) => void;
  onToggleSubTask?: (projectId: string, taskId: string, subTaskId: string) => void;
  onDeleteSubTask?: (projectId: string, taskId: string, subTaskId: string) => void;
  onAddTask: (
    projectId: string,
    title: string,
    priority?: PriorityType,
    estimatedMinutes?: number,
    assemblyGroup?: string,
    reminderAt?: string,
    reminderRecurrence?: ReminderRecurrence,
    extra?: { isHurdleTask?: boolean }
  ) => void;
  inboxCount?: number;
  /** Dann liegt die Rückgängig-Leiste vor dem Eingang statt dahinter */
  inboxOpen?: boolean;
  onOpenInbox?: () => void;
  externalUndoAction?: { message: string; undo: () => void } | null;
  onClearExternalUndo?: () => void;
  onDeleteTask: (projectId: string, taskId: string) => void;
  onRestoreTask: (projectId: string, task: TaskItem, index: number) => void;
  onUpdateTask?: (projectId: string, taskId: string, patch: Partial<TaskItem>) => void;
  onMoveTask?: (fromProjectId: string, toProjectId: string, taskId: string) => void;
  onSendTaskToCart?: (projectId: string, title: string) => void;
  onAddKnowledge?: (
    projectId: string,
    kind: KnowledgeKind,
    title: string,
    content: string,
    attachments?: Attachment[]
  ) => void;
  onUpdateKnowledge?: (
    projectId: string,
    itemId: string,
    title: string,
    content: string
  ) => void;
  onDeleteKnowledge?: (projectId: string, knowledgeId: string) => void;
  onRestoreKnowledge?: (projectId: string, item: KnowledgeItem, insertIndex?: number) => void;
  onUploadKnowledgeAttachment?: (
    projectId: string,
    itemId: string,
    file: File
  ) => void;
  onPreviewAttachment: (att: Attachment) => void;
  onAddCartItems: (
    projectId: string,
    items: Array<{ title: string; quantity: string; price?: string; reason?: string }>
  ) => void;
  onToggleCartItem: (projectId: string, cartId: string) => void;
  onDeleteCartItem: (projectId: string, cartId: string) => void;
  onClearBoughtCartItems: (items: Array<{ projectId: string; cartId: string }>) => void;
  onRestoreCartItems: (projectId: string, items: CartItem[]) => void;
  onUpdateCartItem: (projectId: string, cartId: string, patch: Partial<CartItem>) => void;
  onMoveCartItem: (fromProjectId: string, cartId: string, listId: string) => void;
  cartListId?: string | null;
  onMoveKnowledge?: (fromProjectId: string, toProjectId: string, itemId: string) => void;
  onUpdateProjectMeta: (projectId: string, patch: CustomMeta) => void;
  onRecordEventSale: (entry: EventSalesLog) => void;
  /** Ohne Angabe sucht die App etwas aus */
  onOpenSchubs?: (project?: Project, taskId?: string) => void;
  /** Begleiter öffnen, zu diesem Projekt; mit Foto schon angehängt */
  onOpenCompanionFor?: (project?: Project, photo?: File) => void;
  schubsRun?: SchubsRun | null;
  onOpenAddonsBackoffice: (section?: ZentraleSectionId) => void;
  prefs?: BanditUserPreferences;
  nowStageEnabled?: boolean;
  onUpdatePrefs?: (patch: Partial<BanditUserPreferences>) => void;
  foremanProposals?: ForemanProposal[];
  dismissedThinkerIds?: string[];
  onAcceptForemanProposal?: (proposal: ForemanProposal) => void;
  onSnoozeForemanProposal?: (proposal: ForemanProposal) => void;
  onDismissForemanProposal?: (proposal: ForemanProposal) => void;
  onParkForemanProposal?: (proposal: ForemanProposal) => void;
  smartHomeSwitches?: SmartHomeSwitchItem[];
  haWebhookUrl?: string;
  onTriggerSmartHomeSwitch?: (switchId: string, triggeredAt: string) => void;
  isHomeScreen?: boolean;
  onChangeIsHomeScreen?: (home: boolean) => void;
  coldStartPulseActive?: boolean;
  appDeckState?: 'closed' | 'home' | AppDeckMiniAppId;
  appDeckOrigin?: 'home' | 'deck';
  onChangeAppDeckState?: (next: 'closed' | 'home' | AppDeckMiniAppId) => void;
  onOpenMiniAppFromHome?: (appId: AppDeckMiniAppId) => void;
  drawerOpen?: boolean;
  onChangeDrawerOpen?: (open: boolean) => void;
  projectSettingsOpen?: boolean;
  onChangeProjectSettingsOpen?: (open: boolean) => void;
  foremanSheetOpen?: boolean;
  onChangeForemanSheetOpen?: (open: boolean) => void;
  onAudioGuideOpenChange?: (isOpen: boolean, closeFn: () => void) => void;
  appFeedbackLog?: AppFeedbackEntry[];
  onUpdateAppFeedbackLog?: (entries: AppFeedbackEntry[]) => void;
  inventoryItems?: InventoryItem[];
  onUpdateInventoryItems?: (items: InventoryItem[]) => void;
  weeklyPlanBlocks?: WeeklyPlanBlock[];
  onUpdateWeeklyPlanBlocks?: (blocks: WeeklyPlanBlock[]) => void;
  weekChanges?: WeekChange[];
  roundActions?: RoundActions;
  onUpdateWeekChanges?: (changes: WeekChange[]) => void;
  onHighlightItem?: (itemId: string) => void;
  googleCalendarCache?: GoogleCalendarCacheState;
  googleCalendarTokenValid?: boolean;
  onPushWeeklyPlanToGoogle?: () => Promise<{ created: number; updated: number } | null>;
  onSyncGoogleEvents?: () => Promise<boolean | void>;
  onConnectGoogleCalendar?: () => Promise<boolean | void>;
  onChangeCompanionMode?: (mode: CompanionOperatingMode) => void;
  onSetQuietUntilIso?: (iso: string) => void;
  onUpdateProject?: (projectId: string, patch: Partial<Project>) => void;
  onToggleArchiveProject?: (projectId: string) => void;
  onTogglePluginForProject?: (projectId: string, pluginId: string) => void;
  onToggleTabForProject?: (
    projectId: string,
    tab: 'tasks' | 'cart' | 'knowledge' | 'extras'
  ) => void;
  onNotify: (msg: string) => void;
}

export const FrontWorkspace: React.FC<FrontWorkspaceProps> = ({
  activeDomain,
  allProjects = [],
  domainProjects,
  activeProject,
  activeTab,
  highlightedItemId,
  userApiKey,
  onSwitchDomain,
  onSelectProject,
  onChangeTab,
  onOpenNewProjectModal,
  onUploadProjectLogo,
  onResetProjectLogo: _onResetProjectLogo,
  onOpenDeepResearchModal,
  onConfirmRedDot,
  onResetChecklist,
  onResetChecklistForDeployment,
  onToggleTask,
  onAddSubTask,
  onToggleSubTask,
  onDeleteSubTask,
  onAddTask,
  inboxCount,
  inboxOpen = false,
  onOpenInbox,
  externalUndoAction,
  onClearExternalUndo,
  onDeleteTask,
  onRestoreTask,
  onUpdateTask,
  onMoveTask,
  onSendTaskToCart,
  onAddKnowledge,
  onUpdateKnowledge,
  onDeleteKnowledge,
  onRestoreKnowledge,
  onUploadKnowledgeAttachment,
  onPreviewAttachment,
  onAddCartItems,
  onToggleCartItem,
  onDeleteCartItem,
  onClearBoughtCartItems,
  onRestoreCartItems,
  onUpdateCartItem,
  onMoveCartItem,
  cartListId,
  onMoveKnowledge,
  onUpdateProjectMeta,
  onRecordEventSale,
  onOpenSchubs,
  onOpenCompanionFor,
  schubsRun,
  onOpenAddonsBackoffice,
  prefs: prefsProp,
  nowStageEnabled,
  onUpdatePrefs: onUpdatePrefsProp,
  foremanProposals = [],
  dismissedThinkerIds = [],
  onAcceptForemanProposal,
  onSnoozeForemanProposal,
  onDismissForemanProposal,
  onParkForemanProposal,
  smartHomeSwitches = [],
  haWebhookUrl = '',
  onTriggerSmartHomeSwitch,
  isHomeScreen = false,
  onChangeIsHomeScreen,
  coldStartPulseActive = false,
  ambientLightMode = 'shimmer',
  onSaveDossierToProject,
  onReconcileReceiptWithCart,
  onReconcileCartItems,
  appDeckState: appDeckStateProp,
  appDeckOrigin = 'deck',
  onChangeAppDeckState,
  onOpenMiniAppFromHome,
  drawerOpen: drawerOpenProp,
  onChangeDrawerOpen,
  projectSettingsOpen: projectSettingsOpenProp,
  onChangeProjectSettingsOpen,
  foremanSheetOpen: foremanSheetOpenProp,
  onChangeForemanSheetOpen,
  onAudioGuideOpenChange,
  appFeedbackLog = [],
  onUpdateAppFeedbackLog,
  inventoryItems = [],
  onUpdateInventoryItems,
  weeklyPlanBlocks = [],
  onUpdateWeeklyPlanBlocks,
  weekChanges = [],
  roundActions,
  onUpdateWeekChanges,
  onHighlightItem,
  googleCalendarCache,
  googleCalendarTokenValid = false,
  onPushWeeklyPlanToGoogle,
  onSyncGoogleEvents,
  onConnectGoogleCalendar,
  onChangeCompanionMode,
  onSetQuietUntilIso,
  onUpdateProject,
  onToggleArchiveProject,
  onTogglePluginForProject,
  onToggleTabForProject,
  onNotify
}) => {
  const [localPrefs, setLocalPrefs] = useState<BanditUserPreferences>(loadUserPrefs);
  const prefs = prefsProp || localPrefs;
  const [localDrawerOpen, setLocalDrawerOpen] = useState(false);
  const drawerOpen = drawerOpenProp ?? localDrawerOpen;
  const setDrawerOpen = (next: boolean) => {
    if (onChangeDrawerOpen) onChangeDrawerOpen(next);
    else setLocalDrawerOpen(next);
  };
  const [localAppDeckState, setLocalAppDeckState] = useState<'closed' | 'home' | AppDeckMiniAppId>('closed');
  const appDeckState = appDeckStateProp ?? localAppDeckState;
  const setAppDeckState = (next: 'closed' | 'home' | AppDeckMiniAppId) => {
    if (onChangeAppDeckState) onChangeAppDeckState(next);
    else setLocalAppDeckState(next);
  };
  const [localProjectSettingsOpen, setLocalProjectSettingsOpen] = useState(false);
  const projectSettingsOpen = projectSettingsOpenProp ?? localProjectSettingsOpen;
  const setProjectSettingsOpen = (next: boolean) => {
    if (onChangeProjectSettingsOpen) onChangeProjectSettingsOpen(next);
    else setLocalProjectSettingsOpen(next);
  };
  const [localForemanSheetOpen, setLocalForemanSheetOpen] = useState(false);
  const foremanSheetOpen = foremanSheetOpenProp ?? localForemanSheetOpen;
  const setForemanSheetOpen = (next: boolean) => {
    if (onChangeForemanSheetOpen) onChangeForemanSheetOpen(next);
    else setLocalForemanSheetOpen(next);
  };
  const [externalAddTaskSeq, setExternalAddTaskSeq] = useState(0);
  const [activeAudioGuideExp, setActiveAudioGuideExp] = useState<any | null>(null);
  const prevAudioGuideOpenRef = useRef(false);

  useEffect(() => {
    const isOpen = Boolean(activeAudioGuideExp);
    if (prevAudioGuideOpenRef.current !== isOpen) {
      prevAudioGuideOpenRef.current = isOpen;
      onAudioGuideOpenChange?.(isOpen, () => setActiveAudioGuideExp(null));
    }
  }, [activeAudioGuideExp]);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // 4-Sekunden-Rückgängig-Leiste State
  const [undoAction, setUndoAction] = useState<{ message: string; undo: () => void } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Zentraler Honig-Gold-Hinweis-Toast State (#E5A93C)
  const [configNotice, setConfigNotice] = useState<{ message: string; actionLabel: string; section?: ZentraleSectionId } | null>(null);
  const configNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const drawerDragXRef = useRef<number>(0);
  const [drawerDragX, setDrawerDragX] = useState<number>(0);

  const handleRegisterUndo = (action: { message: string; undo: () => void }) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoAction(action);
    undoTimerRef.current = setTimeout(() => {
      setUndoAction(null);
    }, UNDO_TOAST_MS);
  };

  const showConfigNotice = (message: string, actionLabel: string = 'Einstellungen', section?: ZentraleSectionId) => {
    if (configNoticeTimerRef.current) clearTimeout(configNoticeTimerRef.current);
    triggerHapticFeedback([20, 30]);
    setConfigNotice({ message, actionLabel, section });
    configNoticeTimerRef.current = setTimeout(() => {
      setConfigNotice(null);
    }, 4500);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStartXRef.current = t.clientX;
    touchStartYRef.current = t.clientY;
    drawerDragXRef.current = 0;
    setDrawerDragX(0);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const t = e.touches[0];
    const deltaX = t.clientX - touchStartXRef.current;
    const deltaY = Math.abs(t.clientY - touchStartYRef.current);
    if (deltaY > 60) return; // vertical scroll – ignore

    if (!drawerOpen && touchStartXRef.current <= 30 && deltaX > 0) {
      const drag = Math.min(deltaX, window.innerWidth * 0.85);
      drawerDragXRef.current = drag;
      setDrawerDragX(drag);
    } else if (drawerOpen && deltaX < 0) {
      const drag = Math.max(deltaX, -(window.innerWidth * 0.85));
      drawerDragXRef.current = drag;
      setDrawerDragX(drag);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const t = e.changedTouches[0];
    const deltaX = t.clientX - touchStartXRef.current;
    const deltaY = Math.abs(t.clientY - touchStartYRef.current);

    if (!drawerOpen && touchStartXRef.current <= 30 && deltaX > 50 && deltaY < 60) {
      setDrawerOpen(true);
    } else if (drawerOpen && deltaX < -50 && deltaY < 60) {
      setDrawerOpen(false);
    }
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    setDrawerDragX(0);
    drawerDragXRef.current = 0;
  };

  const updatePrefs = (patch: Partial<BanditUserPreferences>) => {
    if (onUpdatePrefsProp) {
      onUpdatePrefsProp(patch);
      return;
    }
    const next = { ...prefs, ...patch };
    setLocalPrefs(next);
    void saveUserPrefs(next);
  };

  // Gemeinsame Bereiche (Heute, Werkzeuge, Einkauf) bleiben Neptune; Projektfarbe nur im Projekt
  const inSharedArea = isHomeScreen || appDeckState !== 'closed';
  const themeColors = useMemo(() => {
    const resolved = inSharedArea
      ? resolveProjectThemeColors({ id: 'gemeinsam', domain: 'business', accentColor: DESIGN_TOKENS.neptune.highlight, customMeta: {} })
      : resolveProjectThemeColors(activeProject, activeDomain);
    return {
      primary: resolved.primary,
      highlight: resolved.highlight,
      readableText: resolved.readableText,
      glow: resolved.glow,
      label: resolved.label
    };
  }, [activeDomain, activeProject, inSharedArea]);

  const isPrivDomain = (d?: DomainType) => d === 'private';
  const projectsSource = allProjects.length > 0 ? allProjects : domainProjects;
  const workProjects = projectsSource.filter((p) => !p.archived && !isPrivDomain(p.domain));
  const privateProjects = projectsSource.filter((p) => !p.archived && isPrivDomain(p.domain));

  const activePlugins = PLUGIN_REGISTRY.filter((pl) =>
    (activeProject?.enabledPlugins || []).includes(pl.id)
  );

  const isTabEnabled = (
    proj: Project | undefined,
    tab: 'tasks' | 'cart' | 'knowledge' | 'extras'
  ): boolean => {
    if (!proj) return true;
    const tabs = proj.enabledTabs || ['tasks', 'cart', 'knowledge', 'extras'];
    return tabs.includes(tab);
  };

  // Ausgeblendeter Bereich: zurück auf die Anfangsseite des Projekts
  useEffect(() => {
    if (
      activeProject &&
      (activeTab === 'cart' || activeTab === 'knowledge' || activeTab === 'extras') &&
      !isTabEnabled(activeProject, activeTab)
    ) {
      onChangeTab('tasks');
    }
  }, [activeProject, activeTab, onChangeTab]);

  const selectProjectAndSection = (proj: Project, tab: ProjectTabId) => {
    setAppDeckState('closed');
    onChangeIsHomeScreen?.(false);
    if (proj.domain !== activeDomain) onSwitchDomain(proj.domain);
    onSelectProject(proj.id);
    onChangeTab(tab);
    setDrawerOpen(false);
  };

  const isProjectStart = activeTab === 'tasks';
  const showTasksSection = isProjectStart && isTabEnabled(activeProject, 'tasks');
  const showCartSection =
    activeTab === 'cart' && isTabEnabled(activeProject, 'cart');
  const showKnowledgeSection = activeTab === 'knowledge' && isTabEnabled(activeProject, 'knowledge');
  const showExtrasSection = activeTab === 'extras' && isTabEnabled(activeProject, 'extras');
  const showReceiptSection = activeTab === 'receipt';
  const showResearchSection = activeTab === 'research';

  const visibleForemanProposals = useMemo(() => {
    if (!activeProject) return [];
    const nowMs = Date.now();
    const storedById = new Map(foremanProposals.map((p) => [p.id, p]));

    const thinkerProposals: ForemanProposal[] =
      prefs.silentThinkerEnabled !== false
        ? analyzeProjectConsistency(activeProject, dismissedThinkerIds).filter((tp) => {
            const stored = storedById.get(tp.id);
            if (!stored) return true;
            if (stored.status === 'dismissed' || stored.status === 'accepted') return false;
            if (stored.status === 'snoozed' && stored.snoozedUntil) {
              const until = Date.parse(stored.snoozedUntil);
              if (Number.isFinite(until) && until > nowMs) return false;
            }
            return true;
          })
        : [];

    const murmurProposals: ForemanProposal[] =
      prefs.murmurAutopilotEnabled !== false
        ? foremanProposals.filter((p) => {
            if (p.kind !== 'murmur-research') return false;
            if (p.projectId !== activeProject.id) return false;
            if (p.status === 'accepted' || p.status === 'dismissed') return false;
            if (p.status === 'snoozed' && p.snoozedUntil) {
              const until = Date.parse(p.snoozedUntil);
              if (Number.isFinite(until) && until > nowMs) return false;
            }
            return true;
          })
        : [];

    return [...murmurProposals, ...thinkerProposals];
  }, [
    activeProject,
    prefs.silentThinkerEnabled,
    prefs.murmurAutopilotEnabled,
    foremanProposals,
    dismissedThinkerIds
  ]);

  const allVisibleForemanProposals = useMemo(() => {
    const nowMs = Date.now();
    const storedById = new Map(foremanProposals.map((p) => [p.id, p]));
    const activeProjs = projectsSource.filter((p) => !p.archived);
    const thinkerProps: ForemanProposal[] =
      prefs.silentThinkerEnabled !== false
        ? activeProjs.flatMap((proj) =>
            analyzeProjectConsistency(proj, dismissedThinkerIds).filter((tp) => {
              const stored = storedById.get(tp.id);
              if (!stored) return true;
              if (stored.status === 'dismissed' || stored.status === 'accepted') return false;
              if (stored.status === 'snoozed' && stored.snoozedUntil) {
                const until = Date.parse(stored.snoozedUntil);
                if (Number.isFinite(until) && until > nowMs) return false;
              }
              return true;
            })
          )
        : [];
    const murmurProps: ForemanProposal[] =
      prefs.murmurAutopilotEnabled !== false
        ? foremanProposals.filter((p) => {
            if (p.kind !== 'murmur-research') return false;
            if (p.status === 'accepted' || p.status === 'dismissed') return false;
            if (p.status === 'snoozed' && p.snoozedUntil) {
              const until = Date.parse(p.snoozedUntil);
              if (Number.isFinite(until) && until > nowMs) return false;
            }
            return true;
          })
        : [];
    return [...murmurProps, ...thinkerProps];
  }, [
    projectsSource,
    prefs.silentThinkerEnabled,
    prefs.murmurAutopilotEnabled,
    foremanProposals,
    dismissedThinkerIds
  ]);

  const canOpenForemanOverlay =
    visibleForemanProposals.length > 0 &&
    Boolean(onAcceptForemanProposal && onSnoozeForemanProposal && onDismissForemanProposal);

  useEffect(() => {
    if (foremanSheetOpen && visibleForemanProposals.length === 0) {
      setForemanSheetOpen(false);
    }
  }, [foremanSheetOpen, visibleForemanProposals.length]);

  // Startseite → Projekt → App-Deck → einzelne App: je tiefer, desto größer
  const projectView = `project:${activeProject?.id}:${activeTab}`;
  const isDeckOpen = appDeckState !== 'closed';
  useViewScroll(
    isDeckOpen ? `deck:${appDeckState}` : isHomeScreen ? 'home' : projectView,
    isDeckOpen ? (appDeckState === 'home' ? 3 : 4) : isHomeScreen ? 0 : isProjectStart ? 1 : 2
  );

  const ambientStageColor =
    inSharedArea ? DESIGN_TOKENS.neptune.base : themeColors.primary;

  return (
    <div
      className="relative min-h-[75vh] space-y-3.5 pb-40 [&>.fixed]:!mt-0"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Edge-Zone: unsichtbares 30px-Band am linken Viewport-Rand für Edge-Pull-Erkennung */}
      {!drawerOpen && (
        <div
          className="fixed top-0 left-0 h-full w-[30px] z-30 pointer-events-none"
          aria-hidden="true"
        />
      )}

      {/* ORGANISCHE HINTERGRUNDBELEUCHTUNG */}
      {ambientLightMode === 'static' && (
        <div
          className="pointer-events-none fixed top-0 left-1/2 -translate-x-1/2 w-full max-w-[650px] h-[450px] blur-[120px] opacity-10 transition-all duration-700 z-0 rounded-full"
          style={{ backgroundColor: ambientStageColor }}
          aria-hidden="true"
        />
      )}

      {ambientLightMode === 'shimmer' && (
        <div
          className="pointer-events-none fixed inset-0 overflow-hidden z-0"
          aria-hidden="true"
        >
          {/* Blob 1: Oben links */}
          <div
            className="absolute -top-[10%] -left-[10%] w-[480px] h-[480px] rounded-full blur-[130px] ambient-shimmer-blob-1"
            style={{ backgroundColor: ambientStageColor }}
          />
          {/* Blob 2: Rechts mittig */}
          <div
            className="absolute top-[28%] -right-[15%] w-[520px] h-[520px] rounded-full blur-[140px] ambient-shimmer-blob-2"
            style={{ backgroundColor: ambientStageColor }}
          />
          {/* Blob 3: Unten links */}
          <div
            className="absolute bottom-[10%] -left-[5%] w-[440px] h-[440px] rounded-full blur-[130px] ambient-shimmer-blob-3"
            style={{ backgroundColor: ambientStageColor }}
          />
        </div>
      )}

      {/* Weicher dunkler Fade-Out-Verlauf am unteren Bildschirmrand (transparent → #14171D) */}
      <div
        className="pointer-events-none fixed bottom-0 left-0 right-0 h-28 bg-gradient-to-t from-[#14171D] via-[#14171D]/85 to-transparent z-20"
        aria-hidden="true"
      />

      {/* ZENTRALER HONIG-GOLD-HINWEIS-TOAST (#E5A93C) BEI FEHLENDEN KEYS / FUNKTIONEN */}
      {configNotice && (
        <div
          role="alert"
          className="fixed top-[calc(env(safe-area-inset-top)+1.25rem)] left-1/2 -translate-x-1/2 z-50 w-[84%] max-w-[360px] min-h-[44px] px-4 py-3 rounded-[20px] border flex items-center justify-between gap-3 animate-fadeIn"
          style={{
            backgroundColor: DESIGN_TOKENS.notice.background,
            borderColor: 'rgba(229,169,60,0.45)',
            boxShadow: DESIGN_TOKENS.notice.shadow
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <Sparkles className="w-4 h-4 text-[#E5A93C] shrink-0" />
            <span className="text-xs font-medium text-[#F1F5F9] leading-snug">
              {configNotice.message}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfigNotice(null);
              onOpenAddonsBackoffice(configNotice.section);
            }}
            className="min-h-[44px] px-3.5 rounded-xl text-xs font-bold text-[#14171D] shrink-0 active:scale-95 transition cursor-pointer flex items-center justify-center shadow-sm"
            style={{ backgroundColor: '#E5A93C' }}
          >
            {configNotice.actionLabel}
          </button>
        </div>
      )}

      {/* 4-SEKUNDEN-RÜCKGÄNGIG-LEISTE (direkt über der unteren Leiste, auch über schwebendem Einkauf) */}
      {(undoAction || externalUndoAction) && (
        <div
          role="status"
          data-testid="undo-toast-bar"
          className={`fixed bottom-[calc(max(1rem,env(safe-area-inset-bottom))+4rem)] left-1/2 -translate-x-1/2 ${
            inboxOpen ? 'z-[59]' : 'z-[47]'
          } w-[84%] max-w-[360px] min-h-[44px] px-4 py-2 rounded-[20px] border flex items-center justify-between gap-3 animate-fadeIn`}
          style={{
            backgroundColor: DESIGN_TOKENS.notice.background,
            borderColor: DESIGN_TOKENS.notice.border,
            boxShadow: DESIGN_TOKENS.notice.shadow
          }}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <RotateCcw className="w-4 h-4 text-[#C5E4EA] shrink-0" />
            <span className="text-xs font-medium text-[#F1F5F9] truncate">
              {(undoAction || externalUndoAction)!.message}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              const active = undoAction || externalUndoAction;
              active?.undo();
              setUndoAction(null);
              onClearExternalUndo?.();
              triggerHapticFeedback(10);
            }}
            className="min-h-[44px] min-w-[44px] px-3 -mr-2 rounded-xl text-sm font-bold text-white shrink-0 active:scale-95 transition cursor-pointer flex items-center justify-center"
          >
            Rückgängig
          </button>
        </div>
      )}

      {/* ADHS-FUNKTION: "WO WAR ICH GERADE?"-ANKER (Ruhige Fläche auf Projektbühne) */}
      {!isHomeScreen &&
        appDeckState === 'closed' &&
        prefs.adhdMasterEnabled &&
        prefs.adhdFocusAnchor &&
        prefs.activeFocusTaskTitle && (
          <div
            className="p-4 rounded-2xl border flex items-center justify-between gap-3 shadow-xl transition-all duration-300"
            style={{
              backgroundColor: '#1C2028',
              borderColor: 'rgba(59, 139, 158, 0.35)'
            }}
          >
            <div
              className="flex items-center gap-3 min-w-0 cursor-pointer flex-1"
              onClick={() => {
                if (prefs.activeFocusProjectId) {
                  onSelectProject(prefs.activeFocusProjectId);
                }
              }}
            >
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-[#163A44] border border-[#3B8B9E]/45">
                <Crosshair className="w-[18px] h-[18px] text-[#3B8B9E] animate-pulse" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#94A3B8]">
                  Aktiver Fokus-Anker (Gerade dran)
                </div>
                <div className="text-[15px] font-semibold text-[#F1F5F9] truncate">
                  {prefs.activeFocusTaskTitle}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                updatePrefs({
                  activeFocusTaskId: null,
                  activeFocusTaskTitle: null,
                  activeFocusProjectId: null
                })
              }
              className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold bg-[#14171D] hover:bg-[#252A34] text-[#94A3B8] hover:text-white shrink-0 border border-white/[0.07] active:scale-95 transition cursor-pointer"
            >
              Lösen
            </button>
          </div>
        )}

      {/* LINKER SWIPE-DRAWER (z-[55] damit über minimiertem VoiceModal z-50) */}
      <NavigationDrawer
        drawerOpen={drawerOpen}
        drawerDragX={drawerDragX}
        themeColors={themeColors}
        workProjects={workProjects}
        privateProjects={privateProjects}
        activeProject={activeProject}
        isHomeScreen={isHomeScreen}
        activeTab={activeTab}
        isAppDeckOpen={appDeckState !== 'closed'}
        starterProfile={prefs.starterProfile}
        companionMode={prefs.companionMode || 'workshop'}
        quietUntilIso={prefs.quietUntilIso || ''}
        onChangeCompanionMode={(mode) => {
          if (onChangeCompanionMode) onChangeCompanionMode(mode);
          else updatePrefs({ companionMode: mode });
        }}
        onSetQuietUntilIso={(iso) => {
          if (onSetQuietUntilIso) onSetQuietUntilIso(iso);
          else updatePrefs({ quietUntilIso: iso });
        }}
        onOpenHomeScreen={() => {
          setAppDeckState('closed');
          onChangeIsHomeScreen?.(true);
        }}
        onSelectProjectAndSection={selectProjectAndSection}
        onOpenAppDeck={() => setAppDeckState('home')}
        onClose={() => setDrawerOpen(false)}
        onOpenAddonsBackoffice={onOpenAddonsBackoffice}
        isTabEnabled={isTabEnabled}
      />

      {/* PROJEKTÜBERGREIFENDES APP-DECK, ZENTRALER HOMESCREEN ODER PROJEKTANSICHT */}
      {appDeckState !== 'closed' && activeProject ? (
        <AppDeckView
          activeAppId={appDeckState === 'home' ? null : appDeckState}
          backButtonLabel={
            appDeckState === 'week-round' || appDeckState === 'day-close'
              ? 'Zurück'
              : appDeckOrigin === 'home'
                ? 'Heute'
                : 'Werkzeuge'
          }
          onSelectApp={(miniId) =>
            setAppDeckState(miniId || (appDeckOrigin === 'home' ? 'closed' : 'home'))
          }
          onOpenDrawer={() => setDrawerOpen(true)}
          activeProject={activeProject}
          allProjects={projectsSource}
          themeColors={themeColors}
          prefs={prefs}
          searchQuery={searchQuery}
          highlightedItemId={highlightedItemId}
          userApiKey={userApiKey}
          onToggleCartItem={onToggleCartItem}
          onDeleteCartItem={onDeleteCartItem}
          onClearBoughtCartItems={onClearBoughtCartItems}
          onRestoreCartItems={onRestoreCartItems}
          onAddCartItems={onAddCartItems}
          onUpdateCartItem={onUpdateCartItem}
          onMoveCartItem={onMoveCartItem}
          cartListId={cartListId}
          onConfirmRedDot={onConfirmRedDot}
          onReconcileReceiptWithCart={
            onReconcileReceiptWithCart ||
            ((projectId, storeName, _purchaseDate, _totalAmount, items) => {
              onAddCartItems(
                projectId,
                items.map((it) => ({
                  title: it.title,
                  quantity: it.quantity,
                  price: it.price,
                  reason: `Aus Kassenbon ${storeName}`
                }))
              );
            })
          }
          onReconcileCartItems={onReconcileCartItems}
          onAddKnowledge={onAddKnowledge}
          onAddTask={onAddTask}
          onSaveDossierToProject={onSaveDossierToProject}
          onParkForemanProposal={onParkForemanProposal}
          appFeedbackLog={appFeedbackLog}
          onUpdateAppFeedbackLog={onUpdateAppFeedbackLog || (() => {})}
          inventoryItems={inventoryItems}
          onUpdateInventoryItems={onUpdateInventoryItems}
          weeklyPlanBlocks={weeklyPlanBlocks}
          onUpdateWeeklyPlanBlocks={onUpdateWeeklyPlanBlocks}
          weekChanges={weekChanges}
          onUpdateWeekChanges={onUpdateWeekChanges}
          roundActions={roundActions}
          onSelectProject={(proj) => selectProjectAndSection(proj, 'tasks')}
          onOpenNewProjectModal={onOpenNewProjectModal}
          googleCalendarCache={googleCalendarCache}
          googleCalendarTokenValid={googleCalendarTokenValid}
          onPushWeeklyPlanToGoogle={onPushWeeklyPlanToGoogle}
          onSyncGoogleEvents={onSyncGoogleEvents}
          onConnectGoogleCalendar={onConnectGoogleCalendar}
          foremanProposals={allVisibleForemanProposals}
          onAcceptForemanProposal={onAcceptForemanProposal}
          onSnoozeForemanProposal={onSnoozeForemanProposal}
          onDismissForemanProposal={onDismissForemanProposal}
          smartHomeSwitches={smartHomeSwitches}
          haWebhookUrl={haWebhookUrl}
          onTriggerSmartHomeSwitch={onTriggerSmartHomeSwitch}
          onOpenSettings={(sec) => onOpenAddonsBackoffice(sec)}
          onRegisterUndo={handleRegisterUndo}
          onConfigMissing={(msg) => showConfigNotice(msg, 'Einstellungen', 'ai')}
          onNotify={onNotify}
        />
      ) : isHomeScreen ? (
        <HomeScreenView
          allProjects={projectsSource}
          prefs={prefs}
          coldStartPulseActive={coldStartPulseActive}
          appFeedbackLog={appFeedbackLog}
          inventoryItems={inventoryItems}
          weeklyPlanBlocks={weeklyPlanBlocks}
          weekChanges={weekChanges}
          googleEvents={prefs.googleCalendarSyncEnabled ? googleCalendarCache?.events || [] : []}
          foremanProposals={allVisibleForemanProposals}
          smartHomeSwitches={smartHomeSwitches}
          inboxCount={inboxCount}
          onOpenInbox={onOpenInbox}
          rounds={roundActions?.state}
          schubsRun={schubsRun}
          onOpenSchubs={() => onOpenSchubs?.()}
          onToggleTask={onToggleTask}
          onOpenTask={(proj, task) => {
            selectProjectAndSection(proj, 'tasks');
            onHighlightItem?.(task.id);
          }}
          onOpenProject={(proj) => selectProjectAndSection(proj, 'tasks')}
          onTodayTool={(tool, proj, photo) => {
            if (tool === 'photo' || tool === 'note') {
              onOpenCompanionFor?.(proj, photo);
              return;
            }
            if (tool === 'shopping' && proj && isTabEnabled(proj, 'cart')) {
              selectProjectAndSection(proj, 'cart');
              return;
            }
            const miniAppId = tool === 'shopping' ? 'cart' : 'receipt';
            if (onOpenMiniAppFromHome) onOpenMiniAppFromHome(miniAppId);
            else setAppDeckState(miniAppId);
          }}
          onRegisterUndo={handleRegisterUndo}
          onOpenMiniApp={(miniAppId) => {
            if (onOpenMiniAppFromHome) {
              onOpenMiniAppFromHome(miniAppId);
            } else {
              setAppDeckState(miniAppId);
            }
          }}
          onOpenZentrale={() => onOpenAddonsBackoffice()}
          onOpenDrawer={() => setDrawerOpen(true)}
        />
      ) : (
        <>
          {/* SCHLANKER PROJEKT-HEADER */}
          {activeProject && (
            <FrontHeader
              activeProject={activeProject}
              themeColors={themeColors}
              showSearch={showSearch}
              searchQuery={searchQuery}
              foremanCount={visibleForemanProposals.length}
              showForemanButton={canOpenForemanOverlay}
              hasCompletedTasks={activeProject.tasks.some((t) => t.completed)}
              onToggleSearch={() => {
                setShowSearch((s) => !s);
                if (showSearch) setSearchQuery('');
              }}
              onSetSearchQuery={setSearchQuery}
              onOpenDrawer={() => setDrawerOpen(true)}
              onOpenForeman={() => setForemanSheetOpen(true)}
              onOpenProjectSettings={
                onUpdateProject ? () => setProjectSettingsOpen(true) : undefined
              }
              onResetChecklist={() => {
                if (!activeProject) return;
                if (onResetChecklist) onResetChecklist(activeProject.id);
                else if (onResetChecklistForDeployment) {
                  onResetChecklistForDeployment(activeProject.id);
                }
              }}
              onRequestAddTask={() => {
                if (!activeProject) return;
                if (!showTasksSection) {
                  onChangeTab('tasks');
                }
                setExternalAddTaskSeq((seq) => seq + 1);
              }}
              onOpenTaskSettings={() => onOpenAddonsBackoffice('focus')}
              onUploadProjectLogo={onUploadProjectLogo}
            />
          )}

          {/* HAUPTARBEITSFELD */}
          {activeProject && (
            <div className="space-y-4">
              {isProjectStart ? (
                <ProjectTiles
                  project={activeProject}
                  tabs={(['cart', 'knowledge', 'extras'] as const).filter(
                    (tab) =>
                      isTabEnabled(activeProject, tab) &&
                      (tab !== 'extras' || activePlugins.length > 0 || prefs.smartHomeEnabled === true)
                  )}
                  onOpen={onChangeTab}
                />
              ) : (
                <button
                  type="button"
                  data-testid="project-back-btn"
                  onClick={() => onChangeTab('tasks')}
                  className="min-h-[44px] px-3.5 rounded-2xl bg-[#1C2028] text-[#F1F5F9] border border-white/[0.07] flex items-center gap-2 text-sm font-semibold active:scale-95 transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 text-[#3B8B9E] shrink-0" />
                  Aufgaben
                </button>
              )}

              {/* SEKTION 1: TASKS */}
              {showTasksSection && (
                <TasksView
                  activeProject={activeProject}
                  allProjects={allProjects}
                  themeColors={themeColors}
                  prefs={prefs}
                  taskExtendedMetaEnabled={prefs.taskExtendedMetaEnabled !== false}
                  changeHistoryEnabled={prefs.changeHistoryEnabled !== false}
                  nowStageEnabled={
                    typeof nowStageEnabled === 'boolean'
                      ? nowStageEnabled
                      : prefs.nowStageEnabled === true
                  }
                  searchQuery={searchQuery}
                  highlightedItemId={highlightedItemId}
                  onToggleTask={onToggleTask}
                  onAddSubTask={onAddSubTask}
                  onToggleSubTask={onToggleSubTask}
                  onDeleteSubTask={onDeleteSubTask}
                  onAddTask={onAddTask}
                  onDeleteTask={onDeleteTask}
                  onRestoreTask={onRestoreTask}
                  onUpdateTask={onUpdateTask}
                  onMoveTask={onMoveTask}
                  onSendTaskToCart={onSendTaskToCart}
                  onAddCartItems={onAddCartItems}
                  onConfirmRedDot={onConfirmRedDot}
                  onUpdatePrefs={updatePrefs}
                  onStartSchubs={(taskId) => onOpenSchubs?.(activeProject, taskId)}
                  externalAddTaskSeq={externalAddTaskSeq}
                  onNotify={onNotify}
                  onRegisterUndo={handleRegisterUndo}
                  onConfigMissing={(msg) => showConfigNotice(msg, 'Einstellungen', 'ai')}
                />
              )}

              {/* SEKTION 2: EINKAUF */}
              {showCartSection && (
                <Suspense fallback={LazyPanelFallback}>
                <CartView
                  key={activeProject.id}
                  allProjects={allProjects}
                  fixedProjectId={activeProject.id}
                  searchQuery={searchQuery}
                  highlightedItemId={highlightedItemId}
                  onToggleCartItem={onToggleCartItem}
                  onDeleteCartItem={onDeleteCartItem}
                  onClearBoughtCartItems={onClearBoughtCartItems}
                  onRestoreCartItems={onRestoreCartItems}
                  onAddCartItems={onAddCartItems}
                  onUpdateCartItem={onUpdateCartItem}
                  onMoveCartItem={onMoveCartItem}
                  onConfirmRedDot={onConfirmRedDot}
                  onRegisterUndo={handleRegisterUndo}
                />
                </Suspense>
              )}

              {/* SEKTION 3: WISSEN */}
              {showKnowledgeSection && (
                <KnowledgeView
                  activeProject={activeProject}
                  allProjects={allProjects}
                  themeColors={themeColors}
                  knowledgeStepReadAloudEnabled={prefs.knowledgeStepReadAloudEnabled !== false}
                  changeHistoryEnabled={prefs.changeHistoryEnabled !== false}
                  searchQuery={searchQuery}
                  highlightedItemId={highlightedItemId}
                  userApiKey={userApiKey}
                  onAddKnowledge={onAddKnowledge}
                  onUpdateKnowledge={onUpdateKnowledge}
                  onDeleteKnowledge={onDeleteKnowledge}
                  onRestoreKnowledge={onRestoreKnowledge}
                  onUploadKnowledgeAttachment={onUploadKnowledgeAttachment}
                  onPreviewAttachment={onPreviewAttachment}
                  onConfirmRedDot={onConfirmRedDot}
                  onMoveKnowledge={onMoveKnowledge}
                  onSetActiveAudioGuideExp={setActiveAudioGuideExp}
                  onOpenSettings={() => onOpenAddonsBackoffice('ai')}
                  onAskAi={(prompt) => {
                    navigator.clipboard?.writeText(prompt);
                    onNotify('In Zwischenablage kopiert & Recherche geöffnet.');
                    onOpenDeepResearchModal?.();
                  }}
                  onNotify={onNotify}
                  onRegisterUndo={handleRegisterUndo}
                  onConfigMissing={(msg) => showConfigNotice(msg, 'Einstellungen', 'ai')}
                />
              )}

              {/* SEKTION 5: WERKZEUGE / EXTRAS */}
              {showExtrasSection && (
                <ExtrasView
                  activeProject={activeProject}
                  activePlugins={activePlugins}
                  gastroCartBridgeEnabled={prefs.gastroCartBridgeEnabled !== false}
                  smartHomeEnabled={prefs.smartHomeEnabled === true}
                  smartHomeSwitches={smartHomeSwitches}
                  haWebhookUrl={haWebhookUrl}
                  onTriggerSmartHomeSwitch={onTriggerSmartHomeSwitch}
                  onUpdateProjectMeta={onUpdateProjectMeta}
                  onAddCartItems={onAddCartItems}
                  onRecordEventSale={onRecordEventSale}
                  onNotify={onNotify}
                />
              )}

              {/* SEKTION: BELEG-SCAN */}
              {showReceiptSection && (
                <Suspense fallback={LazyPanelFallback}>
                  <ReceiptScanView
                    activeProject={activeProject}
                    allProjects={allProjects.length > 0 ? allProjects : domainProjects}
                    themeColors={themeColors}
                    userApiKey={userApiKey}
                    receiptForemanEnabled={prefs.receiptForemanEnabled !== false}
                    onReconcileReceiptWithCart={
                      onReconcileReceiptWithCart ||
                      ((projectId, storeName, _purchaseDate, _totalAmount, items) => {
                        onAddCartItems(
                          projectId,
                          items.map((it) => ({
                            title: it.title,
                            quantity: it.quantity,
                            price: it.price,
                            reason: `Aus Kassenbon ${storeName}`
                          }))
                        );
                      })
                    }
                    onReconcileCartItems={onReconcileCartItems}
                    onAddKnowledge={onAddKnowledge}
                    onAddTask={onAddTask}
                    onAddCartItems={onAddCartItems}
                    onOpenSettings={(sec) => onOpenAddonsBackoffice(sec || 'ai')}
                    onNotify={onNotify}
                  />
                </Suspense>
              )}

              {/* SEKTION: DEEP RESEARCH */}
              {showResearchSection && (
                <Suspense fallback={LazyPanelFallback}>
                  <DeepResearchView
                    activeProject={activeProject}
                    allProjects={allProjects.length > 0 ? allProjects : domainProjects}
                    themeColors={themeColors}
                    userApiKey={userApiKey}
                    murmurAutopilotEnabled={prefs.murmurAutopilotEnabled !== false}
                    onParkForemanProposal={onParkForemanProposal}
                    onSaveDossierToProject={onSaveDossierToProject}
                    onAddTask={onAddTask}
                    onAddKnowledge={onAddKnowledge}
                    onOpenSettings={(sec) => onOpenAddonsBackoffice(sec || 'ai')}
                    onNotify={onNotify}
                  />
                </Suspense>
              )}
            </div>
          )}
        </>
      )}

      {/* VORARBEITER-OVERLAY / SHEET (aus kompaktem Header-Button geöffnet) */}
      <ModalPresence open={foremanSheetOpen && canOpenForemanOverlay}>
        <div
          role="dialog"
          aria-label="Vorschläge"
          data-testid="foreman-overlay-sheet"
          className="fixed inset-0 z-[46] flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs bandit-overlay bandit-safe"
        >
          <div
            className="absolute inset-0 cursor-pointer"
            onClick={() => setForemanSheetOpen(false)}
            aria-hidden="true"
          />
          <div
            className="relative w-full max-w-[440px] max-h-[min(82vh,100%)] rounded-2xl bg-[#1C2028] border shadow-2xl flex flex-col overflow-hidden bandit-panel"
            style={{ borderColor: 'rgba(45, 212, 191, 0.35)' }}
          >
            <div className="p-3.5 border-b border-white/[0.07] bg-[#14171D]/85 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-8 h-8 rounded-xl border flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'rgba(20, 184, 166, 0.15)',
                    borderColor: 'rgba(45, 212, 191, 0.4)'
                  }}
                >
                  <Sparkles className="w-4 h-4" style={{ color: DESIGN_TOKENS.companionHighlight }} />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#F1F5F9] truncate">
                    Vorschläge
                  </div>
                  <div className="text-xs text-[#94A3B8] truncate">
                    {activeProject?.name}
                  </div>
                </div>
              </div>
              <button
                type="button"
                data-testid="foreman-overlay-close-btn"
                aria-label="Vorschläge schließen"
                onClick={() => setForemanSheetOpen(false)}
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl bg-[#252A34] hover:bg-[#2C3340] text-[#94A3B8] hover:text-white border border-white/[0.07] flex items-center justify-center active:scale-95 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3.5">
              <ForemanInboxCard
                proposals={visibleForemanProposals}
                defaultExpanded={true}
                onAcceptProposal={onAcceptForemanProposal!}
                onSnoozeProposal={onSnoozeForemanProposal!}
                onDismissProposal={onDismissForemanProposal!}
              />
            </div>
          </div>
        </div>
      </ModalPresence>

      {/* PROJEKT-EINSTELLUNGS-SHEET (Kopf-Zahnrad im ⋮-Menü) */}
      <ModalPresence open={projectSettingsOpen && Boolean(activeProject)}>
        <Suspense fallback={null}>
          <ProjectSettingsSheet
            isOpen={true}
            project={activeProject}
            onClose={() => setProjectSettingsOpen(false)}
            onUpdateProject={onUpdateProject}
            onToggleTabForProject={onToggleTabForProject}
            onTogglePluginForProject={onTogglePluginForProject}
            onUploadProjectLogo={onUploadProjectLogo}
            onResetProjectLogo={_onResetProjectLogo}
            onToggleArchiveProject={onToggleArchiveProject || (() => {})}
            onNotify={onNotify}
          />
        </Suspense>
      </ModalPresence>

      {/* FREIHÄNDIGER VORLESEMODUS (StepByStepAudioGuide Overlay) */}
      <ModalPresence open={Boolean(activeAudioGuideExp)}>
        <StepByStepAudioGuide
          explanation={activeAudioGuideExp}
          accentColor={themeColors.primary}
          onClose={() => setActiveAudioGuideExp(null)}
        />
      </ModalPresence>
    </div>
  );
};
