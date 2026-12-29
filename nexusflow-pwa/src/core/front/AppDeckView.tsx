import React, { Suspense } from 'react';
import {
  ArrowLeft,
  Inbox,
} from 'lucide-react';
import {
  AppFeedbackEntry,
  BanditUserPreferences,
  CartItem,
  DomainType,
  ForemanProposal,
  GoogleCalendarCacheState,
  InventoryItem,
  KnowledgeKind,
  NotizblockState,
  NotizReiter,
  PriorityType,
  Project,
  ReminderRecurrence,
  SmartHomeSwitchItem,
  WeekChange,
  WeeklyPlanBlock
} from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import type { CartReconcileMatch } from '../../services/receiptForeman';
import type { SavedScannedReceipt } from '../../services/storage';
import type { ZentraleSectionId } from '../BackofficeWorkspace';
import { LateLoadingHint } from '../../components/LateLoadingHint';
import { ThemeColors } from './FrontHeader';
import { ProjectsView } from './ProjectsView';
import { PageHeader } from './PageHeader';
import { ForemanInboxCard } from './ForemanInboxCard';
import { SmartHomeQuickPanel } from './SmartHomeQuickPanel';
import { AppFeedbackWorkshopPanel } from './AppFeedbackWorkshopPanel';
import {
  type AppDeckMiniAppId,
  MiniAppGrid,
  buildMiniAppCards,
  useMiniAppCounts
} from './MiniAppGrid';
import type { RoundActions } from './rounds/roundTypes';
import { LEERER_NOTIZBLOCK } from '../../services/notizblock';

const CartView = React.lazy(() => import('./CartView').then((m) => ({ default: m.CartView })));
const ReceiptScanView = React.lazy(() =>
  import('./ReceiptScanView').then((m) => ({ default: m.ReceiptScanView }))
);
const DeepResearchView = React.lazy(() =>
  import('./DeepResearchView').then((m) => ({ default: m.DeepResearchView }))
);
const InventoryView = React.lazy(() =>
  import('./InventoryView').then((m) => ({ default: m.InventoryView }))
);
const WeekRoundView = React.lazy(() =>
  import('./rounds/WeekRoundView').then((m) => ({ default: m.WeekRoundView }))
);
const DayCloseView = React.lazy(() =>
  import('./rounds/DayCloseView').then((m) => ({ default: m.DayCloseView }))
);
const LibraryView = React.lazy(() => import('./LibraryView').then((m) => ({ default: m.LibraryView })));
const NotepadView = React.lazy(() => import('./NotepadView').then((m) => ({ default: m.NotepadView })));
const WorkTimeView = React.lazy(() =>
  import('./WorkTimeView').then((m) => ({ default: m.WorkTimeView }))
);
const WeeklyPlanView = React.lazy(() =>
  import('./WeeklyPlanView').then((m) => ({ default: m.WeeklyPlanView }))
);

const LazyDeckPanelFallback = (
  <LateLoadingHint className="min-h-[220px] rounded-2xl bg-[#14171D]" />
);

export type { AppDeckMiniAppId };

/** Diese Ziele erreicht man über die Leiste unten; sie brauchen keinen Zurück-Pfeil */
const TOP_LEVEL_APPS: AppDeckMiniAppId[] = ['cart', 'projects', 'notes'];

