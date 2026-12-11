import React, { Suspense, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bug,
  Calendar,
  Camera,
  Home,
  Inbox,
  LayoutGrid,
  Menu,
  Package,
  ShoppingCart,
  Sparkles
} from 'lucide-react';
import {
  AppFeedbackEntry,
  BanditUserPreferences,
  CartItem,
  DayBlockId,
  ForemanProposal,
  GoogleCalendarCacheState,
  InventoryItem,
  KnowledgeKind,
  PriorityType,
  Project,
  ReminderRecurrence,
  SmartHomeSwitchItem,
  WeeklyPlanBlock
} from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { countLowStockInventoryItems } from '../../services/inventoryManager';
import { getActiveWeeklyBlock } from '../../services/weeklyPlanManager';
import type { CartReconcileMatch } from '../../services/receiptForeman';
import {
  type SavedScannedReceipt,
  loadSavedDossiers,
  loadScannedReceipts,
  loadScannedReceiptsAsync
} from '../../services/storage';
import type { ZentraleSectionId } from '../BackofficeWorkspace';
import { ThemeColors } from './FrontHeader';
import { CartView } from './CartView';
import { ForemanInboxCard } from './ForemanInboxCard';
import { SmartHomeQuickPanel } from './SmartHomeQuickPanel';
import { AppFeedbackWorkshopPanel } from './AppFeedbackWorkshopPanel';

const ReceiptScanView = React.lazy(() =>
  import('./ReceiptScanView').then((m) => ({ default: m.ReceiptScanView }))
);
const DeepResearchView = React.lazy(() =>
  import('./DeepResearchView').then((m) => ({ default: m.DeepResearchView }))
);
const InventoryView = React.lazy(() =>
  import('./InventoryView').then((m) => ({ default: m.InventoryView }))
);
const WeeklyPlanView = React.lazy(() =>
  import('./WeeklyPlanView').then((m) => ({ default: m.WeeklyPlanView }))
);

const LazyDeckPanelFallback = (
  <div className="min-h-[220px] rounded-2xl bg-[#14171D] flex items-center justify-center text-xs text-[#94A3B8]">
    Ansicht wird geladen…
  </div>
);

export type AppDeckMiniAppId =
  | 'cart'
  | 'inventory'
  | 'weekly-plan'
  | 'receipt'
  | 'research'
  | 'workshop'
  | 'foreman'
  | 'smarthome';

