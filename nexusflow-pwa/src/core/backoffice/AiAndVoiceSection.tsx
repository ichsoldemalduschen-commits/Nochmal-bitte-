import React, { useState } from 'react';
import {
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Key,
  Loader2,
  MessageSquare,
  Moon,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
  WifiOff,
  Wrench,
  Zap
} from 'lucide-react';
import {
  AiVoiceSettings,
  BanditUserPreferences,
  CompanionOperatingMode,
  CompanionRule,
  THEME,
  ThinkingDepth,
  VoiceProvider
} from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { getActiveBrandMeta } from '../../config/brandConfig';
import {
  getPreferredModelMode,
  setPreferredModelMode,
  stopAllSpeech,
  testGeminiApiKey,
  testGiselaVoice
} from '../../services/aiRouter';
import {
  getActiveAiMode,
  getAutoModeDetection,
  getAzureSpeechKey,
  getAzureSpeechRegion,
  getContinuousListening,
  getTtsEnabled,
  getVoiceProvider,
  loadCompanionRules,
  saveActiveAiMode,
  saveAutoModeDetection,
  saveAzureSpeechKey,
  saveAzureSpeechRegion,
  saveCompanionRules,
  saveContinuousListening,
  saveTtsEnabled,
  saveVoiceProvider
} from '../../services/storage';
import { ZentraleAccordion, ZentraleToggleRow } from './ZentralePrimitives';

interface AiAndVoiceSectionProps {
  isOpen: boolean;
  onToggle: () => void;
  userApiKey: string;
  onChangeApiKey: (key: string) => void;
  aiVoiceSettings?: AiVoiceSettings;
  onUpdateAiVoiceSettings?: (patch: Partial<AiVoiceSettings>) => void;
  prefs: BanditUserPreferences;
  onUpdatePrefs: (patch: Partial<BanditUserPreferences>) => void;
  companionRules?: CompanionRule[];
  onUpdateCompanionRules?: (rules: CompanionRule[]) => void;
  onNotify: (msg: string) => void;
}

/**
 * Bereich 3 der Zentrale: Gemini API-Key, Modellwahl, KI-Antwortstil, Quick-Commands & Azure-Stimme „Gisela“.
 */
