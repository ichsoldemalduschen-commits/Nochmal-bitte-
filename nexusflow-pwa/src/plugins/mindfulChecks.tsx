import React, { useState } from 'react';
import { Check, HeartHandshake, Shuffle, X } from 'lucide-react';
import { SelfCheckEntry, THEME } from '../types';
import { formatNow } from '../services/storage';
import { ModalPresence } from '../components/ModalPresence';

/** Kurze Prüffragen zum Abhaken. Ein Satz pro Runde, „Andere Fragen“ wechselt. */
const CHECK_QUESTION_SETS = [
  [
    'Habe ich für den nächsten Schritt alles griffbereit: Maße, Werkzeug, Material?',
    'Fehlt etwas, das auf die Einkaufsliste gehört?',
    'Sind wichtige Maße schon als Foto gesichert?'
  ],
  [
    'Läuft gerade eine Wartezeit, für die ein Wecker hilft?',
    'Arbeite ich am Wichtigsten oder verliere ich mich in Kleinkram?',
    'Gibt es einen Gedanken, den ich kurz aufsprechen sollte, damit der Kopf frei ist?'
  ],
  [
    'Habe ich geänderte Mengen oder Maße notiert?',
    'Gibt es offene Vorschläge, die ich kurz durchsehen will?',
    'Kann ich morgen gut da weitermachen, wo ich jetzt aufhöre?'
  ]
];

const FOCUS_OPTIONS = ['Überladen', 'Unruhig', 'Sprunghaft', 'Entspannt', 'Klar', 'Fokussiert'];

const MOOD_TAGS = [
  'Gelassen',
  'Zufrieden',
  'Nachdenklich',
  'Neugierig',
  'Unter Zeitdruck',
  'Angespannt',
  'Erleichtert'
];

/**
 * Ein Selbst-Check für alles: wie es im Kopf aussieht, die Stimmung und drei kurze
 * Prüffragen zum Abhaken. Ohne Bewertung, ohne Fragen zur Energie.
 */
