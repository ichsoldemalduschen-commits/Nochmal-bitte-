export type DomainType = 'business' | 'private';
export type PriorityType = 'Hoch' | 'Mittel' | 'Niedrig';
export type DayBlockId = 'morning' | 'focus' | 'errands' | 'evening' | null;
export type ReminderRecurrence = 'none' | 'daily' | 'weekly';
export type ProjectTabId = 'tasks' | 'cart' | 'knowledge' | 'extras' | 'receipt' | 'research';
export type AmbientLightMode = 'off' | 'static' | 'shimmer';
export type VoiceProvider = 'azure-gisela' | 'browser';
export type PreferredModelMode = 'SMART_PRO' | 'ALWAYS_PRO' | 'ALWAYS_FLASH' | string;
type QuickAiMode = 'flash' | 'research';
export type ThinkingDepth = 'blitz' | 'standard' | 'deep';
export type VoiceInteractionMode = 'quick' | 'collect' | 'dialog';
type UiDensityMode = 'compact' | 'standard' | 'large';
export type EnergyLevel = 'low' | 'medium' | 'high';
export type ShoulderTapTone = 'calm' | 'direct';
export type CompanionOperatingMode = 'workshop' | 'feierabend';
export type WeekdayId = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface WeeklyPlanBlock {
  id: string;
  weekday: WeekdayId;
  startTime: string;
  endTime: string;
  title: string;
  projectId?: string;
  targetMode?: CompanionOperatingMode;
  autoQuiet?: boolean;
  notes?: string;
  /** Tagesthema, passend zum Thema der Aufgaben (assemblyGroup) */
  theme?: string;
  /** Nur jede zweite Woche, gerechnet ab der Woche von rhythmStart (YYYY-MM-DD) */
  everyTwoWeeks?: boolean;
  rhythmStart?: string;
  /** So viele Minuten vor Beginn meldet sich die App */
  leadMinutes?: number;
  takeAlong?: string;
  /** Titel erscheint nur in der App, in Meldungen und für die KI steht „Termin“ */
  isPrivate?: boolean;
  enabled: boolean;
  updatedAt: string;
}

/** Abweichung von der Grundwoche an genau einem Datum */
export interface WeekChange {
  id: string;
  date: string;
  kind: 'day-off' | 'skip' | 'change' | 'extra';
  /** Betroffener Block der Grundwoche (skip, change) */
  blockId?: string;
  /** So sieht es an diesem Tag aus (change, extra) */
  block?: WeeklyPlanBlock;
  updatedAt: string;
}

export interface GoogleCalendarEventItem {
  id: string;
  summary: string;
  startIso: string;
  endIso: string;
  allDay: boolean;
  location?: string;
  description?: string;
  htmlLink?: string;
  banditBlockId?: string;
  recurringEventId?: string;
}

export interface GoogleCalendarCacheState {
  events: GoogleCalendarEventItem[];
  lastSyncedAt?: string;
  accountEmail?: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  minQuantity?: number;
  projectId: string;
  category?: string;
  notes?: string;
  updatedAt: string;
}

/** Eine Arbeitszeit: Kommen bis Gehen, Pausen werden abgezogen. Ohne Ende läuft sie noch. */
export interface WorkTimeEntry {
  id: string;
  projectId: string;
  /** ISO-Zeit von Kommen */
  start: string;
  /** ISO-Zeit von Gehen; fehlt, solange die Zeit läuft */
  end?: string;
  /** Abgeschlossene Pausen in Minuten */
  pauseMinutes: number;
  /** Läuft gerade eine Pause, steht hier ihr Beginn */
  pauseStartedAt?: string;
  note?: string;
}

export interface CompanionRule {
  id: string;
  text: string;
  scope: 'always' | CompanionOperatingMode;
  enabled: boolean;
  createdAt: string;
}

