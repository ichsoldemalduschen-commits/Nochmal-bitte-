import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Bug,
  Calendar,
  Camera,
  Clock,
  Home,
  Inbox,
  Package,
  Sparkles
} from 'lucide-react';
import {
  AppFeedbackEntry,
  BanditUserPreferences,
  ForemanProposal,
  InventoryItem,
  Project,
  SmartHomeSwitchItem,
  WeekChange,
  WeeklyPlanBlock
} from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { countLowStockInventoryItems } from '../../services/inventoryManager';
import { getActiveWeeklyBlock, publicTitle } from '../../services/weekSchedule';
import {
  loadSavedDossiers,
  loadScannedReceipts,
  loadScannedReceiptsAsync,
  loadWorkTimes
} from '../../services/storage';
import { getRunningEntry } from '../../services/workTime';

export type AppDeckMiniAppId =
  | 'cart'
  | 'projects'
  | 'notes'
  | 'library'
  | 'inventory'
  | 'weekly-plan'
  | 'worktime'
  | 'receipt'
  | 'research'
  | 'workshop'
  | 'foreman'
  | 'smarthome'
  // Keine Kacheln: öffnen sich über „Heute“, „Woche“ und das Menü
  | 'week-round'
  | 'day-close';

export interface MiniAppCardDef {
  id: AppDeckMiniAppId;
  testId: string;
  title: string;
  /** Nur, was Aufmerksamkeit braucht; leer = keine Zahl */
  counter: string;
  /** Nur, wenn er etwas Neues sagt (laufender Block, wenig Bestand) */
  subtitle?: string;
  highlightHoney?: boolean;
  hasUnreadBadgeDot?: boolean;
  icon: React.ReactNode;
}

export function useMiniAppCounts(triggerKey?: unknown): {
  receiptCount: number;
  dossierCount: number;
} {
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
  }, [triggerKey]);

  return { receiptCount, dossierCount };
}

export function buildMiniAppCards(params: {
  allProjects: Project[];
  prefs: BanditUserPreferences;
  appFeedbackLog: AppFeedbackEntry[];
  inventoryItems: InventoryItem[];
  weeklyPlanBlocks: WeeklyPlanBlock[];
  weekChanges: WeekChange[];
  foremanProposals: ForemanProposal[];
  smartHomeSwitches: SmartHomeSwitchItem[];
  receiptCount: number;
  dossierCount: number;
}): MiniAppCardDef[] {
  const {
    prefs,
    appFeedbackLog,
    inventoryItems,
    weeklyPlanBlocks,
    weekChanges,
    foremanProposals,
    smartHomeSwitches,
    receiptCount,
    dossierCount
  } = params;

  const openFeedbackCount = appFeedbackLog.filter((e) => e.status === 'open').length;
  const openForemanCount = foremanProposals.length;
  const lowStockCount = countLowStockInventoryItems(inventoryItems);
  const activeWeeklyMatch = getActiveWeeklyBlock(weeklyPlanBlocks, new Date(), weekChanges);
  const showForemanCard =
    openForemanCount > 0 ||
    prefs.silentThinkerEnabled !== false ||
    prefs.murmurAutopilotEnabled !== false;
  const showSmartHomeCard = prefs.smartHomeEnabled === true;
  const workRunning = Boolean(getRunningEntry(loadWorkTimes()));

  const cards: MiniAppCardDef[] = [
    {
      id: 'weekly-plan',
      testId: 'appdeck-tile-weekly-plan',
      title: 'Woche',
      counter: activeWeeklyMatch ? `bis ${activeWeeklyMatch.block.endTime}` : '',
      subtitle: activeWeeklyMatch ? publicTitle(activeWeeklyMatch.block) : undefined,
      highlightHoney: Boolean(activeWeeklyMatch),
      icon: (
        <Calendar
          className={`w-[18px] h-[18px] ${
            activeWeeklyMatch ? 'text-[#E5A93C]' : 'text-[#3B8B9E]'
          }`}
        />
      )
    },
    {
      id: 'library',
      testId: 'appdeck-tile-library',
      title: 'Bibliothek',
      counter: '',
      icon: <BookOpen className="w-[18px] h-[18px] text-[#3B8B9E]" />
    },
    {
      id: 'worktime',
      testId: 'appdeck-tile-worktime',
      title: 'Arbeitszeit',
      counter: workRunning ? 'läuft' : '',
      highlightHoney: workRunning,
      icon: (
        <Clock
          className={`w-[18px] h-[18px] ${workRunning ? 'text-[#E5A93C]' : 'text-[#3B8B9E]'}`}
        />
      )
    },
    {
      id: 'inventory',
      testId: 'appdeck-tile-inventory',
      title: 'Bestand',
      counter: lowStockCount > 0 ? `${lowStockCount} niedrig` : '',
      highlightHoney: lowStockCount > 0,
      icon: (
        <Package
          className={`w-[18px] h-[18px] ${
            lowStockCount > 0 ? 'text-[#E5A93C]' : 'text-[#3B8B9E]'
          }`}
        />
      )
    },
    {
      id: 'receipt',
      testId: 'app-deck-card-receipt',
      title: 'Belege',
      counter: '',
      icon: <Camera className="w-[18px] h-[18px] text-[#3B8B9E]" />
    },
    {
      id: 'research',
      testId: 'app-deck-card-research',
      title: 'Recherche',
      counter: '',
      icon: <Sparkles className="w-[18px] h-[18px] text-[#14B8A6]" />
    },
    {
      id: 'workshop',
      testId: 'app-deck-card-workshop',
      title: 'Fehler & Ideen',
      counter: '',
      icon: <Bug className="w-[18px] h-[18px] text-[#3B8B9E]" />
    }
  ];

  if (showForemanCard) {
    cards.push({
      id: 'foreman',
      testId: 'app-deck-card-foreman',
      title: 'Vorschläge',
      counter: openForemanCount > 0 ? `${openForemanCount} neu` : '',
      hasUnreadBadgeDot: openForemanCount > 0,
      icon: <Inbox className="w-[18px] h-[18px] text-[#14B8A6]" />
    });
  }

  if (showSmartHomeCard) {
    cards.push({
      id: 'smarthome',
      testId: 'app-deck-card-smarthome',
      title: 'Smart Home',
      counter: '',
      icon: <Home className="w-[18px] h-[18px] text-[#3B8B9E]" />
    });
  }

  return cards;
}