export const SelfCheckModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onSave: (entry: SelfCheckEntry) => void;
}> = ({ open, onClose, onSave }) => {
  const [focus, setFocus] = useState('Klar');
  const [moodTags, setMoodTags] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [setIdx, setSetIdx] = useState(0);
  const [checked, setChecked] = useState<Record<number, boolean>>({});

  if (!open) return <ModalPresence open={false} />;

  const questions = CHECK_QUESTION_SETS[setIdx];

  const toggleTag = (tag: string) => {
    setMoodTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const done = questions.filter((_, idx) => checked[idx]);
    onSave({
      id: `sc-${Date.now()}`,
      timestamp: formatNow(),
      focus,
      moodTags,
      note: note.trim(),
      customMeta: done.length > 0 ? { abgehakt: done.length } : {}
    });
    setNote('');
    setChecked({});
    onClose();
  };

  const chip = (active: boolean) =>
    `min-h-[44px] px-3 py-2 rounded-xl text-sm border transition active:scale-95 cursor-pointer ${
      active ? 'bg-[#013C4A] text-white border-[#3B8B9E]' : 'bg-[#14171D] text-[#CBD5E1] border-white/10'
    }`;

  const dialog = (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[3px] flex items-center justify-center p-4 bandit-overlay bandit-safe">
      <div
        data-testid="self-check-modal"
        className="max-w-md w-full max-h-full overflow-y-auto rounded-3xl border border-white/15 shadow-2xl bandit-float"
        style={{ backgroundColor: THEME.bgCard }}
      >
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <HeartHandshake className="w-5 h-5 text-[#3B8B9E]" />
            <div>
              <h3 className="text-base font-bold text-white">Selbst-Check</h3>
              <p className="text-xs text-[#94A3B8]">Kurz innehalten, ohne Bewertung</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Schließen"
            onClick={onClose}
            className="w-11 h-11 flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-white hover:bg-white/5 active:scale-95 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          <div>
            <div className="text-sm font-semibold text-white mb-2">Wie ist dein Kopf gerade?</div>
            <div className="flex flex-wrap gap-1.5">
              {FOCUS_OPTIONS.map((opt) => (
                <button type="button" key={opt} aria-pressed={focus === opt} onClick={() => setFocus(opt)} className={chip(focus === opt)}>
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-sm font-semibold text-white mb-2">Stimmung (wenn du magst)</div>
            <div className="flex flex-wrap gap-1.5">
              {MOOD_TAGS.map((tag) => (
                <button
                  type="button"
                  key={tag}
                  aria-pressed={moodTags.includes(tag)}
                  onClick={() => toggleTag(tag)}
                  className={chip(moodTags.includes(tag))}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          <div data-testid="self-check-questions">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="text-sm font-semibold text-white">Kurz prüfen</div>
              <button
                type="button"
                data-testid="self-check-shuffle"
                onClick={() => {
                  setSetIdx((setIdx + 1) % CHECK_QUESTION_SETS.length);
                  setChecked({});
                }}
                className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-[#3B8B9E] flex items-center gap-1.5 hover:bg-white/5"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Andere Fragen
              </button>
            </div>
            <div className="space-y-2">
              {questions.map((q, idx) => {
                const isChecked = !!checked[idx];
                return (
                  <button
                    type="button"
                    key={q}
                    role="checkbox"
                    aria-checked={isChecked}
                    onClick={() => setChecked((p) => ({ ...p, [idx]: !p[idx] }))}
                    className="w-full min-h-[44px] p-3 rounded-2xl border border-white/10 flex items-start gap-3 text-left cursor-pointer hover:border-[#3B8B9E]"
                    style={{ backgroundColor: THEME.bgSub }}
                  >
                    <span
                      className="mt-0.5 w-5 h-5 rounded flex items-center justify-center border shrink-0"
                      style={{
                        backgroundColor: isChecked ? '#2E9E6B' : 'transparent',
                        borderColor: isChecked ? '#34D399' : '#94A3B8'
                      }}
                    >
                      {isChecked && <Check className="w-3.5 h-3.5 text-white" />}
                    </span>
                    <span className="text-sm text-[#F1F5F9] leading-snug">{q}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Kurze Notiz (freiwillig)"
            className="w-full min-h-[44px] px-3 py-2 rounded-xl text-sm bg-[#14171D] text-white border border-white/10"
          />

          <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
            <button type="button" onClick={onClose} className="min-h-[44px] px-3 py-2 rounded-xl text-sm text-[#94A3B8]">
              Abbrechen
            </button>
            <button
              type="submit"
              data-testid="self-check-save"
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-white"
              style={{ backgroundColor: THEME.accentPrimary }}
            >
              Speichern
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return <ModalPresence open>{dialog}</ModalPresence>;
};

export const SelfCheckHistoryPanel: React.FC<{ entries: SelfCheckEntry[] }> = ({ entries }) => (
  <div className="grid grid-cols-1 gap-3">
    {entries.map((sc) => (
      <div
        key={sc.id}
        className="p-4 rounded-2xl border border-white/10 space-y-2"
        style={{ backgroundColor: THEME.bgSub }}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap text-xs text-[#94A3B8]">
          <span className="tabular-nums text-[#3B8B9E]">{sc.timestamp}</span>
          <div className="flex flex-wrap gap-1">
            {sc.moodTags.map((m) => (
              <span key={m} className="text-xs px-1.5 py-0.5 rounded bg-[#14171D] text-[#94A3B8]">
                {m}
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="px-2.5 py-1 rounded-lg text-xs bg-[#14171D] text-white">
            Kopf: <strong className="text-[#3B8B9E]">{sc.focus}</strong>
          </span>
        </div>
        {sc.note && <p className="text-sm text-[#F1F5F9] leading-relaxed">{sc.note}</p>}
      </div>
    ))}
  </div>
);