interface AppDeckViewProps {
  activeAppId: AppDeckMiniAppId | null;
  onUpdateProject?: (projectId: string, patch: Partial<Project>) => void;
  backButtonLabel?: string;
  onSelectApp: (appId: AppDeckMiniAppId | null) => void;
  activeProject: Project;
  allProjects: Project[];
  themeColors: ThemeColors;
  prefs: BanditUserPreferences;
  searchQuery: string;
  highlightedItemId: string | null;
  userApiKey?: string;
  onToggleCartItem: (projectId: string, cartId: string) => void;
  onDeleteCartItem: (projectId: string, cartId: string) => void;
  onClearBoughtCartItems: (items: Array<{ projectId: string; cartId: string }>) => void;
  onRestoreCartItems: (projectId: string, items: CartItem[]) => void;
  onAddCartItems: (
    projectId: string,
    items: Array<{ title: string; quantity: string; price?: string; reason?: string }>
  ) => void;
  onUpdateCartItem: (projectId: string, cartId: string, patch: Partial<CartItem>) => void;
  onMoveCartItem: (fromProjectId: string, cartId: string, listId: string) => void;
  /** Liste, mit der der Einkauf aufgeht; ohne Angabe sucht er sie selbst. */
  cartListId?: string | null;
  onConfirmRedDot: (
    projectId: string,
    section: 'tasks' | 'cart' | 'knowledge',
    itemId: string
  ) => void;
  onReconcileReceiptWithCart: (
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
  onAddKnowledge?: (
    projectId: string,
    kind: KnowledgeKind,
    title: string,
    content: string
  ) => void;
  onUpdateKnowledge?: (projectId: string, knowledgeId: string, title: string, content: string) => void;
  notepad?: NotizblockState;
  onUpdateNotepad?: (next: NotizblockState) => void;
  onAppendNote?: (reiter: NotizReiter, text: string) => void;
  onSortNote?: (text: string, reiter: NotizReiter) => void;
  /** Der Notizblock geht mit laufendem Diktat auf */
  notepadDictate?: boolean;
  onAddTask?: (
    projectId: string,
    title: string,
    priority?: PriorityType,
    estimatedMinutes?: number,
    assemblyGroup?: string,
    reminderAt?: string,
    reminderRecurrence?: ReminderRecurrence,
    extra?: { isHurdleTask?: boolean }
  ) => void;
  onSaveDossierToProject?: (
    projectId: string,
    title: string,
    markdownContent: string,
    followUpTasks: string[]
  ) => void;
  onParkForemanProposal?: (proposal: ForemanProposal) => void;
  appFeedbackLog: AppFeedbackEntry[];
  onUpdateAppFeedbackLog: (entries: AppFeedbackEntry[]) => void;
  inventoryItems?: InventoryItem[];
  onUpdateInventoryItems?: (items: InventoryItem[]) => void;
  weeklyPlanBlocks?: WeeklyPlanBlock[];
  onUpdateWeeklyPlanBlocks?: (blocks: WeeklyPlanBlock[]) => void;
  weekChanges?: WeekChange[];
  onUpdateWeekChanges?: (changes: WeekChange[]) => void;
  roundActions?: RoundActions;
  onSelectProject: (project: Project) => void;
  onOpenNewProjectModal?: (domain?: DomainType) => void;
  googleCalendarCache?: GoogleCalendarCacheState;
  googleCalendarTokenValid?: boolean;
  onPushWeeklyPlanToGoogle?: () => Promise<{ created: number; updated: number } | null>;
  onSyncGoogleEvents?: () => Promise<boolean | void>;
  onConnectGoogleCalendar?: () => Promise<boolean | void>;
  foremanProposals: ForemanProposal[];
  onAcceptForemanProposal?: (proposal: ForemanProposal) => void;
  onSnoozeForemanProposal?: (proposal: ForemanProposal) => void;
  onDismissForemanProposal?: (proposal: ForemanProposal) => void;
  smartHomeSwitches: SmartHomeSwitchItem[];
  haWebhookUrl?: string;
  onTriggerSmartHomeSwitch?: (switchId: string, triggeredAt: string) => void;
  onOpenSettings: (section?: ZentraleSectionId) => void;
  onRegisterUndo?: (action: { message: string; undo: () => void }) => void;
  onConfigMissing?: (msg: string) => void;
  onNotify: (msg: string) => void;
}

const APP_TITLES: Record<AppDeckMiniAppId, string> = {
  cart: 'Einkauf',
  inventory: 'Bestand',
  'weekly-plan': 'Woche',
  worktime: 'Arbeitszeit',
  projects: 'Projekte',
  notes: 'Notizblock',
  library: 'Bibliothek',
  receipt: 'Belege',
  research: 'Recherche',
  workshop: 'Fehler & Ideen',
  foreman: 'Vorschläge',
  smarthome: 'Smart Home',
  'week-round': 'Sonntagsrunde',
  'day-close': 'Tagesabschluss'
};

/**
 * Projektübergreifendes App-Deck: zentrale, ruhige Schaltzentrale für Einkaufswagen,
 * Belegscanner, Deep Research, App-Werkstatt, Vorarbeiter-Posteingang & optional Smart Home.
 */
export const AppDeckView: React.FC<AppDeckViewProps> = ({
  activeAppId,
  onUpdateProject,
  backButtonLabel = 'Werkzeuge',
  onSelectApp,
  activeProject,
  allProjects,
  themeColors,
  prefs,
  searchQuery,
  highlightedItemId,
  userApiKey,
  onToggleCartItem,
  onDeleteCartItem,
  onClearBoughtCartItems,
  onRestoreCartItems,
  onAddCartItems,
  onUpdateCartItem,
  onMoveCartItem,
  cartListId,
  onConfirmRedDot,
  onReconcileReceiptWithCart,
  onReconcileCartItems,
  onAddKnowledge,
  onUpdateKnowledge,
  notepad = LEERER_NOTIZBLOCK,
  onUpdateNotepad,
  onAppendNote,
  onSortNote,
  notepadDictate,
  onAddTask,
  onSaveDossierToProject,
  onParkForemanProposal,
  appFeedbackLog,
  onUpdateAppFeedbackLog,
  inventoryItems = [],
  onUpdateInventoryItems,
  weeklyPlanBlocks = [],
  onUpdateWeeklyPlanBlocks,
  weekChanges = [],
  onUpdateWeekChanges,
  roundActions,
  onSelectProject,
  onOpenNewProjectModal,
  googleCalendarCache,
  googleCalendarTokenValid = false,
  onPushWeeklyPlanToGoogle,
  onSyncGoogleEvents,
  onConnectGoogleCalendar,
  foremanProposals,
  onAcceptForemanProposal,
  onSnoozeForemanProposal,
  onDismissForemanProposal,
  smartHomeSwitches,
  haWebhookUrl,
  onTriggerSmartHomeSwitch,
  onOpenSettings,
  onRegisterUndo,
  onConfigMissing,
  onNotify
}) => {
  const { receiptCount, dossierCount } = useMiniAppCounts(activeAppId);
  const openFeedbackCount = appFeedbackLog.filter((e) => e.status === 'open').length;
  const showSmartHomeCard = prefs.smartHomeEnabled === true;

  if (activeAppId) {
    return (
      <div data-testid="app-deck-subview" className="space-y-3.5 animate-fadeIn">
        {/* Schlanke Kopfzeile wie bei Heute; Einkauf und Projekte sind eigene Ziele der Leiste unten */}
        <PageHeader
          title={<span className="truncate">{APP_TITLES[activeAppId]}</span>}
          leading={
            !TOP_LEVEL_APPS.includes(activeAppId) ? (
              <button
                type="button"
                data-testid="app-deck-back-btn"
                onClick={() => onSelectApp(null)}
                aria-label={`Zurück zu ${backButtonLabel}`}
                className="w-11 h-11 -ml-2 rounded-2xl text-[#CBD5E1] hover:bg-white/5 flex items-center justify-center active:scale-95 transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-6 h-6" aria-hidden="true" />
              </button>
            ) : undefined
          }
        />

        {activeAppId === 'projects' && (
          <ProjectsView
            projects={allProjects}
            onSelectProject={onSelectProject}
            onOpenNewProjectModal={onOpenNewProjectModal}
          />
        )}

        {activeAppId === 'notes' && onUpdateNotepad && onAppendNote && onSortNote && (
          <Suspense fallback={LazyDeckPanelFallback}>
            <NotepadView
              value={notepad}
              onChange={onUpdateNotepad}
              onSort={onSortNote}
              onAppend={onAppendNote}
              onRegisterUndo={onRegisterUndo}
              headset={prefs.headsetMicEnabled}
              userApiKey={userApiKey}
              startDictating={notepadDictate}
            />
          </Suspense>
        )}

        {activeAppId === 'library' && (
          <Suspense fallback={LazyDeckPanelFallback}>
            <LibraryView
              projects={allProjects}
              activeProjectId={activeProject?.id || ''}
              onAdd={onAddKnowledge}
              onUpdate={onUpdateKnowledge}
            />
          </Suspense>
        )}

        {activeAppId === 'cart' && (
          <Suspense fallback={LazyDeckPanelFallback}>
          <CartView
            allProjects={allProjects}
            initialListId={cartListId}
            searchQuery={searchQuery}
            fixedStores={prefs.fixedStores}
            highlightedItemId={highlightedItemId}
            onToggleCartItem={onToggleCartItem}
            onDeleteCartItem={onDeleteCartItem}
            onClearBoughtCartItems={onClearBoughtCartItems}
            onRestoreCartItems={onRestoreCartItems}
            onAddCartItems={onAddCartItems}
            onUpdateCartItem={onUpdateCartItem}
            onMoveCartItem={onMoveCartItem}
            onConfirmRedDot={onConfirmRedDot}
            onRegisterUndo={onRegisterUndo}
          />
          </Suspense>
        )}

        {activeAppId === 'inventory' && (
          <Suspense fallback={LazyDeckPanelFallback}>
            <InventoryView
              activeProject={activeProject}
              allProjects={allProjects}
              themeColors={themeColors}
              items={inventoryItems}
              onUpdateItems={onUpdateInventoryItems || (() => {})}
              onAddCartItems={onAddCartItems}
              onRegisterUndo={onRegisterUndo}
              onNotify={onNotify}
            />
          </Suspense>
        )}

        {activeAppId === 'worktime' && (
          <Suspense fallback={LazyDeckPanelFallback}>
            <WorkTimeView
              activeProject={activeProject}
              allProjects={allProjects}
              onRegisterUndo={onRegisterUndo}
              onNotify={onNotify}
              onUpdateProject={onUpdateProject}
            />
          </Suspense>
        )}

        {activeAppId === 'weekly-plan' && (
          <Suspense fallback={LazyDeckPanelFallback}>
            <WeeklyPlanView
              activeProject={activeProject}
              allProjects={allProjects}
              themeColors={themeColors}
              blocks={weeklyPlanBlocks}
              onUpdateBlocks={onUpdateWeeklyPlanBlocks || (() => {})}
              changes={weekChanges}
              onUpdateChanges={onUpdateWeekChanges || (() => {})}
              googleCalendarSyncEnabled={prefs.googleCalendarSyncEnabled === true}
              googleCalendarCache={googleCalendarCache}
              googleCalendarTokenValid={googleCalendarTokenValid}
              onPushWeeklyPlanToGoogle={onPushWeeklyPlanToGoogle}
              onSyncGoogleEvents={onSyncGoogleEvents}
              onConnectGoogleCalendar={onConnectGoogleCalendar}
              onOpenGoogleCalendarSettings={() => onOpenSettings('connections')}
              onRegisterUndo={onRegisterUndo}
              onStartWeekRound={() => onSelectApp('week-round')}
              onNotify={onNotify}
            />
          </Suspense>
        )}

        {(activeAppId === 'week-round' || activeAppId === 'day-close') && roundActions && (
          <Suspense fallback={LazyDeckPanelFallback}>
            {React.createElement(activeAppId === 'week-round' ? WeekRoundView : DayCloseView, {
              projects: allProjects,
              blocks: weeklyPlanBlocks,
              changes: weekChanges,
              onUpdateChanges: onUpdateWeekChanges || (() => {}),
              googleCalendarCache:
                prefs.googleCalendarSyncEnabled === true ? googleCalendarCache : undefined,
              onSyncGoogleEvents,
              onRegisterUndo,
              onNotify,
              onLeave: () => onSelectApp(null),
              actions: roundActions
            })}
          </Suspense>
        )}

        {activeAppId === 'receipt' && (
          <Suspense fallback={LazyDeckPanelFallback}>
            <ReceiptScanView
              activeProject={activeProject}
              allProjects={allProjects}
              themeColors={themeColors}
              userApiKey={userApiKey}
              receiptForemanEnabled={prefs.receiptForemanEnabled !== false}
              onReconcileReceiptWithCart={onReconcileReceiptWithCart}
              onReconcileCartItems={onReconcileCartItems}
              onAddKnowledge={onAddKnowledge}
              onAddTask={onAddTask}
              onAddCartItems={onAddCartItems}
              onOpenSettings={(sec) => onOpenSettings(sec || 'ai')}
              onNotify={onNotify}
            />
          </Suspense>
        )}

        {activeAppId === 'research' && (
          <Suspense fallback={LazyDeckPanelFallback}>
            <DeepResearchView
              activeProject={activeProject}
              allProjects={allProjects}
              themeColors={themeColors}
              userApiKey={userApiKey}
              murmurAutopilotEnabled={prefs.murmurAutopilotEnabled !== false}
              onParkForemanProposal={onParkForemanProposal}
              onSaveDossierToProject={onSaveDossierToProject}
              onAddTask={onAddTask || (() => {})}
              onAddKnowledge={onAddKnowledge}
              onOpenSettings={(sec) => onOpenSettings(sec || 'ai')}
              onNotify={onNotify}
            />
          </Suspense>
        )}

        {activeAppId === 'workshop' && (
          <div data-testid="app-deck-workshop-view" className="space-y-3">
            <AppFeedbackWorkshopPanel
              entries={appFeedbackLog}
              onUpdateEntries={onUpdateAppFeedbackLog}
              defaultProjectName={activeProject?.name || 'Allgemein'}
              screenLabel="Werkzeuge: Fehler & Ideen"
              onNotify={onNotify}
            />
          </div>
        )}

        {activeAppId === 'foreman' && (
          <div data-testid="app-deck-foreman-view" className="space-y-3">
            {foremanProposals.length > 0 &&
            onAcceptForemanProposal &&
            onSnoozeForemanProposal &&
            onDismissForemanProposal ? (
              <ForemanInboxCard
                proposals={foremanProposals}
                defaultExpanded
                onAcceptProposal={onAcceptForemanProposal}
                onSnoozeProposal={onSnoozeForemanProposal}
                onDismissProposal={onDismissForemanProposal}
              />
            ) : (
              <div className="p-5 rounded-2xl bg-[#1C2028] border border-white/[0.07] text-center space-y-2">
                <Inbox className="w-7 h-7 text-[#14B8A6] mx-auto" />
                <div className="text-sm font-semibold text-[#F1F5F9]">
                  Keine Vorschläge offen
                </div>
                <p className="text-xs text-[#94A3B8]">
                  Keine offenen Hinweise vom Stillen Mitdenker oder Murmur-Autopilot.
                </p>
              </div>
            )}
          </div>
        )}

        {activeAppId === 'smarthome' && showSmartHomeCard && (
          <div data-testid="app-deck-smarthome-view" className="space-y-3">
            <SmartHomeQuickPanel
              smartHomeEnabled
              switches={smartHomeSwitches}
              haWebhookUrl={haWebhookUrl || ''}
              onSwitchTriggered={onTriggerSmartHomeSwitch || (() => {})}
            />
            {smartHomeSwitches.length === 0 && (
              <div className="p-4 rounded-2xl bg-[#1C2028] border border-white/[0.07] space-y-2 text-center">
                <p className="text-xs text-[#94A3B8]">
                  Noch keine Smart-Home-Schalter angelegt.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenSettings('focus')}
                  className="min-h-[44px] px-4 rounded-xl text-xs font-bold text-white border border-[#3B8B9E]/40 cursor-pointer"
                  style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
                >
                  In den Einstellungen einrichten
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  const cards = buildMiniAppCards({
    allProjects,
    prefs,
    appFeedbackLog,
    inventoryItems,
    weeklyPlanBlocks,
    weekChanges,
    foremanProposals,
    smartHomeSwitches,
    receiptCount,
    dossierCount
  });

  return (
    <div data-testid="app-deck-view" className="space-y-4 animate-fadeIn">
      <PageHeader title="Werkzeuge" />

      <MiniAppGrid cards={cards} onSelectApp={(id) => onSelectApp(id)} />
    </div>
  );
};
