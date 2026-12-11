# HANDOFF LIVE – NexusFlow Modular PWA

> Automatisch erzeugt durch `npm run handoff` (`scripts/generate-handoff.mjs`). Reine Code-Wahrheit.

## 1. Git & Stand
- **Branch:** `fix/audit-runde2-polish-guards` | **Commit:** `6050bbb` | **Stand:** 2026-12-11 20:44 UTC
- **Letzte 6 Commits:**
  - `6050bbb Merge branch 'fix/audit-runde2-logic-handoff' into main`
  - `6314a48 fix: resolve Audit-Runde2 critical bugs (A-01..A-04), navigation/color/domain logic (B-01..B-09) & add npm run handoff`
  - `ff90943 Merge branch 'feat/paket4-companion-ai-flows' into main`
  - `4629779 feat: refine Companion Stage 1/2 (single auto-scroll transcript, no auto-expand, 1-line receipt, depth dropdown, mute, combined mic/send with lock), organic hexagon glow & 2s long-press, structured voice notes with timestamps & smart chat distillation`
  - `310cf61 Merge branch 'feat/paket3-homescreen-layout'`
  - `606e3db feat: add Homescreen base with cold-start pulse, streamline header & foreman button, tidy drawer modes, clean TasksNowStage & deduplicate CartView`

## 2. Architektur & Modul-Umfang
- **`src/App.tsx`:** 5899 Zeilen
- **Module:** `src/core/front` (26), `src/core/backoffice` (8), `src/core/companion` (9), `src/services` (19), `src/plugins` (6)
- **Playwright-Guard (`tests/mobile-guard.spec.ts`):** 38 Stationen (Station 1 bis Station 38)

## 3. Build & Bundle (`dist/assets/`)
- **Entry-Chunk:** `index-MXVp_5jE.js (404.5 KB)` | **Größter Chunk:** `index-MXVp_5jE.js (404.5 KB)` | **JS-Chunks:** 14 (Summe 1029.6 KB)

## 4. Persistenz & Preferences (`storage.ts` / `types.ts`)
- **`STORAGE_KEYS` (32):** STATE, USER_PREFS, CLOUD_SYNC, PHOTO_PINS, AI_CHAT, BLUEPRINTS, AUDIT_WATCHLIST, AUDIT_SETTINGS, PREFERRED_MODEL, TTS_ENABLED, VOICE_PROVIDER, AZURE_SPEECH_KEY, AZURE_SPEECH_REGION, ACTIVE_AI_MODE, CONTINUOUS_LISTENING, AUTO_MODE_DETECTION, FIRED_REMINDERS, THUMB_HUB_ENABLED, THUMB_HUB_POSITION, AMBIENT_LIGHT_MODE, SCANNED_RECEIPTS, SAVED_DOSSIERS, FOREMAN_PROPOSALS, DISMISSED_THINKER_IDS, OFFLINE_AUDIO_MEMOS, HACCP_LOGS, SMART_HOME_SWITCHES, APP_FEEDBACK_LOG, INVENTORY_ITEMS, COMPANION_RULES, WEEKLY_PLAN_BLOCKS, GOOGLE_CALENDAR_CACHE
- **`BanditUserPreferences` (50 Felder):** adhdMasterEnabled, adhdFocusAnchor, adhdSingleTaskMode, adhdTwoMinuteStarter, adhdTimeBufferAndHaptics, driveDiceEnabled, shoulderTapEnabled, shoulderTapQuietStart, shoulderTapQuietEnd, shoulderTapTone, uiDensity, aiTone, organicMotion, hapticsEnabled, cartOpenMode, flipCoverAutoDetect, reminderSystemPushEnabled, smartHomeEnabled, appShortcutsEnabled, shareTargetEnabled, wakeLockEnabled, receiptForemanEnabled, silentThinkerEnabled, murmurAutopilotEnabled, offlineAudioBufferEnabled, gastroCartBridgeEnabled, companionMessageToolsEnabled, companionQuickChipsEnabled, companionStartExpanded, taskExtendedMetaEnabled, knowledgeStepReadAloudEnabled, changeHistoryEnabled, aiLogsViewerEnabled, nowStageEnabled, starterProfile, onboardingCompleted, byokStarterToolsEnabled, defaultThinkingDepth, companionMode, quietUntilIso, feierabendAutoTime, feierabendQuickChipEnabled, weeklyPlanAutoModeEnabled, googleCalendarSyncEnabled, googleCalendarClientId, googleCalendarId, quickCommands, activeFocusTaskId, activeFocusTaskTitle, activeFocusProjectId

## 5. KI-Router (`aiRouter.ts` & `types.ts`)
- **Action-Typen (20):** ADD_TASK, ADD_CART_ITEM, ADD_KNOWLEDGE, UPDATE_EXPLANATION, ADD_INFO, CHECK_OFF_TASK, DELETE_CART_ITEM, CLEAR_BOUGHT_CART_ITEMS, DELETE_TASK, MOVE_TASK, UPDATE_TASK, LOG_APP_FEEDBACK, UPSERT_INVENTORY_ITEM, DELETE_INVENTORY_ITEM, SET_COMPANION_MODE, SAVE_COMPANION_RULE, DELETE_COMPANION_RULE, UPSERT_WEEKLY_BLOCK, DELETE_WEEKLY_BLOCK, CREATE_GOOGLE_CALENDAR_EVENT
- **Modell-Ketten:** blitz: gemini-2.5-flash -> gemini-2.5-flash-lite | standard: gemini-2.5-flash -> gemini-2.5-flash-lite -> gemini-2.5-pro | deep: gemini-2.5-pro -> gemini-2.5-flash | fallback-pro: gemini-2.5-pro -> gemini-2.5-flash | fallback-flash: gemini-2.5-flash -> gemini-2.5-flash-lite