interface AppDeckViewProps {
  activeAppId: AppDeckMiniAppId | null;
  onSelectApp: (appId: AppDeckMiniAppId | null) => void;
  onOpenDrawer: () => void;
  activeProject: Project;
  allProjects: Project[];
  themeColors: ThemeColors;
  prefs: BanditUserPreferences;
  searchQuery: string;
  highlightedItemId: string | null;
  userApiKey?: string;
  onToggleCartItem: (projectId: string, cartId: string) => void;
  onDeleteCartItem: (projectId: string, cartId: string) => void;
  onClearBoughtCartItems?: (items: Array<{ projectId: string; cartId: string }>) => void;
  onRestoreCartItems?: (projectId: string, items: CartItem[]) => void;
  onAddCartItems: (
    projectId: string,
    items: Array<{ title: string; quantity: string; price?: string; reason?: string }>
  ) => void;
  onUpdateCartItem?: (projectId: string, cartId: string, patch: Partial<CartItem>) => void;
  onMoveCartItem?: (fromProjectId: string, toProjectId: string, cartId: string) => void;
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
  onAddTask?: (
    projectId: string,
    title: string,
    priority?: PriorityType,
    estimatedMinutes?: number,
    assemblyGroup?: string,
    reminderAt?: string,
    reminderRecurrence?: ReminderRecurrence,
    extra?: { isHurdleTask?: boolean; dayBlock?: DayBlockId }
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
  cart: 'Einkaufswagen',
  inventory: 'Bestandsverwaltung',
  'weekly-plan': 'Wochenplan',
  receipt: 'Beleg- & Rechnungsscanner',
  research: 'Deep Research',
  workshop: 'App-Werkstatt',
  foreman: 'Vorarbeiter-Posteingang',
  smarthome: 'Smart Home'
};

/**
 * Projektübergreifendes App-Deck: zentrale, ruhige Schaltzentrale für Einkaufswagen,
 * Belegscanner, Deep Research, App-Werkstatt, Vorarbeiter-Posteingang & optional Smart Home.
 */
export const AppDeckView: React.FC<AppDeckViewProps> = ({
  activeAppId,
  onSelectApp,
  onOpenDrawer,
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
  onConfirmRedDot,
  onReconcileReceiptWithCart,
  onReconcileCartItems,
  onAddKnowledge,
  onAddTask,
  onSaveDossierToProject,
  onParkForemanProposal,
  appFeedbackLog,
  onUpdateAppFeedbackLog,
  inventoryItems = [],
  onUpdateInventoryItems,
  weeklyPlanBlocks = [],
  onUpdateWeeklyPlanBlocks,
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
  const [receiptCount, setReceiptCount] = useState<number>(
    () => loadScannedReceipts().length
  );
  const [dossierCount, setDossierCount] = useState<number>(
    () => loadSavedDossiers().length
  );

  useEffect(() => {
    let cancelled = false;
    void loadScannedReceiptsAsync().then((rows) => {
      if (!cancelled) setReceiptCount(rows.length);
    });
    setDossierCount(loadSavedDossiers().length);
    return () => {
      cancelled = true;
    };
  }, [activeAppId]);

  const activeProjects = allProjects.filter((p) => !p.archived);
  const openCartCount = activeProjects
    .flatMap((p) => p.cart || [])
    .filter((c) => !c.completed).length;
  const openFeedbackCount = appFeedbackLog.filter((e) => e.status === 'open').length;
  const openForemanCount = foremanProposals.length;
  const lowStockCount = countLowStockInventoryItems(inventoryItems);
  const activeWeeklyMatch = getActiveWeeklyBlock(weeklyPlanBlocks, new Date());
  const enabledWeeklyCount = weeklyPlanBlocks.filter((b) => b.enabled !== false).length;
  const showForemanCard =
    openForemanCount > 0 ||
    prefs.silentThinkerEnabled !== false ||
    prefs.murmurAutopilotEnabled !== false;
  const showSmartHomeCard = prefs.smartHomeEnabled === true;

  if (activeAppId) {
    return (
      <div data-testid="app-deck-subview" className="space-y-3.5 animate-fadeIn">
        <div
          className="p-3 rounded-2xl border flex items-center justify-between gap-2 shadow-lg"
          style={{
            backgroundColor: DESIGN_TOKENS.surface,
            borderColor: DESIGN_TOKENS.borderSubtle
          }}
        >
          <button
            type="button"
            data-testid="app-deck-back-btn"
            onClick={() => onSelectApp(null)}
            className="min-h-[44px] px-3.5 rounded-2xl bg-[#14171D] hover:bg-[#252A34] text-[#F1F5F9] border border-white/10 flex items-center gap-1.5 text-xs font-bold active:scale-95 transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[#3B8B9E] shrink-0" />
            <span>App-Deck</span>
          </button>

          <h2 className="text-[15px] font-semibold text-[#F1F5F9] truncate text-center flex-1 min-w-0">
            {APP_TITLES[activeAppId]}
          </h2>

          <button
            type="button"
            onClick={onOpenDrawer}
            aria-label="Navigation öffnen"
            className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-2xl text-white border border-[#3B8B9E]/40 flex items-center justify-center active:scale-95 transition cursor-pointer shrink-0"
            style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>

        {activeAppId === 'cart' && (
          <CartView
            activeProject={activeProject}
            allProjects={allProjects}
            themeColors={themeColors}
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
            onOpenSettings={() => onOpenSettings('projects')}
            onNotify={onNotify}
            onRegisterUndo={onRegisterUndo}
            onConfigMissing={onConfigMissing}
          />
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

        {activeAppId === 'weekly-plan' && (
          <Suspense fallback={LazyDeckPanelFallback}>
            <WeeklyPlanView
              activeProject={activeProject}
              allProjects={allProjects}
              themeColors={themeColors}
              blocks={weeklyPlanBlocks}
              onUpdateBlocks={onUpdateWeeklyPlanBlocks || (() => {})}
              googleCalendarSyncEnabled={prefs.googleCalendarSyncEnabled === true}
              googleCalendarCache={googleCalendarCache}
              googleCalendarTokenValid={googleCalendarTokenValid}
              onPushWeeklyPlanToGoogle={onPushWeeklyPlanToGoogle}
              onSyncGoogleEvents={onSyncGoogleEvents}
              onConnectGoogleCalendar={onConnectGoogleCalendar}
              onOpenGoogleCalendarSettings={() => onOpenSettings('automation')}
              onRegisterUndo={onRegisterUndo}
              onNotify={onNotify}
            />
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
          <div
            data-testid="app-deck-workshop-view"
            className="p-4 rounded-2xl bg-[#1C2028] border border-white/[0.07] space-y-3 shadow-lg"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-semibold text-[#F1F5F9]">App-Werkstatt &amp; Bug-Log</h3>
                <p className="text-xs text-[#94A3B8]">
                  Synchron mit Zentrale (Bereich 5) · {openFeedbackCount} offen
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenSettings('system')}
                className="min-h-[44px] px-3 rounded-xl text-xs font-semibold bg-[#14171D] text-[#94A3B8] hover:text-white border border-white/10 cursor-pointer"
              >
                Zentrale
              </button>
            </div>
            <AppFeedbackWorkshopPanel
              entries={appFeedbackLog}
              onUpdateEntries={onUpdateAppFeedbackLog}
              defaultProjectName={activeProject?.name || 'Allgemein'}
              screenLabel="App-Deck: App-Werkstatt"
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
                onAcceptProposal={onAcceptForemanProposal}
                onSnoozeProposal={onSnoozeForemanProposal}
                onDismissProposal={onDismissForemanProposal}
              />
            ) : (
              <div className="p-5 rounded-2xl bg-[#1C2028] border border-white/[0.07] text-center space-y-2">
                <Inbox className="w-7 h-7 text-[#14B8A6] mx-auto" />
                <div className="text-sm font-semibold text-[#F1F5F9]">
                  Vorarbeiter-Posteingang leer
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
                  In Zentrale einrichten
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  const cards: Array<{
    id: AppDeckMiniAppId;
    testId: string;
    title: string;
    counter: string;
    subtitle: string;
    highlightHoney?: boolean;
    icon: React.ReactNode;
  }> = [
    {
      id: 'cart',
      testId: 'app-deck-card-cart',
      title: 'Einkaufswagen',
      counter: `${openCartCount} offen`,
      subtitle: 'Alle Projekte',
      icon: <ShoppingCart className="w-[18px] h-[18px] text-[#3B8B9E]" />
    },
    {
      id: 'inventory',
      testId: 'appdeck-tile-inventory',
      title: 'Bestandsverwaltung',
      counter: `${inventoryItems.length} Artikel`,
      subtitle: lowStockCount > 0 ? `${lowStockCount} niedrig` : 'Lager & Excel-CSV',
      highlightHoney: lowStockCount > 0,
      icon: <Package className={`w-[18px] h-[18px] ${lowStockCount > 0 ? 'text-[#E5A93C]' : 'text-[#3B8B9E]'}`} />
    },
    {
      id: 'weekly-plan',
      testId: 'appdeck-tile-weekly-plan',
      title: 'Wochenplan',
      counter: activeWeeklyMatch
        ? `${activeWeeklyMatch.block.startTime}–${activeWeeklyMatch.block.endTime}`
        : `${enabledWeeklyCount} Blöcke`,
      subtitle: activeWeeklyMatch
        ? `Aktiv: ${activeWeeklyMatch.block.title}`
        : 'Mo–So & Kalender (.ics)',
      highlightHoney: Boolean(activeWeeklyMatch),
      icon: <Calendar className={`w-[18px] h-[18px] ${activeWeeklyMatch ? 'text-[#E5A93C]' : 'text-[#3B8B9E]'}`} />
    },
    {
      id: 'receipt',
      testId: 'app-deck-card-receipt',
      title: 'Beleg- & Rechnungsscanner',
      counter: `${receiptCount} Belege`,
      subtitle: 'Kassenbon & CSV',
      icon: <Camera className="w-[18px] h-[18px] text-[#3B8B9E]" />
    },
    {
      id: 'research',
      testId: 'app-deck-card-research',
      title: 'Deep Research',
      counter: `${dossierCount} Dossiers`,
      subtitle: 'Quellen & Technik',
      icon: <Sparkles className="w-[18px] h-[18px] text-[#14B8A6]" />
    },
    {
      id: 'workshop',
      testId: 'app-deck-card-workshop',
      title: 'App-Werkstatt',
      counter: `${openFeedbackCount} offen`,
      subtitle: 'Bugs & Ideen',
      icon: <Bug className="w-[18px] h-[18px] text-[#3B8B9E]" />
    }
  ];

  if (showForemanCard) {
    cards.push({
      id: 'foreman',
      testId: 'app-deck-card-foreman',
      title: 'Vorarbeiter-Posteingang',
      counter: `${openForemanCount} offen`,
      subtitle: 'Mitdenker & Tipps',
      icon: <Inbox className="w-[18px] h-[18px] text-[#14B8A6]" />
    });
  }

  if (showSmartHomeCard) {
    cards.push({
      id: 'smarthome',
      testId: 'app-deck-card-smarthome',
      title: 'Smart Home',
      counter: `${smartHomeSwitches.length} Schalter`,
      subtitle: 'Direktsteuerung',
      icon: <Home className="w-[18px] h-[18px] text-[#3B8B9E]" />
    });
  }

  return (
    <div data-testid="app-deck-view" className="space-y-4 animate-fadeIn">
      <div
        className="p-4 rounded-2xl border flex items-center justify-between gap-3 shadow-lg"
        style={{
          backgroundColor: DESIGN_TOKENS.surface,
          borderColor: DESIGN_TOKENS.borderSubtle
        }}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpenDrawer}
            className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-2xl text-white border border-[#3B8B9E]/40 shrink-0 flex items-center justify-center active:scale-95 transition shadow-sm cursor-pointer"
            style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
            aria-label="Navigation öffnen"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="w-9 h-9 rounded-xl bg-[#14171D] border border-white/10 flex items-center justify-center shrink-0">
            <LayoutGrid className="w-[18px] h-[18px] text-[#3B8B9E]" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-base sm:text-lg font-bold text-[#F1F5F9] leading-snug">
              App-Deck
            </h1>
            <p className="text-xs text-[#94A3B8] truncate">
              Projektübergreifende Werkzeuge
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {cards.map((card) => (
          <button
            key={card.id}
            type="button"
            data-testid={card.testId}
            onClick={() => onSelectApp(card.id)}
            className="min-h-[92px] p-3.5 rounded-2xl bg-[#1C2028] hover:bg-[#252A34] border border-white/[0.07] flex flex-col justify-between gap-2.5 text-left active:scale-95 transition shadow-md cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2 w-full">
              <span className="w-9 h-9 rounded-xl bg-[#14171D] border border-white/[0.07] flex items-center justify-center shrink-0">
                {card.icon}
              </span>
              <span
                className={`text-xs font-mono font-semibold px-2 py-0.5 rounded-lg border ${
                  card.highlightHoney
                    ? 'bg-[#E5A93C]/12 text-[#E5A93C] border-[#E5A93C]/30'
                    : 'bg-[#14171D] text-[#94A3B8] border-white/[0.07]'
                }`}
              >
                {card.counter}
              </span>
            </div>
            <div className="min-w-0 w-full">
              <div className="text-[15px] font-semibold text-[#F1F5F9] leading-snug break-words">
                {card.title}
              </div>
              <div
                className={`text-xs truncate mt-0.5 ${
                  card.highlightHoney ? 'text-[#E5A93C] font-semibold' : 'text-[#94A3B8]'
                }`}
              >
                {card.subtitle}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
