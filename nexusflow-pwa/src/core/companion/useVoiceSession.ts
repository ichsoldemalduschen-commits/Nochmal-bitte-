import React, { useEffect, useRef, useState } from 'react';
import {
  AiExecutedAction,
  AiVoiceSettings,
  Attachment,
  BanditUserPreferences,
  CalendarLink,
  OfflineAudioMemo,
  Project,
  ThinkingDepth,
  VoiceInteractionMode
} from '../../types';
import {
  compressImageFile,
  distillCompanionChat,
  enforceMaxSixWords,
  getPreferredModelMode,
  speakText,
  stopAllSpeech,
  triggerHapticFeedback,
  unlockAudioPlayback
} from '../../services/aiRouter';
import {
  analyzeChatPhotoAutoWithGemini,
  type ChatPhotoAutoAnalysis
} from '../../services/visionCapture';
import {
  checkReceiptPlausibilityAndDuplicates
} from '../../services/receiptForeman';
import {
  STORAGE_KEYS,
  type SavedScannedReceipt,
  formatNow,
  getActiveAiMode,
  getActiveExportPrefix,
  getAutoModeDetection,
  getAzureSpeechKey,
  getAzureSpeechRegion,
  getContinuousListening,
  getIdbItemSync,
  getTtsEnabled,
  getVoiceProvider,
  loadIdbItem,
  loadOfflineAudioMemos,
  loadScannedReceiptsAsync,
  loadUserPrefs,
  saveActiveAiMode,
  saveIdbItem,
  saveOfflineAudioMemos,
  saveScannedReceipts,
  saveTtsEnabled
} from '../../services/storage';
import {
  API_TIMEOUT_BLITZ_MS,
  API_TIMEOUT_EXTENDED_MS,
  API_TIMEOUT_FLASH_MS,
  API_TIMEOUT_PRO_MS,
  SILENCE_COLLECT_MS,
  SILENCE_DIALOG_MS,
  STT_ABORT_RETRY_DELAY_MS,
  STT_MAX_CONSECUTIVE_ABORTS,
  TTS_ECHO_COOLDOWN_MS,
  VOICE_START_DEBOUNCE_MS
} from '../../config/runtimeConfig';
import { getActiveBrandMeta } from '../../config/brandConfig';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { classifyLiveSpeechIntent } from '../../services/voiceModeClassifier';
import { useWakeLock } from '../../hooks/useWakeLock';
import type { InboxApi, ThoughtResult } from '../../hooks/useInbox';
import { describeKeptThought, isThoughtWorthKeeping, ThoughtOutcome } from '../../services/inbox';
import {
  ActiveAudioRecorderSession,
  isMediaRecorderSupported,
  OfflineRecordingResult,
  processOfflineAudioMemo,
  startOfflineAudioRecording
} from '../../services/offlineAudioQueue';
import { parseStageWish } from '../../services/shortCommand';
import { HEADSET_PAUSE_MS, writeVoiceDraft } from './voiceHelpers';
import {
  copyTextToClipboard,
  formatChatAsMarkdown,
  formatChatAsPlainText,
  triggerTextDownload
} from './companionExport';

export type ChatVisionMessageMeta = ChatPhotoAutoAnalysis & {
  targetProjectId: string;
  targetProjectName: string;
  savedReceiptId?: string;
  savedTask?: boolean;
  savedCart?: boolean;
  savedKnowledge?: boolean;
};

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  engine?: string;
  logId?: string;
  actions?: AiExecutedAction[];
  attachmentName?: string;
  attachmentPreviewUrl?: string;
  visionAnalysis?: ChatVisionMessageMeta;
  isErrorFallback?: boolean;
  errorReason?: 'timeout' | 'network' | 'api';
  retryText?: string;
  retryAttachment?: Attachment | null;
  retryProjectId?: string;
  /** Gedanke im Eingang, zu dem diese Antwort gehört */
  thoughtId?: string;
  calendarLinks?: CalendarLink[];
}

export interface CommandResult {
  replyText: string;
  spokenText: string;
  needsClarification: boolean;
  detectedMode?: VoiceInteractionMode;
  expectFollowUp?: boolean;
  engine: string;
  logId?: string;
  actions: AiExecutedAction[];
  autoUpscaledToPro?: boolean;
  isErrorFallback?: boolean;
  errorReason?: 'timeout' | 'network' | 'api';
  /** Ohne Angabe gilt der Gedanke als erledigt (z. B. „Öffne den Wochenplan“) */
  thoughtOutcome?: ThoughtOutcome;
  /** Warum der Gedanke im Eingang bleibt, falls es nicht die Antwort selbst ist */
  inboxNote?: string;
  calendarLinks?: CalendarLink[];
}

export interface VoiceModalProps {
  open: boolean;
  stage?: 1 | 2;
  autoStartMic?: boolean;
  initialListenLock?: boolean;
  wakeLockEnabled?: boolean;
  companionMessageToolsEnabled?: boolean;
  companionQuickChipsEnabled?: boolean;
  activeProjectId?: string;
  /** Nur gesetzt, wenn wirklich ein Projekt geöffnet ist (nicht auf der Startseite) */
  openProjectId?: string;
  userApiKey?: string;
  offlineAudioMemos?: OfflineAudioMemo[];
  onUpdateOfflineAudioMemos?: (memos: OfflineAudioMemo[]) => void;
  initialPrefillText?: string;
  /** Schon angehängt beim Öffnen, etwa ein Foto von der Heute-Karte */
  initialAttachment?: Attachment | null;
  /** Der vorausgefüllte Text ist dieser Gedanke aus dem Eingang */
  initialThoughtId?: string | null;
  /** IDs der Gedanken, die noch im Eingang liegen */
  openThoughtIds?: string[];
  onCaptureThought?: InboxApi['captureThought'];
  onClaimThought?: InboxApi['claimThought'];
  onSettleThought?: InboxApi['settleThought'];
  onKeepUnsentThought?: (
    text: string,
    source: 'voice' | 'typed',
    /** Der Text gehört schon zu diesem Gedanken */
    thoughtId?: string
  ) => void;
  onOpenInbox?: () => void;
  activeProjectName: string;
  projects?: Project[];
  aiVoiceSettings?: AiVoiceSettings;
  onUpdateAiVoiceSettings?: (patch: Partial<AiVoiceSettings>) => void;
  defaultThinkingDepth?: ThinkingDepth;
  onUpdateThinkingDepth?: (depth: ThinkingDepth) => void;
  themeColors?: {
    primary: string;
    highlight: string;
    glow: string;
  };
  onClose: () => void;
  onStageChange?: (newStage: 1 | 2 | 0) => void;
  onOpenQuickFan?: () => void;
  onExecuteCommand: (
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
    }
  ) => Promise<CommandResult | undefined>;
  onSaveAnswerToInfos: (
    question: string,
    answer: string,
    attachment: Attachment | null
  ) => boolean | Promise<boolean> | void;
  onSaveChatAsKnowledge?: (
    title: string,
    content: string,
    captureContext?: string
  ) => boolean | Promise<boolean> | void;
  onJumpToAction?: (act: AiExecutedAction) => void;
  onUndoAiAction?: (logId: string, actionId: string) => void;
  onConfirmAiAction?: (logId: string, actionId: string) => void;
  onMoveAiAction?: (logId: string, actionId: string, newProjectId: string) => void;
  onAddVisionTask?: (projectId: string, title: string) => void;
  onAddVisionCartItems?: (projectId: string, titles: string[]) => void;
  onNotifyMessage?: (msg: string) => void;
  onListeningChange?: (listening: boolean) => void;
  onProcessingChange?: (processing: boolean) => void;
  onSpeakingChange?: (speaking: boolean) => void;
}

export type VoicePhase = 'IDLE' | 'LISTENING' | 'PROCESSING' | 'SPEAKING' | 'COOLDOWN';

const ABORT_RETRY_DELAY_MS = STT_ABORT_RETRY_DELAY_MS;
const MAX_CONSECUTIVE_ABORTS = STT_MAX_CONSECUTIVE_ABORTS;
const ECHO_COOLDOWN_MS = TTS_ECHO_COOLDOWN_MS;
const BARGE_IN_COOLDOWN_MS = 180;
const ANDROID_ONEND_GRACE_MS = 1200;
const END_DIALOG_REGEX = /\b(danke,?\s*reicht|fertig|stopp|schluss|bis später|pause)\b/i;

function dedupeTranscriptWords(text: string): string {
  const words = text.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  const deduped: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const prevW = deduped[deduped.length - 1];
    if (prevW && prevW.toLowerCase() === w.toLowerCase()) continue;
    if (
      deduped.length >= 2 &&
      i + 1 < words.length &&
      deduped[deduped.length - 2].toLowerCase() === w.toLowerCase() &&
      deduped[deduped.length - 1].toLowerCase() === words[i + 1].toLowerCase()
    ) {
      i += 1;
      continue;
    }
    if (
      deduped.length >= 3 &&
      i + 2 < words.length &&
      deduped[deduped.length - 3].toLowerCase() === w.toLowerCase() &&
      deduped[deduped.length - 2].toLowerCase() === words[i + 1].toLowerCase() &&
      deduped[deduped.length - 1].toLowerCase() === words[i + 2].toLowerCase()
    ) {
      i += 2;
      continue;
    }
    deduped.push(w);
  }
  return deduped.join(' ').trim();
}

function mergeTranscriptWithPrefix(prefix: string, sessionText: string): string {
  const cleanPrefix = prefix.trim();
  const cleanSession = sessionText.trim();
  if (!cleanPrefix) return dedupeTranscriptWords(cleanSession);
  if (!cleanSession) return dedupeTranscriptWords(cleanPrefix);

  const prefixWords = cleanPrefix.split(/\s+/).filter(Boolean);
  const sessionWords = cleanSession.split(/\s+/).filter(Boolean);

  let overlap = 0;
  const maxOverlap = Math.min(prefixWords.length, sessionWords.length);
  for (let k = maxOverlap; k >= 1; k--) {
    let matches = true;
    for (let j = 0; j < k; j++) {
      if (prefixWords[prefixWords.length - k + j].toLowerCase() !== sessionWords[j].toLowerCase()) {
        matches = false;
        break;
      }
    }
    if (matches) {
      overlap = k;
      break;
    }
  }

  return dedupeTranscriptWords([...prefixWords, ...sessionWords.slice(overlap)].join(' '));
}

