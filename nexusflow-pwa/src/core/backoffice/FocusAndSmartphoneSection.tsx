import React, { useState } from 'react';
import { Brain, ChevronDown, ChevronUp, HeartHandshake } from 'lucide-react';
import { AmbientLightMode, BanditUserPreferences, SelfCheckEntry } from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { getActiveBrandMeta } from '../../config/brandConfig';
import { SelfCheckHistoryPanel } from '../../plugins/mindfulChecks';
import { ZentraleAccordion, ZentraleAdvanced, ZentraleToggleRow } from './ZentralePrimitives';
import { DEFAULT_WHEEL, WHEEL_TARGETS, WheelTargetId } from '../front/ThumbWheel';

interface FocusAndSmartphoneSectionProps {
  isOpen: boolean;
  onToggle: () => void;
  selfChecks?: SelfCheckEntry[];
  prefs: BanditUserPreferences;
  onUpdatePrefs: (patch: Partial<BanditUserPreferences>) => void;
  ambientLightMode: AmbientLightMode;
  onChangeAmbientLightMode: (mode: AmbientLightMode) => void;
  thumbHubPosition: 'left' | 'center' | 'right';
  onChangeThumbHubPosition?: (pos: 'left' | 'center' | 'right') => void;
  onOpenFlip7Cover: () => void;
  onOpenSelfCheckModal?: () => void;
}

/**
 * Bereich der Einstellungen: Aussehen, Bedienung, ADHS-Hilfen und Handy.
 */
