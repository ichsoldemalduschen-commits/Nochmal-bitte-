import React, { useMemo, useState } from 'react';
import { Pencil, X } from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { TaskItem } from '../../types';
import {
  BAUPLAN_QUELLEN,
  BAUPLAN_STAENDE,
  BauplanAnsicht,
  BauplanDaten,
  BauplanSeite,
  BauplanStand,
  BauplanTeil,
  Rechteck,
  aufSeite,
  formatCm,
  formatMasse,
  namensPunktRechteck,
  offeneAufgabenFuerBereich,
  projektion,
  ueberlappendeTeile
} from '../../services/bauplan';

export const STAND_FARBE: Record<BauplanStand, string> = {
  fertig: DESIGN_TOKENS.toggleSageLight,
  'im-bau': DESIGN_TOKENS.accentHoney,
  fehlt: DESIGN_TOKENS.textMeta
};

const MAX_AUFGABEN = 5;

const ANSICHTEN: Array<{ id: BauplanAnsicht; label: string }> = [
  { id: 'oben', label: 'Von oben' },
  { id: 'seite', label: 'Von der Seite' }
];

const SEITEN: Array<{ id: BauplanSeite; label: string }> = [
  { id: 'alle', label: 'Alle' },
  { id: 'links', label: 'Linke Hälfte' },
  { id: 'rechts', label: 'Rechte Hälfte' }
];

const chipClass = (active: boolean) =>
  `min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold border transition active:scale-95 cursor-pointer ${
    active ? 'bg-[#163A44] text-[#F1F5F9] border-[#3B8B9E]' : 'bg-[#14171D] text-[#94A3B8] border-white/10'
  }`;

interface BauplanDraufsichtProps {
  daten: BauplanDaten;
  tasks: TaskItem[];
  ausgewaehltId: string | null;
  onSelect: (id: string | null) => void;
  onEdit: (id: string) => void;
}

function kuerzen(name: string, maxZeichen: number): string {
  if (maxZeichen < 2) return '';
  return name.length <= maxZeichen ? name : `${name.slice(0, Math.max(1, maxZeichen - 1))}…`;
}

interface Gezeichnet {
  teil: BauplanTeil;
  r: Rechteck;
}