export interface BanditUserPreferences {
  // Schaltbare ADHS-Unterstützung
  adhdMasterEnabled: boolean;
  adhdFocusAnchor: boolean;
  adhdTwoMinuteStarter: boolean;
  /** „Schieb mich“ darf sich einmal am Tag von selbst melden */
  schubsEnabled?: boolean;
  schubsFrom?: string;
  schubsUntil?: string;
  // 4-Stufen-Schultertipp
  shoulderTapEnabled?: boolean;
  shoulderTapQuietStart?: string;
  shoulderTapQuietEnd?: string;
  shoulderTapTone?: ShoulderTapTone;
  // Personalisierung & Zentrale v2 Toggles
  uiDensity: UiDensityMode;
  /** Wie schnell die Stimme spricht */
  voiceSpeed?: 'slow' | 'normal' | 'fast';
  aiTone: 'short' | 'partner' | 'coach';
  organicMotion: boolean;
  hapticsEnabled?: boolean;
  flipCoverAutoDetect?: boolean;
  reminderSystemPushEnabled?: boolean;
  smartHomeEnabled?: boolean;
  appShortcutsEnabled?: boolean;
  shareTargetEnabled?: boolean;
  wakeLockEnabled?: boolean;
  receiptForemanEnabled?: boolean;
  silentThinkerEnabled?: boolean;
  murmurAutopilotEnabled?: boolean;
  gastroCartBridgeEnabled?: boolean;
  companionMessageToolsEnabled?: boolean;
  companionQuickChipsEnabled?: boolean;
  companionStartExpanded?: boolean;
  /** Aufnehmen statt live mitschreiben: nur so kommt das Mikrofon am Kopfhörer dran */
  headsetMicEnabled?: boolean;
  // Welle 6 / Ticket 6.1: Komfort-Politur
  taskExtendedMetaEnabled?: boolean;
  knowledgeStepReadAloudEnabled?: boolean;
  changeHistoryEnabled?: boolean;
  aiLogsViewerEnabled?: boolean;
  // Welle 6 / Ticket 6.1b: Opt-in A+C-Jetzt-Vorbühne
  nowStageEnabled?: boolean;
  // Welle 6 / Ticket 6.2: BYOK- & Open-Source-Starter-Basis
  starterProfile?: 'bandit' | 'neutral';
  onboardingCompleted?: boolean;
  /** Wie die Person heißt; Gisela spricht sie damit an (leer = ohne Namen) */
  userName?: string;
  byokStarterToolsEnabled?: boolean;
  // Paket 1: 3-Stufen-Denktiefe
  defaultThinkingDepth?: ThinkingDepth;
  // Paket 3: Betriebs-Modi, Ruhezeit-Timer & Feierabend
  companionMode?: CompanionOperatingMode;
  quietUntilIso?: string;
  feierabendAutoTime?: string;
  /** Sonntagsrunde und Tagesabschluss anbieten */
  roundsEnabled?: boolean;
  weekRoundTime?: string;
  /** Ziele im Daumenrad (Foto, Notiz, Einkauf, Beleg, Schieb mich), leer = alle */
  wheelTargets?: Array<'photo' | 'note' | 'shopping' | 'receipt' | 'schubs'>;
  /** Feste Läden zum Antippen im Einkauf, in dieser Reihenfolge */
  fixedStores?: string[];
  // Paket 4.1: Wochenplan steuert Betriebs-Modus & Ruhezeit
  weeklyPlanAutoModeEnabled?: boolean;
  // Paket 4.2: 2-Wege-Google-Kalender-Anbindung (Browser-OAuth2)
  googleCalendarSyncEnabled?: boolean;
  googleCalendarClientId?: string;
  googleCalendarId?: string;
  quickCommands: string[];
  activeFocusTaskId: string | null;
  activeFocusTaskTitle: string | null;
  activeFocusProjectId: string | null;
}

export interface AiVoiceSettings {
  ttsEnabled: boolean;
  voiceProvider: VoiceProvider;
  azureSpeechKey: string;
  azureSpeechRegion: string;
  preferredModelMode: PreferredModelMode;
  activeAiMode: QuickAiMode;
  continuousListening: boolean;
  autoModeDetection: boolean;
}

export const THEME = {
  bgMain: '#14171D',
  bgCard: '#1C2028',
  bgSub: '#252A34',
  accentPrimary: '#013C4A',
  accentHighlight: '#3B8B9E',
  textMain: '#F1F5F9',
  textMeta: '#94A3B8',
  aiGold: '#E5A93C',
  signalRed: '#EF4444',
  banditRed: '#DC2626'
} as const;

