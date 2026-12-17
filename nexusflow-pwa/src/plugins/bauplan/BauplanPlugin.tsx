import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Plus, Ruler, Upload } from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { PluginContextProps } from '../../types';
import {
  BAUPLAN_META_KEY,
  BAUPLAN_QUELLEN,
  BAUPLAN_STAENDE,
  BauplanDaten,
  BauplanRaum,
  BauplanStand,
  BauplanTeil,
  bekannteBereiche,
  formatCm,
  formatMasse,
  parseBauplanImport,
  parseCmInput,
  readBauplan
} from '../../services/bauplan';
import { TeilFormular } from './TeilFormular';
import { BauplanDraufsicht, STAND_FARBE } from './BauplanDraufsicht';
import { BoxenView } from './BoxenView';

const BEREICHE = [
  { id: 'plan', label: 'Plan' },
  { id: 'boxen', label: 'Boxen' }
] as const;

const zahl = (n: number, eins: string, viele: string) => (n === 1 ? `1 ${eins}` : `${n} ${viele}`);

const standLabel = (s: BauplanStand) => BAUPLAN_STAENDE.find((x) => x.id === s)?.label ?? s;
const quelleLabel = (q: string) => BAUPLAN_QUELLEN.find((x) => x.id === q)?.label ?? q;

const raumInputClass =
  'w-full min-w-0 min-h-[44px] px-3 py-2 rounded-xl text-sm tabular-nums bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]';