/** Ansicht von oben (vorne ist oben) oder von der linken Seite (vorne ist links). Antippen zeigt Infos. */
export const BauplanDraufsicht: React.FC<BauplanDraufsichtProps> = ({
  daten,
  tasks,
  ausgewaehltId,
  onSelect,
  onEdit
}) => {
  const [ansicht, setAnsicht] = useState<BauplanAnsicht>('oben');
  const [seite, setSeite] = useState<BauplanSeite>('alle');
  const { laengeMm, breiteMm, hoeheMm } = daten.raum;
  const istSeite = ansicht === 'seite';

  const gezeichnet = useMemo<Gezeichnet[]>(() => {
    const out: Gezeichnet[] = [];
    for (const teil of daten.teile) {
      if (istSeite && !aufSeite(teil, seite, breiteMm)) continue;
      const r = projektion(teil, ansicht, hoeheMm);
      if (r) out.push({ teil, r });
    }
    return istSeite
      ? out.sort((a, b) => (b.teil.xMm ?? Infinity) - (a.teil.xMm ?? Infinity))
      : out.sort((a, b) => (a.teil.zMm ?? 0) - (b.teil.zMm ?? 0));
  }, [daten.teile, ansicht, seite, breiteMm, hoeheMm, istSeite]);

  const fehlend = daten.teile.filter(
    (t) => (!istSeite || aufSeite(t, seite, breiteMm)) && projektion(t, ansicht, hoeheMm ?? 1) === null
  );
  const ausgewaehlt = daten.teile.find((t) => t.id === ausgewaehltId) ?? null;
  const raumW = istSeite ? laengeMm : breiteMm;
  const raumH = istSeite ? hoeheMm : laengeMm;

  const umschalter = (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {ANSICHTEN.map((a) => (
          <button
            key={a.id}
            type="button"
            data-testid={`bauplan-ansicht-${a.id}`}
            aria-pressed={ansicht === a.id}
            onClick={() => setAnsicht(a.id)}
            className={chipClass(ansicht === a.id)}
          >
            {a.label}
          </button>
        ))}
      </div>
      {istSeite && (
        <div className="flex flex-wrap gap-2">
          {SEITEN.map((x) => (
            <button
              key={x.id}
              type="button"
              data-testid={`bauplan-seite-${x.id}`}
              aria-pressed={seite === x.id}
              onClick={() => setSeite(x.id)}
              className={chipClass(seite === x.id)}
            >
              {x.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  if (!raumW || !raumH) {
    return (
      <div className="space-y-2">
        {umschalter}
        <p data-testid="bauplan-map-hint" className="text-sm text-[#94A3B8] leading-relaxed">
          {istSeite
            ? 'Für die Seitenansicht fehlen noch Länge und Höhe des Innenmaßes.'
            : 'Für die Ansicht von oben fehlen noch Länge und Breite des Innenmaßes.'}
        </p>
      </div>
    );
  }

  let minX = 0;
  let minY = 0;
  let maxX = raumW;
  let maxY = raumH;
  for (const { r } of gezeichnet) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.h);
  }
  const spanW = maxX - minX;
  const fs = (spanW / 300) * 12;
  const rand = fs * 0.8;
  const oben = fs * 2;
  const vbX = minX - rand;
  const vbY = minY - oben;
  const vbW = spanW + rand * 2;
  const vbH = maxY - minY + oben * 2;
  const sw = fs * 0.1;
  const beschriftung = { fontSize: fs, fill: DESIGN_TOKENS.textMeta };

  return (
    <div className="space-y-2">
      {umschalter}
      <svg
        data-testid="bauplan-map"
        data-ansicht={ansicht}
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        className="w-full max-h-[460px] rounded-xl bg-[#14171D] border border-white/5"
        role="img"
        aria-label={istSeite ? 'Bauplan von der linken Seite, vorne ist links' : 'Bauplan von oben, vorne ist oben'}
        onClick={() => onSelect(null)}
      >
        {istSeite ? (
          <>
            <text x={0} y={minY - fs * 0.7} textAnchor="start" {...beschriftung}>
              vorne
            </text>
            <text x={raumW} y={minY - fs * 0.7} textAnchor="end" {...beschriftung}>
              hinten
            </text>
          </>
        ) : (
          <>
            <text x={raumW / 2} y={minY - fs * 0.7} textAnchor="middle" {...beschriftung}>
              vorne
            </text>
            <text x={raumW / 2} y={maxY + fs * 1.4} textAnchor="middle" {...beschriftung}>
              hinten
            </text>
          </>
        )}
        <rect
          x={0}
          y={0}
          width={raumW}
          height={raumH}
          rx={fs * 0.3}
          fill={DESIGN_TOKENS.surface}
          stroke={DESIGN_TOKENS.textSecondary}
          strokeWidth={sw * 1.5}
        />
        {gezeichnet.map(({ teil: t, r }, index) => {
          const farbe = STAND_FARBE[t.stand];
          const aktiv = t.id === ausgewaehltId;
          const punkt = namensPunktRechteck(
            r,
            gezeichnet.slice(index + 1).map((g) => g.r),
            fs
          );
          const label = punkt ? kuerzen(t.name, Math.floor(r.w / (fs * 0.6))) : '';
          return (
            <g
              key={t.id}
              data-testid={`bauplan-map-teil-${t.id}`}
              role="button"
              aria-label={t.name}
              aria-pressed={aktiv}
              tabIndex={0}
              style={{ cursor: 'pointer' }}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(aktiv ? null : t.id);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(aktiv ? null : t.id);
                }
              }}
            >
              <rect
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                rx={fs * 0.2}
                fill={farbe}
                fillOpacity={aktiv ? 0.35 : 0.16}
                stroke={aktiv ? DESIGN_TOKENS.neptune.highlight : farbe}
                strokeWidth={aktiv ? sw * 3 : sw}
                strokeDasharray={t.stand === 'fehlt' ? `${fs * 0.4} ${fs * 0.3}` : undefined}
              />
              {label && punkt && (
                <text
                  x={punkt.x}
                  y={punkt.y}
                  fontSize={fs}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={DESIGN_TOKENS.textPrimary}
                  pointerEvents="none"
                >
                  {label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {fehlend.length > 0 && (
        <p data-testid="bauplan-map-unplaced" className="text-xs text-[#94A3B8] leading-relaxed">
          {istSeite
            ? `Fehlt in dieser Ansicht: ${fehlend.map((t) => t.name).join(', ')}. Dafür braucht ein Teil Länge, Höhe und den Abstand von vorne. Ohne Angabe „über Boden“ steht es auf dem Boden.`
            : `Noch ohne Platz: ${fehlend.map((t) => t.name).join(', ')}. Dafür braucht ein Teil Länge, Breite und den Abstand von links und von vorne.`}
        </p>
      )}

      {ausgewaehlt && (
        <Infoboard
          teil={ausgewaehlt}
          tasks={tasks}
          nachbarn={ueberlappendeTeile(ausgewaehlt, daten.teile, ansicht, hoeheMm).filter(
            (t) => !istSeite || aufSeite(t, seite, breiteMm)
          )}
          nachbarText={
            istSeite
              ? 'Liegt von der Seite gesehen mit diesen Teilen übereinander:'
              : 'Liegt von oben gesehen mit diesen Teilen übereinander:'
          }
          onSelect={onSelect}
          onClose={() => onSelect(null)}
          onEdit={onEdit}
        />
      )}
    </div>
  );
};

interface InfoboardProps {
  teil: BauplanTeil;
  tasks: TaskItem[];
  nachbarn: BauplanTeil[];
  nachbarText: string;
  onSelect: (id: string) => void;
  onClose: () => void;
  onEdit: (id: string) => void;
}

const Infoboard: React.FC<InfoboardProps> = ({ teil, tasks, nachbarn, nachbarText, onSelect, onClose, onEdit }) => {
  const aufgaben = offeneAufgabenFuerBereich(tasks, teil.bereich);
  const platz = [
    teil.xMm !== undefined ? `${formatCm(teil.xMm)} cm von links` : '',
    teil.yMm !== undefined ? `${formatCm(teil.yMm)} cm von vorne` : '',
    teil.zMm !== undefined ? `${formatCm(teil.zMm)} cm über Boden` : ''
  ].filter(Boolean);
  const quelle = BAUPLAN_QUELLEN.find((q) => q.id === teil.quelle)?.label ?? '';
  const stand = BAUPLAN_STAENDE.find((s) => s.id === teil.stand)?.label ?? '';

  return (
    <div
      data-testid="bauplan-infoboard"
      className="p-3 rounded-2xl bg-[#252A34] border border-[#3B8B9E]/40 space-y-2"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h5 className="text-base font-bold text-[#F1F5F9] break-words">{teil.name}</h5>
          {teil.bereich && <span className="text-xs text-[#94A3B8] block">{teil.bereich}</span>}
        </div>
        <button
          type="button"
          aria-label="Infos schließen"
          onClick={onClose}
          className="min-w-[44px] min-h-[44px] -mt-2 -mr-2 flex items-center justify-center text-[#94A3B8] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <dl className="text-sm space-y-1">
        <div className="flex gap-2">
          <dt className="text-[#94A3B8] w-16 shrink-0">Maße</dt>
          <dd className="text-[#F1F5F9] tabular-nums min-w-0">{formatMasse(teil)}</dd>
        </div>
        {platz.length > 0 && (
          <div className="flex gap-2">
            <dt className="text-[#94A3B8] w-16 shrink-0">Platz</dt>
            <dd className="text-[#CBD5E1] min-w-0">{platz.join(', ')}</dd>
          </div>
        )}
        <div className="flex gap-2">
          <dt className="text-[#94A3B8] w-16 shrink-0">Stand</dt>
          <dd className="min-w-0" style={{ color: STAND_FARBE[teil.stand] }}>
            {stand}
            <span className="text-[#94A3B8]"> · {quelle}</span>
          </dd>
        </div>
      </dl>

      {teil.notiz && (
        <p className="text-sm text-[#CBD5E1] whitespace-pre-wrap break-words leading-relaxed">{teil.notiz}</p>
      )}

      {nachbarn.length > 0 && (
        <div data-testid="bauplan-info-nachbarn" className="space-y-1">
          <span className="text-xs text-[#94A3B8] block">{nachbarText}</span>
          <div className="flex flex-wrap gap-2">
            {nachbarn.map((n) => (
              <button
                key={n.id}
                type="button"
                data-testid={`bauplan-info-nachbar-${n.id}`}
                onClick={() => onSelect(n.id)}
                className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#14171D] text-[#CBD5E1] border border-white/10 active:scale-95 transition cursor-pointer"
              >
                {n.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div data-testid="bauplan-info-tasks" className="space-y-1">
        <span className="text-xs font-semibold text-[#CBD5E1] block">Offene Aufgaben</span>
        {aufgaben.length === 0 ? (
          <span className="text-xs text-[#94A3B8] block">
            {teil.bereich ? `Keine offenen Aufgaben mit dem Thema „${teil.bereich}“.` : 'Gib dem Teil einen Bereich, dann erscheinen hier die passenden Aufgaben.'}
          </span>
        ) : (
          <ul className="space-y-1">
            {aufgaben.slice(0, MAX_AUFGABEN).map((a) => (
              <li key={a.id} className="text-sm text-[#F1F5F9] break-words">
                · {a.title.replace(/^\[.*?\]\s*/, '')}
              </li>
            ))}
            {aufgaben.length > MAX_AUFGABEN && (
              <li className="text-xs text-[#94A3B8]">und {aufgaben.length - MAX_AUFGABEN} weitere</li>
            )}
          </ul>
        )}
      </div>

      <button
        type="button"
        data-testid="bauplan-info-edit-btn"
        onClick={() => onEdit(teil.id)}
        className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold bg-[#14171D] text-[#F1F5F9] border border-white/10 flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
      >
        <Pencil className="w-4 h-4 text-[#3B8B9E]" />
        <span>Bearbeiten</span>
      </button>
    </div>
  );
};