export type CustomMeta = Record<string, unknown>;

export interface Attachment {
  id: string;
  name: string;
  type: 'image' | 'pdf' | 'text';
  mimeType: string;
  size: string;
  dataUrl: string | null;
  textContent?: string | null;
}

export interface ProcurementCheckData {
  ideas: string;
  regionalVsOnline: string;
  searchTerm: string;
}

export interface ChangeLogEntry {
  at: string; // ISO timestamp
  actor: 'user' | 'ai';
  summary: string;
}

export interface SubTaskItem {
  id: string;
  title: string;
  completed: boolean;
  order: number;
  completedAt?: string;
}

export interface TaskItem {
  id: string;
  title: string;
  completed: boolean;
  priority: PriorityType;
  /** 0 = keine Dauer angegeben */
  estimatedMinutes: number;
  dayBlock: DayBlockId;
  reminderAt: string;
  reminderRecurrence?: ReminderRecurrence;
  lastReminderFiredAt?: string;
  energyLevel?: EnergyLevel;
  isHurdleTask?: boolean;
  /** In der Sonntagsrunde für die Woche ab diesem Montag ausgesucht (YYYY-MM-DD) */
  plannedWeek?: string;
  /** Beim Tagesabschluss für diesen Tag vorgemerkt (YYYY-MM-DD) */
  plannedDay?: string;
  completedAt?: string;
  lastShoulderTapStage?: number;
  aiTouched: boolean;
  lastModified: string;
  changeReason: string;
  source: string;
  assemblyGroup?: string;
  subTasks?: SubTaskItem[];
  description?: string;
  capturedAt?: string;
  captureContext?: string;
  updatedAt?: string;
  changeLog?: ChangeLogEntry[];
  customMeta: CustomMeta;
}

export type KnowledgeKind = 'explanation' | 'info' | 'reference';

export interface KnowledgeItem {
  id: string;
  kind: KnowledgeKind;
  title: string;
  content: string;
  stepsText?: string;
  attachments?: Attachment[];
  capturedAt?: string;
  captureContext?: string;
  lastModified: string;
  changeReason: string;
  source: string;
  aiTouched: boolean;
  updatedAt?: string;
  changeLog?: ChangeLogEntry[];
  customMeta: CustomMeta;
}

export interface CartItem {
  id: string;
  title: string;
  quantity: string;
  price: string;
  completed: boolean;
  boughtAt?: string;
  /** Steht auf dem Wocheneinkauf statt auf der Projektliste. */
  list?: 'week';
  /** „Irgendwann“ statt „Jetzt kaufen“. */
  later?: boolean;
  /** Wo es gekauft wird, frei benannt („Metro“). Leer = egal wo. */
  store?: string;
  /** Eigene Info zum Artikel, jederzeit nachträglich. */
  note?: string;
  aiTouched: boolean;
  lastModified: string;
  changeReason: string;
  source: string;
  procurementCheck?: ProcurementCheckData;
  customMeta: CustomMeta;
}

export type LifecycleType = 'permanent' | 'project';
export type BusinessDomain = DomainType;

export interface Project {
  id: string;
  domain: DomainType;
  /** Dauer-Begleiter ('permanent') vs. zeitliches Projekt ('project'). Default: 'permanent' */
  lifecycle?: LifecycleType;
  /** Betrieblich ('business') vs. privat ('private') – für Exporte/Skripte. Default: entspricht DomainType */
  businessDomain?: BusinessDomain;
  name: string;
  subtitle: string;
  icon: string;
  customLogoUrl: string | null;
  /** Eigenes Bannerbild (nur als Bilddaten auf dem Gerät), macht die Projektkarte zur Bildkarte */
  bannerUrl?: string;
  accentColor: string;
  archived?: boolean;
  archivedAt?: string;
  customMeta: CustomMeta;
  enabledPlugins: string[];
  enabledTabs?: ('tasks' | 'cart' | 'knowledge' | 'extras')[];
  /** Für dieses Projekt wird Arbeitszeit erfasst (Kommen/Gehen) */
  workTimeEnabled?: boolean;
  /** Stundenlohn in Euro, nur für die grobe Monatssumme */
  workTimeHourlyRate?: number;
  tasks: TaskItem[];
  knowledge: KnowledgeItem[];
  cart: CartItem[];
}

