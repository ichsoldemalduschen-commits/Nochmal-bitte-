import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  AiVoiceSettings,
  AmbientLightMode,
  AppStateSnapshot,
  BanditUserPreferences,
  CompanionRule,
  DomainType,
  EventSalesLog,
  GoogleCalendarCacheState,
  Project,
  SelfCheckEntry,
  SmartHomeSwitchItem
} from '../types';
import { PageHeader } from './front/PageHeader';
import {
  loadAmbientLightMode,
  loadUserPrefs,
  saveAmbientLightMode,
  saveUserPrefs
} from '../services/storage';
import { useSoftList } from '../hooks/useSoftList';
import { useViewScroll } from '../hooks/useViewScroll';
import {
  AiAndVoiceSection,
  AutomationSection,
  FocusAndSmartphoneSection,
  ProjectsSection,
  SystemAndBackupSection,
  ZentraleFooter
} from './backoffice';
import type { BlueprintTemplate } from './backoffice/SystemAndBackupSection';

export type ZentraleSectionId = 'projects' | 'focus' | 'ai' | 'automation' | 'system';

interface BackofficeWorkspaceProps {
  projects: Project[];
  selfChecks: SelfCheckEntry[];
  eventSalesLogs: EventSalesLog[];
  userApiKey: string;
  haWebhookUrl: string;
  haEmbedUrl: string;
  initialSection?: ZentraleSectionId | null;
  onCloseBackoffice: () => void;
  onToggleArchiveProject: (projectId: string) => void;
  onUpdateProject?: (projectId: string, patch: Partial<Project>) => void;
  onOpenProjectSettings: (projectId: string) => void;
  onSaveScratchpadToProject: (projectId: string, title: string, content: string) => void;
  onApplyBlueprint?: (projectId: string, blueprint: BlueprintTemplate) => void;
  onChangeApiKey: (key: string) => void;
  onChangeHaWebhook: (url: string) => void;
  onChangeHaEmbed?: (url: string) => void;
  onOpenFlip7Cover: () => void;
  onOpenSelfCheckModal?: () => void;
  onCreateProject?: (input: { name: string; subtitle?: string; domain: DomainType }) => void;
  onResetProjectStructure?: () => void;
  onExportFullBackup: () => void;
  onImportFullBackup: (snapshot: AppStateSnapshot) => void;
  thumbHubPosition?: 'left' | 'center' | 'right';
  remindersEnabled?: boolean;
  onToggleRemindersEnabled?: (enabled: boolean) => void;
  onChangeThumbHubPosition?: (pos: 'left' | 'center' | 'right') => void;
  ambientLightMode?: AmbientLightMode;
  onChangeAmbientLightMode?: (mode: AmbientLightMode) => void;
  fullState?: AppStateSnapshot;
  onReplaceFullStateFromCloud?: (snapshot: AppStateSnapshot) => Promise<boolean>;
  aiVoiceSettings?: AiVoiceSettings;
  onUpdateAiVoiceSettings?: (patch: Partial<AiVoiceSettings>) => void;
  prefs?: BanditUserPreferences;
  onUpdatePrefs?: (patch: Partial<BanditUserPreferences>) => void;
  onClearAiLogs?: () => void;
  smartHomeSwitches?: SmartHomeSwitchItem[];
  onUpdateSmartHomeSwitches?: (items: SmartHomeSwitchItem[]) => void;
  onOpenByokOnboarding?: () => void;
  onSwitchToNeutralStarter?: () => void;
  onExportNeutralStarterJson?: () => void;
  companionRules?: CompanionRule[];
  onUpdateCompanionRules?: (rules: CompanionRule[]) => void;
  googleCalendarCache?: GoogleCalendarCacheState;
  googleCalendarTokenValid?: boolean;
  onConnectGoogleCalendar?: () => Promise<boolean | void> | void;
  onSyncGoogleCalendar?: () => Promise<boolean | void> | void;
  onDisconnectGoogleCalendar?: () => Promise<void> | void;
  onNotify: (msg: string) => void;
}

/**
 * Schlanke Orchestrator-Shell der Zentrale (5 standardmäßig zugeklappte Bereiche).
 */