interface MiniAppGridProps {
  cards: MiniAppCardDef[];
  onSelectApp: (appId: AppDeckMiniAppId) => void;
  getTestId?: (card: MiniAppCardDef) => string;
}

export const MiniAppGrid: React.FC<MiniAppGridProps> = ({
  cards,
  onSelectApp,
  getTestId
}) => {
  return (
    <div className="grid grid-cols-2 gap-3">
      {cards.map((card) => (
        <button
          key={card.id}
          type="button"
          data-testid={getTestId ? getTestId(card) : card.testId}
          onClick={() => onSelectApp(card.id)}
          className="min-h-[92px] p-3.5 rounded-2xl bg-[#1C2028] hover:bg-[#252A34] border border-white/[0.07] flex flex-col justify-between gap-2.5 text-left active:scale-95 transition shadow-md cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <span className="w-9 h-9 rounded-xl bg-[#14171D] border border-white/[0.07] flex items-center justify-center shrink-0">
              {card.icon}
            </span>
            {card.counter && <span
              className={`inline-flex items-center gap-1.5 text-xs tabular-nums font-semibold px-2 py-0.5 rounded-lg border ${
                card.highlightHoney
                  ? 'bg-[#E5A93C]/12 text-[#E5A93C] border-[#E5A93C]/30'
                  : 'bg-[#14171D] text-[#94A3B8] border-white/[0.07]'
              }`}
            >
              {card.hasUnreadBadgeDot && (
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: DESIGN_TOKENS.companionPetrol }}
                  aria-label="Ungelesene Vorschläge"
                />
              )}
              <span>{card.counter}</span>
            </span>}
          </div>
          <div className="min-w-0 w-full">
            <div className="text-[17px] font-semibold text-[#F1F5F9] leading-snug break-words hyphens-auto">
              {card.title}
            </div>
            {card.subtitle && (
              <div
                className={`text-xs truncate mt-0.5 ${
                  card.highlightHoney ? 'text-[#E5A93C] font-semibold' : 'text-[#94A3B8]'
                }`}
              >
                {card.subtitle}
              </div>
            )}
          </div>
        </button>
      ))}
    </div>
  );
};
