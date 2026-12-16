import React, { useState } from 'react';
import { Plus, Store, X } from 'lucide-react';
import { DESIGN_TOKENS } from '../../config/designTokens';

interface FixedStoresEditorProps {
  stores: string[];
  onChange: (stores: string[]) => void;
}

/** Feste Läden: stehen im Einkauf beim Hinzufügen und Bearbeiten zum Antippen bereit. */
export const FixedStoresEditor: React.FC<FixedStoresEditorProps> = ({ stores, onChange }) => {
  const [draft, setDraft] = useState('');
  const add = () => {
    const name = draft.trim().slice(0, 40);
    if (!name) return;
    if (!stores.some((s) => s.toLowerCase() === name.toLowerCase())) onChange([...stores, name]);
    setDraft('');
  };
  return (
    <div data-testid="settings-fixed-stores" className="p-3.5 rounded-2xl bg-[#252A34] border border-white/[0.07] space-y-2.5">
      <div className="flex items-center gap-2 text-sm font-semibold text-[#F1F5F9]">
        <Store className="w-4 h-4 text-[#E5A93C] shrink-0" aria-hidden="true" />
        Feste Läden
      </div>
      <p className="text-xs text-[#94A3B8] leading-snug">
        Stehen im Einkauf zum Antippen bereit, wenn du etwas hinzufügst.
      </p>
      {stores.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {stores.map((name) => (
            <span
              key={name}
              data-testid="fixed-store"
              className="min-h-[40px] pl-3.5 pr-1 rounded-full text-sm font-semibold text-[#F1F5F9] bg-[#14171D] border border-white/10 flex items-center gap-1"
            >
              {name}
              <button
                type="button"
                data-testid="fixed-store-remove"
                aria-label={`${name} entfernen`}
                onClick={() => onChange(stores.filter((s) => s !== name))}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </span>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          data-testid="fixed-store-input"
          aria-label="Neuer Laden"
          placeholder="Neuer Laden, z. B. Metro"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl text-sm bg-[#14171D] text-[#F1F5F9] border border-white/10 placeholder-[#94A3B8] focus:outline-none focus:border-[#3B8B9E]"
        />
        <button
          type="submit"
          data-testid="fixed-store-add"
          aria-label="Laden hinzufügen"
          disabled={!draft.trim()}
          className="w-11 h-11 rounded-xl flex items-center justify-center text-white disabled:opacity-40 active:scale-95 transition shrink-0 cursor-pointer"
          style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
        >
          <Plus className="w-5 h-5" />
        </button>
      </form>
    </div>
  );
};
