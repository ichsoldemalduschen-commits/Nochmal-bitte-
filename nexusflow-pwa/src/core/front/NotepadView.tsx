import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Eraser, Inbox, Mic, Square } from 'lucide-react';
import { NotizblockState, NotizReiter } from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { haengeAn } from '../../services/notizblock';
import { useDiktat } from '../../hooks/useDiktat';

interface NotepadViewProps {
  value: NotizblockState;
  onChange: (next: NotizblockState) => void;
  /** Text in den Eingang legen und einsortieren lassen; das Blatt bleibt, wie es ist */
  onSort: (text: string, reiter: NotizReiter) => void;
  /** Diktiertes, das erst fertig wird, wenn das Blatt schon zu ist */
  onAppend: (reiter: NotizReiter, text: string) => void;
  onRegisterUndo?: (action: { message: string; undo: () => void }) => void;
  headset?: boolean;
  userApiKey?: string;
  /** Öffnet mit laufendem Diktat, etwa vom Daumenrad aus */
  startDictating?: boolean;
}

const REITER: Array<{ id: NotizReiter; label: string }> = [
  { id: 'arbeit', label: 'Arbeit' },
  { id: 'privat', label: 'Privat' }
];
const SAVE_AFTER_MS = 500;
const TOOL =
  'min-h-[48px] px-4 rounded-2xl text-[15px] font-semibold border border-white/10 bg-[#1C2028] text-[#F1F5F9] flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer disabled:opacity-40';

/** Ein langes Blatt zum Losschreiben. Speichert von selbst. */
export const NotepadView: React.FC<NotepadViewProps> = ({
  value,
  onChange,
  onSort,
  onAppend,
  onRegisterUndo,
  headset,
  userApiKey,
  startDictating
}) => {
  const [reiter, setReiter] = useState<NotizReiter>('arbeit');
  const [draft, setDraft] = useState(value);
  const draftRef = useRef(value);
  const savedRef = useRef(value);
  const timerRef = useRef<number | null>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const offenRef = useRef(true);

  const flush = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    if (draftRef.current === savedRef.current) return;
    savedRef.current = draftRef.current;
    onChangeRef.current(draftRef.current);
  };

  const write = (next: NotizblockState) => {
    draftRef.current = next;
    setDraft(next);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(flush, SAVE_AFTER_MS);
  };

  // Von außen geändert (Gisela, Rückgängig): übernehmen
  useEffect(() => {
    if (value === savedRef.current) return;
    savedRef.current = value;
    draftRef.current = value;
    setDraft(value);
  }, [value]);

  useEffect(() => {
    offenRef.current = true;
    const onHide = () => document.hidden && flush();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      flush();
      offenRef.current = false;
    };
  }, []);

  const text = draft[reiter];
  /** Wohin gerade diktiert wird: Wer währenddessen den Reiter wechselt, verschiebt nichts Privates */
  const zielRef = useRef(reiter);
  const diktat = useDiktat({
    onText: (neu) => {
      const ziel = zielRef.current;
      if (!offenRef.current) return onAppend(ziel, neu);
      write({ ...draftRef.current, [ziel]: haengeAn(draftRef.current[ziel], neu) });
    },
    headset,
    apiKey: userApiKey
  });
  const sprechen = () => {
    if (!diktat.active) zielRef.current = reiter;
    diktat.toggle();
  };

  useEffect(() => {
    if (startDictating && diktat.supported && !diktat.active) sprechen();
    // Nur beim Öffnen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Das Blatt wächst mit, gescrollt wird nur die Seite
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight}px`;
  }, [text]);

  const clear = () => {
    const before = draftRef.current;
    write({ ...before, [reiter]: '' });
    flush();
    onRegisterUndo?.({ message: 'Notizblock geleert', undo: () => onChangeRef.current(before) });
  };

  return (
    <div data-testid="notepad-view" className="space-y-3">
      <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Notizblock">
        {REITER.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={reiter === id}
            data-testid={`notepad-tab-${id}`}
            onClick={() => {
              if (diktat.active) diktat.toggle();
              setReiter(id);
            }}
            className={`min-h-[44px] rounded-2xl text-[15px] font-semibold border transition cursor-pointer ${
              reiter === id ? 'text-white border-[#3B8B9E]/50' : 'text-[#94A3B8] border-white/10'
            }`}
            style={{ backgroundColor: reiter === id ? DESIGN_TOKENS.neptune.base : DESIGN_TOKENS.surface }}
          >
            {label}
          </button>
        ))}
      </div>

      <textarea
        ref={areaRef}
        data-testid="notepad-text"
        aria-label={`Notizblock ${reiter === 'arbeit' ? 'Arbeit' : 'Privat'}`}
        value={text}
        onChange={(e) => write({ ...draftRef.current, [reiter]: e.target.value })}
        onBlur={flush}
        placeholder="Einfach losschreiben oder sprechen. Speichert von selbst."
        className="block w-full min-h-[46vh] p-4 rounded-3xl bg-[#1C2028] border border-white/[0.07] text-[17px] leading-relaxed text-[#F1F5F9] placeholder:text-[#94A3B8]/70 resize-none overflow-hidden focus:outline-none focus:border-[#3B8B9E]/60"
      />

      {(diktat.active || diktat.hint) && (
        <p data-testid="notepad-live" aria-live="polite" className="px-1 text-[15px] text-[#CBD5E1] break-words">
          {diktat.live || diktat.hint || 'Ich höre zu …'}
        </p>
      )}

      <div className="flex gap-2">
        {diktat.supported && (
          <button
            type="button"
            data-testid="notepad-dictate"
            aria-pressed={diktat.active}
            onClick={sprechen}
            className={`${TOOL} flex-1`}
            style={diktat.active ? { backgroundColor: DESIGN_TOKENS.neptune.base, borderColor: '#3B8B9E' } : undefined}
          >
            {diktat.active ? <Square className="w-4 h-4" aria-hidden="true" /> : <Mic className="w-5 h-5" aria-hidden="true" />}
            {diktat.active ? 'Fertig' : 'Sprechen'}
          </button>
        )}
        <button
          type="button"
          data-testid="notepad-clear"
          disabled={!text.trim()}
          onClick={clear}
          className={`${TOOL} flex-1`}
        >
          <Eraser className="w-5 h-5" aria-hidden="true" />
          Leeren
        </button>
      </div>
      <button
        type="button"
        data-testid="notepad-sort"
        disabled={!text.trim()}
        onClick={() => {
          flush();
          onSort(text.trim(), reiter);
        }}
        className={`${TOOL} w-full`}
      >
        <Inbox className="w-5 h-5" aria-hidden="true" />
        Einsortieren lassen
      </button>
    </div>
  );
};