export const BackofficeWorkspace: React.FC<BackofficeWorkspaceProps> = ({
  projects,
  selfChecks,
  eventSalesLogs,
  userApiKey,
  haWebhookUrl,
  haEmbedUrl,
  initialSection,
  onCloseBackoffice,
  onToggleArchiveProject,
  onUpdateProject,
  onOpenProjectSettings,
  onSaveScratchpadToProject,
  onApplyBlueprint,
  onChangeApiKey,
  onChangeHaWebhook,
  onChangeHaEmbed,
  onOpenFlip7Cover,
  onOpenSelfCheckModal,
  onCreateProject,
  onResetProjectStructure,
  onImportFullBackup,
  thumbHubPosition = 'center',
  remindersEnabled = true,
  onToggleRemindersEnabled,
  onChangeThumbHubPosition,
  ambientLightMode: ambientLightModeProp = 'shimmer',
  onChangeAmbientLightMode,
  fullState,
  onReplaceFullStateFromCloud,
  aiVoiceSettings,
  onUpdateAiVoiceSettings,
  prefs: prefsProp,
  onUpdatePrefs: onUpdatePrefsProp,
  onClearAiLogs,
  smartHomeSwitches = [],
  onUpdateSmartHomeSwitches,
  onOpenByokOnboarding,
  onSwitchToNeutralStarter,
  onExportNeutralStarterJson,
  companionRules,
  onUpdateCompanionRules,
  googleCalendarCache,
  googleCalendarTokenValid,
  onConnectGoogleCalendar,
  onSyncGoogleCalendar,
  onDisconnectGoogleCalendar,
  onNotify
}) => {
  useViewScroll('zentrale', 4);
  const sectionsRef = useSoftList<HTMLDivElement>();
  const [openSection, setOpenSection] = useState<ZentraleSectionId | null>(
    initialSection || null
  );
  const [localPrefs, setLocalPrefs] = useState<BanditUserPreferences>(loadUserPrefs);
  const prefs = prefsProp || localPrefs;
  const [ambientLightMode, setAmbientLightMode] = useState<AmbientLightMode>(
    () => ambientLightModeProp || loadAmbientLightMode()
  );

  useEffect(() => {
    setOpenSection(initialSection || null);
  }, [initialSection]);

  const toggleSection = (id: ZentraleSectionId) => {
    setOpenSection((prev) => (prev === id ? null : id));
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

  const handleAmbientModeChange = (mode: AmbientLightMode) => {
    setAmbientLightMode(mode);
    saveAmbientLightMode(mode);
    onChangeAmbientLightMode?.(mode);
    onNotify(
      `Hintergrundbeleuchtung: ${mode === 'off' ? 'Aus' : mode === 'static' ? 'Statisch' : 'Sanftes Schimmern'
      }`
    );
  };

  return (
    <div ref={sectionsRef} className="max-w-lg mx-auto space-y-3.5 pb-24">
      <PageHeader
        title="Einstellungen"
        titleTestId="settings-title"
        leading={
          <button
            type="button"
            data-testid="settings-back-btn"
            aria-label="Zurück"
            onClick={onCloseBackoffice}
            className="w-11 h-11 -ml-2 rounded-2xl flex items-center justify-center text-[#CBD5E1] hover:bg-white/5 active:scale-95 transition shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
        }
      />

      <ProjectsSection
        isOpen={openSection === 'projects'}
        onToggle={() => toggleSection('projects')}
        projects={projects}
        onToggleArchiveProject={onToggleArchiveProject}
        onOpenProjectSettings={onOpenProjectSettings}
        onCreateProject={onCreateProject}
        onResetProjectStructure={onResetProjectStructure}
      />

      <AutomationSection
        isOpen={openSection === 'automation'}
        onToggle={() => toggleSection('automation')}
        remindersEnabled={remindersEnabled}
        onToggleRemindersEnabled={onToggleRemindersEnabled}
        prefs={prefs}
        onUpdatePrefs={updatePrefs}
        haWebhookUrl={haWebhookUrl}
        haEmbedUrl={haEmbedUrl}
        onChangeHaWebhook={onChangeHaWebhook}
        onChangeHaEmbed={onChangeHaEmbed}
        smartHomeSwitches={smartHomeSwitches}
        onUpdateSmartHomeSwitches={onUpdateSmartHomeSwitches}
        googleCalendarCache={googleCalendarCache}
        googleCalendarTokenValid={googleCalendarTokenValid}
        onConnectGoogleCalendar={onConnectGoogleCalendar}
        onSyncGoogleCalendar={onSyncGoogleCalendar}
        onDisconnectGoogleCalendar={onDisconnectGoogleCalendar}
        onNotify={onNotify}
      />

      <AiAndVoiceSection
        isOpen={openSection === 'ai'}
        onToggle={() => toggleSection('ai')}
        userApiKey={userApiKey}
        onChangeApiKey={onChangeApiKey}
        aiVoiceSettings={aiVoiceSettings}
        onUpdateAiVoiceSettings={onUpdateAiVoiceSettings}
        prefs={prefs}
        onUpdatePrefs={updatePrefs}
        companionRules={companionRules}
        onUpdateCompanionRules={onUpdateCompanionRules}
        onNotify={onNotify}
      />

      <FocusAndSmartphoneSection
        isOpen={openSection === 'focus'}
        onToggle={() => toggleSection('focus')}
        selfChecks={selfChecks}
        prefs={prefs}
        onUpdatePrefs={updatePrefs}
        ambientLightMode={ambientLightMode}
        onChangeAmbientLightMode={handleAmbientModeChange}
        thumbHubPosition={thumbHubPosition}
        onChangeThumbHubPosition={onChangeThumbHubPosition}
        onOpenFlip7Cover={onOpenFlip7Cover}
        onOpenSelfCheckModal={onOpenSelfCheckModal}
      />

      <SystemAndBackupSection
        isOpen={openSection === 'system'}
        onToggle={() => toggleSection('system')}
        projects={projects}
        eventSalesLogs={eventSalesLogs}
        fullState={fullState}
        prefs={prefs}
        onUpdatePrefs={updatePrefs}
        onClearAiLogs={onClearAiLogs}
        onUpdateProject={onUpdateProject}
        onSaveScratchpadToProject={onSaveScratchpadToProject}
        onApplyBlueprint={onApplyBlueprint}
        onImportFullBackup={onImportFullBackup}
        onReplaceFullStateFromCloud={onReplaceFullStateFromCloud}
        onOpenByokOnboarding={onOpenByokOnboarding}
        onSwitchToNeutralStarter={onSwitchToNeutralStarter}
        onExportNeutralStarterJson={onExportNeutralStarterJson}
        onNotify={onNotify}
      />

      {/* Fußzeile mit Build-Stempel & Neu laden */}
      <ZentraleFooter />
    </div>
  );
};