export type AiActionType =
  | 'ADD_TASK'
  | 'ADD_CART_ITEM'
  | 'ADD_KNOWLEDGE'
  | 'UPDATE_EXPLANATION'
  | 'ADD_INFO'
  | 'CHECK_OFF_TASK'
  | 'DELETE_CART_ITEM'
  | 'CLEAR_BOUGHT_CART_ITEMS'
  | 'DELETE_TASK'
  | 'MOVE_TASK'
  | 'UPDATE_TASK'
  | 'LOG_APP_FEEDBACK'
  | 'UPSERT_INVENTORY_ITEM'
  | 'DELETE_INVENTORY_ITEM'
  | 'SET_COMPANION_MODE'
  | 'SAVE_COMPANION_RULE'
  | 'DELETE_COMPANION_RULE'
  | 'UPSERT_WEEKLY_BLOCK'
  | 'DELETE_WEEKLY_BLOCK'
  | 'CHANGE_DAY'
  | 'CREATE_GOOGLE_CALENDAR_EVENT'
  | 'OPEN_ITEM';

export interface AiExecutedAction {
  actionId: string;
  actionType: AiActionType;
  targetProjectId: string;
  targetProjectName?: string;
  targetSubTab:
    | 'tasks'
    | 'cart'
    | 'knowledge'
    | 'explanations'
    | 'infos'
    | 'feedback'
    | 'inventory'
    | 'companion'
    | 'weekly-plan';
  targetItemId: string;
  shortCheckableTitle: string;
  detailedExplanation: string;
  quantityOrMeasure?: string;
  estimatedPrice?: string;
  changeFooterNote: string;
  undone: boolean;
  assemblyGroup?: string;
  destinationProjectId?: string;
  confirmationPending?: boolean;
  pendingConfirmCount?: number;
  feedbackCategory?: AppFeedbackCategory;
}

export type AppFeedbackCategory = 'bug' | 'idea' | 'ux';
export type AppFeedbackStatus = 'open' | 'done';

export interface AppFeedbackEntry {
  id: string;
  createdAt: string;
  category: AppFeedbackCategory;
  title: string;
  details: string;
  screen: string;
  projectName: string;
  buildCommit: string;
  status: AppFeedbackStatus;
}

export interface AiLogEntry {
  id: string;
  timestamp: string;
  rawTranscript?: string;
  rawInput: string;
  summary: string;
  engineUsed?: string;
  engine: string;
  undone: boolean;
  actions: AiExecutedAction[];
}

export interface SelfCheckEntry {
  id: string;
  timestamp: string;
  /** Nur in alten Einträgen, wird nicht mehr abgefragt */
  energy?: string;
  focus: string;
  moodTags: string[];
  note: string;
  customMeta: CustomMeta;
}

interface PosSoldVariety {
  id: string;
  name: string;
  unitPrice: number;
  unitCost: number;
  count: number;
}

export interface EventSalesLog {
  id: string;
  timestamp: string;
  eventName: string;
  projectId: string;
  totalPizzas: number;
  grossRevenue: number;
  totalRevenue?: number;
  cogsTotal: number;
  grossProfit: number;
  firetruckTipFund: number;
  items: PosSoldVariety[];
}

// ── Pizza-Katalog & POS-Slot-Datenmodell (Paket 3) ──────────────────────────

/** Stammdaten-Eintrag für eine Pizza-Sorte im IndexedDB-Katalog */
export interface PizzaCatalogItem {
  id: string;
  title: string;
  price: number;
  portionScope: string;
  doughWeightGrams?: number;
  unitCost?: number;
}

/** Aktiver Zähler-Slot im POS-Clicker – kann lokal überschrieben sein */
export interface PosPizzaSlot {
  slotId: string;
  catalogId: string | null;
  title: string;
  price: number;
  portionScope: string;
  unitCost: number;
  count: number;
  isLocallyOverridden: boolean;
}