export const FocusAndSmartphoneSection: React.FC<FocusAndSmartphoneSectionProps> = ({
  isOpen,
  onToggle,
  selfChecks = [],
  prefs,
  onUpdatePrefs,
  ambientLightMode,
  onChangeAmbientLightMode,
  thumbHubPosition,
  onChangeThumbHubPosition,
  onOpenFlip7Cover,
  onOpenSelfCheckModal
}) => {
  const [historyOpen, setHistoryOpen] = useState(false);

  return (
    <ZentraleAccordion
      id="focus"
      title="Darstellung & Bedienung"
      subtitle="Größe, Hintergrund, Sechseck, Vibration"
      icon={<Brain className="w-[18px] h-[18px] text-[#3B8B9E]" />}
      isOpen={isOpen}
      onToggle={onToggle}
    >
      {/* ── Optik & Darstellung ── */}
      <div className="space-y-3">
        <div className="text-sm font-semibold text-[#CBD5E1] px-1 pt-1">
          Aussehen
        </div>

        <div className="space-y-1.5">
          <label className="text-xs text-[#94A3B8] block font-medium">
            Größe von Schrift und Knöpfen
          </label>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'compact', label: 'Kompakt' },
              { id: 'standard', label: 'Standard' },
              { id: 'large', label: 'Groß (Baustelle)' }
            ].map((d) => {
              const isSelected = (prefs.uiDensity || 'standard') === d.id;
              return (
                <button
                  type="button"
                  key={d.id}
                  data-testid={`ui-density-${d.id}`}
                  onClick={() => onUpdatePrefs({ uiDensity: d.id as BanditUserPreferences['uiDensity'] })}
                  className={`flex-1 min-w-[104px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
                    isSelected
                      ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                      : 'bg-[#252A34] text-[#94A3B8] border-white/[0.07] hover:text-white'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#252A34] border border-white/[0.07] space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-sm text-[#F1F5F9] font-semibold">
              Licht im Hintergrund
            </div>
            <span className="text-xs text-[#94A3B8] tabular-nums">
              {ambientLightMode === 'off'
                ? 'Aus'
                : ambientLightMode === 'static'
                  ? 'Statisch'
                  : 'Schimmern'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'off' as const, label: 'Aus', ariaLabel: 'Hintergrundbeleuchtung Aus' },
              {
                id: 'static' as const,
                label: 'Statisch',
                ariaLabel: 'Hintergrundbeleuchtung Statisch'
              },
              {
                id: 'shimmer' as const,
                label: 'Schimmern',
                ariaLabel: 'Hintergrundbeleuchtung Sanftes Schimmern'
              }
            ].map((m) => (
              <button
                type="button"
                key={m.id}
                aria-label={m.ariaLabel}
                onClick={() => onChangeAmbientLightMode(m.id)}
                className={`flex-1 min-w-[88px] min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
                  ambientLightMode === m.id
                    ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                    : 'bg-[#14171D] text-[#94A3B8] border-white/10 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div className="text-xs text-[#94A3B8] leading-snug">
            {ambientLightMode === 'off' &&
              'Ruhiges dunkles Schiefergrau ohne Licht.'}
            {ambientLightMode === 'static' &&
              'Ganz leichter Schimmer, der sich nicht bewegt.'}
            {ambientLightMode === 'shimmer' &&
              'Sanfte Farbflächen, die sich langsam bewegen.'}
          </div>
        </div>
      </div>

      {/* ── Bedienung ── */}
      <div className="space-y-3">
        <div className="text-sm font-semibold text-[#CBD5E1] px-1 pt-1">
          Bedienung
        </div>

        <div data-testid="settings-hex-position" className="space-y-1.5 p-3.5 rounded-2xl bg-[#252A34] border border-white/[0.07]">
          <label className="text-sm text-[#F1F5F9] block font-semibold">
            Platz für das Sechseck unten
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { id: 'left', label: 'Links' },
              { id: 'center', label: 'Mitte' },
              { id: 'right', label: 'Rechts' }
            ].map((pos) => (
              <button
                type="button"
                key={pos.id}
                data-testid={`hex-position-${pos.id}`}
                aria-pressed={thumbHubPosition === pos.id}
                onClick={() =>
                  onChangeThumbHubPosition?.(pos.id as 'left' | 'center' | 'right')
                }
                className={`min-h-[44px] py-2 rounded-xl text-xs font-bold border transition active:scale-95 cursor-pointer ${
                  thumbHubPosition === pos.id
                    ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                    : 'bg-[#14171D] text-[#94A3B8] border-white/10 hover:text-white'
                }`}
              >
                {pos.label}
              </button>
            ))}
          </div>
        </div>

        <div data-testid="settings-wheel-targets" className="space-y-1.5 p-3.5 rounded-2xl bg-[#252A34] border border-white/[0.07]">
          <div className="text-sm text-[#F1F5F9] font-semibold">Im Daumenrad</div>
          <div className="text-xs text-[#94A3B8] leading-snug">
            Was beim Ziehen am Sechseck erscheint. Eins bleibt immer an.
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {WHEEL_TARGETS.map((target) => {
              const active: WheelTargetId[] = prefs.wheelTargets ?? DEFAULT_WHEEL;
              const on = active.includes(target.id);
              const isLast = on && active.length === 1;
              const Icon = target.icon;
              return (
                <button
                  type="button"
                  key={target.id}
                  data-testid={`wheel-target-${target.id}`}
                  aria-pressed={on}
                  disabled={isLast}
                  onClick={() => {
                    const next = on ? active.filter((id) => id !== target.id) : [...active, target.id];
                    onUpdatePrefs({ wheelTargets: DEFAULT_WHEEL.filter((id) => next.includes(id)) });
                  }}
                  className={`min-h-[44px] px-3 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:cursor-default ${
                    on
                      ? 'bg-[#163A44] text-white border-[#3B8B9E]'
                      : 'bg-[#14171D] text-[#94A3B8] border-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  {target.label}
                </button>
              );
            })}
          </div>
        </div>

        <ZentraleToggleRow
          title="Vibration"
          description="Kurze Vibration bei Aktionen"
          checked={prefs.hapticsEnabled !== false}
          onToggle={() => onUpdatePrefs({ hapticsEnabled: !(prefs.hapticsEnabled !== false) })}
          onLabel="An"
          offLabel="Aus"
          testId="toggle-haptics-enabled"
        />

      </div>

      {/* ── ADHS & Fokus ── */}
      <div className="space-y-3">
        <div className="text-sm font-semibold text-[#CBD5E1] px-1 pt-1">
          ADHS-Hilfen
        </div>

        <ZentraleToggleRow
          title="ADHS-Unterstützung insgesamt"
          description="Roter Faden und 2-Minuten-Einstieg"
          checked={prefs.adhdMasterEnabled}
          onToggle={() => onUpdatePrefs({ adhdMasterEnabled: !prefs.adhdMasterEnabled })}
          onLabel="Eingeschaltet"
          offLabel="Ausgeschaltet"
        />
      </div>

      <ZentraleAdvanced id="focus">
      <div className="space-y-3">
        <ZentraleToggleRow
          title="Sanfte Bewegung am Sechseck"
          description="Leichtes Pulsieren beim Zuhören und Öffnen"
          checked={prefs.organicMotion !== false}
          onToggle={() => onUpdatePrefs({ organicMotion: !(prefs.organicMotion !== false) })}
          onLabel="An"
          offLabel="Aus"
          testId="toggle-organic-motion"
        />

        {prefs.adhdMasterEnabled && (
          <div className="space-y-2 pt-1">
            {[
              {
                key: 'adhdFocusAnchor' as const,
                title: '1. „Wo war ich gerade?"-Anker (Roter Faden)',
                desc: 'Pinnt die aktuell bearbeitete Aufgabe dauerhaft oben an'
              },
              {
                key: 'adhdTwoMinuteStarter' as const,
                title: '2. Automatischer „2-Minuten-Einstieg" durch KI',
                desc: 'KI ergänzt bei neuen Aufgaben sofort den ersten kleinen Handgriff'
              }
            ].map((item) => (
              <ZentraleToggleRow
                key={item.key}
                title={item.title}
                description={item.desc}
                checked={!!prefs[item.key]}
                onToggle={() => onUpdatePrefs({ [item.key]: !prefs[item.key] })}
                onLabel="An"
                offLabel="Aus"
                containerClassName="p-3 rounded-2xl bg-[#252A34] border border-white/[0.07]"
              />
            ))}
          </div>
        )}

        <ZentraleToggleRow
          title="Mehr Felder bei Aufgaben"
          description="Beim Anlegen und Bearbeiten: Wichtigkeit, Dauer in Minuten und Tageszeit."
          checked={prefs.taskExtendedMetaEnabled !== false}
          onToggle={() =>
            onUpdatePrefs({
              taskExtendedMetaEnabled: !(prefs.taskExtendedMetaEnabled !== false)
            })
          }
          onLabel="An"
          offLabel="Aus"
          testId="toggle-task-extended-meta"
        />

        <ZentraleToggleRow
          title="Eine Aufgabe groß oben zeigen"
          description="Im Projekt steht oben nur die nächste Aufgabe. Der Rest der Liste ist eingeklappt."
          checked={prefs.nowStageEnabled === true}
          onToggle={() =>
            onUpdatePrefs({
              nowStageEnabled: !(prefs.nowStageEnabled === true)
            })
          }
          onLabel="An"
          offLabel="Aus"
          testId="toggle-now-stage"
        />
      </div>

      {/* ── Handy & Selbst-Check ── */}
      <div className="space-y-3">
        <div className="text-sm font-semibold text-[#CBD5E1] px-1 pt-1">
          Handy &amp; Selbst-Check
        </div>
        <button
          type="button"
          onClick={onOpenFlip7Cover}
          className="w-full min-h-[44px] py-2.5 rounded-xl text-xs font-bold text-white border border-[#3B8B9E]/40 active:scale-95 transition cursor-pointer"
          style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
        >
          Ansicht fürs Außendisplay öffnen
        </button>

        <ZentraleToggleRow
          title="Außendisplay von selbst erkennen"
          description="Beim Zuklappen zeigt die App auf dem kleinen Display die kurze Ansicht."
          checked={prefs.flipCoverAutoDetect !== false}
          onToggle={() =>
            onUpdatePrefs({ flipCoverAutoDetect: !(prefs.flipCoverAutoDetect !== false) })
          }
          onLabel="An"
          offLabel="Aus"
          testId="toggle-flip-cover-auto-detect"
        />

        <ZentraleToggleRow
          title="Bildschirm wach halten"
          description="Beim Sprechen und Zuhören geht das Display nicht aus."
          checked={prefs.wakeLockEnabled !== false}
          onToggle={() =>
            onUpdatePrefs({ wakeLockEnabled: !(prefs.wakeLockEnabled !== false) })
          }
          onLabel="An"
          offLabel="Aus"
          testId="toggle-wake-lock"
        />

        <ZentraleToggleRow
          title={`Geteilte Inhalte annehmen (Teilen → ${getActiveBrandMeta(prefs.starterProfile).appName})`}
          description="Texte oder Links, die du aus anderen Apps teilst, landen direkt im Eingabefeld."
          checked={prefs.shareTargetEnabled !== false}
          onToggle={() =>
            onUpdatePrefs({ shareTargetEnabled: !(prefs.shareTargetEnabled !== false) })
          }
          onLabel="An"
          offLabel="Aus"
          testId="toggle-share-target"
        />

        <ZentraleToggleRow
          title="Schnellstarts am App-Symbol"
          description="Lange auf das App-Symbol drücken: Sprechen, Beleg oder Einkauf direkt öffnen."
          checked={prefs.appShortcutsEnabled !== false}
          onToggle={() =>
            onUpdatePrefs({ appShortcutsEnabled: !(prefs.appShortcutsEnabled !== false) })
          }
          onLabel="An"
          offLabel="Aus"
          testId="toggle-app-shortcuts"
        />

        {onOpenSelfCheckModal && (
          <button
            type="button"
            data-testid="open-self-check"
            onClick={onOpenSelfCheckModal}
            className="w-full min-h-[44px] p-2.5 rounded-xl bg-[#252A34] border border-white/[0.07] text-sm font-semibold text-[#F1F5F9] flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer"
          >
            <HeartHandshake className="w-4 h-4 text-[#3B8B9E] shrink-0" />
            <span>Selbst-Check machen</span>
          </button>
        )}

        {/* Standardmäßig zugeklappte Unterkarte für Selbst-Check-Verlauf */}
        <div className="rounded-2xl bg-[#252A34] border border-white/[0.07] overflow-hidden">
          <button
            type="button"
            aria-expanded={historyOpen}
            data-testid="toggle-selfcheck-history"
            onClick={() => setHistoryOpen((v) => !v)}
            className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left active:bg-white/5 transition cursor-pointer"
          >
            <span className="text-xs font-bold text-[#F1F5F9]">Selbst-Check-Verlauf</span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs tabular-nums text-[#94A3B8]">
                {selfChecks.length} {selfChecks.length === 1 ? 'Eintrag' : 'Einträge'}
              </span>
              {historyOpen ? (
                <ChevronUp className="w-4 h-4 text-[#94A3B8]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#94A3B8]" />
              )}
            </div>
          </button>
          {historyOpen && (
            <div className="px-3.5 pb-3.5 pt-2 border-t border-white/5">
              {selfChecks.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">
                  Noch keine Selbst-Checks gespeichert.
                </p>
              ) : (
                <SelfCheckHistoryPanel entries={selfChecks} />
              )}
            </div>
          )}
        </div>
      </div>
      </ZentraleAdvanced>
    </ZentraleAccordion>
  );
};
