import React, { useEffect, useState } from 'react';
import { Cloud, Download, Loader2, Upload } from 'lucide-react';
import { AppStateSnapshot } from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import {
  CloudSyncConfig,
  loadCloudConfig,
  markCloudSynced,
  pullStateFromCloud,
  pushStateToCloud,
  saveCloudConfig
} from '../../services/cloudSyncAndPush';
import { ConfirmReplaceBox, ZentraleToggleRow } from './ZentralePrimitives';

interface CloudSyncPanelProps {
  fullState?: AppStateSnapshot;
  onReplaceFullStateFromCloud?: (snapshot: AppStateSnapshot) => Promise<boolean>;
  onNotify: (msg: string) => void;
  accentColor?: string;
}

/**
 * Geteilte Cloud-Sync-Komponente für Zentrale Bereich 5 und DeepResearchAndAuditModal.
 */
export const CloudSyncPanel: React.FC<CloudSyncPanelProps> = ({
  fullState,
  onReplaceFullStateFromCloud,
  onNotify,
  accentColor = DESIGN_TOKENS.neptune.base
}) => {
  const [cloudCfg, setCloudCfg] = useState<CloudSyncConfig>(loadCloudConfig);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [pushConflict, setPushConflict] = useState<string | null>(null);
  const [pendingPull, setPendingPull] = useState<{
    snapshot: AppStateSnapshot;
    remoteUpdatedAt?: string;
  } | null>(null);

  const runPush = async (force: boolean) => {
    if (!fullState) {
      onNotify('Kein Status zum Senden vorhanden.');
      return;
    }
    setPushConflict(null);
    setPendingPull(null);
    setIsSyncingCloud(true);
    const res = await pushStateToCloud(fullState, { force });
    setIsSyncingCloud(false);
    setCloudCfg(loadCloudConfig());
    if (res.conflict) setPushConflict(res.message);
    else onNotify(res.message);
  };

  const applyPull = async () => {
    if (!pendingPull || !onReplaceFullStateFromCloud) return;
    const pulled = pendingPull;
    setPendingPull(null);
    if (await onReplaceFullStateFromCloud(pulled.snapshot)) {
      markCloudSynced(pulled.remoteUpdatedAt);
    }
  };

  useEffect(() => {
    const onConfigUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<CloudSyncConfig>).detail;
      if (detail) {
        setCloudCfg(detail);
      } else {
        setCloudCfg(loadCloudConfig());
      }
    };
    window.addEventListener('banditos:cloud-config-updated', onConfigUpdated);
    return () => window.removeEventListener('banditos:cloud-config-updated', onConfigUpdated);
  }, []);

  return (
    <div className="p-3.5 rounded-2xl bg-[#252A34] border border-white/[0.07] space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="text-sm font-semibold text-[#F1F5F9] flex items-center gap-2 min-w-0">
          <Cloud className="w-4 h-4 text-[#3B8B9E] shrink-0" />
          <span className="break-words">Echtzeit-Cloud-Sync (Galaxy Z Flip 7 &lt;-&gt; PC)</span>
        </div>
        <button
          type="button"
          onClick={() => {
            const next = {
              ...cloudCfg,
              enabled: !cloudCfg.enabled,
              autoSyncOnChange: !cloudCfg.enabled
            };
            setCloudCfg(next);
            saveCloudConfig(next);
            onNotify(next.enabled ? 'Cloud-Sync aktiviert.' : 'Cloud-Sync deaktiviert.');
          }}
          className="min-h-[44px] px-3.5 py-1.5 rounded-xl text-xs font-bold text-white border active:scale-95 transition cursor-pointer shrink-0"
          style={{
            backgroundColor: cloudCfg.enabled
              ? DESIGN_TOKENS.toggleSage
              : DESIGN_TOKENS.toggleOff,
            borderColor: cloudCfg.enabled
              ? 'rgba(52, 211, 153, 0.55)'
              : 'rgba(255, 255, 255, 0.1)'
          }}
        >
          {cloudCfg.enabled ? 'Aktiv' : 'Aus'}
        </button>
      </div>

      <div className="space-y-2">
        <div className="space-y-1">
          <label className="text-xs text-[#94A3B8] block">Cloud-Endpunkt REST-URL:</label>
          <input
            type="text"
            value={cloudCfg.endpointUrl}
            onChange={(e) => {
              const next = { ...cloudCfg, endpointUrl: e.target.value };
              setCloudCfg(next);
              saveCloudConfig(next);
            }}
            placeholder="https://sync.example.com/api/v1/sync oder Firebase .json"
            className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs tabular-nums bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs text-[#94A3B8] block">Cloud API-Key / Auth-Token (optional):</label>
          <input
            type="password"
            value={cloudCfg.apiKeyOrToken}
            onChange={(e) => {
              const next = { ...cloudCfg, apiKeyOrToken: e.target.value };
              setCloudCfg(next);
              saveCloudConfig(next);
            }}
            placeholder="ws_bandit_geheim oder Bearer-Token..."
            className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs tabular-nums bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
          />
        </div>

        <ZentraleToggleRow
          title="Änderungen von selbst hochladen"
          description="Lädt geänderte Projekte kurz nach jeder Änderung hoch, wenn die Cloud eingerichtet ist."
          checked={cloudCfg.autoSyncOnChange}
          onToggle={() => {
            const next = { ...cloudCfg, autoSyncOnChange: !cloudCfg.autoSyncOnChange };
            setCloudCfg(next);
            saveCloudConfig(next);
            onNotify(
              next.autoSyncOnChange
                ? 'Automatischer Cloud-Sync bei Änderungen aktiviert.'
                : 'Automatischer Cloud-Sync deaktiviert.'
            );
          }}
          onLabel="An"
          offLabel="Aus"
          testId="toggle-auto-sync-on-change"
          containerClassName="p-3 rounded-xl bg-[#14171D] border border-white/[0.07]"
        />
      </div>

      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          disabled={isSyncingCloud}
          onClick={() => void runPush(false)}
          className="min-h-[44px] min-w-0 py-2.5 px-2.5 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
          style={{ backgroundColor: accentColor }}
        >
          {isSyncingCloud ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <Upload className="w-4 h-4 shrink-0" />
          )}
          <span className="break-words">Jetzt hochladen</span>
        </button>

        <button
          type="button"
          disabled={isSyncingCloud}
          onClick={async () => {
            setPushConflict(null);
            setPendingPull(null);
            setIsSyncingCloud(true);
            const res = await pullStateFromCloud();
            setIsSyncingCloud(false);
            if (res.ok && res.snapshot) {
              setPendingPull({ snapshot: res.snapshot, remoteUpdatedAt: res.remoteUpdatedAt });
            } else {
              onNotify(res.message);
            }
          }}
          className="min-h-[44px] min-w-0 py-2.5 px-2.5 rounded-xl text-xs font-bold bg-[#14171D] text-[#3B8B9E] border border-[#3B8B9E]/45 flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
        >
          {isSyncingCloud ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <Download className="w-4 h-4 shrink-0" />
          )}
          <span className="break-words">Jetzt herunterladen</span>
        </button>
      </div>

      {pushConflict && (
        <ConfirmReplaceBox
          testId="cloud-push-conflict"
          text={`${pushConflict} Trotzdem mit dem Stand dieses Geräts überschreiben?`}
          confirmLabel="Cloud überschreiben"
          onConfirm={() => void runPush(true)}
          onCancel={() => setPushConflict(null)}
        />
      )}

      {pendingPull && (
        <ConfirmReplaceBox
          testId="cloud-pull-confirm"
          text={`Cloud-Stand${
            pendingPull.remoteUpdatedAt
              ? ` vom ${new Date(pendingPull.remoteUpdatedAt).toLocaleString('de-DE')}`
              : ''
          } mit ${pendingPull.snapshot.projects.length} Projekten gefunden. Er ersetzt alle ${
            fullState?.projects.length ?? 0
          } Projekte auf diesem Gerät.`}
          confirmLabel="Ja, ersetzen"
          onConfirm={() => void applyPull()}
          onCancel={() => setPendingPull(null)}
        />
      )}

      <div className="text-xs text-[#94A3B8] leading-relaxed">
        API-Keys bleiben auf diesem Gerät und werden nicht hochgeladen.
      </div>

      {cloudCfg.lastSyncedAt && (
        <div className="text-xs text-[#94A3B8] text-center tabular-nums pt-1 break-words">
          Zuletzt synchronisiert: {cloudCfg.lastSyncedAt}
        </div>
      )}
    </div>
  );
};
