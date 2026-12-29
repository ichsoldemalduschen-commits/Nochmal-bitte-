import React, { useMemo, useState } from 'react';
import { ChevronDown, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { KnowledgeKind, Project } from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { resolveProjectThemeColors } from '../../config/brandConfig';
import {
  BibliothekEintrag,
  MassZeile,
  mitEinheit,
  sammleBibliothek,
  schreibeMasse,
  sucheBibliothek
} from '../../services/masse';
import { AiTouchedDot } from './AiTouchedDot';
import { EmptyHint } from './EmptyHint';
import { FloatingWindow } from './FloatingWindow';

interface LibraryViewProps {
  projects: Project[];
  activeProjectId: string;
  onAdd?: (projectId: string, kind: KnowledgeKind, title: string, content: string) => void;
  onUpdate?: (projectId: string, itemId: string, title: string, content: string) => void;
}

interface Entwurf {
  wissenId?: string;
  projektId: string;
  name: string;
  masse: MassZeile[];
  notiz: string;
}

const FIELD =
  'w-full min-h-[48px] px-3.5 rounded-2xl bg-[#14171D] border border-white/10 text-[16px] text-[#F1F5F9] placeholder:text-[#94A3B8]/70 focus:outline-none focus:border-[#3B8B9E]/60';
const UEBLICH = ['Breite', 'Höhe', 'Tiefe'];

/** Nachschlagen über alle Projekte: Maße, Kenndaten und Notizen. Quelle sind die Wissenseinträge. */
export const LibraryView: React.FC<LibraryViewProps> = ({ projects, activeProjectId, onAdd, onUpdate }) => {
  const [suche, setSuche] = useState('');
  const [nurMasse, setNurMasse] = useState(true);
  const [projektId, setProjektId] = useState('ALL');
  const [offen, setOffen] = useState<string | null>(null);
  const [entwurf, setEntwurf] = useState<Entwurf | null>(null);

  const aktive = useMemo(() => projects.filter((p) => !p.archived), [projects]);
  const alle = useMemo(() => sammleBibliothek(projects, true), [projects]);
  const treffer = sucheBibliothek(alle, suche).filter(
    (e) => (projektId === 'ALL' || e.projektId === projektId) && (!nurMasse || e.masse.length > 0)
  );
  const mitEintrag = aktive.filter((p) => alle.some((e) => e.projektId === p.id));

  const neu = () =>
    setEntwurf({
      projektId: projektId !== 'ALL' ? projektId : aktive.find((p) => p.id === activeProjectId)?.id || aktive[0]?.id || '',
      name: '',
      masse: UEBLICH.map((label) => ({ label, wert: '' })),
      notiz: ''
    });
  const aendern = (e: BibliothekEintrag) =>
    setEntwurf({
      wissenId: e.wissenId,
      projektId: e.projektId,
      name: e.name,
      masse: e.masse.length > 0 ? e.masse : [{ label: '', wert: '' }],
      notiz: e.notiz
    });
  const setZeile = (index: number, patch: Partial<MassZeile>) =>
    setEntwurf((alt) => alt && { ...alt, masse: alt.masse.map((m, i) => (i === index ? { ...m, ...patch } : m)) });

  const speichern = (event: React.FormEvent) => {
    event.preventDefault();
    if (!entwurf || !entwurf.name.trim()) return;
    const text = schreibeMasse(
      entwurf.masse.map((m) => ({ label: m.label, wert: m.wert.trim() ? mitEinheit(m.wert) : '' })),
      entwurf.notiz
    );
    if (entwurf.wissenId) onUpdate?.(entwurf.projektId, entwurf.wissenId, entwurf.name.trim(), text);
    else onAdd?.(entwurf.projektId, 'info', entwurf.name.trim(), text);
    // Ohne Maß wäre der neue Eintrag sonst gleich wieder unsichtbar
    if (!entwurf.masse.some((m) => m.label.trim() && m.wert.trim())) setNurMasse(false);
    setEntwurf(null);
  };

  const chip = (aktiv: boolean) =>
    `min-h-[44px] px-4 rounded-full text-sm font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition ${
      aktiv ? 'text-white border-[#3B8B9E]/50' : 'text-[#94A3B8] border-white/10'
    }`;
  const chipFarbe = (aktiv: boolean) => ({ backgroundColor: aktiv ? DESIGN_TOKENS.neptune.base : DESIGN_TOKENS.surface });

  return (
    <div data-testid="library-view" className="space-y-3">
      <div className="flex gap-2">
        <label className="relative flex-1 min-w-0">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-[#94A3B8]" aria-hidden="true" />
          <input
            type="search"
            data-testid="library-search"
            aria-label="Bibliothek durchsuchen"
            value={suche}
            onChange={(e) => setSuche(e.target.value)}
            placeholder="Teil, Maß oder Notiz"
            className={`${FIELD} pl-11 bg-[#1C2028]`}
          />
        </label>
        {onAdd && aktive.length > 0 && (
          <button
            type="button"
            data-testid="library-add"
            aria-label="Neuer Eintrag"
            onClick={neu}
            className="w-12 h-12 shrink-0 rounded-2xl text-white border border-[#3B8B9E]/40 flex items-center justify-center active:scale-95 transition cursor-pointer"
            style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
          >
            <Plus className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="-mx-3 px-3 flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          data-testid="library-only-measures"
          aria-pressed={nurMasse}
          onClick={() => setNurMasse((v) => !v)}
          className={chip(nurMasse)}
          style={chipFarbe(nurMasse)}
        >
          Nur mit Maßen
        </button>
        {mitEintrag.length > 1 &&
          mitEintrag.map((p) => (
            <button
              key={p.id}
              type="button"
              data-testid={`library-project-${p.id}`}
              aria-pressed={projektId === p.id}
              onClick={() => setProjektId((alt) => (alt === p.id ? 'ALL' : p.id))}
              className={chip(projektId === p.id)}
              style={chipFarbe(projektId === p.id)}
            >
              {p.name}
            </button>
          ))}
      </div>

      {treffer.length === 0 && (
        <EmptyHint testId="library-empty">
          {suche.trim() || projektId !== 'ALL'
            ? 'Dazu steht noch nichts in der Bibliothek.'
            : 'Hier stehen Maße, Kenndaten und Notizen aus allen Projekten. Tipp auf das Plus oder sag zum Beispiel „Merk dir: Tisch, Breite 120 cm“.'}
        </EmptyHint>
      )}

      {treffer.map((e) => {
        const projekt = projects.find((p) => p.id === e.projektId);
        const farbe = projekt ? resolveProjectThemeColors(projekt, projekt.domain).primary : DESIGN_TOKENS.neptune.highlight;
        const istOffen = offen === e.key;
        const kurz = e.masse.slice(0, 3).map((m) => `${m.label} ${m.wert}`).join(' · ') || e.notiz.split('\n')[0];
        return (
          <article
            key={e.key}
            data-testid="library-entry"
            className="rounded-2xl bg-[#1C2028] border border-white/[0.07] border-l-4 overflow-hidden"
            style={{ borderLeftColor: farbe }}
          >
            <button
              type="button"
              aria-expanded={istOffen}
              onClick={() => setOffen(istOffen ? null : e.key)}
              className="w-full min-h-[60px] px-4 py-3 flex items-center gap-3 text-left cursor-pointer"
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-[17px] font-bold text-[#F1F5F9]">
                  <span className="min-w-0 break-words">{e.name}</span>
                  {e.aiTouched && <AiTouchedDot />}
                </span>
                {!istOffen && kurz && <span className="block text-sm text-[#CBD5E1] truncate">{kurz}</span>}
                <span className="block text-sm text-[#94A3B8] truncate">{e.projektName}</span>
              </span>
              <ChevronDown
                className={`w-5 h-5 text-[#94A3B8] shrink-0 transition-transform ${istOffen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
            {istOffen && (
              <div className="px-4 pb-4 space-y-3">
                {e.masse.length > 0 && (
                  <dl className="divide-y divide-white/[0.06]">
                    {e.masse.map((m, i) => (
                      <div key={`${m.label}-${i}`} className="py-2 flex items-baseline justify-between gap-4">
                        <dt className="text-[15px] text-[#94A3B8] break-words min-w-0">{m.label}</dt>
                        <dd className="text-[17px] font-semibold tabular-nums text-[#F1F5F9] text-right break-words min-w-0">
                          {m.wert}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
                {e.notiz && <p className="text-[15px] text-[#CBD5E1] whitespace-pre-wrap break-words">{e.notiz}</p>}
                {e.wissenId && onUpdate ? (
                  <button
                    type="button"
                    data-testid="library-edit"
                    onClick={() => aendern(e)}
                    className="min-h-[44px] px-4 rounded-xl bg-[#14171D] border border-white/10 text-sm font-semibold text-[#CBD5E1] flex items-center gap-2 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" aria-hidden="true" />
                    Ändern
                  </button>
                ) : (
                  !e.wissenId && <p className="text-sm text-[#94A3B8]">Steht im Bauplan und wird dort geändert.</p>
                )}
              </div>
            )}
          </article>
        );
      })}

      <FloatingWindow
        open={Boolean(entwurf)}
        title={entwurf?.wissenId ? 'Eintrag ändern' : 'Neuer Eintrag'}
        onClose={() => setEntwurf(null)}
        testId="library-form"
      >
        {entwurf && (
          <form onSubmit={speichern} className="space-y-3">
            <input
              data-testid="library-name"
              aria-label="Name"
              value={entwurf.name}
              onChange={(e) => setEntwurf({ ...entwurf, name: e.target.value })}
              placeholder="Was ist es?"
              className={FIELD}
            />
            {!entwurf.wissenId && (
              <select
                aria-label="Projekt"
                data-testid="library-project"
                value={entwurf.projektId}
                onChange={(e) => setEntwurf({ ...entwurf, projektId: e.target.value })}
                className={FIELD}
              >
                {aktive.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            <div className="space-y-2">
              {entwurf.masse.map((m, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    aria-label={`Bezeichnung ${i + 1}`}
                    value={m.label}
                    onChange={(e) => setZeile(i, { label: e.target.value })}
                    placeholder="z. B. Breite"
                    className={`${FIELD} flex-1 min-w-0`}
                  />
                  <input
                    aria-label={`Wert ${i + 1}`}
                    data-testid={`library-value-${i}`}
                    value={m.wert}
                    onChange={(e) => setZeile(i, { wert: e.target.value })}
                    placeholder="120 cm"
                    className={`${FIELD} flex-1 min-w-0`}
                  />
                  <button
                    type="button"
                    aria-label={`Zeile ${i + 1} entfernen`}
                    onClick={() => setEntwurf({ ...entwurf, masse: entwurf.masse.filter((_, j) => j !== i) })}
                    className="w-11 h-12 shrink-0 rounded-xl text-[#94A3B8] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                data-testid="library-add-row"
                onClick={() => setEntwurf({ ...entwurf, masse: [...entwurf.masse, { label: '', wert: '' }] })}
                className="min-h-[44px] text-sm font-semibold text-[#3B8B9E] flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Noch ein Maß
              </button>
              <p className="text-sm text-[#94A3B8]">Ohne Einheit gilt Zentimeter.</p>
            </div>
            <textarea
              aria-label="Notiz"
              data-testid="library-note"
              value={entwurf.notiz}
              onChange={(e) => setEntwurf({ ...entwurf, notiz: e.target.value })}
              placeholder="Notiz (wenn nötig)"
              rows={3}
              className={`${FIELD} py-3 resize-none`}
            />
            <button
              type="submit"
              data-testid="library-save"
              disabled={!entwurf.name.trim()}
              className="w-full min-h-[48px] rounded-2xl text-[15px] font-bold text-white border border-[#3B8B9E]/40 disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
            >
              Speichern
            </button>
          </form>
        )}
      </FloatingWindow>
    </div>
  );
};