/** Persistente Vorgaben für den Teigballen-Kalkulator */
export interface DoughCalcDefaults {
  defaultBallWeightGrams: number;
  defaultHydrationPercent: number;
  defaultBallsPerBox: number;
}

/** `waiting`: wird von selbst einsortiert. `unclear`: wartet auf eine Entscheidung. */
export type InboxStatus = 'waiting' | 'unclear';

export interface InboxItem {
  id: string;
  text: string;
  /** ISO-Zeitpunkt, zu dem der Gedanke kam: „morgen“ bezieht sich darauf */
  createdAt: string;
  source: 'voice' | 'typed';
  status: InboxStatus;
  /** Nur wenn der Gedanke in einem geöffneten Projekt kam */
  projectId?: string;
  /** Warum der Gedanke noch hier liegt, z. B. die Rückfrage */
  note?: string;
  attachment?: Attachment;
  calendarLinks?: CalendarLink[];
}

export interface CalendarLink {
  title: string;
  url: string;
}

export type NotizReiter = 'arbeit' | 'privat';
/** Der Notizblock: ein langer freier Text je Reiter */
export type NotizblockState = Record<NotizReiter, string>;

export interface RoundsState {
  /** Montag der Woche, für die zuletzt die Sonntagsrunde gemacht wurde */
  weekDone?: string;
  /** Tag des letzten Tagesabschlusses */
  dayClosed?: string;
  /** Seit wann der Feierabend-Modus läuft. Am nächsten Morgen endet er von selbst */
  feierabendSince?: string;
}

/** Eine kleine Sache, ausgesucht von „Schieb mich“ */
export interface SchubsIdea {
  key: string;
  title: string;
  reason: string;
  firstStep?: string;
  /** Aufgabe, zu der dieser Schritt gehört */
  partOf?: string;
  projectId?: string;
  taskId?: string;
  subTaskId?: string;
}

export interface SchubsRun extends SchubsIdea {
  startedAt: string;
  endsAt: string;
}

export type SchubsOutcome = 'done' | 'started' | 'nope';

export interface SchubsEntry {
  at: string;
  key: string;
  title: string;
  outcome: SchubsOutcome;
}

export interface SchubsState {
  run?: SchubsRun;
  /** Neuestes zuerst */
  log?: SchubsEntry[];
}

export interface AppStateSnapshot {
  schemaVersion?: number;
  /** ISO-Zeitpunkt der letzten Speicherung (entscheidet zwischen IndexedDB und Notkopie) */
  savedAt?: string;
  /** Einmaliges Aufräumen erledigt: erfundene Dauern entfernt, Standardprojekte nicht mehr in der KI-Farbe */
  clarityMigrated?: boolean;
  projects: Project[];
  /** Gesagtes und Getipptes, das noch nirgends einsortiert ist */
  inbox?: InboxItem[];
  /** Was in einer einzelnen Woche anders ist als in der Grundwoche */
  weekChanges?: WeekChange[];
  rounds?: RoundsState;
  schubs?: SchubsState;
  notepad?: NotizblockState;
  aiLogs: AiLogEntry[];
  selfChecks: SelfCheckEntry[];
  eventSalesLogs: EventSalesLog[];
  userApiKey: string;
  haWebhookUrl: string;
  haEmbedUrl: string;
  /** Wandtablet in Home Assistant: geheime Adresse und was von dort schon übernommen ist */
  wallTablet?: { url: string; seen: string[] };
  thumbHubEnabled?: boolean;
  thumbHubPosition?: 'left' | 'center' | 'right';
  ambientLightMode?: AmbientLightMode;
  remindersEnabled?: boolean;
  aiVoiceSettings?: AiVoiceSettings;
}

export interface PluginContextProps {
  project: Project;
  onUpdateProjectMeta: (patch: CustomMeta) => void;
  onAddCartItems: (items: Array<{ title: string; quantity: string; price?: string; reason?: string }>) => void;
  onAddInfoCard?: (title: string, content: string) => void;
  onRecordEventSale: (entry: EventSalesLog) => void;
  onNotify: (msg: string) => void;
  gastroCartBridgeEnabled?: boolean;
  openCartTitles?: string[];
  onAddRestockItemsToCart?: (
    items: Array<{ title: string; quantity: string; price?: string; reason?: string }>
  ) => void;
}

