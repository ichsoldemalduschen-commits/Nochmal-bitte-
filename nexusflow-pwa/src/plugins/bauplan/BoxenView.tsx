import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Package, Pencil, Plus, RotateCcw, Share2, Trash2, X } from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';
import {
  BauplanBox,
  boxAlsText,
  neueId,
  packlisteAusZeilen,
  zeilenListe
} from '../../services/bauplan';

const inputClass =
  'w-full min-w-0 min-h-[44px] px-3 py-2 rounded-xl text-sm bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]';

const nebenKnopf =
  'min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#14171D] text-[#F1F5F9] border border-white/10 flex items-center gap-1.5 active:scale-95 transition cursor-pointer';

interface BoxenViewProps {
  boxen: BauplanBox[];
  onChange: (boxen: BauplanBox[]) => void;
  onNotify: (msg: string) => void;
}

/** Boxen mit Packliste und Aufbau-Schritten, zum Packen abhaken und als Text weitergeben. */
export const BoxenView: React.FC<BoxenViewProps> = ({ boxen, onChange, onNotify }) => {
  const [offenId, setOffenId] = useState<string | null>(null);
  const [bearbeiteId, setBearbeiteId] = useState<string | null>(null);
  const [neuOffen, setNeuOffen] = useState(false);

  const ersetze = (box: BauplanBox) => onChange(boxen.map((b) => (b.id === box.id ? box : b)));

  const handleSave = (box: BauplanBox) => {
    const exists = boxen.some((b) => b.id === box.id);
    onChange(exists ? boxen.map((b) => (b.id === box.id ? box : b)) : [...boxen, box]);
    setBearbeiteId(null);
    setNeuOffen(false);
    setOffenId(box.id);
    onNotify(exists ? `„${box.name}“ gespeichert.` : `„${box.name}“ angelegt.`);
  };

  const handleDelete = (id: string) => {
    const box = boxen.find((b) => b.id === id);
    onChange(boxen.filter((b) => b.id !== id));
    setBearbeiteId(null);
    setOffenId(null);
    if (box) onNotify(`„${box.name}“ gelöscht.`);
  };

  const handleShare = async (box: BauplanBox) => {
    const text = boxAlsText(box);
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: box.name, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      onNotify('Packliste kopiert. Du kannst sie jetzt einfügen und verschicken.');
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      onNotify('Teilen hat nicht geklappt.');
    }
  };

  return (
    <div data-testid="bauplan-boxen" className="space-y-3">
      {neuOffen ? (
        <BoxFormular box={null} onSave={handleSave} onCancel={() => setNeuOffen(false)} />
      ) : (
        <button
          type="button"
          data-testid="box-add-btn"
          onClick={() => {
            setNeuOffen(true);
            setBearbeiteId(null);
          }}
          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 active:scale-[0.99] transition cursor-pointer"
          style={{ backgroundColor: DESIGN_TOKENS.neptune.surface, border: `1px solid ${DESIGN_TOKENS.neptune.border}` }}
        >
          <Plus className="w-4 h-4" />
          <span>Box anlegen</span>
        </button>
      )}

      {boxen.length === 0 && !neuOffen && (
        <p data-testid="box-empty" className="text-sm text-[#94A3B8] text-center leading-relaxed py-2">
          Noch keine Boxen. Leg zum Beispiel eine Servicebox an: was hinein gehört und wie sie aufgebaut wird.
        </p>
      )}

      <ul className="space-y-2">
        {boxen.map((box) => {
          if (bearbeiteId === box.id) {
            return (
              <li key={box.id}>
                <BoxFormular
                  box={box}
                  onSave={handleSave}
                  onCancel={() => setBearbeiteId(null)}
                  onDelete={handleDelete}
                />
              </li>
            );
          }
          const offen = offenId === box.id;
          const gepackt = box.inhalt.filter((i) => i.gepackt).length;
          const komplett = box.inhalt.length > 0 && gepackt === box.inhalt.length;
          return (
            <li key={box.id} className="rounded-xl bg-[#14171D] border border-white/5">
              <button
                type="button"
                data-testid={`box-${box.id}`}
                aria-expanded={offen}
                onClick={() => setOffenId(offen ? null : box.id)}
                className="w-full min-h-[44px] p-3 text-left flex items-start gap-2 cursor-pointer"
              >
                <Package className="w-4 h-4 mt-0.5 shrink-0 text-[#3B8B9E]" />
                <span className="flex-1 min-w-0 space-y-0.5">
                  <span className="block text-sm font-semibold text-[#F1F5F9] break-words">{box.name}</span>
                  {(box.zweck || box.ort) && (
                    <span className="block text-xs text-[#94A3B8] break-words">
                      {[box.zweck, box.ort].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </span>
                {box.inhalt.length > 0 && (
                  <span
                    data-testid={`box-count-${box.id}`}
                    className="text-xs tabular-nums shrink-0"
                    style={{ color: komplett ? DESIGN_TOKENS.toggleSageLight : DESIGN_TOKENS.textMeta }}
                  >
                    {gepackt}/{box.inhalt.length}
                  </span>
                )}
                {offen ? (
                  <ChevronUp className="w-4 h-4 shrink-0 text-[#94A3B8]" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0 text-[#94A3B8]" />
                )}
              </button>

              {offen && (
                <div className="px-3 pb-3 space-y-3">
                  {box.inhalt.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-[#CBD5E1] block">Inhalt</span>
                      {box.inhalt.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          data-testid={`box-item-${item.id}`}
                          aria-pressed={item.gepackt}
                          onClick={() =>
                            ersetze({
                              ...box,
                              inhalt: box.inhalt.map((i) => (i.id === item.id ? { ...i, gepackt: !i.gepackt } : i))
                            })
                          }
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-white/5 bg-[#1C2028] flex items-center gap-2 text-left cursor-pointer active:scale-[0.99] transition"
                        >
                          <span
                            className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                              item.gepackt ? 'bg-[#2E9E6B] border-[#34D399]/60 text-white' : 'border-white/20'
                            }`}
                          >
                            {item.gepackt && <Check className="w-3.5 h-3.5" />}
                          </span>
                          <span className="text-sm text-[#F1F5F9] break-words min-w-0">{item.text}</span>
                        </button>
                      ))}
                      {gepackt > 0 && (
                        <button
                          type="button"
                          data-testid={`box-reset-${box.id}`}
                          onClick={() => ersetze({ ...box, inhalt: box.inhalt.map((i) => ({ ...i, gepackt: false })) })}
                          className={nebenKnopf}
                        >
                          <RotateCcw className="w-4 h-4 text-[#3B8B9E]" />
                          <span>Haken zurücksetzen</span>
                        </button>
                      )}
                    </div>
                  )}

                  {box.aufbau.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-xs font-semibold text-[#CBD5E1] block">Aufbau</span>
                      <ol data-testid={`box-aufbau-${box.id}`} className="space-y-1">
                        {box.aufbau.map((schritt, n) => (
                          <li key={n} className="flex gap-2 text-sm text-[#F1F5F9]">
                            <span className="tabular-nums text-[#3B8B9E] shrink-0">{n + 1}.</span>
                            <span className="break-words min-w-0">{schritt}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {box.notiz && (
                    <p className="text-sm text-[#CBD5E1] whitespace-pre-wrap break-words leading-relaxed">{box.notiz}</p>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid={`box-share-${box.id}`}
                      onClick={() => void handleShare(box)}
                      className={nebenKnopf}
                    >
                      <Share2 className="w-4 h-4 text-[#3B8B9E]" />
                      <span>Teilen</span>
                    </button>
                    <button
                      type="button"
                      data-testid={`box-edit-${box.id}`}
                      onClick={() => {
                        setBearbeiteId(box.id);
                        setNeuOffen(false);
                      }}
                      className={nebenKnopf}
                    >
                      <Pencil className="w-4 h-4 text-[#3B8B9E]" />
                      <span>Bearbeiten</span>
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

interface BoxFormularProps {
  box: BauplanBox | null;
  onSave: (box: BauplanBox) => void;
  onCancel: () => void;
  onDelete?: (id: string) => void;
}

const BoxFormular: React.FC<BoxFormularProps> = ({ box, onSave, onCancel, onDelete }) => {
  const [name, setName] = useState(box?.name ?? '');
  const [zweck, setZweck] = useState(box?.zweck ?? '');
  const [ort, setOrt] = useState(box?.ort ?? '');
  const [inhalt, setInhalt] = useState((box?.inhalt ?? []).map((i) => i.text).join('\n'));
  const [aufbau, setAufbau] = useState((box?.aufbau ?? []).join('\n'));
  const [notiz, setNotiz] = useState(box?.notiz ?? '');
  const [fehler, setFehler] = useState('');
  const [loeschenFragen, setLoeschenFragen] = useState(false);

  const handleSave = () => {
    if (!name.trim()) {
      setFehler('Bitte gib der Box einen Namen.');
      return;
    }
    onSave({
      id: box?.id ?? neueId('box'),
      name: name.trim(),
      zweck: zweck.trim(),
      ort: ort.trim(),
      inhalt: packlisteAusZeilen(zeilenListe(inhalt), box?.inhalt ?? []),
      aufbau: zeilenListe(aufbau),
      notiz: notiz.trim(),
      geaendertAm: new Date().toISOString()
    });
  };

  return (
    <div data-testid="box-form" className="p-3 rounded-2xl bg-[#252A34] border border-[#3B8B9E]/40 space-y-3">
      <label className="space-y-1 block">
        <span className="text-xs text-[#94A3B8] block">Name</span>
        <input
          data-testid="box-field-name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setFehler('');
          }}
          placeholder="z. B. Servicebox"
          className={inputClass}
        />
        {fehler && (
          <span data-testid="box-form-error" className="text-xs text-[#EF4444] block">
            {fehler}
          </span>
        )}
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 block min-w-0">
          <span className="text-xs text-[#94A3B8] block">Wofür</span>
          <input
            data-testid="box-field-zweck"
            value={zweck}
            onChange={(e) => setZweck(e.target.value)}
            placeholder="Servicebereich"
            className={inputClass}
          />
        </label>
        <label className="space-y-1 block min-w-0">
          <span className="text-xs text-[#94A3B8] block">Wo</span>
          <input
            data-testid="box-field-ort"
            value={ort}
            onChange={(e) => setOrt(e.target.value)}
            placeholder="Lager, oben"
            className={inputClass}
          />
        </label>
      </div>
      <label className="space-y-1 block">
        <span className="text-xs text-[#94A3B8] block">Inhalt, eine Sache pro Zeile</span>
        <textarea
          data-testid="box-field-inhalt"
          value={inhalt}
          onChange={(e) => setInhalt(e.target.value)}
          rows={5}
          className={`${inputClass} resize-y`}
        />
      </label>
      <label className="space-y-1 block">
        <span className="text-xs text-[#94A3B8] block">Aufbau, ein Schritt pro Zeile</span>
        <textarea
          data-testid="box-field-aufbau"
          value={aufbau}
          onChange={(e) => setAufbau(e.target.value)}
          rows={4}
          className={`${inputClass} resize-y`}
        />
      </label>
      <label className="space-y-1 block">
        <span className="text-xs text-[#94A3B8] block">Notiz</span>
        <textarea
          data-testid="box-field-notiz"
          value={notiz}
          onChange={(e) => setNotiz(e.target.value)}
          rows={2}
          className={`${inputClass} resize-y`}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="box-save-btn"
          onClick={handleSave}
          className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold bg-[#2E9E6B] text-white flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
        >
          <Check className="w-4 h-4" />
          <span>Speichern</span>
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold bg-[#14171D] text-[#CBD5E1] border border-white/10 flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
          <span>Abbrechen</span>
        </button>
        {box && onDelete && (
          <button
            type="button"
            data-testid="box-delete-btn"
            onClick={() => (loeschenFragen ? onDelete(box.id) : setLoeschenFragen(true))}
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
