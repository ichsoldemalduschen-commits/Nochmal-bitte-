import React, { useEffect, useState } from 'react';
import {
  Bug,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Download,
  FileUp,
  History,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import {
  AppFeedbackCategory,
  AppFeedbackEntry,
  AppStateSnapshot,
  BanditUserPreferences,
  EventSalesLog,
  Project,
  THEME
} from '../../types';
import {
  STORAGE_KEYS,
  downloadFullBackupV2,
  formatAppFeedbackReportMarkdown,
  formatNow,
  getIdbItemSync,
  importFullBackupV2,
  importProjectJsonToTarget,
  loadAppFeedbackLog,
  loadIdbItem,
  saveAppFeedbackLog,
  saveIdbItem
} from '../../services/storage';
import { exportSalesLogsCsv } from '../../services/exportBridge';
import { CloudSyncPanel } from './CloudSyncPanel';
import { ZentraleAccordion, ZentraleToggleRow } from './ZentralePrimitives';

export interface BlueprintTemplate {
  id: string;
  name: string;
  tasks: string[];
  cart: string[];
}

function buildDefaultBlueprints(starterProfile?: 'bandit' | 'neutral'): BlueprintTemplate[] {
  if (starterProfile === 'neutral') {
    return [
      {
        id: 'bp-starter',
        name: 'Projekt-Start-Checkliste (Vorlage)',
        tasks: [
          '[Vorbereitung] Ziele & wichtige Termine festhalten',
          '[Vorbereitung] Benötigte Materialien prüfen',
          '[Umsetzung] Ersten kleinen Schritt festlegen'
        ],
        cart: ['Notizbuch & Stifte']
      }
    ];
  }
  return [
    {
      id: 'bp-event',
      name: 'Standard-Event Vor-Ort-Checkliste',
      tasks: [
        '[Vorbereitung] Gasflaschen (2x 11kg) + 50 mbar Regler prüfen',
        '[Vorbereitung] Frischwasser- & Abwasserkanister einsetzen',
        '[Vorbereitung] Euroboxen mit Teigballen verladen',
        '[Vor Ort] Saladette-Lift auf 92 cm Arbeitshöhe arretieren'
      ],
      cart: ['Einweghandschuhe Nitril', 'Pizzakartons / Servietten']
    }
  ];
}

interface SystemAndBackupSectionProps {
  isOpen: boolean;
  onToggle: () => void;
  projects: Project[];
  eventSalesLogs: EventSalesLog[];
  fullState?: AppStateSnapshot;
  prefs?: BanditUserPreferences;
  onUpdatePrefs?: (patch: Partial<BanditUserPreferences>) => void;
  onClearAiLogs?: () => void;
  onUpdateProject?: (projectId: string, patch: Partial<Project>) => void;
  onSaveScratchpadToProject: (projectId: string, title: string, content: string) => void;
  onApplyBlueprint?: (projectId: string, blueprint: BlueprintTemplate) => void;
  onImportFullBackup: (snapshot: AppStateSnapshot) => void;
  onReplaceFullStateFromCloud?: (snapshot: AppStateSnapshot) => void;
  onOpenByokOnboarding?: () => void;
  onSwitchToNeutralStarter?: () => void;
  onExportNeutralStarterJson?: () => void;
  appFeedbackLog?: AppFeedbackEntry[];
  onUpdateAppFeedbackLog?: (entries: AppFeedbackEntry[]) => void;
  onNotify: (msg: string) => void;
}

/**
 * Bereich 5 der Zentrale: Voll-Backup v2, Projekt-JSON-Import, CSV-Export, Cloud-Sync & Blueprints.
 */
export const SystemAndBackupSection: React.FC<SystemAndBackupSectionProps> = ({
  isOpen,
  onToggle,
  projects,
  eventSalesLogs,
  fullState,
  prefs,
  onUpdatePrefs,
  onClearAiLogs,
  onUpdateProject,
  onSaveScratchpadToProject,
  onApplyBlueprint,
  onImportFullBackup,
  onReplaceFullStateFromCloud,
  onOpenByokOnboarding,
  onSwitchToNeutralStarter,
  onExportNeutralStarterJson,
  appFeedbackLog: appFeedbackLogProp,
  onUpdateAppFeedbackLog,
  onNotify
}) => {
  const activeProjects = projects.filter((p) => !p.archived);
  const [aiLogsOpen, setAiLogsOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [localFeedbackLog, setLocalFeedbackLog] = useState<AppFeedbackEntry[]>(loadAppFeedbackLog);
  const [newFeedbackTitle, setNewFeedbackTitle] = useState('');
  const [newFeedbackCategory, setNewFeedbackCategory] = useState<AppFeedbackCategory>('bug');
  const [confirmClearLogs, setConfirmClearLogs] = useState(false);
  const [confirmNeutralSwitch, setConfirmNeutralSwitch] = useState(false);
  const aiLogs = Array.isArray(fullState?.aiLogs) ? fullState.aiLogs : [];
  const feedbackEntries = appFeedbackLogProp ?? localFeedbackLog;

  const updateFeedbackEntries = (next: AppFeedbackEntry[]) => {
    if (onUpdateAppFeedbackLog) {
      onUpdateAppFeedbackLog(next);
    } else {
      setLocalFeedbackLog(next);
      void saveAppFeedbackLog(next);
    }
  };

  const openFeedbackCount = feedbackEntries.filter((e) => e.status === 'open').length;
  const doneFeedbackCount = feedbackEntries.filter((e) => e.status === 'done').length;

  const handleAddFeedbackManual = () => {
    const clean = newFeedbackTitle.trim();
    if (!clean) return;
    const commitStr = typeof __BUILD_COMMIT__ !== 'undefined' ? __BUILD_COMMIT__ : 'local';
    const entry: AppFeedbackEntry = {
      id: `fb-${Date.now()}`,
      createdAt: formatNow(),
      category: newFeedbackCategory,
      title: clean,
      details: clean,
      screen: 'Zentrale: System',
      projectName: activeProjects[0]?.name || 'Allgemein',
      buildCommit: commitStr,
      status: 'open'
    };
    updateFeedbackEntries([entry, ...feedbackEntries]);
    setNewFeedbackTitle('');
    onNotify('Eintrag im App-Werkstatt-Log gespeichert.');
  };

  const handleCopyFeedbackMarkdown = async () => {
    const md = formatAppFeedbackReportMarkdown(feedbackEntries);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(md);
      } else if (typeof document !== 'undefined') {
        const ta = document.createElement('textarea');
        ta.value = md;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      onNotify('Markdown-Report in Zwischenablage kopiert ✓');
    } catch {
      onNotify('Kopieren fehlgeschlagen.');
    }
  };

  const defaultBlueprints = buildDefaultBlueprints(prefs?.starterProfile);
  const [blueprints, setBlueprints] = useState<BlueprintTemplate[]>(() =>
    getIdbItemSync<BlueprintTemplate[]>(STORAGE_KEYS.BLUEPRINTS, defaultBlueprints)
  );

  useEffect(() => {
    let cancelled = false;
    const defaultsForProfile = buildDefaultBlueprints(prefs?.starterProfile);
    void loadIdbItem<BlueprintTemplate[]>(STORAGE_KEYS.BLUEPRINTS, defaultsForProfile).then(
      (loaded) => {
        if (!cancelled && Array.isArray(loaded)) {
          setBlueprints(loaded);
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [prefs?.starterProfile]);
  const [selectedBlueprintProjectId, setSelectedBlueprintProjectId] = useState(
    activeProjects[0]?.id || projects[0]?.id || ''
  );

  useEffect(() => {
    if (!projects.some((p) => p.id === selectedBlueprintProjectId)) {
      setSelectedBlueprintProjectId(activeProjects[0]?.id || projects[0]?.id || '');
    }
  }, [projects, activeProjects, selectedBlueprintProjectId]);
  const [newBlueprintName, setNewBlueprintName] = useState('');

  const [backupReceipt, setBackupReceipt] = useState<{
    type: 'export' | 'import';
    projectCount: number;
    taskCount: number;
    cartCount: number;
    knowledgeCount: number;
    pizzaVarietyCount?: number;
    warnings?: string[];
    timestamp: string;
  } | null>(null);

  const handleSaveCurrentProjectAsBlueprint = () => {
    const proj = projects.find((p) => p.id === selectedBlueprintProjectId);
    if (!proj) return;
    const bp: BlueprintTemplate = {
      id: `bp-${Date.now()}`,
      name: newBlueprintName.trim() || `Vorlage: ${proj.name}`,
      tasks: proj.tasks.map((t) => t.title),
      cart: proj.cart.map((c) => c.title)
    };
    const next = [bp, ...blueprints];
    setBlueprints(next);
    void saveIdbItem(STORAGE_KEYS.BLUEPRINTS, next);
    setNewBlueprintName('');
    onNotify(`Vorlage "${bp.name}" im Tresor gespeichert.`);
  };

  const handleDeleteBlueprint = (bpId: string, bpName: string) => {
    const next = blueprints.filter((b) => b.id !== bpId);
    setBlueprints(next);
    void saveIdbItem(STORAGE_KEYS.BLUEPRINTS, next);
    onNotify(`Vorlage "${bpName}" gelöscht.`);
  };

  const handleBackupUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    try {
      const raw = JSON.parse(text);
      if (!raw || typeof raw !== 'object') {
        onNotify('Ungültige JSON-Backup-Datei.');
        return;
      }
      const { snapshot, result } = await importFullBackupV2(
        raw,
        fullState || ({} as AppStateSnapshot)
      );
      onImportFullBackup(snapshot);
      setBackupReceipt({
        type: 'import',
        projectCount: result.projectCount,
        taskCount: result.taskCount,
        cartCount: result.cartCount,
        knowledgeCount: result.knowledgeCount,
        pizzaVarietyCount: result.pizzaVarietyCount,
        warnings: result.warnings,
        timestamp: new Date().toLocaleTimeString('de-DE', {
          hour: '2-digit',
          minute: '2-digit'
        })
      });
      onNotify(
        `Backup wiederhergestellt: ${result.projectCount} Projekte, ${result.taskCount} Aufgaben.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Ungültiges Format';
      onNotify(`Backup-Fehler: ${msg}`);
    }
    e.target.value = '';
  };

  const handleProjectJsonUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    try {
      const raw = JSON.parse(text);
      const targetProj = activeProjects[0] || projects[0];
      if (!targetProj) {
        onNotify('Kein Zielprojekt vorhanden.');
        return;
      }
      const { updatedProject, result } = importProjectJsonToTarget(raw, targetProj);
      onUpdateProject?.(targetProj.id, {
        tasks: updatedProject.tasks,
        cart: updatedProject.cart,
        knowledge: updatedProject.knowledge
      });
      onNotify(
        `Projekt-Import: ${result.addedTasks} Aufgaben, ${result.addedCart} Einkäufe, ${result.addedKnowledge} Wissens-Einträge an "${targetProj.name}" angehängt.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Ungültiges JSON-Format';
      onNotify(`Projekt-Import-Fehler: ${msg}`);
    }
    e.target.value = '';
  };

  return (
    <ZentraleAccordion
      number={5}
      title="Daten, Backup & System"
      subtitle="Import/Export, Vorlagen-Tresor & Cloud-Sync"
      statusText="Backup v2"
      icon={<Database className="w-5 h-5 text-[#14B8A6]" />}
      isOpen={isOpen}
      onToggle={onToggle}
    >
      {/* ── Backup, Export & Import ── */}
      <div className="space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wider text-[#94A3B8] px-1 pt-1">
          Backup, Export &amp; Import
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={async () => {
              if (!fullState) {
                onNotify('Kein Status vorhanden.');
                return;
              }
              const backup = await downloadFullBackupV2(fullState);
              setBackupReceipt({
                type: 'export',
                projectCount: backup.appState.projects.length,
                taskCount: backup.appState.projects.reduce(
                  (n, p) => n + (p.tasks?.length || 0),
                  0
                ),
                cartCount: backup.appState.projects.reduce(
                  (n, p) => n + (p.cart?.length || 0),
                  0
                ),
                knowledgeCount: backup.appState.projects.reduce(
                  (n, p) => n + (p.knowledge?.length || 0),
                  0
                ),
                pizzaVarietyCount: Array.isArray(backup.pizzaCatalog)
                  ? backup.pizzaCatalog.length
                  : 0,
                timestamp: new Date().toLocaleTimeString('de-DE', {
                  hour: '2-digit',
                  minute: '2-digit'
                })
              });
              onNotify('Vollständiges Backup gespeichert (v2).');
            }}
            className="flex-1 min-w-[140px] min-h-[44px] py-2 px-3 rounded-xl text-xs font-semibold bg-[#242930] text-white border border-white/10 flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#14B8A6] shrink-0" />
            <span>Backup speichern</span>
          </button>
          <label className="flex-1 min-w-[140px] min-h-[44px] cursor-pointer py-2 px-3 rounded-xl text-xs font-semibold bg-[#242930] text-[#14B8A6] border border-[#14B8A6]/40 flex items-center justify-center gap-2 active:scale-95 transition">
            <Upload className="w-4 h-4 shrink-0" />
            <span>Backup laden</span>
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={handleBackupUpload}
            />
          </label>
        </div>

        <label className="w-full min-h-[44px] cursor-pointer py-2 px-3 rounded-xl text-xs font-semibold bg-[#242930] text-[#E5A93C] border border-[#E5A93C]/40 flex items-center justify-center gap-2 active:scale-95 transition">
          <FileUp className="w-4 h-4 shrink-0" />
          <span>Projekt importieren</span>
          <input
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleProjectJsonUpload}
          />
        </label>

        {eventSalesLogs.length > 0 && (
          <button
            type="button"
            onClick={() => exportSalesLogsCsv(eventSalesLogs)}
            className="w-full min-h-[44px] py-2 px-3 rounded-xl text-xs font-semibold bg-[#242930] text-[#14B8A6] border border-white/10 active:scale-95 transition cursor-pointer"
          >
            POS-Abrechnungen als CSV exportieren ({eventSalesLogs.length})
          </button>
        )}

        {backupReceipt && (
          <div className="p-3.5 rounded-2xl bg-[#242930] border border-[#E5A93C]/30 space-y-2 animate-fadeIn">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#E5A93C] min-w-0 break-words">
                {backupReceipt.type === 'export'
                  ? '✓ Backup gespeichert'
                  : '✓ Backup wiederhergestellt'}{' '}
                · {backupReceipt.timestamp}
              </div>
              <button
                type="button"
                onClick={() => setBackupReceipt(null)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-transparent text-[#94A3B8] hover:text-white flex items-center justify-center transition shrink-0 cursor-pointer"
                aria-label="Quittung schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              <div className="bg-[#111317] rounded-xl p-2 text-center">
                <div className="text-[#F1F5F9] font-mono font-bold text-base">
                  {backupReceipt.projectCount}
                </div>
                <div className="text-[#94A3B8]">Projekte</div>
              </div>
              <div className="bg-[#111317] rounded-xl p-2 text-center">
                <div className="text-[#F1F5F9] font-mono font-bold text-base">
                  {backupReceipt.taskCount}
                </div>
                <div className="text-[#94A3B8]">Aufgaben</div>
              </div>
              <div className="bg-[#111317] rounded-xl p-2 text-center">
                <div className="text-[#F1F5F9] font-mono font-bold text-base">
                  {backupReceipt.cartCount}
                </div>
                <div className="text-[#94A3B8]">Einkäufe</div>
              </div>
              <div className="bg-[#111317] rounded-xl p-2 text-center">
                <div className="text-[#F1F5F9] font-mono font-bold text-base">
                  {backupReceipt.knowledgeCount}
                </div>
                <div className="text-[#94A3B8]">Wissen</div>
              </div>
              {(backupReceipt.pizzaVarietyCount ?? 0) > 0 && (
                <div className="col-span-2 bg-[#111317] rounded-xl p-2 text-center">
                  <div className="text-[#F1F5F9] font-mono font-bold text-base">
                    {backupReceipt.pizzaVarietyCount}
                  </div>
                  <div className="text-[#94A3B8]">Pizza-Sorten (Katalog)</div>
                </div>
              )}
            </div>
            {backupReceipt.warnings && backupReceipt.warnings.length > 0 && (
              <div className="text-xs text-[#E5A93C]/80 space-y-0.5">
                {backupReceipt.warnings.map((w, i) => (
                  <div key={i}>⚠ {w}</div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Cloud-Synchronisation & Push-Zentrale (gemeinsame Komponente) ── */}
      <div className="space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wider text-[#94A3B8] px-1 pt-1">
          Cloud-Synchronisation &amp; Push-Zentrale
        </div>
        <CloudSyncPanel
          fullState={fullState}
          onReplaceFullStateFromCloud={onReplaceFullStateFromCloud}
          onNotify={onNotify}
        />
      </div>

      {/* ── Vorlagen-Tresor (Blueprints) ── */}
      <div className="space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wider text-[#94A3B8] px-1 pt-1">
          Vorlagen-Tresor (Blueprints)
        </div>
        <div className="p-3.5 rounded-2xl bg-[#242930] border border-white/5 space-y-2.5">
          <div className="text-xs font-bold text-white">
            Aktuelles Projekt als wiederverwendbare Vorlage sichern
          </div>
          <select
            value={selectedBlueprintProjectId}
            onChange={(e) => setSelectedBlueprintProjectId(e.target.value)}
            className="w-full min-w-0 min-h-[44px] px-3 py-2 rounded-xl text-xs bg-[#181A1B] text-white border border-white/10"
          >
            {activeProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newBlueprintName}
              onChange={(e) => setNewBlueprintName(e.target.value)}
              placeholder="Name der Vorlage (z. B. Sommer-Event Packliste)..."
              className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs bg-[#181A1B] text-white border border-white/10"
            />
            <button
              type="button"
              onClick={handleSaveCurrentProjectAsBlueprint}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-white transition active:scale-95 shrink-0 cursor-pointer"
              style={{ backgroundColor: THEME.accentPrimary }}
            >
              Sichern
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          {blueprints.map((bp) => (
            <div
              key={bp.id}
              className="p-3 rounded-2xl bg-[#242930] border border-white/5 flex items-center justify-between gap-2 flex-wrap"
            >
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-white break-words">{bp.name}</div>
                <div className="text-xs text-[#94A3B8]">
                  {bp.tasks.length} Tasks • {bp.cart.length} Einkaufs-Artikel
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    if (onApplyBlueprint) {
                      onApplyBlueprint(selectedBlueprintProjectId, bp);
                    } else {
                      onSaveScratchpadToProject(
                        selectedBlueprintProjectId,
                        bp.name,
                        `Checklisten-Vorlage:\n${bp.tasks.map((t) => `- ${t}`).join('\n')}`
                      );
                      onNotify(`Vorlage "${bp.name}" in Projekt-Infos hinterlegt.`);
                    }
                  }}
                  className="min-h-[44px] px-3.5 py-1.5 rounded-xl text-xs font-bold text-white shrink-0 active:scale-95 transition cursor-pointer"
                  style={{ backgroundColor: THEME.accentPrimary }}
                >
                  Einspielen
                </button>
                <button
                  type="button"
                  aria-label={`Vorlage ${bp.name} löschen`}
                  onClick={() => handleDeleteBlueprint(bp.id, bp.name)}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#181A1B] text-[#94A3B8] hover:text-[#E5A93C] border border-white/10 shrink-0 active:scale-95 transition cursor-pointer"
                >
                  Löschen
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Chronologie & KI-Protokoll ── */}
      {prefs && onUpdatePrefs && (
        <div className="space-y-3">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#94A3B8] px-1 pt-1">
            Chronologie &amp; KI-Protokoll
          </div>

          <ZentraleToggleRow
            title="Änderungs-Chronologie in Einträgen anzeigen"
            description="Zeigt eine zugeklappte Änderungs-Chronologie (Du / KI) in bearbeiteten Aufgaben und Wissenseinträgen."
            checked={prefs.changeHistoryEnabled !== false}
            onToggle={() => {
              const next = !(prefs.changeHistoryEnabled !== false);
              onUpdatePrefs({ changeHistoryEnabled: next });
              onNotify(
                next
                  ? 'Änderungs-Chronologie in Einträgen aktiviert.'
                  : 'Änderungs-Chronologie ausgeblendet.'
              );
            }}
            onLabel="An"
            offLabel="Aus"
            testId="toggle-change-history"
          />

          <ZentraleToggleRow
            title="KI-Protokoll (aiLogs) in der Zentrale einsehbar"
            description="Schaltet eine zugeklappte Einsicht in die lokal protokollierten KI-Aktionen frei."
            checked={prefs.aiLogsViewerEnabled === true}
            onToggle={() => {
              const next = !(prefs.aiLogsViewerEnabled === true);
              onUpdatePrefs({ aiLogsViewerEnabled: next });
              if (!next) {
                setAiLogsOpen(false);
                setConfirmClearLogs(false);
              }
              onNotify(
                next ? 'KI-Protokoll-Einsicht aktiviert.' : 'KI-Protokoll-Einsicht ausgeblendet.'
              );
            }}
            onLabel="An"
            offLabel="Aus"
            tone="honey"
            icon={<History className="w-4 h-4 text-[#E5A93C] shrink-0" />}
            testId="toggle-ai-logs-viewer"
          />

          {prefs.aiLogsViewerEnabled === true && (
            <div
              data-testid="ai-logs-viewer-card"
              className="rounded-2xl bg-[#242930] border border-white/5 overflow-hidden"
            >
              <button
                type="button"
                aria-expanded={aiLogsOpen}
                data-testid="toggle-ai-logs-accordion"
                onClick={() => setAiLogsOpen((v) => !v)}
                className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left active:bg-white/5 transition cursor-pointer"
              >
                <span className="text-xs font-bold text-[#F1F5F9] min-w-0 break-words">
                  KI-Protokoll ({aiLogs.length}{' '}
                  {aiLogs.length === 1 ? 'Eintrag' : 'Einträge'})
                </span>
                {aiLogsOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#94A3B8] shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0" />
                )}
              </button>

              {aiLogsOpen && (
                <div
                  data-testid="ai-logs-viewer-list"
                  className="px-3.5 pb-3.5 pt-2 border-t border-white/5 space-y-2.5"
                >
                  {aiLogs.length === 0 ? (
                    <p className="text-xs text-[#94A3B8]">
                      Noch keine KI-Protokolle vorhanden.
                    </p>
                  ) : (
                    <>
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {aiLogs.slice(0, 30).map((log) => (
                          <div
                            key={log.id}
                            className="p-2.5 rounded-xl bg-[#181A1B] border border-white/5 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="text-xs font-mono text-[#94A3B8]">
                                {log.timestamp}
                              </span>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {(log.engineUsed || log.engine) && (
                                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#242930] text-[#14B8A6] border border-white/5">
                                    {log.engineUsed || log.engine}
                                  </span>
                                )}
                                {log.undone && (
                                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[#E5A93C]/15 text-[#E5A93C] border border-[#E5A93C]/30">
                                    Zurückgenommen
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="text-xs text-[#F1F5F9] leading-snug break-words">
                              {log.summary || log.rawInput}
                            </div>
                            {Array.isArray(log.actions) && log.actions.length > 0 && (
                              <div className="text-xs text-[#94A3B8] leading-snug break-words">
                                {log.actions.map((a) => a.shortCheckableTitle).join(' · ')}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {onClearAiLogs && (
                        <div className="pt-1 flex items-center justify-end gap-2 flex-wrap">
                          {confirmClearLogs ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setConfirmClearLogs(false)}
                                className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-[#94A3B8] hover:text-white bg-[#181A1B] border border-white/10 cursor-pointer"
                              >
                                Abbrechen
                              </button>
                              <button
                                type="button"
                                data-testid="btn-confirm-clear-ai-logs"
                                onClick={() => {
                                  onClearAiLogs();
                                  setConfirmClearLogs(false);
                                }}
                                className="min-h-[44px] px-3.5 rounded-xl text-xs font-bold text-[#111317] cursor-pointer"
                                style={{ backgroundColor: '#E5A93C' }}
                              >
                                Ja, Protokoll leeren
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              data-testid="btn-clear-ai-logs"
                              onClick={() => setConfirmClearLogs(true)}
                              className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold bg-[#181A1B] text-[#E5A93C] border border-[#E5A93C]/30 flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4 shrink-0" />
                              <span>Protokoll leeren</span>
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── App-Werkstatt & Bug-Log (standardmäßig zugeklappt) ── */}
      <div className="space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wider text-[#94A3B8] px-1 pt-1">
          App-Werkstatt &amp; Bug-Log
        </div>

        <div className="rounded-2xl bg-[#242930] border border-white/5 overflow-hidden">
          <button
            type="button"
            aria-expanded={feedbackOpen}
            data-testid="app-feedback-accordion"
            onClick={() => setFeedbackOpen((v) => !v)}
            className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left active:bg-white/5 transition cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Bug className="w-4 h-4 text-[#E5A93C] shrink-0" />
              <span className="text-xs font-bold text-[#F1F5F9] break-words">
                App-Werkstatt &amp; Bug-Log ({openFeedbackCount} offen
                {feedbackEntries.length > openFeedbackCount
                  ? ` · ${feedbackEntries.length} gesamt`
                  : ''}
                )
              </span>
            </div>
            {feedbackOpen ? (
              <ChevronUp className="w-4 h-4 text-[#94A3B8] shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0" />
            )}
          </button>

          {feedbackOpen && (
            <div
              data-testid="app-feedback-panel"
              className="px-3.5 pb-3.5 pt-2.5 border-t border-white/5 space-y-3"
            >
              {/* Kompakter Quick-Eintrag */}
              <div className="space-y-2">
                <div className="flex gap-1.5 flex-wrap">
                  {(
                    [
                      { id: 'bug', label: 'Bug' },
                      { id: 'idea', label: 'Idee' },
                      { id: 'ux', label: 'UX' }
                    ] as const
                  ).map((cat) => (
                    <button
                      type="button"
                      key={cat.id}
                      onClick={() => setNewFeedbackCategory(cat.id)}
                      className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        newFeedbackCategory === cat.id
                          ? 'bg-[#E5A93C]/20 border-[#E5A93C] text-[#E5A93C]'
                          : 'bg-[#181A1B] border-white/10 text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    data-testid="input-app-feedback-title"
                    value={newFeedbackTitle}
                    onChange={(e) => setNewFeedbackTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newFeedbackTitle.trim()) {
                        handleAddFeedbackManual();
                      }
                    }}
                    placeholder="App-Bug, UX-Wunsch oder Idee notieren..."
                    className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-xl text-xs bg-[#181A1B] text-white border border-white/10"
                  />
                  <button
                    type="button"
                    data-testid="btn-add-app-feedback"
                    disabled={!newFeedbackTitle.trim()}
                    onClick={handleAddFeedbackManual}
                    className="min-h-[44px] min-w-[44px] px-3.5 py-1.5 rounded-xl text-xs font-bold text-white flex items-center justify-center active:scale-95 transition shrink-0 cursor-pointer disabled:opacity-40"
                    style={{ backgroundColor: THEME.accentPrimary }}
                    aria-label="App-Feedback hinzufügen"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Export & Erledigte leeren */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="btn-copy-feedback-markdown"
                  onClick={() => void handleCopyFeedbackMarkdown()}
                  className="flex-1 min-w-[160px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#181A1B] text-[#14B8A6] border border-[#14B8A6]/40 flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                >
                  <Copy className="w-4 h-4 shrink-0" />
                  <span>Report als Markdown kopieren</span>
                </button>
                <button
                  type="button"
                  data-testid="btn-clear-done-feedback"
                  disabled={doneFeedbackCount === 0}
                  onClick={() => {
                    updateFeedbackEntries(feedbackEntries.filter((e) => e.status !== 'done'));
                    onNotify('Erledigte Feedback-Einträge geleert.');
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#181A1B] text-[#E5A93C] border border-[#E5A93C]/30 flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer disabled:opacity-40"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>Erledigte leeren</span>
                </button>
              </div>

              {/* Liste der Feedback-Einträge */}
              {feedbackEntries.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">
                  Noch keine App-Werkstatt-Einträge. Per Sprache z. B. „App-Bug: …“ einsprechen.
                </p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {feedbackEntries.map((entry) => {
                    const isDone = entry.status === 'done';
                    return (
                      <div
                        key={entry.id}
                        data-testid={`app-feedback-item-${entry.id}`}
                        className={`p-2.5 rounded-xl bg-[#181A1B] border border-white/5 space-y-1.5 ${
                          isDone ? 'opacity-55' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            data-testid={`btn-toggle-feedback-${entry.id}`}
                            aria-label={isDone ? 'Als offen markieren' : 'Als erledigt markieren'}
                            onClick={() => {
                              updateFeedbackEntries(
                                feedbackEntries.map((it) =>
                                  it.id === entry.id
                                    ? { ...it, status: isDone ? 'open' : 'done' }
                                    : it
                                )
                              );
                            }}
                            className={`min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 shrink-0 cursor-pointer transition ${
                              isDone
                                ? 'bg-[#14B8A6]/15 border-[#14B8A6]/40 text-[#14B8A6]'
                                : 'bg-[#242930] border-white/10 text-[#94A3B8] hover:text-white'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>{isDone ? 'Erledigt' : 'Offen'}</span>
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                                  entry.category === 'bug'
                                    ? 'bg-[#E5A93C]/15 text-[#E5A93C]'
                                    : 'bg-[#14B8A6]/15 text-[#14B8A6]'
                                }`}
                              >
                                {entry.category.toUpperCase()}
                              </span>
                              <span
                                className={`text-xs font-semibold text-[#F1F5F9] break-words ${
                                  isDone ? 'line-through text-[#94A3B8]' : ''
                                }`}
                              >
                                {entry.title}
                              </span>
                            </div>
                            {entry.details && entry.details !== entry.title && (
                              <p className="text-xs text-[#94A3B8] mt-1 leading-snug break-words">
                                {entry.details}
                              </p>
                            )}
                            <div className="text-xs font-mono text-[#94A3B8]/80 mt-1 break-all">
                              {entry.screen} · {entry.projectName} · {entry.buildCommit} ·{' '}
                              {entry.createdAt}
                            </div>
                          </div>

                          <button
                            type="button"
                            data-testid={`btn-delete-feedback-${entry.id}`}
                            aria-label={`Eintrag ${entry.title} löschen`}
                            onClick={() => {
                              updateFeedbackEntries(
                                feedbackEntries.filter((it) => it.id !== entry.id)
                              );
                              onNotify('App-Feedback gelöscht.');
                            }}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#E5A93C] shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── BYOK & Open-Source-Starter ── */}
      {prefs && onUpdatePrefs && (
        <div className="space-y-3">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#94A3B8] px-1 pt-1">
            BYOK &amp; Open-Source-Starter
          </div>

          <ZentraleToggleRow
            title="BYOK-Starter & Erststart-Assistent anzeigen"
            description="Blendet den 3-Schritte-Assistenten, den neutralen Starter-Export und den Profil-Wechsel ein."
            checked={prefs.byokStarterToolsEnabled !== false}
            onToggle={() => {
              const next = !(prefs.byokStarterToolsEnabled !== false);
              onUpdatePrefs({ byokStarterToolsEnabled: next });
              if (!next) {
                setConfirmNeutralSwitch(false);
              }
              onNotify(
                next
                  ? 'BYOK-Starter & Erststart-Werkzeuge eingeblendet.'
                  : 'BYOK-Starter & Erststart-Werkzeuge ausgeblendet.'
              );
            }}
            onLabel="An"
            offLabel="Aus"
            tone="honey"
            icon={<Sparkles className="w-4 h-4 text-[#E5A93C] shrink-0" />}
            testId="toggle-byok-starter"
          />

          {prefs.byokStarterToolsEnabled !== false && (
            <div
              data-testid="byok-starter-drawer"
              className="p-3.5 rounded-2xl bg-[#242930] border border-white/5 space-y-2.5"
            >
              <div className="flex flex-wrap gap-2">
                {onOpenByokOnboarding && (
                  <button
                    type="button"
                    data-testid="btn-open-byok-onboarding"
                    onClick={onOpenByokOnboarding}
                    className="flex-1 min-w-[170px] min-h-[44px] py-2 px-3 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer bandit-pressable"
                    style={{ backgroundColor: THEME.accentPrimary }}
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>Erststart-Assistent öffnen</span>
                  </button>
                )}

                {onExportNeutralStarterJson && (
                  <button
                    type="button"
                    data-testid="btn-export-neutral-starter"
                    onClick={onExportNeutralStarterJson}
                    className="flex-1 min-w-[170px] min-h-[44px] py-2 px-3 rounded-xl text-xs font-semibold bg-[#181A1B] text-[#F1F5F9] border border-white/10 flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer bandit-pressable"
                  >
                    <Download className="w-4 h-4 text-[#14B8A6] shrink-0" />
                    <span>Neutrale Starter-JSON exportieren</span>
                  </button>
                )}
              </div>

              {onSwitchToNeutralStarter && (
                <div className="pt-0.5">
                  {!confirmNeutralSwitch ? (
                    <button
                      type="button"
                      data-testid="btn-switch-neutral-starter"
                      onClick={() => setConfirmNeutralSwitch(true)}
                      className="w-full min-h-[44px] py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer bandit-pressable"
                      style={{
                        backgroundColor: '#181A1B',
                        color: '#E5A93C',
                        borderColor: 'rgba(229,169,60,0.35)'
                      }}
                    >
                      <RefreshCw className="w-4 h-4 shrink-0" />
                      <span>Auf neutrales Starter-Profil wechseln</span>
                    </button>
                  ) : (
                    <div
                      role="alert"
                      data-testid="confirm-neutral-starter-alert"
                      className="p-3 rounded-2xl border border-[#E5A93C]/40 bg-[#E5A93C]/10 space-y-2.5 animate-fadeIn"
                    >
                      <div className="text-xs font-semibold text-[#E5A93C] leading-snug break-words">
                        Ersetzt alle aktuellen Projekte durch das neutrale Starter-Profil (Arbeit &amp; Privat) – wirklich ausführen?
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          data-testid="btn-cancel-neutral-switch"
                          onClick={() => setConfirmNeutralSwitch(false)}
                          className="flex-1 min-w-[110px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold bg-[#181A1B] text-[#F1F5F9] border border-white/15 active:scale-95 transition cursor-pointer"
                        >
                          Abbrechen
                        </button>
                        <button
                          type="button"
                          data-testid="btn-confirm-neutral-switch"
                          onClick={() => {
                            setConfirmNeutralSwitch(false);
                            onSwitchToNeutralStarter();
                          }}
                          className="flex-1 min-w-[130px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold bg-[#E5A93C] text-[#111317] active:scale-95 transition cursor-pointer"
                        >
                          Ja, wechseln
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </ZentraleAccordion>
  );
};