export interface PluginDefinition {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  recommendedDomains: Array<DomainType | 'arbeit' | 'privat'>;
  metaKeysUsed: string[];
  render: (ctx: PluginContextProps) => JSX.Element;
}

// ── Voll-Backup v2 & Projekt-Import Datenmodell ─────────────────────────────

export interface ScannedReceiptItem {
  title: string;
  quantity: string;
  price: string;
}

export interface ScannedReceipt {
  id: string;
  projectId?: string;
  projectName?: string;
  storeName: string;
  purchaseDate: string;
  totalAmount: string;
  items: ScannedReceiptItem[];
  createdAt?: string;
  reconciled?: boolean;
  netAmount?: number;
  vatAmount?: number;
  vatRate?: number;
  category?: string;
  reconciledAt?: string;
  reconciledCount?: number;
}

export interface FullBackupV2 {
  backupVersion: 2;
  exportedAt: string;
  appState: AppStateSnapshot;
  userPrefs: any;
  blueprints: any;
  photoPins: any;
  aiChat: any;
  scannedReceipts: ScannedReceipt[];
  savedDossiers: any[];
  foremanProposals?: ForemanProposal[];
  dismissedThinkerIds?: string[];
  offlineAudioMemos?: OfflineAudioMemo[];
  haccpLogs?: HaccpLogEntry[];
  smartHomeSwitches?: SmartHomeSwitchItem[];
  appFeedbackLog?: AppFeedbackEntry[];
  inventoryItems?: InventoryItem[];
  workTimes?: WorkTimeEntry[];
  companionRules?: CompanionRule[];
  weeklyPlanBlocks?: WeeklyPlanBlock[];
  googleCalendarCache?: GoogleCalendarCacheState;
  pizzaCatalog: PizzaCatalogItem[];
  posSlots: PosPizzaSlot[];
  doughCalcDefaults: DoughCalcDefaults;
  auditWatchlist?: unknown;
  auditSettings?: unknown;
  cloudSync?: unknown;
}

export interface HaccpLogEntry {
  id: string;
  projectId: string;
  dateISO: string; // YYYY-MM-DD
  timestamp: string;
  eventLabel: string;
  fridgeTempC?: number | null;
  saladetteTempC?: number | null;
  hotWaterOk: boolean;
  checks: {
    surfacesSanitized: boolean;
    handwashReady: boolean;
    coolingChainOk: boolean;
    endCleaningDone: boolean;
  };
  notes?: string;
}

export interface SmartHomeSwitchItem {
  id: string;
  label: string;
  endpointUrl: string;
  method: 'POST' | 'GET';
  lastTriggeredAt?: string;
}

type ForemanProposalKind = 'murmur-research' | 'thinker-contradiction';
type ForemanProposalStatus = 'pending' | 'snoozed' | 'accepted' | 'dismissed';

export interface ForemanProposalAction {
  type: 'add-cart' | 'add-task' | 'add-knowledge' | 'dedupe-cart' | 'mark-cart-bought';
  label: string;
  projectId: string;
  payload: {
    title?: string;
    quantity?: string;
    notes?: string;
    content?: string;
    removeCartItemIds?: string[];
    cartItemId?: string;
  };
}

export interface ForemanProposal {
  id: string;
  kind: ForemanProposalKind;
  projectId: string;
  title: string;
  summary: string;
  detail?: string;
  status: ForemanProposalStatus;
  createdAt: string;
  snoozedUntil?: string;
  actions: ForemanProposalAction[];
}

export interface OfflineAudioMemo {
  id: string;
  projectId: string;
  createdAt: string;
  durationSec: number;
  mimeType: string;
  audioDataUrl?: string;
  noteText?: string;
  status: 'queued' | 'processing' | 'transcribed' | 'error';
  transcript?: string;
  errorMessage?: string;
}

export interface BackupImportResult {
  projectCount: number;
  taskCount: number;
  cartCount: number;
  knowledgeCount: number;
  pizzaVarietyCount: number;
  warnings: string[];
}

export interface ProjectImportResult {
  addedTasks: number;
  addedCart: number;
  addedKnowledge: number;
}