function buildCleanTranscriptFromResults(results: any): string {
  const segments: string[] = [];
  for (let i = 0; i < results.length; i++) {
    const rawChunk = String(results[i]?.[0]?.transcript || '').trim();
    if (!rawChunk) continue;
    if (segments.length === 0) {
      segments.push(rawChunk);
      continue;
    }
    const prev = segments[segments.length - 1];
    const prevLower = prev.toLowerCase();
    const currLower = rawChunk.toLowerCase();
    if (currLower === prevLower) continue;
    if (currLower.startsWith(prevLower)) {
      segments[segments.length - 1] = rawChunk;
      continue;
    }
    if (prevLower.endsWith(currLower)) continue;
    segments.push(rawChunk);
  }

  return dedupeTranscriptWords(segments.join(' '));
}

export interface UseVoiceSessionReturn {
  // State & Phasen
  messages: ConversationMessage[];
  transcript: string;
  voicePhase: VoicePhase;
  isListening: boolean;
  isProcessing: boolean;
  isSpeaking: boolean;
  isCooldown: boolean;
  isDistilling: boolean;
  speechNotice: string;
  voiceStatusNotice: string | null;
  shareIntakeNotice: string | null;
  showSlowThinkingNotice: boolean;
  wakeLockActive: boolean;
  attachment: Attachment | null;
  currentStage: 1 | 2;
  ttsActive: boolean;
  aiMode: 'flash' | 'research';
  thinkingDepth: ThinkingDepth;
  listenLockEnabled: boolean;
  upscaleNotice: string | null;
  prefs: BanditUserPreferences;
  messageToolsEnabled: boolean;
  quickChipsEnabled: boolean;

  // Abgeleitete UI-Werte
  hasSpokenText: boolean;
  progressPercent: number;
  activeProjects: Project[];
  projectColor: string;
  accentColor: string;
  glowColor: string;
  silenceLineColor: string;
  lastAssistantMsg: ConversationMessage | undefined;
  tileMessage: ConversationMessage | undefined;
  dismissTile: () => void;
  resolvedProjectId: string;
  /** Sekunden der laufenden Aufnahme im Funkloch, sonst `null` */
  memoSeconds: number | null;
  openThoughtIds: string[];

  // Refs für UI

  // Aktionen & Handler
  updateStage: (newStage: 1 | 2 | 0) => void;
  handleManualMicToggle: () => void;
  handleStage1HexAction: () => void;
  handleTranscriptChange: (value: string) => void;
  handleSubmitTranscript: (overrideText?: string) => boolean;
  handleFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  clearAttachment: () => void;
  handleSelectThinkingDepth: (depth: ThinkingDepth) => void;
  handleToggleListenLock: () => void;
  handleToggleTts: () => void;
  handleClearMessages: () => void;
  handleUndoAction: (messageId: string, logId: string, actionId: string) => void;
  handleConfirmAction: (messageId: string, logId: string, actionId: string) => void;
  handleRetryMessage: (msg: ConversationMessage) => void;
  handleCalendarLinkOpened: (msg: ConversationMessage) => void;
  handleSaveMessageAsInfo: (msg: ConversationMessage) => void;
  handleSaveVisionReceipt: (msg: ConversationMessage) => Promise<void>;
  handleSaveVisionTask: (msg: ConversationMessage) => void;
  handleSaveVisionCart: (msg: ConversationMessage) => void;
  handleSaveVisionKnowledge: (msg: ConversationMessage) => void;
  handleStage1TouchStart: (clientY: number) => void;
  handleStage1TouchEnd: (clientY: number) => void;
  handleHeaderTouchStart: (clientY: number) => void;
  handleHeaderTouchEnd: (clientY: number) => void;
  reprocessPrompt: (
    promptText: string,
    options?: { attachment?: Attachment | null; mode?: 'flash' | 'research' }
  ) => void;
  loadPromptIntoComposer: (promptText: string) => void;
  exportChatTranscript: (format: 'clipboard' | 'markdown' | 'text') => Promise<boolean>;
  saveChatAsProjectKnowledge: () => Promise<boolean>;
  distillAndResetChat: () => Promise<{ ok: boolean; title: string; usedAi: boolean }>;
  speakAssistantMessage: (text: string) => void;
}

/**
 * Kapselt die komplette 5-Zustands-Sprach-Engine, STT-Hardening, Audio-Unlock,
 * TTS-Playback, Timeout-/Retry-Steuerung und Chat-Persistenz für VoiceModal.
 */