export const AiAndVoiceSection: React.FC<AiAndVoiceSectionProps> = ({
  isOpen,
  onToggle,
  userApiKey,
  onChangeApiKey,
  aiVoiceSettings,
  onUpdateAiVoiceSettings,
  prefs,
  onUpdatePrefs,
  companionRules: companionRulesProp,
  onUpdateCompanionRules,
  onNotify
}) => {
  const brandMeta = getActiveBrandMeta(prefs.starterProfile);
  const companionName = brandMeta.companionName;
  const companionGenitive = companionName.endsWith('s') ? companionName : `${companionName}s`;

  const currentAiSettings: AiVoiceSettings = aiVoiceSettings || {
    ttsEnabled: getTtsEnabled(),
    voiceProvider: getVoiceProvider(),
    azureSpeechKey: getAzureSpeechKey(),
    azureSpeechRegion: getAzureSpeechRegion(),
    preferredModelMode: getPreferredModelMode(),
    activeAiMode: getActiveAiMode(),
    continuousListening: getContinuousListening(),
    autoModeDetection: getAutoModeDetection()
  };

  const onUpdateAiSettings = (patch: Partial<AiVoiceSettings>) => {
    if (patch.ttsEnabled === false) {
      stopAllSpeech();
    }
    if (onUpdateAiVoiceSettings) {
      onUpdateAiVoiceSettings(patch);
      return;
    }
    if (patch.ttsEnabled !== undefined) saveTtsEnabled(patch.ttsEnabled);
    if (patch.voiceProvider !== undefined) saveVoiceProvider(patch.voiceProvider);
    if (patch.azureSpeechKey !== undefined) saveAzureSpeechKey(patch.azureSpeechKey);
    if (patch.azureSpeechRegion !== undefined) saveAzureSpeechRegion(patch.azureSpeechRegion);
    if (patch.preferredModelMode !== undefined) setPreferredModelMode(patch.preferredModelMode);
    if (patch.activeAiMode !== undefined) saveActiveAiMode(patch.activeAiMode);
    if (patch.continuousListening !== undefined)
      saveContinuousListening(patch.continuousListening);
    if (patch.autoModeDetection !== undefined) saveAutoModeDetection(patch.autoModeDetection);
  };
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [apiTestStatus, setApiTestStatus] = useState<{
    loading: boolean;
    ok?: boolean;
    text?: string;
  }>({ loading: false });
  const [giselaTesting, setGiselaTesting] = useState(false);
  const [giselaTestStatus, setGiselaTestStatus] = useState<{
    ok: boolean;
    engine: 'azure-gisela' | 'browser-fallback';
    message: string;
  } | null>(null);
  const [newQuickCmd, setNewQuickCmd] = useState('');
  const [advancedFallbackOpen, setAdvancedFallbackOpen] = useState(false);
  const [companionRulesOpen, setCompanionRulesOpen] = useState(false);
  const [localRules, setLocalRules] = useState<CompanionRule[]>(loadCompanionRules);
  const [newRuleText, setNewRuleText] = useState('');
  const [newRuleScope, setNewRuleScope] = useState<CompanionRule['scope']>('always');
  const currentDepth: ThinkingDepth = prefs.defaultThinkingDepth || 'standard';
  const currentOperatingMode: CompanionOperatingMode = prefs.companionMode || 'workshop';
  const companionRules = companionRulesProp ?? localRules;
  const updateRules = (next: CompanionRule[]) => {
    if (onUpdateCompanionRules) {
      onUpdateCompanionRules(next);
    } else {
      setLocalRules(next);
      void saveCompanionRules(next);
    }
  };

  const parsedQuietMs = prefs.quietUntilIso ? Date.parse(prefs.quietUntilIso) : NaN;
  const isQuietActive = Number.isFinite(parsedQuietMs) && Date.now() < parsedQuietMs;
  const quietTimeLabel = isQuietActive
    ? new Date(parsedQuietMs).toLocaleTimeString('de-DE', {
        hour: '2-digit',
        minute: '2-digit'
      })
    : '';

  const SCOPE_LABELS: Record<CompanionRule['scope'], string> = {
    always: 'Immer',
    workshop: 'Werkstatt',
    drive: 'Antrieb',
    feierabend: 'Feierabend'
  };

  const handleTestKey = async () => {
    setApiTestStatus({ loading: true });
    const res = await testGeminiApiKey(userApiKey);
    if (res.availableModels) setAvailableModels(res.availableModels);
    setApiTestStatus({ loading: false, ok: res.ok, text: res.message });
  };

  const handleTestGiselaVoice = async () => {
    setGiselaTesting(true);
    setGiselaTestStatus(null);
    try {
      const res = await testGiselaVoice(
        currentAiSettings.azureSpeechKey,
        currentAiSettings.azureSpeechRegion
      );
      setGiselaTestStatus(res);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Unbekannt';
      setGiselaTestStatus({
        ok: false,
        engine: 'browser-fallback',
        message: `Fehler beim Test: ${msg}`
      });
    } finally {
      setGiselaTesting(false);
    }
  };

  const statusText = !currentAiSettings.ttsEnabled
    ? 'Stumm'
    : currentAiSettings.voiceProvider === 'azure-gisela'
      ? companionName
      : 'Browser';

  return (
    <ZentraleAccordion
      number={3}
      title={`KI & Stimme „${companionName}"`}
      subtitle="Gemini API-Key, Modellwahl, KI-Stil & Azure Neural TTS"
      statusText={statusText}
      icon={<Key className="w-[18px] h-[18px] text-[#3B8B9E]" />}
      isOpen={isOpen}
      onToggle={onToggle}
    >
      {/* Gemini API-Key & Modell */}
      <div className="space-y-3">
        <input
          type="password"
          value={userApiKey}
          onChange={(e) => onChangeApiKey(e.target.value)}
          placeholder="Gemini API-Key eintragen (AIzaSy...)"
          className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-mono bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
        />

        {/* Primäre Auswahl: 3-Stufen-Denktiefe */}
        <div className="space-y-1.5">
          <label className="text-xs text-[#94A3B8] block font-medium">
            Standard-Denktiefe im Begleiter:
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                {
                  id: 'blitz',
                  label: 'Blitz',
                  sub: 'Tempo · Listen',
                  icon: Zap
                },
                {
                  id: 'standard',
                  label: 'Standard',
                  sub: 'Alltags-Dialog',
                  icon: MessageSquare
                },
                {
                  id: 'deep',
                  label: 'Tief',
                  sub: 'Pro · Analyse',
                  icon: Brain
                }
              ] as const
            ).map(({ id, label, sub, icon: Icon }) => {
              const isSelected = currentDepth === id;
              return (
                <button
                  type="button"
                  key={id}
                  data-testid={`thinking-depth-${id}`}
                  onClick={() => {
                    onUpdatePrefs({ defaultThinkingDepth: id });
                    onUpdateAiSettings({ activeAiMode: id === 'deep' ? 'research' : 'flash' });
                    onNotify(
                      id === 'blitz'
                        ? 'Denktiefe auf ⚡ Blitz gesetzt.'
                        : id === 'deep'
                          ? 'Denktiefe auf 🧠 Tief gesetzt.'
                          : 'Denktiefe auf 💬 Standard gesetzt.'
                    );
                  }}
                  className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-bold border flex flex-col items-center justify-center gap-0.5 transition active:scale-95 cursor-pointer ${
                    isSelected
                      ? id === 'deep'
                        ? 'bg-[#163A44] text-[#F1F5F9] border-[#3B8B9E]'
                        : id === 'blitz'
                          ? 'bg-[#E5A93C]/20 text-[#E5A93C] border-[#E5A93C]/70'
                          : 'bg-[#1C2028] text-white border-[#3B8B9E]/60'
                      : 'bg-[#14171D] text-[#94A3B8] border-white/10 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </div>
                  <span className="text-xs font-normal opacity-80 leading-tight">{sub}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Standardmäßig zugeklappter Unterbereich: Erweitert: Modell-Fallback */}
        <div className="rounded-2xl bg-[#14171D] border border-white/[0.07] overflow-hidden">
          <button
            type="button"
            aria-expanded={advancedFallbackOpen}
            data-testid="toggle-advanced-model-fallback"
            onClick={() => setAdvancedFallbackOpen((v) => !v)}
            className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-semibold text-[#94A3B8] hover:text-white transition cursor-pointer"
          >
            <span className="break-words">Erweitert: Modell-Fallback</span>
            {advancedFallbackOpen ? (
              <ChevronUp className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0" />
            )}
          </button>

          {advancedFallbackOpen && (
            <div
              data-testid="advanced-model-fallback-panel"
              className="px-3.5 pb-3.5 pt-2 border-t border-white/5 space-y-2.5"
            >
              <select
                value={currentAiSettings.preferredModelMode}
                onChange={(e) => {
                  const nextMode = e.target.value;
                  const patch: Partial<AiVoiceSettings> = { preferredModelMode: nextMode };
                  if (nextMode === 'ALWAYS_PRO') patch.activeAiMode = 'research';
                  else if (nextMode === 'ALWAYS_FLASH') patch.activeAiMode = 'flash';
                  onUpdateAiSettings(patch);
                }}
                aria-label="Intelligenz-Modus wählen"
                className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs bg-[#252A34] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
              >
                <option value="SMART_PRO">
                  Smart-Mix (Flash für Sortierung + Höchstes Pro-Modell für Fragen/Fotos)
                </option>
                <option value="ALWAYS_PRO">
                  Immer höchstes Pro-Modell nutzen (Maximale Intelligenz)
                </option>
                <option value="ALWAYS_FLASH">
                  Immer Flash nutzen (Maximale Geschwindigkeit)
                </option>
                {availableModels.map((m) => (
                  <option key={m} value={m}>
                    Direktwahl: {m}
                  </option>
                ))}
              </select>
              <p className="text-xs text-[#94A3B8] leading-snug">
                Die 3-Stufen-Denktiefe steuert Modellwahl und Kontextgröße direkt; hier nur Fallback- oder Direktmodell-Vorgabe anpassen.
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={apiTestStatus.loading}
          onClick={handleTestKey}
          className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-white border border-[#3B8B9E]/40 flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer"
          style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
        >
          {apiTestStatus.loading ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>Verbindung testen &amp; Modelle laden</span>
        </button>

        {apiTestStatus.text && (
          <div
            className={`p-3 rounded-2xl text-xs border break-words ${
              apiTestStatus.ok
                ? 'bg-[#2E9E6B]/12 border-[#34D399]/35 text-[#34D399]'
                : 'bg-[#E5A93C]/10 border-[#E5A93C]/30 text-[#E5A93C]'
            }`}
          >
            {apiTestStatus.text}
          </div>
        )}
      </div>

      {/* Persönlicher KI-Antwortstil & Quick-Commands (umgezogen aus Bereich 2) */}
      <div className="p-3.5 rounded-2xl bg-[#252A34] border border-white/[0.07] space-y-3">
        <div className="space-y-1.5">
          <label className="text-xs text-[#94A3B8] block font-medium">
            Persönlicher KI-Antwortstil:
          </label>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'short', label: 'Kommando-Kurz' },
              { id: 'partner', label: 'Fach-Partner' },
              { id: 'coach', label: 'Fokus-Coach' }
            ].map((t) => (
              <button
                type="button"
                key={t.id}
                onClick={() =>
                  onUpdatePrefs({ aiTone: t.id as BanditUserPreferences['aiTone'] })
                }
                className={`flex-1 min-w-[100px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
                  prefs.aiTone === t.id
                    ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                    : 'bg-[#14171D] text-[#94A3B8] border-white/10 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 pt-1 border-t border-white/[0.06]">
          <label className="text-xs text-[#94A3B8] block font-medium">
            Eigene 1-Tipp-Schnellbefehle im KI-Fenster:
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={newQuickCmd}
              onChange={(e) => setNewQuickCmd(e.target.value)}
              placeholder="Neuer Schnellbefehl..."
              className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-xl text-xs bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
            />
            <button
              type="button"
              onClick={() => {
                if (!newQuickCmd.trim()) return;
                onUpdatePrefs({
                  quickCommands: [...prefs.quickCommands, newQuickCmd.trim()]
                });
                setNewQuickCmd('');
              }}
              className="min-h-[44px] min-w-[44px] px-3.5 py-1.5 rounded-xl text-xs font-bold text-white border border-[#3B8B9E]/40 flex items-center justify-center active:scale-95 transition shrink-0 cursor-pointer"
              style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
              aria-label="Schnellbefehl hinzufügen"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-1">
            {prefs.quickCommands.map((cmd, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-xl bg-[#14171D] border border-white/[0.07] flex items-center justify-between gap-2 text-xs text-[#F1F5F9]"
              >
                <span className="min-w-0 flex-1 break-words">{cmd}</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePrefs({
                      quickCommands: prefs.quickCommands.filter((_, i) => i !== idx)
                    })
                  }
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#94A3B8] hover:text-[#EF4444] shrink-0 cursor-pointer"
                  aria-label="Löschen"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* STIMME GISELA (AZURE NEURAL TTS) */}
      <div className="p-3.5 rounded-2xl bg-[#252A34] border border-white/[0.07] space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="text-sm font-semibold text-[#F1F5F9] flex items-center gap-2 min-w-0">
            <Volume2 className="w-4 h-4 text-[#3B8B9E] shrink-0" />
            <span className="break-words">Stimme „{companionName}" (Microsoft Azure Neural TTS)</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={currentAiSettings.ttsEnabled}
            aria-label="Sprachausgabe umschalten"
            onClick={() => {
              const nextTts = !currentAiSettings.ttsEnabled;
              onUpdateAiSettings({ ttsEnabled: nextTts });
              onNotify(nextTts ? 'Sprachausgabe aktiviert.' : 'Sprachausgabe stummgeschaltet.');
            }}
            className={`min-h-[44px] px-3.5 py-1.5 rounded-xl text-xs font-bold border transition shrink-0 active:scale-95 cursor-pointer ${
              currentAiSettings.ttsEnabled
                ? 'bg-[#2E9E6B] text-white border-[#34D399]/60'
                : 'bg-[#2C3340] text-[#CBD5E1] border-white/10'
            }`}
          >
            {currentAiSettings.ttsEnabled ? 'Stimme An' : 'Stumm'}
          </button>
        </div>

        <div className="space-y-1">
          <label className="text-xs text-[#94A3B8] block font-medium">
            Aktive Stimme / TTS-Provider:
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'azure-gisela', label: `${companionName} (Azure Neural)` },
                { id: 'browser', label: 'Browser-Stimme' }
              ] as Array<{ id: VoiceProvider; label: string }>
            ).map((opt) => (
              <button
                type="button"
                key={opt.id}
                onClick={() => {
                  onUpdateAiSettings({ voiceProvider: opt.id });
                  onNotify(
                    opt.id === 'azure-gisela'
                      ? `Stimme auf ${companionName} (Azure Neural) gesetzt.`
                      : 'Stimme auf Browser-Sprachausgabe gesetzt.'
                  );
                }}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
                  currentAiSettings.voiceProvider === opt.id
                    ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                    : 'bg-[#14171D] text-[#94A3B8] border-white/10 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <input
            type="password"
            value={currentAiSettings.azureSpeechKey}
            onChange={(e) => onUpdateAiSettings({ azureSpeechKey: e.target.value })}
            placeholder="Azure Speech API-Key (optional)..."
            className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-mono bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
          />
          <input
            type="text"
            value={currentAiSettings.azureSpeechRegion}
            onChange={(e) => onUpdateAiSettings({ azureSpeechRegion: e.target.value })}
            placeholder="Azure Region (z. B. germanywestcentral oder westeurope)"
            className="w-full min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
          />
          <button
            type="button"
            disabled={giselaTesting}
            onClick={handleTestGiselaVoice}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-white border border-[#3B8B9E]/40 flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer"
            style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
          >
            {giselaTesting ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Volume2 className="w-4 h-4 shrink-0" />
            )}
            <span>Stimme {companionName} testen</span>
          </button>
          {giselaTestStatus && (
            <div
              className={`p-3 rounded-2xl text-xs border break-words ${
                giselaTestStatus.engine === 'azure-gisela'
                  ? 'bg-[#2E9E6B]/12 border-[#34D399]/35 text-[#34D399]'
                  : 'bg-[#E5A93C]/10 border-[#E5A93C]/30 text-[#E5A93C]'
              }`}
            >
              {giselaTestStatus.message}
            </div>
          )}
        </div>

        {/* Durchgehendes Gespräch */}
        <div className="pt-2 border-t border-white/5">
          <ZentraleToggleRow
            title="Durchgehendes Gespräch (Auto-Re-Listen)"
            description={`Hört nach ${companionGenitive} Antwort automatisch wieder zu (Stopp per „Danke, reicht“)`}
            checked={!!currentAiSettings.continuousListening}
            onToggle={() => {
              const next = !currentAiSettings.continuousListening;
              onUpdateAiSettings({ continuousListening: next });
              onNotify(
                next
                  ? 'Durchgehendes Gespräch (Auto-Re-Listen) aktiviert.'
                  : 'Durchgehendes Gespräch deaktiviert.'
              );
            }}
            onLabel="Aktiv"
            offLabel="Aus"
            ariaLabel="Durchgehendes Gespräch umschalten"
            containerClassName="py-1"
          />
        </div>

        {/* Automatische Gesprächsmodus-Erkennung */}
        <div className="pt-2 border-t border-white/5">
          <ZentraleToggleRow
            title="Automatische Gesprächsmodus-Erkennung (Quick / Sammel / Dialog)"
            description="Passt Denkpause (2,0s / 3,5s / 5,5s) und Nachhören unsichtbar an"
            checked={currentAiSettings.autoModeDetection !== false}
            onToggle={() => {
              const next = !(currentAiSettings.autoModeDetection !== false);
              onUpdateAiSettings({ autoModeDetection: next });
              onNotify(
                next
                  ? 'Automatische Gesprächsmodus-Erkennung aktiviert.'
                  : 'Automatische Gesprächsmodus-Erkennung deaktiviert (5,5s Standard-Puffer).'
              );
            }}
            onLabel="Aktiv"
            offLabel="Aus"
            ariaLabel="Automatische Gesprächsmodus-Erkennung umschalten"
            testId="toggle-auto-mode-detection"
            containerClassName="py-1"
          />
        </div>

        {/* Offline-Audio-Puffer (Funkloch-Memo) */}
        <div className="pt-2 border-t border-white/5">
          <ZentraleToggleRow
            title="Offline-Audio-Puffer (Funkloch-Memo)"
            description="Speichert Sprachmemos bei fehlendem Netz lokal in IndexedDB zur späteren Auswertung."
            checked={prefs.offlineAudioBufferEnabled !== false}
            onToggle={() => {
              const next = !(prefs.offlineAudioBufferEnabled !== false);
              onUpdatePrefs({ offlineAudioBufferEnabled: next });
              onNotify(
                next
                  ? 'Offline-Audio-Puffer (Funkloch-Memo) aktiviert.'
                  : 'Offline-Audio-Puffer ausgeblendet.'
              );
            }}
            onLabel="An"
            offLabel="Aus"
            icon={<WifiOff className="w-4 h-4 text-[#E5A93C] shrink-0" />}
            ariaLabel="Offline-Audio-Puffer umschalten"
            testId="toggle-offline-audio-buffer"
            containerClassName="py-1"
          />
        </div>

        {/* Einzelpunkt-Vorlesen bei Wissen & Abläufen */}
        <div className="pt-2 border-t border-white/5">
          <ZentraleToggleRow
            title="Einzelpunkt-Vorlesen bei Wissen & Abläufen"
            description="Zeigt bei mehrteiligen Wissens- und Ablauf-Einträgen für jeden Punkt einen Vorlesen-Knopf."
            checked={prefs.knowledgeStepReadAloudEnabled !== false}
            onToggle={() => {
              const next = !(prefs.knowledgeStepReadAloudEnabled !== false);
              onUpdatePrefs({ knowledgeStepReadAloudEnabled: next });
              onNotify(
                next
                  ? 'Einzelpunkt-Vorlesen bei Wissen aktiviert.'
                  : 'Einzelpunkt-Vorlesen ausgeblendet.'
              );
            }}
            onLabel="An"
            offLabel="Aus"
            ariaLabel="Einzelpunkt-Vorlesen bei Wissen & Abläufen umschalten"
            testId="toggle-knowledge-step-read"
            containerClassName="py-1"
          />
        </div>
      </div>

      {/* BEGLEITER-OBERFLÄCHE (Stetiger Begleiter v2) */}
      <div className="p-3.5 rounded-2xl bg-[#252A34] border border-white/[0.07] space-y-2.5">
        <div className="text-sm font-semibold text-[#F1F5F9]">Begleiter-Oberfläche</div>

        <ZentraleToggleRow
          title="Nachrichten-Werkzeuge (Kopieren, Neu verarbeiten & Export)"
          description="Zeigt Kopieren, Bearbeiten, Neu verarbeiten, Pro-Neulauf und Chat-Export (.md/.txt/Wissen)."
          checked={prefs.companionMessageToolsEnabled !== false}
          onToggle={() => {
            const next = !(prefs.companionMessageToolsEnabled !== false);
            onUpdatePrefs({ companionMessageToolsEnabled: next });
            onNotify(
              next
                ? 'Nachrichten-Werkzeuge & Export aktiviert.'
                : 'Nachrichten-Werkzeuge ausgeblendet.'
            );
          }}
          onLabel="An"
          offLabel="Aus"
          testId="toggle-companion-tools"
          containerClassName="py-1"
        />

        <div className="pt-2 border-t border-white/5">
          <ZentraleToggleRow
            title="Quick-Command-Chips im leeren Chat"
            description="Zeigt Schnellbefehle solange noch keine Nachricht im aktuellen Chat steht."
            checked={prefs.companionQuickChipsEnabled !== false}
            onToggle={() => {
              const next = !(prefs.companionQuickChipsEnabled !== false);
              onUpdatePrefs({ companionQuickChipsEnabled: next });
              onNotify(
                next
                  ? 'Quick-Command-Chips im leeren Chat aktiviert.'
                  : 'Quick-Command-Chips ausgeblendet.'
              );
            }}
            onLabel="An"
            offLabel="Aus"
            testId="toggle-companion-quick-chips"
            containerClassName="py-1"
          />
        </div>

          <div className="pt-2 border-t border-white/5">
          <ZentraleToggleRow
            title="Direkt im vollen Kontext-Chat (Stufe 2) starten"
            description="Öffnet beim Tipp auf das Sechseck direkt das volle Kontextfenster statt Stufe 1."
            checked={Boolean(prefs.companionStartExpanded)}
            onToggle={() => {
              const next = !prefs.companionStartExpanded;
              onUpdatePrefs({ companionStartExpanded: next });
              onNotify(
                next
                  ? 'Begleiter startet direkt in Stufe 2.'
                  : 'Begleiter startet kompakt in Stufe 1.'
              );
            }}
            onLabel="An"
            offLabel="Aus"
            testId="toggle-companion-start-expanded"
            containerClassName="py-1"
          />
        </div>
      </div>

      {/* BETRIEBS-MODUS & FEIERABEND */}
      <div
        data-testid="zentrale-operating-mode-section"
        className="p-3.5 rounded-2xl bg-[#252A34] border border-white/[0.07] space-y-3"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="text-sm font-semibold text-[#F1F5F9] flex items-center gap-2">
            <Moon className="w-4 h-4 text-[#E5A93C] shrink-0" />
            <span>Betriebs-Modus &amp; Feierabend</span>
          </div>
          {isQuietActive && (
            <span
              data-testid="zentrale-quiet-status"
              className="text-xs font-mono font-semibold text-[#E5A93C] px-2 py-0.5 rounded-md bg-[#E5A93C]/12 border border-[#E5A93C]/30"
            >
              Ruhe bis {quietTimeLabel}
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'workshop', label: 'Werkstatt', icon: Wrench },
              { id: 'drive', label: 'Antrieb', icon: Sparkles },
              { id: 'feierabend', label: 'Feierabend', icon: Moon }
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const isSelected = currentOperatingMode === id;
            const isFeierabend = isSelected && id === 'feierabend';
            return (
              <button
                key={id}
                type="button"
                data-testid={`zentrale-mode-${id}`}
                aria-pressed={isSelected}
                onClick={() => {
                  onUpdatePrefs({ companionMode: id });
                  onNotify(`Betriebs-Modus auf ${label} gesetzt.`);
                }}
                className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer ${
                  isFeierabend
                    ? 'bg-[#E5A93C] text-[#14171D] border-[#E5A93C]'
                    : isSelected
                      ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                      : 'bg-[#14171D] text-[#94A3B8] border-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-white/5">
          <ZentraleToggleRow
            title="Feierabend-Schnellchip im Begleiter"
            description="Zeigt im Begleiter einen 1-Tipp-Button für den entspannten A/B/C-Tagesabschluss."
            checked={prefs.feierabendQuickChipEnabled !== false}
            onToggle={() => {
              const next = !(prefs.feierabendQuickChipEnabled !== false);
              onUpdatePrefs({ feierabendQuickChipEnabled: next });
              onNotify(
                next
                  ? 'Feierabend-Quick-Chip eingeblendet.'
                  : 'Feierabend-Quick-Chip ausgeblendet.'
              );
            }}
            onLabel="An"
            offLabel="Aus"
            testId="toggle-feierabend-quick-chip"
            containerClassName="py-1"
          />
        </div>

        <div className="pt-2 border-t border-white/5">
          <ZentraleToggleRow
            title="Wochenplan steuert Betriebs-Modus & Ruhezeit"
            description="Aktiviert hinterlegte Blöcke (Werkstatt, Antrieb, Feierabend & Ruhezeit) automatisch zum passenden Zeitfenster."
            checked={prefs.weeklyPlanAutoModeEnabled === true}
            onToggle={() => {
              const next = !(prefs.weeklyPlanAutoModeEnabled === true);
              onUpdatePrefs({ weeklyPlanAutoModeEnabled: next });
              onNotify(
                next
                  ? 'Wochenplan-Automatik für Betriebs-Modus & Ruhezeit aktiviert.'
                  : 'Wochenplan-Automatik deaktiviert.'
              );
            }}
            onLabel="An"
            offLabel="Aus"
            testId="toggle-weekly-plan-auto-mode"
            containerClassName="py-1"
          />
        </div>

        <div className="pt-2 border-t border-white/5 space-y-2">
          <label
            htmlFor="feierabend-auto-time-input"
            className="text-xs text-[#94A3B8] block font-medium"
          >
            Automatische Feierabend-Uhrzeit (optional, z. B. 19:30):
          </label>
          <div className="flex items-center gap-2 flex-wrap">
            <input
              id="feierabend-auto-time-input"
              type="time"
              data-testid="input-feierabend-auto-time"
              value={prefs.feierabendAutoTime || ''}
              onChange={(e) => onUpdatePrefs({ feierabendAutoTime: e.target.value })}
              className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-mono bg-[#14171D] text-[#F1F5F9] border border-white/10"
            />
            {prefs.feierabendAutoTime && (
              <button
                type="button"
                data-testid="clear-feierabend-auto-time"
                onClick={() => {
                  onUpdatePrefs({ feierabendAutoTime: '' });
                  onNotify('Automatische Feierabend-Zeit ausgeschaltet.');
                }}
                className="min-h-[44px] px-3 rounded-xl text-xs font-semibold bg-[#14171D] text-[#94A3B8] hover:text-white border border-white/10 cursor-pointer"
              >
                Aus
              </button>
            )}
          </div>
        </div>

        <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs text-[#94A3B8]">
            {isQuietActive
              ? `Ruhezeit aktiv bis ${quietTimeLabel} Uhr`
              : 'Keine Ruhezeit aktiv'}
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              data-testid="zentrale-quiet-10h-btn"
              onClick={() => {
                const iso = new Date(Date.now() + 10 * 60 * 60 * 1000).toISOString();
                onUpdatePrefs({ companionMode: 'feierabend', quietUntilIso: iso });
                onNotify('10 Stunden Ruhezeit aktiviert.');
              }}
              className="min-h-[44px] px-3 rounded-xl text-xs font-semibold bg-[#14171D] hover:bg-[#1C2028] text-[#F1F5F9] border border-white/10 cursor-pointer"
            >
              10 Std. Ruhe
            </button>
            {isQuietActive && (
              <button
                type="button"
                data-testid="zentrale-quiet-reset-btn"
                onClick={() => {
                  onUpdatePrefs({ quietUntilIso: '' });
                  onNotify('Ruhezeit beendet.');
                }}
                className="min-h-[44px] px-3 rounded-xl text-xs font-semibold bg-[#E5A93C]/15 text-[#E5A93C] border border-[#E5A93C]/35 cursor-pointer"
              >
                Ruhe beenden
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ZUGEKLAPPTER UNTERBEREICH: GISELAS GEMERKTE REGELN */}
      <div className="rounded-2xl bg-[#14171D] border border-white/[0.07] overflow-hidden">
        <button
          type="button"
          aria-expanded={companionRulesOpen}
          data-testid="companion-rules-accordion"
          onClick={() => setCompanionRulesOpen((v) => !v)}
          className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-bold text-[#F1F5F9] hover:text-white transition cursor-pointer"
        >
          <span className="break-words">
            {companionGenitive} gemerkte Regeln ({companionRules.filter((r) => r.enabled).length}/
            {companionRules.length})
          </span>
          {companionRulesOpen ? (
            <ChevronUp className="w-4 h-4 text-[#94A3B8] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0" />
          )}
        </button>

        {companionRulesOpen && (
          <div
            data-testid="companion-rules-panel"
            className="px-3.5 pb-3.5 pt-2.5 border-t border-white/[0.06] space-y-3"
          >
            <p className="text-xs text-[#94A3B8] leading-snug">
              Persönliche Regeln werden automatisch in {companionGenitive} System-Prompt berücksichtigt (per Sprache oder hier pflegbar).
            </p>

            {/* Neue Regel hinzufügen */}
            <div className="space-y-2">
              <input
                type="text"
                data-testid="input-companion-rule-text"
                value={newRuleText}
                onChange={(e) => setNewRuleText(e.target.value)}
                placeholder="Neue Regel (z. B. Nach 19 Uhr lockerer Ton)..."
                className="w-full min-w-0 min-h-[44px] px-3 py-2 rounded-xl text-xs bg-[#252A34] text-[#F1F5F9] placeholder-[#94A3B8] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
              />
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  data-testid="select-companion-rule-scope"
                  value={newRuleScope}
                  onChange={(e) =>
                    setNewRuleScope(e.target.value as CompanionRule['scope'])
                  }
                  className="min-h-[44px] px-3 py-2 rounded-xl text-xs bg-[#252A34] text-[#F1F5F9] border border-white/10"
                >
                  <option value="always">Immer</option>
                  <option value="workshop">Werkstatt</option>
                  <option value="drive">Antrieb</option>
                  <option value="feierabend">Feierabend</option>
                </select>
                <button
                  type="button"
                  data-testid="btn-add-companion-rule"
                  disabled={!newRuleText.trim()}
                  onClick={() => {
                    const clean = newRuleText.trim();
                    if (!clean) return;
                    const created: CompanionRule = {
                      id: `rule-${Date.now()}`,
                      text: clean,
                      scope: newRuleScope,
                      enabled: true,
                      createdAt: new Date().toISOString()
                    };
                    updateRules([created, ...companionRules]);
                    setNewRuleText('');
                    onNotify('Begleiter-Regel gespeichert.');
                  }}
                  className="flex-1 min-w-[140px] min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold text-white border border-[#3B8B9E]/40 flex items-center justify-center gap-1.5 active:scale-95 transition disabled:opacity-40 cursor-pointer"
                  style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>+ Regel hinzufügen</span>
                </button>
              </div>
            </div>

            {/* Liste gemerkter Regeln */}
            {companionRules.length === 0 ? (
              <div className="p-3 rounded-xl bg-[#252A34] border border-white/[0.07] text-xs text-[#94A3B8]">
                Noch keine persönlichen Regeln hinterlegt.
              </div>
            ) : (
              <div className="space-y-2">
                {companionRules.map((rule) => (
                  <div
                    key={rule.id}
                    data-testid="companion-rule-item"
                    className="p-2.5 rounded-xl bg-[#252A34] border border-white/[0.07] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded-md bg-[#E5A93C]/12 text-[#E5A93C] border border-[#E5A93C]/25">
                          {SCOPE_LABELS[rule.scope] || 'Immer'}
                        </span>
                        <div
                          className={`text-sm break-words leading-snug ${
                            rule.enabled ? 'text-[#F1F5F9]' : 'text-[#94A3B8] line-through'
                          }`}
                        >
                          {rule.text}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-white/[0.06]">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={rule.enabled}
                        data-testid="companion-rule-toggle-btn"
                        onClick={() => {
                          updateRules(
                            companionRules.map((r) =>
                              r.id === rule.id ? { ...r, enabled: !r.enabled } : r
                            )
                          );
                        }}
                        className={`min-h-[44px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                          rule.enabled
                            ? 'bg-[#2E9E6B] text-white border-[#34D399]/60'
                            : 'bg-[#2C3340] text-[#CBD5E1] border-white/10'
                        }`}
                      >
                        {rule.enabled ? 'An' : 'Aus'}
                      </button>
                      <button
                        type="button"
                        data-testid="companion-rule-delete-btn"
                        aria-label="Regel löschen"
                        onClick={() => {
                          updateRules(companionRules.filter((r) => r.id !== rule.id));
                          onNotify('Regel gelöscht.');
                        }}
                        className="min-h-[44px] px-3 rounded-xl text-xs font-semibold bg-[#14171D] text-[#94A3B8] hover:text-[#EF4444] border border-white/10 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Löschen</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </ZentraleAccordion>
  );
};
