import React, { useEffect, useState } from 'react';
import { ArrowLeft, Bell, Key, LayoutGrid, MessageCircle, Plug } from 'lucide-react';
import { getActiveBrandMeta } from '../config/brandConfig';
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
  ZentraleAccordion,
  ZentraleFooter
} from './backoffice';
import { ZentraleAdvanced } from './backoffice/ZentralePrimitives';
import { FixedStoresEditor } from './backoffice/FixedStoresEditor';
import type { BlueprintTemplate } from './backoffice/SystemAndBackupSection';

/** Die acht Punkte der Einstellungen, in dieser Reihenfolge */
export type ZentraleSectionId =
  | 'projects'
  | 'apps'
  | 'gisela'
  | 'ai'
  | 'routine'
  | 'connections'
  | 'focus'
  | 'system';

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

  const companionName = getActiveBrandMeta(prefs.starterProfile).companionName;
  const automationProps = {
    remindersEnabled,
    onToggleRemindersEnabled,
    prefs,
    onUpdatePrefs: updatePrefs,
    haWebhookUrl,
    haEmbedUrl,
    onChangeHaWebhook,
    onChangeHaEmbed,
    smartHomeSwitches,
    onUpdateSmartHomeSwitches,
    googleCalendarCache,
    googleCalendarTokenValid,
    onConnectGoogleCalendar,
    onSyncGoogleCalendar,
    onDisconnectGoogleCalendar,
    onNotify
  };
  const aiProps = {
    userApiKey,
    onChangeApiKey,
    aiVoiceSettings,
    onUpdateAiVoiceSettings,
    prefs,
    onUpdatePrefs: updatePrefs,
    companionRules,
    onUpdateCompanionRules,
    onNotify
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

      <ZentraleAccordion
        id="apps"
        title="Apps"
        subtitle="Einkauf, Arbeitszeit, Belege"
        icon={<LayoutGrid className="w-[18px] h-[18px] text-[#3B8B9E]" />}
        isOpen={openSection === 'apps'}
        onToggle={() => toggleSection('apps')}
      >
        <FixedStoresEditor
          stores={prefs.fixedStores || []}
          onChange={(fixedStores) => updatePrefs({ fixedStores })}
        />
        <p data-testid="settings-apps-worktime-hint" className="text-sm text-[#94A3B8] leading-snug">
          Arbeitszeit schaltest du je Projekt ein: im Projekt oben das Zahnrad, dann bei „Bereiche“.
        </p>
        <AutomationSection part="apps" {...automationProps} />
      </ZentraleAccordion>

      <ZentraleAccordion
        id="gisela"
        title={companionName}
        subtitle="Stimme, Ton, Schnellbefehle, Regeln"
        statusText={aiVoiceSettings && !aiVoiceSettings.ttsEnabled ? 'Stumm' : undefined}
        icon={<MessageCircle className="w-[18px] h-[18px] text-[#3B8B9E]" />}
        isOpen={openSection === 'gisela'}
        onToggle={() => toggleSection('gisela')}
      >
        <AiAndVoiceSection part="gisela" {...aiProps} />
        <ZentraleAdvanced id="gisela">
          <AiAndVoiceSection part="gisela-advanced" {...aiProps} />
        </ZentraleAdvanced>
      </ZentraleAccordion>

      <ZentraleAccordion
        id="ai"
        title="KI & Zugang"
        subtitle="Schlüssel, Denktiefe, was im Hintergrund läuft"
        statusText={userApiKey ? undefined : 'Kein Schlüssel'}
        icon={<Key className="w-[18px] h-[18px] text-[#3B8B9E]" />}
        isOpen={openSection === 'ai'}
        onToggle={() => toggleSection('ai')}
      >
        <AiAndVoiceSection part="access" {...aiProps} />
        <ZentraleAdvanced id="ai">
          <AutomationSection part="background" {...automationProps} />
        </ZentraleAdvanced>
      </ZentraleAccordion>

      <ZentraleAccordion
        id="routine"
        title="Erinnerungen & Tagesablauf"
        subtitle="Erinnerungen, Sonntagsrunde, Feierabend"
        statusText={remindersEnabled ? 'Aktiv' : 'Pausiert'}
        icon={<Bell className="w-[18px] h-[18px] text-[#3B8B9E]" />}
        isOpen={openSection === 'routine'}
        onToggle={() => toggleSection('routine')}
      >
        <AutomationSection part="routine" {...automationProps} />
        <AiAndVoiceSection part="routine" {...aiProps} />
        <ZentraleAdvanced id="routine">
          <AutomationSection part="routine-advanced" {...automationProps} />
        </ZentraleAdvanced>
      </ZentraleAccordion>

      <ZentraleAccordion
        id="connections"
        title="Verbindungen"
        subtitle="Google Kalender, Smart Home"
        icon={<Plug className="w-[18px] h-[18px] text-[#3B8B9E]" />}
        isOpen={openSection === 'connections'}
        onToggle={() => toggleSection('connections')}
      >
        <AutomationSection part="connections" {...automationProps} />
      </ZentraleAccordion>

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