/** Bauplan: Raummaße und Teile mit Maßen, Platz und Stand. */
export const BauplanPlugin: React.FC<PluginContextProps> = ({ project, onUpdateProjectMeta, onNotify }) => {
  const daten = useMemo(() => readBauplan(project.customMeta), [project.customMeta]);
  const bereiche = useMemo(() => bekannteBereiche(daten, project.tasks || []), [daten, project.tasks]);
  const [bearbeiteId, setBearbeiteId] = useState<string | null>(null);
  const [ausgewaehltId, setAusgewaehltId] = useState<string | null>(null);
  const [bereich, setBereich] = useState<'plan' | 'boxen'>('plan');
  const [neuOffen, setNeuOffen] = useState(false);
  const [ersatz, setErsatz] = useState<BauplanDaten | null>(null);
  const [raumEingabe, setRaumEingabe] = useState(() => raumAlsText(daten.raum));
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setRaumEingabe(raumAlsText(daten.raum));
  }, [daten.raum.laengeMm, daten.raum.breiteMm, daten.raum.hoeheMm]);

  const speichern = (next: BauplanDaten) => {
    onUpdateProjectMeta({ [BAUPLAN_META_KEY]: { ...next, geaendertAm: new Date().toISOString() } });
  };

  const speichereRaum = (patch: Partial<BauplanRaum>) => {
    speichern({ ...daten, raum: { ...daten.raum, ...patch } });
  };

  const handleRaumBlur = (feld: 'laengeMm' | 'breiteMm' | 'hoeheMm', key: keyof typeof raumEingabe) => {
    const wert = parseCmInput(raumEingabe[key]);
    if (wert !== daten.raum[feld]) speichereRaum({ [feld]: wert });
  };

  const handleSaveTeil = (teil: BauplanTeil) => {
    const exists = daten.teile.some((t) => t.id === teil.id);
    speichern({
      ...daten,
      teile: exists ? daten.teile.map((t) => (t.id === teil.id ? teil : t)) : [...daten.teile, teil]
    });
    setBearbeiteId(null);
    setNeuOffen(false);
    onNotify(exists ? `„${teil.name}“ gespeichert.` : `„${teil.name}“ hinzugefügt.`);
  };

  const handleDeleteTeil = (id: string) => {
    const teil = daten.teile.find((t) => t.id === id);
    speichern({ ...daten, teile: daten.teile.filter((t) => t.id !== id) });
    setBearbeiteId(null);
    if (ausgewaehltId === id) setAusgewaehltId(null);
    if (teil) onNotify(`„${teil.name}“ gelöscht.`);
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify({ bauplan: daten }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bauplan-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Bauplan als Datei gesichert.');
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const geladen = parseBauplanImport(await file.text());
    if (fileRef.current) fileRef.current.value = '';
    if (!geladen) {
      onNotify('Die Datei enthält keinen Bauplan.');
      return;
    }
    if (daten.teile.length === 0 && daten.boxen.length === 0 && daten.raum.laengeMm === undefined) {
      speichern(geladen);
      onNotify(`Bauplan geladen: ${zahl(geladen.teile.length, 'Teil', 'Teile')}, ${zahl(geladen.boxen.length, 'Box', 'Boxen')}.`);
      return;
    }
    setErsatz(geladen);
  };

  const sortiert = useMemo(
    () =>
      [...daten.teile].sort(
        (a, b) => a.bereich.localeCompare(b.bereich, 'de') || a.name.localeCompare(b.name, 'de')
      ),
    [daten.teile]
  );

  return (
    <div
      data-testid="bauplan-plugin"
      className="p-3.5 rounded-2xl border bg-[#1C2028] space-y-4"
      style={{ borderColor: DESIGN_TOKENS.borderSubtle }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Ruler className="w-4 h-4 shrink-0 text-[#3B8B9E]" />
          <h4 className="text-base font-bold text-[#F1F5F9] leading-snug">Bauplan</h4>
        </div>
        <span data-testid="bauplan-count" className="text-xs tabular-nums text-[#94A3B8] shrink-0">
          {bereich === 'plan' ? zahl(daten.teile.length, 'Teil', 'Teile') : zahl(daten.boxen.length, 'Box', 'Boxen')}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2" role="tablist">
        {BEREICHE.map((b) => (
          <button
            key={b.id}
            type="button"
            role="tab"
            data-testid={`bauplan-tab-${b.id}`}
            aria-selected={bereich === b.id}
            onClick={() => setBereich(b.id)}
            className={`min-h-[44px] px-3 py-2 rounded-xl text-sm font-semibold border transition active:scale-95 cursor-pointer ${
              bereich === b.id
                ? 'bg-[#163A44] text-[#F1F5F9] border-[#3B8B9E]'
                : 'bg-[#14171D] text-[#94A3B8] border-white/10'
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>

      {bereich === 'boxen' ? (
        <BoxenView
          boxen={daten.boxen}
          onChange={(boxen) => speichern({ ...daten, boxen })}
          onNotify={onNotify}
        />
      ) : (
      <>
      <div className="p-3 rounded-2xl bg-[#14171D] border border-white/5 space-y-2">
        <span className="text-xs font-semibold text-[#CBD5E1] block">Innenmaß in cm</span>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['laenge', 'laengeMm', 'Länge'],
              ['breite', 'breiteMm', 'Breite'],
              ['hoehe', 'hoeheMm', 'Höhe']
            ] as const
          ).map(([key, feld, label]) => (
            <label key={key} className="min-w-0 space-y-1 block">
              <span className="text-xs text-[#94A3B8] block">{label}</span>
              <input
                data-testid={`bauplan-raum-${key}`}
                inputMode="decimal"
                value={raumEingabe[key]}
                onChange={(e) => setRaumEingabe((prev) => ({ ...prev, [key]: e.target.value }))}
                onBlur={() => handleRaumBlur(feld, key)}
                placeholder="cm"
                className={raumInputClass}
              />
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {BAUPLAN_QUELLEN.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => speichereRaum({ quelle: q.id })}
              className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold border transition active:scale-95 cursor-pointer ${
                daten.raum.quelle === q.id
                  ? 'bg-[#163A44] text-[#F1F5F9] border-[#3B8B9E]'
                  : 'bg-[#1C2028] text-[#94A3B8] border-white/10'
              }`}
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>

      <BauplanDraufsicht
        daten={daten}
        tasks={project.tasks || []}
        ausgewaehltId={ausgewaehltId}
        onSelect={setAusgewaehltId}
        onEdit={(id) => {
          setBearbeiteId(id);
          setNeuOffen(false);
          window.requestAnimationFrame(() =>
            document.querySelector('[data-testid="bauplan-form"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' })
          );
        }}
      />

      {neuOffen ? (
        <TeilFormular
          teil={null}
          bereiche={bereiche}
          onSave={handleSaveTeil}
          onCancel={() => setNeuOffen(false)}
        />
      ) : (
        <button
          type="button"
          data-testid="bauplan-add-btn"
          onClick={() => {
            setNeuOffen(true);
            setBearbeiteId(null);
          }}
          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 active:scale-[0.99] transition cursor-pointer"
          style={{ backgroundColor: DESIGN_TOKENS.neptune.surface, border: `1px solid ${DESIGN_TOKENS.neptune.border}` }}
        >
          <Plus className="w-4 h-4" />
          <span>Teil hinzufügen</span>
        </button>
      )}

      {sortiert.length === 0 && !neuOffen && (
        <p data-testid="bauplan-empty" className="text-sm text-[#94A3B8] text-center leading-relaxed py-2">
          Noch keine Teile. Leg das erste an oder lade eine Bauplan-Datei.
        </p>
      )}

      <ul className="space-y-2">
        {sortiert.map((teil) =>
          bearbeiteId === teil.id ? (
            <li key={teil.id}>
              <TeilFormular
                teil={teil}
                bereiche={bereiche}
                onSave={handleSaveTeil}
                onCancel={() => setBearbeiteId(null)}
                onDelete={handleDeleteTeil}
              />
            </li>
          ) : (
            <li key={teil.id}>
              <button
                type="button"
                data-testid={`bauplan-teil-${teil.id}`}
                onClick={() => {
                  setBearbeiteId(teil.id);
                  setNeuOffen(false);
                }}
                className="w-full min-h-[44px] p-3 rounded-xl bg-[#14171D] border border-white/5 text-left space-y-1 active:scale-[0.99] transition cursor-pointer"
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold text-[#F1F5F9] break-words min-w-0">{teil.name}</span>
                  <span
                    className="text-xs font-semibold shrink-0 px-2 py-0.5 rounded-lg border"
                    style={{ color: STAND_FARBE[teil.stand], borderColor: `${STAND_FARBE[teil.stand]}55` }}
                  >
                    {standLabel(teil.stand)}
                  </span>
                </span>
                <span className="block text-xs text-[#CBD5E1] tabular-nums">{formatMasse(teil)}</span>
                <span className="block text-xs text-[#94A3B8]">
                  {[teil.bereich, quelleLabel(teil.quelle)].filter(Boolean).join(' · ')}
                </span>
              </button>
            </li>
          )
        )}
      </ul>
      </>
      )}

      {ersatz && (
        <div
          data-testid="bauplan-replace-confirm"
          className="p-3 rounded-2xl bg-[#252A34] border border-[#E5A93C]/40 space-y-2"
        >
          <p className="text-sm text-[#F1F5F9] leading-relaxed">
            Die Datei ersetzt deinen Bauplan ({zahl(daten.teile.length, 'Teil', 'Teile')}, {zahl(daten.boxen.length, 'Box', 'Boxen')}) durch {zahl(ersatz.teile.length, 'Teil', 'Teile')} und {zahl(ersatz.boxen.length, 'Box', 'Boxen')}.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="bauplan-replace-yes"
              onClick={() => {
                speichern(ersatz);
                onNotify(`Bauplan geladen: ${zahl(ersatz.teile.length, 'Teil', 'Teile')}, ${zahl(ersatz.boxen.length, 'Box', 'Boxen')}.`);
                setErsatz(null);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold bg-[#E5A93C] text-[#14171D] active:scale-95 transition cursor-pointer"
            >
              Ersetzen
            </button>
            <button
              type="button"
              onClick={() => setErsatz(null)}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold bg-[#14171D] text-[#CBD5E1] border border-white/10 active:scale-95 transition cursor-pointer"
            >
              Behalten
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          data-testid="bauplan-import-btn"
          onClick={() => fileRef.current?.click()}
          className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#252A34] text-[#F1F5F9] border border-white/10 flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
        >
          <Upload className="w-4 h-4 text-[#3B8B9E]" />
          <span>Datei laden</span>
        </button>
        <button
          type="button"
          data-testid="bauplan-export-btn"
          onClick={handleExport}
          disabled={daten.teile.length === 0 && daten.boxen.length === 0}
          className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#252A34] text-[#F1F5F9] border border-white/10 flex items-center gap-1.5 active:scale-95 transition cursor-pointer disabled:opacity-40"
        >
          <Download className="w-4 h-4 text-[#3B8B9E]" />
          <span>Sichern</span>
        </button>
        <input
          ref={fileRef}
          data-testid="bauplan-import-input"
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => void handleFile(e.target.files?.[0])}
        />
      </div>
    </div>
  );
};

function raumAlsText(raum: BauplanRaum) {
  return { laenge: formatCm(raum.laengeMm), breite: formatCm(raum.breiteMm), hoehe: formatCm(raum.hoeheMm) };
}