export function useVoiceSession(props: VoiceModalProps): UseVoiceSessionReturn {
  const {
    open,
    stage = 1,
    autoStartMic = true,
    initialListenLock = false,
    wakeLockEnabled = true,
    companionMessageToolsEnabled,
    companionQuickChipsEnabled,
    activeProjectId,
    openProjectId,
    offlineAudioMemos: offlineAudioMemosProp,
    onUpdateOfflineAudioMemos,
    initialPrefillText,
    initialAttachment,
    initialThoughtId,
    openThoughtIds = [],
    onCaptureThought,
    onClaimThought,
    onSettleThought,
    onKeepUnsentThought,
    activeProjectName,
    projects = [],
    aiVoiceSettings,
    onUpdateAiVoiceSettings,
    defaultThinkingDepth,
    onUpdateThinkingDepth,
    themeColors,
    onClose,
    onStageChange,
    onExecuteCommand,
    onSaveAnswerToInfos,
    onSaveChatAsKnowledge,
    onUndoAiAction,
    onConfirmAiAction,
    onAddVisionTask,
    onAddVisionCartItems,
    onNotifyMessage,
    onListeningChange,
    onProcessingChange,
    onSpeakingChange
  } = props;

  const [messages, setMessages] = useState<ConversationMessage[]>(() => {
    return getIdbItemSync<ConversationMessage[]>(STORAGE_KEYS.AI_CHAT, []);
  });
  const messagesRef = useRef<ConversationMessage[]>(messages);
  messagesRef.current = messages;

  const [transcript, setTranscript] = useState('');
  const [voicePhase, setVoicePhase] = useState<VoicePhase>('IDLE');
  const voicePhaseRef = useRef<VoicePhase>('IDLE');
  const isListening = voicePhase === 'LISTENING';
  const isProcessing = voicePhase === 'PROCESSING';
  const isSpeaking = voicePhase === 'SPEAKING';
  const isCooldown = voicePhase === 'COOLDOWN';

  const [speechNotice, setSpeechNotice] = useState('');
  const [voiceStatusNotice, setVoiceStatusNotice] = useState<string | null>(null);
  const [shareIntakeNotice, setShareIntakeNotice] = useState<string | null>(null);
  const [showSlowThinkingNotice, setShowSlowThinkingNotice] = useState(false);
  const { isActive: wakeLockActive } = useWakeLock(
    open && wakeLockEnabled && voicePhase !== 'IDLE'
  );
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const attachmentRef = useRef<Attachment | null>(attachment);
  attachmentRef.current = attachment;

  const [silenceLimitMs, setSilenceLimitMs] = useState<number>(SILENCE_COLLECT_MS);
  const [remainingMs, setRemainingMs] = useState<number>(SILENCE_COLLECT_MS);
  const [localTtsActive, setLocalTtsActive] = useState<boolean>(getTtsEnabled);
  const [localAiMode, setLocalAiMode] = useState<'flash' | 'research'>(() => getActiveAiMode());
  const [upscaleNotice, setUpscaleNotice] = useState<string | null>(null);
  const [localOfflineMemos, setLocalOfflineMemos] = useState<OfflineAudioMemo[]>(() =>
    loadOfflineAudioMemos()
  );

  const offlineMemosRef = useRef<OfflineAudioMemo[]>([]);
  offlineMemosRef.current = offlineAudioMemosProp ?? localOfflineMemos;
  const saveOfflineMemos = (next: OfflineAudioMemo[]) => {
    if (onUpdateOfflineAudioMemos) {
      onUpdateOfflineAudioMemos(next);
    } else {
      setLocalOfflineMemos(next);
      void saveOfflineAudioMemos(next);
    }
  };

  const prefs = loadUserPrefs();

  const initialDepth: ThinkingDepth =
    defaultThinkingDepth || prefs.defaultThinkingDepth || 'standard';
  const [tileMessageId, setTileMessageId] = useState<string | null>(null);
  const [thinkingDepth, setThinkingDepth] = useState<ThinkingDepth>(initialDepth);
  const thinkingDepthRef = useRef<ThinkingDepth>(initialDepth);
  const prevPropDepthRef = useRef<ThinkingDepth | undefined>(defaultThinkingDepth);

  useEffect(() => {
    if (defaultThinkingDepth && defaultThinkingDepth !== prevPropDepthRef.current) {
      prevPropDepthRef.current = defaultThinkingDepth;
      thinkingDepthRef.current = defaultThinkingDepth;
      setThinkingDepth(defaultThinkingDepth);
    }
  }, [defaultThinkingDepth]);

  const [listenLockEnabled, setListenLockEnabled] = useState(false);
  const [isDistilling, setIsDistilling] = useState(false);
  const listenLockRef = useRef(false);
  const setListenLock = (enabled: boolean) => {
    listenLockRef.current = enabled;
    setListenLockEnabled(enabled);
  };

  const resolvedProjectId =
    (activeProjectId &&
    (projects.length === 0 || projects.some((p) => p.id === activeProjectId && !p.archived))
      ? activeProjectId
      : undefined) ||
    projects.find((p) => p.name === activeProjectName && !p.archived)?.id ||
    projects.find((p) => !p.archived)?.id ||
    projects[0]?.id ||
    getActiveBrandMeta(prefs.starterProfile).defaultProjectId;

  const effectiveSettings: AiVoiceSettings = aiVoiceSettings || {
    ttsEnabled: localTtsActive,
    voiceProvider: getVoiceProvider(),
    azureSpeechKey: getAzureSpeechKey(),
    azureSpeechRegion: getAzureSpeechRegion(),
    preferredModelMode: getPreferredModelMode(),
    activeAiMode: localAiMode,
    continuousListening: getContinuousListening(),
    autoModeDetection: getAutoModeDetection()
  };
  const ttsActive = effectiveSettings.ttsEnabled;
  const aiMode = effectiveSettings.activeAiMode;

  const settingsRef = useRef<AiVoiceSettings>(effectiveSettings);
  settingsRef.current = effectiveSettings;

  useEffect(() => {
    settingsRef.current = effectiveSettings;
  }, [effectiveSettings]);

  // 3-Stufen-Morphing: Stufe 1 (Kompakter Begleiter) vs. Stufe 2 (Volles Gespräch)
  const [currentStage, setCurrentStage] = useState<1 | 2>(stage);
  const currentStageRef = useRef<1 | 2>(currentStage);
  currentStageRef.current = currentStage;

  useEffect(() => {
    if (stage) setCurrentStage(stage);
  }, [stage]);

  const openRef = useRef(open);
  openRef.current = open;
  const sessionActiveRef = useRef(false);
  const micLockedRef = useRef(false);
  const lastMicToggleRef = useRef(0);
  const consecutiveAbortCountRef = useRef(0);
  const cooldownTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const androidGraceTimerRef = useRef<number | null>(null);
  const accumulatedPrefixRef = useRef('');
  const isTypingPausedRef = useRef(false);
  /** Kam der Text im Feld vom Mikrofon? Wer tippt, bekommt keine Stimme und kein offenes Mikrofon. */
  const spokenInputRef = useRef(false);
  const prefillThoughtIdRef = useRef<string | null>(null);
  /** Gedanke, zu dem gerade eine Rückfrage offen ist */
  const clarifyThoughtIdRef = useRef<string | null>(null);
  const memoRecorderRef = useRef<ActiveAudioRecorderSession | null>(null);
  const memoStartingRef = useRef(false);
  /** Aufnahme über Kopfhörer: wird gleich umgeschrieben und abgeschickt statt in den Eingang gelegt */
  const memoGoesToChatRef = useRef(false);
  const [memoSeconds, setMemoSeconds] = useState<number | null>(null);

  const activeRequestIdRef = useRef(0);
  const activeRequestControllerRef = useRef<AbortController | null>(null);
  const activeTimeoutRef = useRef<number | null>(null);
  const isSendingRef = useRef(false);

  const messageToolsEnabled =
    companionMessageToolsEnabled !== undefined
      ? companionMessageToolsEnabled
      : prefs.companionMessageToolsEnabled !== false;
  const quickChipsEnabled =
    companionQuickChipsEnabled !== undefined
      ? companionQuickChipsEnabled
      : prefs.companionQuickChipsEnabled !== false;

  const recognitionRef = useRef<any>(null);
  const transcriptRef = useRef('');
  const lastSpeechTimestampRef = useRef<number>(0);
  const silenceLimitRef = useRef<number>(SILENCE_COLLECT_MS);
  const lastDetectedModeRef = useRef<VoiceInteractionMode | null>(null);
  const liveHintModeRef = useRef<VoiceInteractionMode>('dialog');
  const autoSendTriggeredRef = useRef(false);
  const isListeningRef = useRef(false);
  const headerTouchYRef = useRef<number | null>(null);
  const stage1TouchYRef = useRef<number | null>(null);

  const setPhase = (next: VoicePhase) => {
    voicePhaseRef.current = next;
    setVoicePhase(next);
    isListeningRef.current = next === 'LISTENING';
    onListeningChange?.(next === 'LISTENING');
    onProcessingChange?.(next === 'PROCESSING');
    onSpeakingChange?.(next === 'SPEAKING');
  };

  const clearVoiceTimers = () => {
    if (cooldownTimerRef.current !== null) {
      window.clearTimeout(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (androidGraceTimerRef.current !== null) {
      window.clearTimeout(androidGraceTimerRef.current);
      androidGraceTimerRef.current = null;
    }
  };

  /** Gibt einen Gedanken frei, dessen Bearbeitung abgebrochen wurde: er wird im Hintergrund nachgeholt */
  const releaseThoughtRef = useRef<(() => void) | null>(null);

  const cancelPendingRequest = () => {
    releaseThoughtRef.current?.();
    releaseThoughtRef.current = null;
    activeRequestIdRef.current += 1;
    if (activeTimeoutRef.current !== null) {
      window.clearTimeout(activeTimeoutRef.current);
      activeTimeoutRef.current = null;
    }
    if (activeRequestControllerRef.current) {
      try {
        activeRequestControllerRef.current.abort();
      } catch {
        // ignore
      }
      activeRequestControllerRef.current = null;
    }
    isSendingRef.current = false;
    micLockedRef.current = false;
    if (voicePhaseRef.current === 'PROCESSING') {
      setPhase('IDLE');
    } else {
      onProcessingChange?.(false);
    }
  };

  /** Aus der Aufnahme wird Text, und der läuft wie Gesprochenes weiter. Klappt das nicht, bleibt sie im Eingang. */
  const sendMemoToChat = async (res: OfflineRecordingResult) => {
    memoRecorderRef.current = null;
    setMemoSeconds(null);
    setVoiceStatusNotice(null);
    setPhase('PROCESSING');
    const requestId = ++activeRequestIdRef.current;
    const written = await processOfflineAudioMemo(
      {
        id: 'live',
        projectId: '',
        createdAt: new Date().toISOString(),
        durationSec: res.durationSec,
        mimeType: res.mimeType,
        audioDataUrl: res.audioDataUrl,
        status: 'queued'
      },
      props.userApiKey || ''
    );
    if (!openRef.current || requestId !== activeRequestIdRef.current || !written.ok || !written.transcript) {
      if (requestId === activeRequestIdRef.current) setPhase('IDLE');
      keepMemo(res);
      return;
    }
    setPhase('IDLE');
    const text = [transcriptRef.current.trim(), written.transcript.trim()].filter(Boolean).join(' ');
    spokenInputRef.current = true;
    void triggerProcess(text);
  };

  const keepMemo = (res: OfflineRecordingResult) => {
    const toChat = memoGoesToChatRef.current;
    memoGoesToChatRef.current = false;
    if (toChat && res.ok && res.audioDataUrl && openRef.current && navigator.onLine !== false) {
      void sendMemoToChat(res);
      return;
    }
    memoRecorderRef.current = null;
    setMemoSeconds(null);
    if (voicePhaseRef.current === 'LISTENING') setPhase('IDLE');
    if (!res.ok || !res.audioDataUrl) {
      setVoiceStatusNotice(res.error || 'Die Aufnahme hat nicht geklappt.');
      return;
    }
    saveOfflineMemos([
      {
        id: `memo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        projectId: openProjectId || '',
        createdAt: new Date().toISOString(),
        durationSec: res.durationSec,
        mimeType: res.mimeType,
        audioDataUrl: res.audioDataUrl,
        status: 'queued'
      },
      ...offlineMemosRef.current
    ]);
    setVoiceStatusNotice(
      props.userApiKey?.trim()
        ? 'Aufnahme liegt im Eingang. Sobald wieder Netz da ist, wird sie einsortiert.'
        : 'Aufnahme liegt im Eingang.'
    );
  };
  const keepMemoRef = useRef(keepMemo);
  keepMemoRef.current = keepMemo;

  const finishMemoRecording = () => {
    const session = memoRecorderRef.current;
    if (!session) return;
    memoRecorderRef.current = null;
    void session.stop().then((res) => keepMemoRef.current(res));
  };

  /** Im Funkloch versteht das Handy keine Sprache. Dann nimmt derselbe Knopf die Stimme auf. */
  const startMemoRecording = async (overHeadset = false) => {
    if (memoRecorderRef.current || memoStartingRef.current) return;
    memoStartingRef.current = true;
    memoGoesToChatRef.current = overHeadset;
    const started = await startOfflineAudioRecording(
      (sec) => setMemoSeconds((prev) => (prev === null ? null : sec)),
      (res) => keepMemoRef.current(res),
      overHeadset
        ? { headset: true, ...(listenLockRef.current ? {} : { stopAfterSilenceMs: HEADSET_PAUSE_MS }) }
        : {}
    );
    memoStartingRef.current = false;
    if (!started.ok || !started.session) {
      setPhase('IDLE');
      setVoiceStatusNotice(started.error || 'Aufnahme nicht möglich. Tipp es kurz ein.');
      return;
    }
    if (!openRef.current) {
      void started.session.stop();
      return;
    }
    memoRecorderRef.current = started.session;
    setMemoSeconds(0);
    setVoiceStatusNotice(
      overHeadset
        ? started.micLabel
          ? `Mikrofon: ${started.micLabel}`
          : 'Kein Mikrofon am Kopfhörer gefunden, ich nehme das vom Handy.'
        : null
    );
    setPhase('LISTENING');
  };

  const stopMicrophone = () => {
    finishMemoRecording();
    isListeningRef.current = false;
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      try {
        rec.onstart = null;
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.stop();
      } catch {
        // ignore
      }
    }
    if (voicePhaseRef.current === 'LISTENING') {
      setPhase('IDLE');
    } else {
      onListeningChange?.(false);
    }
  };

  const updateStage = (newStage: 1 | 2 | 0) => {
    if (newStage === 0) {
      sessionActiveRef.current = false;
      accumulatedPrefixRef.current = '';
      isTypingPausedRef.current = false;
      setListenLock(false);
      clearVoiceTimers();
      cancelPendingRequest();
      stopAllSpeech();
      stopMicrophone();
      micLockedRef.current = false;
      setPhase('IDLE');
      onClose();
      onStageChange?.(0);
    } else {
      setCurrentStage(newStage);
      onStageChange?.(newStage);
    }
  };

  const skipNextChatSaveRef = useRef(false);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    if (skipNextChatSaveRef.current) {
      skipNextChatSaveRef.current = false;
    } else {
      saveIdbItem(STORAGE_KEYS.AI_CHAT, messages.slice(-40));
    }
  }, [messages, open]);

  useEffect(() => {
    let cancelled = false;
    const handleBackupRestored = () => {
      void loadIdbItem<ConversationMessage[]>(STORAGE_KEYS.AI_CHAT, []).then((loaded) => {
        if (!cancelled && Array.isArray(loaded)) {
          skipNextChatSaveRef.current = true;
          setMessages(loaded);
        }
      });
    };
    window.addEventListener('bandit:backup-restored', handleBackupRestored);
    return () => {
      cancelled = true;
      window.removeEventListener('bandit:backup-restored', handleBackupRestored);
    };
  }, []);

  const preserveCurrentTranscriptPrefix = () => {
    const current = transcriptRef.current.trim();
    if (current) {
      accumulatedPrefixRef.current = current;
    }
  };

  const startMicrophoneImmediately = (options?: { bypassDebounce?: boolean }) => {
    // Harte Half-Duplex-Sperre: während PROCESSING oder SPEAKING oder gesperrtem Mic niemals aufnehmen
    if (
      !openRef.current ||
      micLockedRef.current ||
      voicePhaseRef.current === 'PROCESSING' ||
      voicePhaseRef.current === 'SPEAKING'
    ) {
      return;
    }

    const now = Date.now();
    if (!options?.bypassDebounce && now - lastMicToggleRef.current < VOICE_START_DEBOUNCE_MS) {
      return;
    }
    lastMicToggleRef.current = now;

    clearVoiceTimers();
    isTypingPausedRef.current = false;
    setSpeechNotice('');
    autoSendTriggeredRef.current = false;
    stopAllSpeech();

    if (navigator.onLine === false && isMediaRecorderSupported()) {
      void startMemoRecording();
      return;
    }
    if (prefs.headsetMicEnabled && props.userApiKey?.trim() && isMediaRecorderSupported()) {
      void startMemoRecording(true);
      return;
    }

    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceStatusNotice('Spracherkennung im Browser nicht verfügbar – bitte Textfeld nutzen.');
      setPhase('IDLE');
      return;
    }

    try {
      stopMicrophone();
      const rec = new SpeechRec();
      rec.lang = 'de-DE';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      let abortedThisSession = false;
      const startLimit =
        settingsRef.current.autoModeDetection !== false
          ? classifyLiveSpeechIntent(
              accumulatedPrefixRef.current,
              lastDetectedModeRef.current,
              true
            ).silenceTimeoutMs
          : SILENCE_COLLECT_MS;
      silenceLimitRef.current = startLimit;
      setSilenceLimitMs(startLimit);
      lastSpeechTimestampRef.current = Date.now();
      setRemainingMs(startLimit);

      rec.onstart = () => {
        if (
          !openRef.current ||
          micLockedRef.current ||
          voicePhaseRef.current === 'PROCESSING' ||
          voicePhaseRef.current === 'SPEAKING' ||
          recognitionRef.current !== rec
        ) {
          try {
            rec.stop();
          } catch {
            // ignore
          }
          return;
        }
        setPhase('LISTENING');
        lastSpeechTimestampRef.current = Date.now();
        triggerHapticFeedback(10);
      };

      rec.onresult = (event: any) => {
        if (isTypingPausedRef.current || recognitionRef.current !== rec) return;
        if (androidGraceTimerRef.current !== null) {
          window.clearTimeout(androidGraceTimerRef.current);
          androidGraceTimerRef.current = null;
        }
        consecutiveAbortCountRef.current = 0;
        lastSpeechTimestampRef.current = Date.now();
        const cleanSessionText = buildCleanTranscriptFromResults(event.results);
        const combinedText = mergeTranscriptWithPrefix(
          accumulatedPrefixRef.current,
          cleanSessionText
        );
        const autoDetect = settingsRef.current.autoModeDetection !== false;
        const classified = classifyLiveSpeechIntent(
          combinedText,
          lastDetectedModeRef.current,
          autoDetect
        );
        liveHintModeRef.current = classified.mode;
        silenceLimitRef.current = classified.silenceTimeoutMs;
        setSilenceLimitMs(classified.silenceTimeoutMs);
        setRemainingMs(classified.silenceTimeoutMs);
        setTranscript(combinedText);
        transcriptRef.current = combinedText;
        spokenInputRef.current = true;
      };

      rec.onerror = (event: any) => {
        const errCode = event?.error;
        if (errCode === 'no-speech') return;

        if (errCode === 'aborted') {
          abortedThisSession = true;
          if (recognitionRef.current === rec) recognitionRef.current = null;
          isListeningRef.current = false;

          if (
            openRef.current &&
            sessionActiveRef.current &&
            !micLockedRef.current &&
            voicePhaseRef.current !== 'PROCESSING' &&
            voicePhaseRef.current !== 'SPEAKING' &&
            !isTypingPausedRef.current
          ) {
            preserveCurrentTranscriptPrefix();
            consecutiveAbortCountRef.current += 1;
            if (consecutiveAbortCountRef.current >= MAX_CONSECUTIVE_ABORTS) {
              sessionActiveRef.current = false;
              setPhase('IDLE');
              setVoiceStatusNotice(
                transcriptRef.current.trim()
                  ? 'Mikrofon pausiert – Text prüfen oder absenden'
                  : 'Mikrofon pausiert – zum Weiterreden tippen'
              );
            } else {
              setPhase('COOLDOWN');
              if (retryTimerRef.current !== null) {
                window.clearTimeout(retryTimerRef.current);
              }
              retryTimerRef.current = window.setTimeout(() => {
                retryTimerRef.current = null;
                if (
                  openRef.current &&
                  sessionActiveRef.current &&
                  !micLockedRef.current &&
                  voicePhaseRef.current !== 'PROCESSING' &&
                  voicePhaseRef.current !== 'SPEAKING' &&
                  !isTypingPausedRef.current
                ) {
                  startMicrophoneImmediately({ bypassDebounce: true });
                }
              }, ABORT_RETRY_DELAY_MS);
            }
          }
          return;
        }

        if (recognitionRef.current === rec) recognitionRef.current = null;
        sessionActiveRef.current = false;
        setPhase('IDLE');
        setVoiceStatusNotice(`Mikrofon-Status: ${errCode || 'Berechtigung prüfen'}`);
      };

      rec.onend = () => {
        if (recognitionRef.current === rec) recognitionRef.current = null;
        isListeningRef.current = false;

        if (
          abortedThisSession ||
          autoSendTriggeredRef.current ||
          !openRef.current ||
          micLockedRef.current ||
          voicePhaseRef.current === 'PROCESSING' ||
          voicePhaseRef.current === 'SPEAKING'
        ) {
          return;
        }

        if (isTypingPausedRef.current) {
          if (voicePhaseRef.current === 'LISTENING') setPhase('IDLE');
          return;
        }

        const currentCleanText = transcriptRef.current.trim();

        // Im aktiven Zuhör-Lock (Dauer-Ohr): Android-onend startet sauber nach & erhält accumulatedPrefixRef
        if (listenLockRef.current && openRef.current && !isTypingPausedRef.current) {
          preserveCurrentTranscriptPrefix();
          sessionActiveRef.current = true;
          setPhase('COOLDOWN');
          if (retryTimerRef.current !== null) {
            window.clearTimeout(retryTimerRef.current);
          }
          retryTimerRef.current = window.setTimeout(() => {
            retryTimerRef.current = null;
            if (
              openRef.current &&
              listenLockRef.current &&
              sessionActiveRef.current &&
              !micLockedRef.current &&
              voicePhaseRef.current !== 'PROCESSING' &&
              voicePhaseRef.current !== 'SPEAKING' &&
              !isTypingPausedRef.current
            ) {
              startMicrophoneImmediately({ bypassDebounce: true });
            }
          }, ABORT_RETRY_DELAY_MS);
          return;
        }

        if (currentCleanText.length > 0 && (voicePhaseRef.current === 'LISTENING' || sessionActiveRef.current)) {
          sessionActiveRef.current = true;
          const isIncompleteCollect =
            liveHintModeRef.current === 'collect' &&
            (/(?:^|\s)(?:und|oder|aber|für|auf|im|in|an|bei|mit|von|zu|wegen|dass|weil|mal|noch|äh|ähm)[,.…\s]*$/i.test(
              currentCleanText
            ) ||
              currentCleanText.split(/\s+/).length <= 3);

          if (isIncompleteCollect && consecutiveAbortCountRef.current < MAX_CONSECUTIVE_ABORTS) {
            preserveCurrentTranscriptPrefix();
            consecutiveAbortCountRef.current += 1;
            setPhase('COOLDOWN');
            if (retryTimerRef.current !== null) {
              window.clearTimeout(retryTimerRef.current);
            }
            retryTimerRef.current = window.setTimeout(() => {
              retryTimerRef.current = null;
              if (
                openRef.current &&
                sessionActiveRef.current &&
                !micLockedRef.current &&
                voicePhaseRef.current !== 'PROCESSING' &&
                voicePhaseRef.current !== 'SPEAKING' &&
                !isTypingPausedRef.current
              ) {
                startMicrophoneImmediately({ bypassDebounce: true });
              }
            }, ABORT_RETRY_DELAY_MS);
            return;
          }

          // Android Chrome onend mit erkanntem Text: Sitzung offen halten & nach kurzer Nachlauf-Pause regulär absenden
          setPhase('LISTENING');
          const graceMs = Math.min(
            silenceLimitRef.current || ANDROID_ONEND_GRACE_MS,
            ANDROID_ONEND_GRACE_MS
          );
          silenceLimitRef.current = graceMs;
          setSilenceLimitMs(graceMs);
          lastSpeechTimestampRef.current = Date.now();
          setRemainingMs(graceMs);
          if (androidGraceTimerRef.current !== null) {
            window.clearTimeout(androidGraceTimerRef.current);
          }
          androidGraceTimerRef.current = window.setTimeout(() => {
            androidGraceTimerRef.current = null;
            const latestText = transcriptRef.current.trim();
            if (
              openRef.current &&
              !autoSendTriggeredRef.current &&
              !isTypingPausedRef.current &&
              voicePhaseRef.current !== 'PROCESSING' &&
              latestText
            ) {
              autoSendTriggeredRef.current = true;
              void triggerProcess(latestText);
            }
          }, graceMs);
          return;
        }

        // Transkript noch leer bei Android-onend: einmalig kontrolliert neu starten (über Retry-Zähler gedeckelt)
        if (openRef.current && sessionActiveRef.current) {
          consecutiveAbortCountRef.current += 1;
          if (consecutiveAbortCountRef.current <= 1 && consecutiveAbortCountRef.current < MAX_CONSECUTIVE_ABORTS) {
            setPhase('COOLDOWN');
            if (retryTimerRef.current !== null) {
              window.clearTimeout(retryTimerRef.current);
            }
            retryTimerRef.current = window.setTimeout(() => {
              retryTimerRef.current = null;
              if (
                openRef.current &&
                sessionActiveRef.current &&
                !micLockedRef.current &&
                voicePhaseRef.current !== 'PROCESSING' &&
                voicePhaseRef.current !== 'SPEAKING' &&
                !isTypingPausedRef.current
              ) {
                startMicrophoneImmediately({ bypassDebounce: true });
              }
            }, ABORT_RETRY_DELAY_MS);
            return;
          }
          sessionActiveRef.current = false;
          setPhase('IDLE');
          setVoiceStatusNotice('Mikrofon pausiert – zum Weiterreden tippen');
          return;
        }

        if (voicePhaseRef.current === 'LISTENING') {
          setPhase('IDLE');
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      recognitionRef.current = null;
      sessionActiveRef.current = false;
      setPhase('IDLE');
      setVoiceStatusNotice('Mikrofon konnte nicht gestartet werden.');
    }
  };

  const startMicrophoneRef = useRef(startMicrophoneImmediately);
  startMicrophoneRef.current = startMicrophoneImmediately;

  const handleBargeIn = () => {
    const now = Date.now();
    if (now - lastMicToggleRef.current < VOICE_START_DEBOUNCE_MS) return;
    lastMicToggleRef.current = now;

    unlockAudioPlayback();
    clearVoiceTimers();
    stopAllSpeech();
    micLockedRef.current = false;
    sessionActiveRef.current = true;
    consecutiveAbortCountRef.current = 0;
    isTypingPausedRef.current = false;
    setVoiceStatusNotice(null);
    setPhase('COOLDOWN');

    cooldownTimerRef.current = window.setTimeout(() => {
      cooldownTimerRef.current = null;
      if (
        openRef.current &&
        sessionActiveRef.current &&
        !micLockedRef.current &&
        voicePhaseRef.current === 'COOLDOWN'
      ) {
        startMicrophoneImmediately({ bypassDebounce: true });
      }
    }, BARGE_IN_COOLDOWN_MS);
  };

  const handleManualMicToggle = () => {
    unlockAudioPlayback();
    if (voicePhaseRef.current === 'PROCESSING') return;
    if (voicePhaseRef.current === 'SPEAKING') {
      handleBargeIn();
      return;
    }

    const now = Date.now();
    if (now - lastMicToggleRef.current < VOICE_START_DEBOUNCE_MS) return;

    if (memoRecorderRef.current) {
      lastMicToggleRef.current = now;
      sessionActiveRef.current = false;
      finishMemoRecording();
      return;
    }

    if (voicePhaseRef.current === 'LISTENING') {
      lastMicToggleRef.current = now;
      if (transcriptRef.current.trim()) {
        autoSendTriggeredRef.current = true;
        void triggerProcess(transcriptRef.current);
      } else {
        sessionActiveRef.current = false;
        accumulatedPrefixRef.current = '';
        clearVoiceTimers();
        stopMicrophone();
        setPhase('IDLE');
      }
      return;
    }

    clearVoiceTimers();
    micLockedRef.current = false;
    sessionActiveRef.current = true;
    consecutiveAbortCountRef.current = 0;
    isTypingPausedRef.current = false;
    if (transcriptRef.current.trim()) {
      accumulatedPrefixRef.current = transcriptRef.current.trim();
    }
    setVoiceStatusNotice(null);
    startMicrophoneImmediately();
  };

  useEffect(() => {
    openRef.current = open;
    if (open) {
      const baseLimit =
        settingsRef.current.autoModeDetection !== false
          ? classifyLiveSpeechIntent('', lastDetectedModeRef.current, true).silenceTimeoutMs
          : SILENCE_COLLECT_MS;
      silenceLimitRef.current = baseLimit;
      setSilenceLimitMs(baseLimit);
      setRemainingMs(baseLimit);
      autoSendTriggeredRef.current = false;
      consecutiveAbortCountRef.current = 0;
      accumulatedPrefixRef.current = '';
      isTypingPausedRef.current = false;
      micLockedRef.current = false;

      const cleanPrefill = initialPrefillText?.trim() || '';
      spokenInputRef.current = false;
      prefillThoughtIdRef.current = cleanPrefill ? initialThoughtId || null : null;
      if (cleanPrefill) {
        setTranscript(cleanPrefill);
        transcriptRef.current = cleanPrefill;
        accumulatedPrefixRef.current = cleanPrefill;
        isTypingPausedRef.current = true;
        setShareIntakeNotice(
          initialThoughtId
            ? 'Aus dem Eingang: ergänze, was noch fehlt, und schick es ab.'
            : 'Geteilter Inhalt übernommen – kurz prüfen & absenden'
        );
        sessionActiveRef.current = false;
      } else if (initialAttachment) {
        setAttachment(initialAttachment);
        attachmentRef.current = initialAttachment;
        setShareIntakeNotice('Foto angehängt: sag oder schreib kurz, was es ist.');
        sessionActiveRef.current = false;
      } else {
        setShareIntakeNotice(null);
        if (initialListenLock) {
          setListenLock(true);
        }
        const shouldStartMic = Boolean(autoStartMic || initialListenLock);
        sessionActiveRef.current = shouldStartMic;

        if (shouldStartMic) {
          startMicrophoneImmediately({ bypassDebounce: true });
        }
      }
    } else {
      // Nicht abgeschickt heißt nicht verloren
      const unsent = transcriptRef.current.trim();
      if (unsent) {
        onKeepUnsentThought?.(
          unsent,
          spokenInputRef.current ? 'voice' : 'typed',
          prefillThoughtIdRef.current || undefined
        );
      }
      prefillThoughtIdRef.current = null;
      clarifyThoughtIdRef.current = null;
      setTileMessageId(null);
      setShareIntakeNotice(null);
      setListenLock(false);
      setTranscript('');
      transcriptRef.current = '';
      setAttachment(null);
      attachmentRef.current = null;
      sessionActiveRef.current = false;
      lastDetectedModeRef.current = null;
      accumulatedPrefixRef.current = '';
      isTypingPausedRef.current = false;
      clearVoiceTimers();
      cancelPendingRequest();
      stopMicrophone();
      stopAllSpeech();
      micLockedRef.current = false;
      lastMicToggleRef.current = 0;
      setPhase('IDLE');
    }
  }, [open, autoStartMic, initialPrefillText, initialAttachment, initialListenLock]);

  useEffect(() => {
    return () => {
      sessionActiveRef.current = false;
      accumulatedPrefixRef.current = '';
      isTypingPausedRef.current = false;
      setListenLock(false);
      clearVoiceTimers();
      cancelPendingRequest();
      stopMicrophone();
      stopAllSpeech();
    };
  }, []);

  // Im Hintergrund nimmt der Browser der Spracherkennung das Mikrofon weg. Der Text bleibt, und beim
  // Zurückkommen geht es weiter. Eine laufende Aufnahme (Kopfhörer, Funkloch) läuft einfach weiter.
  useEffect(() => {
    if (!open) return undefined;
    let resume = false;
    const onVisibility = () => {
      if (document.hidden) {
        const listening = voicePhaseRef.current === 'LISTENING' || voicePhaseRef.current === 'COOLDOWN';
        writeVoiceDraft(transcriptRef.current);
        if (!listening || memoRecorderRef.current) return;
        resume = true;
        preserveCurrentTranscriptPrefix();
        clearVoiceTimers();
        stopMicrophone();
        setPhase('IDLE');
        return;
      }
      writeVoiceDraft('');
      if (!resume) return;
      resume = false;
      sessionActiveRef.current = true;
      consecutiveAbortCountRef.current = 0;
      setVoiceStatusNotice(transcriptRef.current.trim() ? 'Ich höre weiter zu, dein Text ist noch da.' : null);
      startMicrophoneRef.current({ bypassDebounce: true });
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      writeVoiceDraft('');
    };
  }, [open]);

  useEffect(() => {
    if (!open || !isProcessing) {
      setShowSlowThinkingNotice(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setShowSlowThinkingNotice(true);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [open, isProcessing]);

  useEffect(() => {
    if (!open || !isListening || isProcessing) return;

    const interval = window.setInterval(() => {
      if (isTypingPausedRef.current || listenLockRef.current) {
        lastSpeechTimestampRef.current = Date.now();
        setRemainingMs(silenceLimitRef.current || SILENCE_DIALOG_MS);
        return;
      }
      const currentText = transcriptRef.current.trim();
      const activeLimit = silenceLimitRef.current || SILENCE_DIALOG_MS;
      if (!currentText) {
        lastSpeechTimestampRef.current = Date.now();
        setRemainingMs(activeLimit);
        return;
      }

      const elapsed = Date.now() - lastSpeechTimestampRef.current;
      const left = Math.max(0, activeLimit - elapsed);
      setRemainingMs(left);

      if (left === 0 && !autoSendTriggeredRef.current) {
        autoSendTriggeredRef.current = true;
        stopMicrophone();
        void triggerProcess(currentText);
      }
    }, 150);

    return () => window.clearInterval(interval);
  }, [open, isListening, isProcessing]);

  const scheduleReListenAfterCooldown = (
    needsClarification: boolean,
    lastUserText: string,
    requestId: number,
    detectedMode?: VoiceInteractionMode,
    expectFollowUp?: boolean
  ) => {
    clearVoiceTimers();
    const hasEndSignal = END_DIALOG_REGEX.test(lastUserText);
    const autoModeOn = settingsRef.current.autoModeDetection !== false;
    const modeAllowsReListen = autoModeOn
      ? Boolean(expectFollowUp) ||
        needsClarification ||
        (Boolean(settingsRef.current.continuousListening) && detectedMode !== 'quick')
      : Boolean(settingsRef.current.continuousListening) || needsClarification;

    const shouldReListen =
      openRef.current &&
      sessionActiveRef.current &&
      !hasEndSignal &&
      modeAllowsReListen;

    if (hasEndSignal) {
      sessionActiveRef.current = false;
    }

    if (!shouldReListen) {
      micLockedRef.current = false;
      setPhase('IDLE');
      return;
    }

    setPhase('COOLDOWN');
    cooldownTimerRef.current = window.setTimeout(() => {
      cooldownTimerRef.current = null;
      if (requestId !== activeRequestIdRef.current || !openRef.current || !sessionActiveRef.current) {
        micLockedRef.current = false;
        if (voicePhaseRef.current === 'COOLDOWN') setPhase('IDLE');
        return;
      }
      micLockedRef.current = false;
      startMicrophoneImmediately({ bypassDebounce: true });
    }, ECHO_COOLDOWN_MS);
  };

  const speakAssistantReply = async (
    spokenText: string,
    needsClarification: boolean,
    requestId: number,
    lastUserText: string,
    detectedMode: VoiceInteractionMode | undefined,
    expectFollowUp: boolean | undefined,
    { spoken, isError }: { spoken: boolean; isError: boolean }
  ) => {
    if (requestId !== activeRequestIdRef.current || !openRef.current) return;
    clearVoiceTimers();
    stopMicrophone();
    micLockedRef.current = true;
    stopAllSpeech();
    const currentSettings = settingsRef.current;

    // Wer getippt hat, liest auch. Und nach einem Fehler geht das Mikrofon nicht von selbst an.
    if (!spoken || (isError && !currentSettings.ttsEnabled)) {
      sessionActiveRef.current = false;
      micLockedRef.current = false;
      setPhase('IDLE');
      return;
    }
    if (isError) sessionActiveRef.current = false;

    if (!currentSettings.ttsEnabled) {
      scheduleReListenAfterCooldown(
        needsClarification,
        lastUserText,
        requestId,
        detectedMode,
        expectFollowUp
      );
      return;
    }

    setPhase('SPEAKING');
    const completedNaturally = await speakText(
      spokenText,
      undefined,
      (engine, fallbackReason) => {
        if (requestId !== activeRequestIdRef.current) return;
        if (
          settingsRef.current.voiceProvider === 'azure-gisela' &&
          engine === 'browser-fallback' &&
          fallbackReason
        ) {
          const companionLabel = getActiveBrandMeta(loadUserPrefs().starterProfile).companionName;
          setVoiceStatusNotice(
            `${companionLabel} nicht erreichbar (${fallbackReason}) – Browser-Stimme aktiv (Auswahl bleibt gespeichert).`
          );
        } else if (engine === 'azure-gisela') {
          setVoiceStatusNotice(null);
        }
      },
      currentSettings
    );

    if (requestId !== activeRequestIdRef.current || !openRef.current) return;

    if (!completedNaturally) {
      if (voicePhaseRef.current === 'SPEAKING') {
        micLockedRef.current = false;
        setPhase('IDLE');
      }
      return;
    }

    scheduleReListenAfterCooldown(
      needsClarification,
      lastUserText,
      requestId,
      detectedMode,
      expectFollowUp
    );
  };

  const triggerProcess = async (
    textToProcess: string,
    overrideAttachment?: Attachment | null,
    overrideAiMode?: 'flash' | 'research',
    overrideThinkingDepth?: ThinkingDepth,
    targetProjectId?: string,
    /** Dieser Gedanke liegt schon im Eingang und wird jetzt weiterbearbeitet */
    knownThoughtId?: string
  ) => {
    const clean = textToProcess.trim();
    const peekAtt = overrideAttachment !== undefined ? overrideAttachment : attachmentRef.current;
    // „Mach groß“ stellt nur das Fenster um, dafür braucht es keine KI
    const wantedStage = peekAtt ? null : parseStageWish(clean);
    if (wantedStage && voicePhaseRef.current !== 'PROCESSING' && !isSendingRef.current) {
      clearVoiceTimers();
      stopMicrophone();
      setPhase('IDLE');
      accumulatedPrefixRef.current = '';
      setTranscript('');
      transcriptRef.current = '';
      sessionActiveRef.current = false;
      updateStage(wantedStage);
      return;
    }
    if ((!clean && !peekAtt) || voicePhaseRef.current === 'PROCESSING' || isSendingRef.current) return;
    isSendingRef.current = true;
    autoSendTriggeredRef.current = true;

    clearVoiceTimers();
    setListenLock(false);
    accumulatedPrefixRef.current = '';
    isTypingPausedRef.current = false;
    micLockedRef.current = true;
    stopMicrophone();
    stopAllSpeech();
    setPhase('PROCESSING');
    setVoiceStatusNotice(null);

    if (activeTimeoutRef.current !== null) {
      window.clearTimeout(activeTimeoutRef.current);
      activeTimeoutRef.current = null;
    }
    if (activeRequestControllerRef.current) {
      try {
        activeRequestControllerRef.current.abort();
      } catch {
        // ignore
      }
    }

    const requestId = ++activeRequestIdRef.current;
    const controller = new AbortController();
    activeRequestControllerRef.current = controller;
    let settled = false;

    const effectiveDepth: ThinkingDepth =
      overrideThinkingDepth ||
      (overrideAiMode === 'research' ? 'deep' : undefined) ||
      thinkingDepthRef.current;
    const currentSettings = settingsRef.current;
    const effectiveModeForRequest: 'flash' | 'research' =
      overrideAiMode || (effectiveDepth === 'deep' ? 'research' : 'flash');
    const requestSettings: AiVoiceSettings = {
      ...currentSettings,
      activeAiMode: effectiveModeForRequest
    };
    const currentAtt = overrideAttachment !== undefined ? overrideAttachment : attachmentRef.current;
    const hasPhotoAttachment = Boolean(
      currentAtt && (currentAtt.type === 'image' || currentAtt.dataUrl?.startsWith('data:image/'))
    );
    const wordCount = clean.split(/\s+/).filter(Boolean).length;
    const hintClassification = classifyLiveSpeechIntent(
      clean,
      lastDetectedModeRef.current,
      currentSettings.autoModeDetection !== false
    );
    const requestHintMode = hintClassification.mode;
    const requestPrevMode = lastDetectedModeRef.current;
    const requestTimeoutMs =
      effectiveDepth === 'deep' || hasPhotoAttachment
        ? Math.max(API_TIMEOUT_PRO_MS, 45_000)
        : effectiveDepth === 'blitz'
          ? API_TIMEOUT_BLITZ_MS
          : wordCount > 30 || requestHintMode === 'collect' || requestHintMode === 'dialog'
            ? API_TIMEOUT_EXTENDED_MS
            : API_TIMEOUT_FLASH_MS;
    const timeoutSeconds = Math.round(requestTimeoutMs / 1000);

    triggerHapticFeedback([12, 30, 12]);
    setTranscript('');
    transcriptRef.current = '';
    if (overrideAttachment === undefined) {
      setAttachment(null);
    }
    setShareIntakeNotice(null);

    const spoken = spokenInputRef.current;
    spokenInputRef.current = false;
    // Erst speichern, dann denken
    const answersId = clarifyThoughtIdRef.current;
    clarifyThoughtIdRef.current = null;
    const reusableId = knownThoughtId || prefillThoughtIdRef.current;
    prefillThoughtIdRef.current = null;
    const isPhotoOnly = clean === 'Foto oder Datei auswerten';
    const thoughtId =
      reusableId && onClaimThought?.(reusableId)
        ? reusableId
        : isThoughtWorthKeeping(clean) || currentAtt
          ? (onCaptureThought?.(isPhotoOnly ? `Foto: ${currentAtt?.name || 'ohne Namen'}` : clean, {
              source: spoken ? 'voice' : 'typed',
              projectId: targetProjectId || openProjectId,
              attachment: currentAtt
            }) ?? null)
          : null;
    const settleThought = (result: ThoughtResult) =>
      thoughtId ? (onSettleThought?.(thoughtId, result, answersId) ?? null) : null;
    releaseThoughtRef.current = () => {
      settleThought(currentAtt ? { outcome: 'unclear', note: 'Abgebrochen.' } : { outcome: 'waiting' });
    };

    const displayUserText =
      clean || (currentAtt ? `Foto gesendet: ${currentAtt.name}` : '');
    const userMsg: ConversationMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text: displayUserText,
      timestamp: new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
      attachmentName: currentAtt?.name,
      ...(currentAtt?.type === 'image' && currentAtt.dataUrl
        ? { attachmentPreviewUrl: currentAtt.dataUrl }
        : {})
    };

    const recentHistory = messagesRef.current
      .filter((m) => !m.isErrorFallback)
      .slice(-6)
      .map((m) => ({
        role: m.role,
        text: m.text
      }));

    setMessages((prev) => [...prev, userMsg]);

    const finalizeWithResult = (result: {
      replyText: string;
      spokenText: string;
      needsClarification: boolean;
      detectedMode?: VoiceInteractionMode;
      expectFollowUp?: boolean;
      engine: string;
      logId?: string;
      actions: AiExecutedAction[];
      autoUpscaledToPro?: boolean;
      visionAnalysis?: ChatVisionMessageMeta;
      isErrorFallback?: boolean;
      errorReason?: 'timeout' | 'network' | 'api';
      retryText?: string;
      retryAttachment?: Attachment | null;
      thoughtOutcome?: ThoughtOutcome;
      inboxNote?: string;
      calendarLinks?: CalendarLink[];
    }) => {
      const isErr = Boolean(result.isErrorFallback);
      releaseThoughtRef.current = null;
      const keptId = settleThought(
        isErr
          ? currentAtt
            ? { outcome: 'unclear', note: 'Konnte noch nicht ausgewertet werden.' }
            : { outcome: 'waiting' }
          : {
              outcome: result.thoughtOutcome || 'done',
              note: result.inboxNote || result.replyText,
              actions: result.actions,
              calendarLinks: result.calendarLinks
            }
      );
      if (!isErr && result.needsClarification) clarifyThoughtIdRef.current = keptId;
      const assistantMsg: ConversationMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        text: result.replyText,
        timestamp: new Date().toLocaleTimeString('de-DE', {
          hour: '2-digit',
          minute: '2-digit'
        }),
        engine: result.engine,
        logId: result.logId,
        actions: result.actions,
        visionAnalysis: result.visionAnalysis,
        isErrorFallback: isErr,
        errorReason: result.errorReason,
        retryText: isErr ? (result.retryText ?? clean) : undefined,
        retryAttachment: isErr ? (result.retryAttachment ?? currentAtt) : undefined,
        retryProjectId: isErr ? targetProjectId : undefined,
        ...(keptId ? { thoughtId: keptId } : {}),
        ...(result.calendarLinks?.length ? { calendarLinks: result.calendarLinks } : {})
      };
      setMessages((prev) => [...prev, assistantMsg]);
      if (result.actions.length > 0) setTileMessageId(assistantMsg.id);

      const resolvedMode = result.detectedMode || requestHintMode;
      lastDetectedModeRef.current = resolvedMode;
      // Paket 4: Stufe 1 bleibt ruhig auf Stufe 1 (kein automatisches Vollbild-Aufspringen)

      isSendingRef.current = false;
      // Text-Quittung sofort anzeigen & Azure-Gisela parallel non-blocking nach Rendern starten
      window.setTimeout(() => {
        void speakAssistantReply(
          result.spokenText,
          result.needsClarification,
          requestId,
          clean,
          resolvedMode,
          isErr ? false : result.expectFollowUp,
          { spoken, isError: isErr }
        );
      }, 0);
    };

    activeTimeoutRef.current = window.setTimeout(() => {
      if (settled || requestId !== activeRequestIdRef.current) return;
      settled = true;
      activeTimeoutRef.current = null;
      controller.abort();
      activeRequestControllerRef.current = null;
      finalizeWithResult({
        replyText: describeKeptThought('timeout'),
        spokenText: describeKeptThought('timeout'),
        needsClarification: false,
        detectedMode: requestHintMode,
        expectFollowUp: false,
        engine: `Zeitüberschreitung (${timeoutSeconds}s)`,
        actions: [],
        isErrorFallback: true,
        errorReason: 'timeout',
        retryText: clean || 'Foto auswerten',
        retryAttachment: currentAtt
      });
    }, requestTimeoutMs);

    try {
      if (hasPhotoAttachment && currentAtt) {
        const targetProj =
          projects.find((p) => p.id === (activeProjectId || '')) ||
          projects.find((p) => !p.archived) ||
          ({
            id: activeProjectId || getActiveBrandMeta(prefs.starterProfile).defaultProjectId,
            name: activeProjectName || getActiveBrandMeta(prefs.starterProfile).defaultProjectName
          } as Project);
        const caption = clean === 'Foto oder Datei auswerten' ? '' : clean;
        const analysis = await analyzeChatPhotoAutoWithGemini(
          currentAtt,
          caption,
          targetProj,
          props.userApiKey || '',
          controller.signal
        );
        if (settled || requestId !== activeRequestIdRef.current) return;
        settled = true;
        if (activeTimeoutRef.current !== null) {
          window.clearTimeout(activeTimeoutRef.current);
          activeTimeoutRef.current = null;
        }
        activeRequestControllerRef.current = null;

        const isErr = Boolean(analysis.error) && !analysis.ok;
        const replyText = analysis.summary;
        const spokenText =
          analysis.category === 'receipt'
            ? 'Ich habe einen Kassenbon erkannt. Über den Button unten kannst du ihn in den Belegscanner speichern.'
            : analysis.summary;

        finalizeWithResult({
          replyText,
          spokenText,
          needsClarification: false,
          detectedMode: 'dialog',
          expectFollowUp: false,
          engine: analysis.modelUsed
            ? `Vision Auto (${analysis.modelUsed})`
            : 'Vision Auto',
          actions: [],
          visionAnalysis: {
            ...analysis,
            targetProjectId: targetProj.id,
            targetProjectName: targetProj.name
          },
          isErrorFallback: isErr,
          errorReason: isErr ? 'api' : undefined,
          retryText: isErr ? (clean || 'Foto auswerten') : undefined,
          retryAttachment: isErr ? currentAtt : undefined
        });
        return;
      }

      const result = await onExecuteCommand(
        clean,
        currentAtt,
        effectiveModeForRequest,
        recentHistory,
        {
          signal: controller.signal,
          settings: requestSettings,
          hintMode: requestHintMode,
          previousMode: requestPrevMode,
          overrideAiMode,
          thinkingDepth: effectiveDepth,
          targetProjectId
        }
      );
      if (settled || requestId !== activeRequestIdRef.current) return;
      settled = true;
      if (activeTimeoutRef.current !== null) {
        window.clearTimeout(activeTimeoutRef.current);
        activeTimeoutRef.current = null;
      }
      activeRequestControllerRef.current = null;

      if (result) {
        if (result.autoUpscaledToPro) {
          setUpscaleNotice('Sprech → Research (Automatisch für Foto/Analyse auf Pro geschaltet)');
          window.setTimeout(() => setUpscaleNotice(null), 4000);
        }
        finalizeWithResult(result);
      } else {
        releaseThoughtRef.current?.();
        releaseThoughtRef.current = null;
        micLockedRef.current = false;
        setPhase('IDLE');
        isSendingRef.current = false;
      }
    } catch (err) {
      if (settled || requestId !== activeRequestIdRef.current) return;
      settled = true;
      if (activeTimeoutRef.current !== null) {
        window.clearTimeout(activeTimeoutRef.current);
        activeTimeoutRef.current = null;
      }
      activeRequestControllerRef.current = null;
      console.warn('[VoiceModal] Fehler bei Sprachausführung:', err);
      finalizeWithResult({
        replyText: describeKeptThought('network'),
        spokenText: describeKeptThought('network'),
        needsClarification: false,
        detectedMode: requestHintMode,
        expectFollowUp: false,
        engine: 'Verbindungsfehler',
        actions: [],
        isErrorFallback: true,
        errorReason: 'network',
        retryText: clean,
        retryAttachment: currentAtt
      });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    lastSpeechTimestampRef.current = Date.now();
    const isImage =
      file.type.startsWith('image/') ||
      /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const { dataUrl, sizeKB } = await compressImageFile(file);
    setAttachment({
      id: `att-${Date.now()}`,
      name: file.name,
      type: isImage ? 'image' : isPdf ? 'pdf' : 'text',
      mimeType: isImage ? 'image/jpeg' : file.type || 'application/octet-stream',
      size: sizeKB,
      dataUrl,
      textContent: null
    });
    lastSpeechTimestampRef.current = Date.now();
    e.target.value = '';
  };

  const clearAttachment = () => {
    setAttachment(null);
  };

  const handleTranscriptChange = (value: string) => {
    spokenInputRef.current = false;
    isTypingPausedRef.current = true;
    clearVoiceTimers();
    setTranscript(value);
    transcriptRef.current = value;
    accumulatedPrefixRef.current = value.trim();
    lastSpeechTimestampRef.current = Date.now();
  };

  /** Liefert `false`, wenn gerade nichts angenommen werden kann (z. B. läuft noch eine Anfrage). */
  const handleSubmitTranscript = (overrideText?: string): boolean => {
    const rawCandidate =
      overrideText !== undefined
        ? overrideText
        : transcriptRef.current.trim() || (attachmentRef.current ? 'Foto oder Datei auswerten' : '');
    if (!rawCandidate.trim()) return false;
    if (voicePhaseRef.current === 'PROCESSING' || isSendingRef.current) return false;
    unlockAudioPlayback();
    autoSendTriggeredRef.current = true;
    void triggerProcess(rawCandidate);
    return true;
  };

  const reprocessPrompt = (
    promptText: string,
    options?: { attachment?: Attachment | null; mode?: 'flash' | 'research' }
  ) => {
    const clean = promptText.trim();
    if (!clean || voicePhaseRef.current === 'PROCESSING' || isSendingRef.current) return;
    unlockAudioPlayback();
    autoSendTriggeredRef.current = true;
    void triggerProcess(
      clean,
      options?.attachment ?? null,
      options?.mode,
      options?.mode === 'research' ? 'deep' : undefined
    );
  };

  const loadPromptIntoComposer = (promptText: string) => {
    isTypingPausedRef.current = true;
    clearVoiceTimers();
    setTranscript(promptText);
    transcriptRef.current = promptText;
    accumulatedPrefixRef.current = promptText.trim();
    lastSpeechTimestampRef.current = Date.now();
  };

  const exportChatTranscript = async (
    format: 'clipboard' | 'markdown' | 'text'
  ): Promise<boolean> => {
    const currentMsgs = messagesRef.current;
    if (format === 'clipboard') {
      const plain = formatChatAsPlainText(currentMsgs, activeProjectName);
      return copyTextToClipboard(plain);
    }
    const dateStamp = new Date().toISOString().slice(0, 10);
    const prefix = getActiveExportPrefix();
    if (format === 'markdown') {
      const md = formatChatAsMarkdown(currentMsgs, activeProjectName);
      triggerTextDownload(`${prefix}-chat-${dateStamp}.md`, md, 'text/markdown;charset=utf-8');
      return true;
    }
    const txt = formatChatAsPlainText(currentMsgs, activeProjectName);
    triggerTextDownload(`${prefix}-chat-${dateStamp}.txt`, txt, 'text/plain;charset=utf-8');
    return true;
  };

  const saveChatAsProjectKnowledge = async (): Promise<boolean> => {
    const currentMsgs = messagesRef.current;
    if (currentMsgs.length === 0) return false;
    const title = enforceMaxSixWords(
      `Chat ${new Date().toLocaleDateString('de-DE')}`,
      'Chat'
    );
    const content = formatChatAsMarkdown(currentMsgs, activeProjectName);
    try {
      const result = onSaveChatAsKnowledge
        ? await onSaveChatAsKnowledge(title, content, 'Chat-Sicherung')
        : await onSaveAnswerToInfos(title, content, null);
      if (result === false) {
        onNotifyMessage?.('Speichern im Zielprojekt fehlgeschlagen – Chat bleibt erhalten.');
        return false;
      }
      return true;
    } catch {
      onNotifyMessage?.('Speichern im Zielprojekt fehlgeschlagen – Chat bleibt erhalten.');
      return false;
    }
  };

  const distillAndResetChat = async (): Promise<{ ok: boolean; title: string; usedAi: boolean }> => {
    const currentMsgs = messagesRef.current;
    if (currentMsgs.length === 0 || isDistilling) {
      return { ok: false, title: '', usedAi: false };
    }
    setIsDistilling(true);
    try {
      const turns = currentMsgs.map((m) => ({
        role: m.role,
        text: m.text,
        createdAt: m.timestamp
      }));
      const distilled = await distillCompanionChat(turns, activeProjectName, props.userApiKey || '');
      const result = onSaveChatAsKnowledge
        ? await onSaveChatAsKnowledge(distilled.title, distilled.content, 'Chat-Verdichtung')
        : await onSaveAnswerToInfos(distilled.title, distilled.content, null);
      if (result === false) {
        onNotifyMessage?.('Speichern im Zielprojekt fehlgeschlagen – Chat bleibt erhalten.');
        return { ok: false, title: distilled.title, usedAi: distilled.usedAi };
      }
      handleClearMessages();
      return { ok: true, title: distilled.title, usedAi: distilled.usedAi };
    } catch {
      onNotifyMessage?.('Verdichten fehlgeschlagen – Chat bleibt erhalten.');
      return { ok: false, title: '', usedAi: false };
    } finally {
      setIsDistilling(false);
    }
  };

  const speakAssistantMessage = (text: string) => {
    if (!text.trim()) return;
    unlockAudioPlayback();
    stopAllSpeech();
    void speakText(text, undefined, undefined, settingsRef.current);
  };

  const handleSelectThinkingDepth = (next: ThinkingDepth) => {
    thinkingDepthRef.current = next;
    prevPropDepthRef.current = next;
    setThinkingDepth(next);
    const mappedMode: 'flash' | 'research' = next === 'deep' ? 'research' : 'flash';
    if (onUpdateAiVoiceSettings) {
      onUpdateAiVoiceSettings({ activeAiMode: mappedMode });
    } else {
      setLocalAiMode(mappedMode);
      saveActiveAiMode(mappedMode);
    }
    onUpdateThinkingDepth?.(next);
    triggerHapticFeedback(12);
  };

  const handleToggleListenLock = () => {
    const next = !listenLockRef.current;
    setListenLock(next);
    triggerHapticFeedback(14);

    if (next) {
      if (androidGraceTimerRef.current !== null) {
        window.clearTimeout(androidGraceTimerRef.current);
        androidGraceTimerRef.current = null;
      }
      autoSendTriggeredRef.current = false;
      isTypingPausedRef.current = false;
      if (
        voicePhaseRef.current === 'IDLE' &&
        ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)
      ) {
        unlockAudioPlayback();
        sessionActiveRef.current = true;
        micLockedRef.current = false;
        if (transcriptRef.current.trim()) {
          accumulatedPrefixRef.current = transcriptRef.current.trim();
        }
        startMicrophoneImmediately({ bypassDebounce: true });
      }
    } else {
      lastSpeechTimestampRef.current = Date.now();
      setRemainingMs(silenceLimitRef.current || SILENCE_DIALOG_MS);
      if (voicePhaseRef.current === 'LISTENING' && !transcriptRef.current.trim()) {
        sessionActiveRef.current = false;
        clearVoiceTimers();
        stopMicrophone();
        setPhase('IDLE');
      }
    }
  };

  const handleStage1HexAction = () => {
    unlockAudioPlayback();
    if (voicePhaseRef.current === 'PROCESSING') return;
    if (voicePhaseRef.current === 'SPEAKING') {
      handleBargeIn();
      return;
    }
    const cleanText = transcriptRef.current.trim();
    if (cleanText) {
      autoSendTriggeredRef.current = true;
      void triggerProcess(cleanText);
      return;
    }
    if (attachmentRef.current) {
      handleSubmitTranscript();
      return;
    }
    handleManualMicToggle();
  };

  const handleToggleTts = () => {
    const next = !settingsRef.current.ttsEnabled;
    if (next) {
      unlockAudioPlayback();
    }
    if (onUpdateAiVoiceSettings) {
      onUpdateAiVoiceSettings({ ttsEnabled: next });
    } else {
      setLocalTtsActive(next);
      saveTtsEnabled(next);
    }
    if (!next) {
      stopAllSpeech();
      if (voicePhaseRef.current === 'SPEAKING') {
        micLockedRef.current = false;
        setPhase('IDLE');
      }
    }
  };

  const handleClearMessages = () => {
    setMessages([]);
    saveIdbItem(STORAGE_KEYS.AI_CHAT, []);
  };

  const handleUndoAction = (messageId: string, logId: string, actionId: string) => {
    if (!onUndoAiAction) return;
    onUndoAiAction(logId, actionId);
    setMessages((prev) =>
      prev.map((m) =>
        m.id !== messageId
          ? m
          : {
              ...m,
              actions: m.actions?.map((a) =>
                a.actionId === actionId ? { ...a, undone: true } : a
              )
            }
      )
    );
  };

  const handleConfirmAction = (messageId: string, logId: string, actionId: string) => {
    if (!onConfirmAiAction) return;
    onConfirmAiAction(logId, actionId);
    setMessages((prev) =>
      prev.map((m) =>
        m.id !== messageId
          ? m
          : {
              ...m,
              actions: m.actions?.map((a) =>
                a.actionId === actionId ? { ...a, confirmationPending: false } : a
              )
            }
      )
    );
  };

  const handleRetryMessage = (msg: ConversationMessage) => {
    if (!msg.retryText || voicePhaseRef.current === 'PROCESSING' || isSendingRef.current) return;
    if (msg.thoughtId && !openThoughtIds.includes(msg.thoughtId)) return;
    unlockAudioPlayback();
    autoSendTriggeredRef.current = true;
    void triggerProcess(
      msg.retryText,
      msg.retryAttachment ?? null,
      undefined,
      undefined,
      msg.retryProjectId,
      msg.thoughtId
    );
  };

  /** Angetippt heißt: Der Termin steht gleich im Kalender, der Gedanke ist erledigt. */
  const handleCalendarLinkOpened = (msg: ConversationMessage) => {
    if (msg.thoughtId && onClaimThought?.(msg.thoughtId)) {
      onSettleThought?.(msg.thoughtId, { outcome: 'done' });
    }
  };

  const handleSaveMessageAsInfo = (msg: ConversationMessage) => {
    onSaveAnswerToInfos('KI-Notiz', msg.text, null);
  };

  const handleSaveVisionReceipt = async (msg: ConversationMessage) => {
    const vis = msg.visionAnalysis;
    if (!vis || vis.savedReceiptId) return;
    const existing = await loadScannedReceiptsAsync();
    const draft = vis.receiptDraft;
    const newId = `rcpt-${Date.now()}`;
    const baseReceipt: SavedScannedReceipt = {
      id: newId,
      projectId: vis.targetProjectId,
      projectName: vis.targetProjectName,
      storeName: draft?.storeName || vis.title || 'Beleg',
      purchaseDate: draft?.purchaseDate || new Date().toLocaleDateString('de-DE'),
      totalAmount: draft?.totalAmount || '0,00',
      items:
        draft?.items && draft.items.length > 0
          ? draft.items
          : [{ title: vis.title || 'Belegposition', quantity: '1x', price: draft?.totalAmount || '' }],
      createdAt: formatNow(),
      reconciled: false,
      ...(typeof draft?.netAmount === 'number' ? { netAmount: draft.netAmount } : {}),
      ...(typeof draft?.vatAmount === 'number' ? { vatAmount: draft.vatAmount } : {}),
      ...(typeof draft?.vatRate === 'number' ? { vatRate: draft.vatRate } : {}),
      ...(draft?.category ? { category: draft.category } : {})
    };
    const check = checkReceiptPlausibilityAndDuplicates(baseReceipt, existing);
    const enriched: SavedScannedReceipt = {
      ...baseReceipt,
      vatRate: baseReceipt.vatRate ?? check.vatRate,
      netAmount: baseReceipt.netAmount ?? check.netAmount,
      vatAmount: baseReceipt.vatAmount ?? check.vatAmount,
      category: baseReceipt.category || check.suggestedCategory
    };
    saveScannedReceipts([enriched, ...existing]);
    setMessages((prev) =>
      prev.map((m) =>
        m.id !== msg.id || !m.visionAnalysis
          ? m
          : { ...m, visionAnalysis: { ...m.visionAnalysis, savedReceiptId: newId } }
      )
    );
    triggerHapticFeedback(15);
    onNotifyMessage?.(`Beleg "${enriched.storeName}" im Belegscanner gespeichert ✓`);
  };

  const handleSaveVisionTask = (msg: ConversationMessage) => {
    const vis = msg.visionAnalysis;
    if (!vis || vis.savedTask) return;
    const taskTitle = enforceMaxSixWords(
      vis.suggestedTaskTitle || vis.title,
      'Foto-Aufgabe'
    );
    onAddVisionTask?.(vis.targetProjectId, taskTitle);
    setMessages((prev) =>
      prev.map((m) =>
        m.id !== msg.id || !m.visionAnalysis
          ? m
          : { ...m, visionAnalysis: { ...m.visionAnalysis, savedTask: true } }
      )
    );
    triggerHapticFeedback(12);
  };

  const handleSaveVisionCart = (msg: ConversationMessage) => {
    const vis = msg.visionAnalysis;
    if (!vis || vis.savedCart || !vis.suggestedCartItems?.length) return;
    onAddVisionCartItems?.(vis.targetProjectId, vis.suggestedCartItems);
    setMessages((prev) =>
      prev.map((m) =>
        m.id !== msg.id || !m.visionAnalysis
          ? m
          : { ...m, visionAnalysis: { ...m.visionAnalysis, savedCart: true } }
      )
    );
    triggerHapticFeedback(12);
  };

  const handleSaveVisionKnowledge = (msg: ConversationMessage) => {
    const vis = msg.visionAnalysis;
    if (!vis || vis.savedKnowledge) return;
    const specsBlock =
      vis.extractedSpecs.length > 0
        ? `\n\nErkannte Details:\n${vis.extractedSpecs.map((s) => `- ${s}`).join('\n')}`
        : '';
    const content = `${vis.summary}${specsBlock}`.trim();
    const att: Attachment | null = vis.thumbnailDataUrl
      ? {
          id: `att-vis-${Date.now()}`,
          name: `${vis.title.slice(0, 32)}.jpg`,
          type: 'image',
          mimeType: 'image/jpeg',
          size: `${Math.max(1, Math.round((vis.thumbnailDataUrl.length * 0.75) / 1024))} KB`,
          dataUrl: vis.thumbnailDataUrl,
          textContent: null
        }
      : null;
    onSaveAnswerToInfos(vis.title, content, att);
    setMessages((prev) =>
      prev.map((m) =>
        m.id !== msg.id || !m.visionAnalysis
          ? m
          : { ...m, visionAnalysis: { ...m.visionAnalysis, savedKnowledge: true } }
      )
    );
    triggerHapticFeedback(12);
  };

  const handleStage1TouchStart = (clientY: number) => {
    stage1TouchYRef.current = clientY;
  };

  const handleStage1TouchEnd = (clientY: number) => {
    if (stage1TouchYRef.current !== null) {
      const deltaY = clientY - stage1TouchYRef.current;
      if (deltaY < -40) {
        updateStage(2);
      } else if (deltaY > 40) {
        updateStage(0);
      }
    }
    stage1TouchYRef.current = null;
  };

  const handleHeaderTouchStart = (clientY: number) => {
    headerTouchYRef.current = clientY;
  };

  const handleHeaderTouchEnd = (clientY: number) => {
    if (headerTouchYRef.current !== null) {
      const deltaY = clientY - headerTouchYRef.current;
      if (deltaY > 50) {
        updateStage(1);
      }
    }
    headerTouchYRef.current = null;
  };

  const hasSpokenText = transcript.trim().length > 0;
  const progressPercent = Math.min(
    100,
    Math.max(0, (remainingMs / Math.max(1, silenceLimitMs)) * 100)
  );
  const activeProjects = projects.filter((p) => !p.archived);
  const projectColor = themeColors?.primary || DESIGN_TOKENS.companionPetrol;
  const accentColor = themeColors?.highlight || themeColors?.primary || '#14B8A6';
  const glowColor = themeColors?.glow || 'rgba(20, 184, 166, 0.35)';
  const silenceLineColor = remainingMs < 900 ? '#E5A93C' : accentColor;

  const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant');
  // Kachel zeigt nur frisch Erledigtes dieser Sitzung, nie den alten Verlauf
  const tileMessage = messages.find((m) => m.id === tileMessageId);

  // Im großen Gespräch steht das Ergebnis schon da: zurück in Stufe 1 gilt es als gesehen.
  // Nur eine offene Rückfrage kommt wieder, weil sie noch eine Antwort braucht.
  const tileNeedsAnswer = Boolean(tileMessage?.actions?.some((a) => a.confirmationPending && !a.undone));
  useEffect(() => {
    if (currentStage === 2 && tileMessageId && !tileNeedsAnswer) setTileMessageId(null);
  }, [currentStage, tileMessageId, tileNeedsAnswer]);

  return {
    messages,
    transcript,
    voicePhase,
    isListening,
    isProcessing,
    isSpeaking,
    isCooldown,
    isDistilling,
    speechNotice,
    voiceStatusNotice,
    shareIntakeNotice,
    showSlowThinkingNotice,
    wakeLockActive,
    attachment,
    currentStage,
    ttsActive,
    aiMode,
    thinkingDepth,
    listenLockEnabled,
    upscaleNotice,
    prefs,
    messageToolsEnabled,
    quickChipsEnabled,
    hasSpokenText,
    progressPercent,
    activeProjects,
    projectColor,
    accentColor,
    glowColor,
    silenceLineColor,
    lastAssistantMsg,
    tileMessage,
    dismissTile: () => setTileMessageId(null),
    resolvedProjectId,
    memoSeconds,
    openThoughtIds,
    updateStage,
    handleManualMicToggle,
    handleStage1HexAction,
    handleTranscriptChange,
    handleSubmitTranscript,
    handleFileUpload,
    clearAttachment,
    handleSelectThinkingDepth,
    handleToggleListenLock,
    handleToggleTts,
    handleClearMessages,
    handleUndoAction,
    handleConfirmAction,
    handleRetryMessage,
    handleCalendarLinkOpened,
    handleSaveMessageAsInfo,
    handleSaveVisionReceipt,
    handleSaveVisionTask,
    handleSaveVisionCart,
    handleSaveVisionKnowledge,
    handleStage1TouchStart,
    handleStage1TouchEnd,
    handleHeaderTouchStart,
    handleHeaderTouchEnd,
    reprocessPrompt,
    loadPromptIntoComposer,
    exportChatTranscript,
    saveChatAsProjectKnowledge,
    distillAndResetChat,
    speakAssistantMessage
  };
}
