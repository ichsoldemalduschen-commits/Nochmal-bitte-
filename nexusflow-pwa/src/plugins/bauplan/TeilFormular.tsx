import React, { useState } from 'react';
import { Check, Trash2, X } from 'lucide-react';
import {
  BAUPLAN_QUELLEN,
  BAUPLAN_STAENDE,
  BauplanQuelle,
  BauplanStand,
  BauplanTeil,
  formatCm,
  neueTeilId,
  parseCmInput
} from '../../services/bauplan';

const inputClass =
  'w-full min-w-0 min-h-[44px] px-3 py-2 rounded-xl text-sm bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]';

const chipClass = (active: boolean) =>
  `min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold border transition active:scale-95 cursor-pointer ${
    active
      ? 'bg-[#163A44] text-[#F1F5F9] border-[#3B8B9E]'
      : 'bg-[#14171D] text-[#94A3B8] border-white/10'
  }`;

interface CmFeldProps {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
}

const CmFeld: React.FC<CmFeldProps> = ({ id, label, value, onChange }) => (
  <label className="min-w-0 space-y-1 block">
    <span className="text-xs text-[#94A3B8] block">{label}</span>
    <input
      data-testid={`bauplan-field-${id}`}
      inputMode="decimal"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="cm"
      className={`${inputClass} tabular-nums`}
    />
  </label>
);

interface TeilFormularProps {
  teil: BauplanTeil | null;
  bereiche: string[];
  onSave: (teil: BauplanTeil) => void;
  onCancel: () => void;
  onDelete?: (id: string) => void;
}

/** Neues Teil anlegen oder vorhandenes ändern. Maße werden in Zentimetern eingegeben. */
export const TeilFormular: React.FC<TeilFormularProps> = ({ teil, bereiche, onSave, onCancel, onDelete }) => {
  const [name, setName] = useState(teil?.name ?? '');
  const [bereich, setBereich] = useState(teil?.bereich ?? '');
  const [laenge, setLaenge] = useState(formatCm(teil?.laengeMm));
  const [breite, setBreite] = useState(formatCm(teil?.breiteMm));
  const [hoehe, setHoehe] = useState(formatCm(teil?.hoeheMm));
  const [x, setX] = useState(formatCm(teil?.xMm));
  const [y, setY] = useState(formatCm(teil?.yMm));
  const [z, setZ] = useState(formatCm(teil?.zMm));
  const [quelle, setQuelle] = useState<BauplanQuelle>(teil?.quelle ?? 'geschaetzt');
  const [stand, setStand] = useState<BauplanStand>(teil?.stand ?? 'im-bau');
  const [notiz, setNotiz] = useState(teil?.notiz ?? '');
  const [fehler, setFehler] = useState('');
  const [loeschenFragen, setLoeschenFragen] = useState(false);

  const handleSave = () => {
    if (!name.trim()) {
      setFehler('Bitte gib dem Teil einen Namen.');
      return;
    }
    onSave({
      id: teil?.id ?? neueTeilId(),
      name: name.trim(),
      bereich: bereich.trim(),
      laengeMm: parseCmInput(laenge),
      breiteMm: parseCmInput(breite),
      hoeheMm: parseCmInput(hoehe),
      xMm: parseCmInput(x),
      yMm: parseCmInput(y),
      zMm: parseCmInput(z),
      quelle,
      stand,
      notiz: notiz.trim(),
      geaendertAm: new Date().toISOString()
    });
  };

  return (
    <div
      data-testid="bauplan-form"
      className="p-3 rounded-2xl bg-[#252A34] border border-[#3B8B9E]/40 space-y-3"
    >
      <label className="space-y-1 block">
        <span className="text-xs text-[#94A3B8] block">Name</span>
        <input
          data-testid="bauplan-field-name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setFehler('');
          }}
          placeholder="z. B. Auszugtisch"
          className={inputClass}
        />
        {fehler && (
          <span data-testid="bauplan-form-error" className="text-xs text-[#EF4444] block">
            {fehler}
          </span>
        )}
      </label>

      <label className="space-y-1 block">
        <span className="text-xs text-[#94A3B8] block">Bereich (wie das Aufgaben-Thema)</span>
        <input
          data-testid="bauplan-field-bereich"
          value={bereich}
          onChange={(e) => setBereich(e.target.value)}
          list="bauplan-bereiche"
          placeholder="z. B. Kühlung"
          className={inputClass}
        />
        <datalist id="bauplan-bereiche">
          {bereiche.map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
      </label>

      <div className="space-y-1">
        <span className="text-xs font-semibold text-[#CBD5E1] block">Maße</span>
        <div className="grid grid-cols-3 gap-2">
          <CmFeld id="laenge" label="Länge" value={laenge} onChange={setLaenge} />
          <CmFeld id="breite" label="Breite" value={breite} onChange={setBreite} />
          <CmFeld id="hoehe" label="Höhe" value={hoehe} onChange={setHoehe} />
        </div>
        <span className="text-xs text-[#94A3B8] block">Länge von vorne nach hinten, Breite von links nach rechts.</span>
      </div>

      <div className="space-y-1">
        <span className="text-xs font-semibold text-[#CBD5E1] block">Platz (von hinten gesehen)</span>
        <div className="grid grid-cols-3 gap-2">
          <CmFeld id="x" label="Von links" value={x} onChange={setX} />
          <CmFeld id="y" label="Von vorne" value={y} onChange={setY} />
          <CmFeld id="z" label="Über Boden" value={z} onChange={setZ} />
        </div>
      </div>

      <div className="space-y-1">
        <span className="text-xs text-[#94A3B8] block">Woher stammen die Maße?</span>
        <div className="flex flex-wrap gap-2">
          {BAUPLAN_QUELLEN.map((q) => (
            <button
              key={q.id}
              type="button"
              data-testid={`bauplan-quelle-${q.id}`}
              onClick={() => setQuelle(q.id)}
              className={chipClass(quelle === q.id)}
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <span className="text-xs text-[#94A3B8] block">Stand</span>
        <div className="flex flex-wrap gap-2">
          {BAUPLAN_STAENDE.map((s) => (
            <button
              key={s.id}
              type="button"
              data-testid={`bauplan-stand-${s.id}`}
              onClick={() => setStand(s.id)}
              className={chipClass(stand === s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <label className="space-y-1 block">
        <span className="text-xs text-[#94A3B8] block">Notiz</span>
        <textarea
          data-testid="bauplan-field-notiz"
          value={notiz}
          onChange={(e) => setNotiz(e.target.value)}
          rows={3}
          className={`${inputClass} resize-y`}
        />
      </label>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="bauplan-save-btn"
          onClick={handleSave}
          className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold bg-[#2E9E6B] text-white flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
        >
          <Check className="w-4 h-4" />
          <span>Speichern</span>
        </button>
        <button
          type="button"
          data-testid="bauplan-cancel-btn"
          onClick={onCancel}
          className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold bg-[#14171D] text-[#CBD5E1] border border-white/10 flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
          <span>Abbrechen</span>
        </button>
        {teil && onDelete && (
          <button
            type="button"
            data-testid="bauplan-delete-btn"
            onClick={() => (loeschenFragen ? onDelete(teil.id) : setLoeschenFragen(true))}
            className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold border border-[#EF4444]/40 text-[#EF4444] flex items-center gap-1.5 active:scale-95 transition cursor-pointer ml-auto"
          >
            <Trash2 className="w-4 h-4" />
            <span>{loeschenFragen ? 'Wirklich löschen?' : 'Löschen'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
