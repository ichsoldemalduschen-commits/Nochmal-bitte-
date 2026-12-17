import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Plus,
  Trash2
} from 'lucide-react';
import { AppFeedbackCategory, AppFeedbackEntry } from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { FloatingWindow } from './FloatingWindow';
import { formatAppFeedbackReportMarkdown, formatNow } from '../../services/storage';

interface AppFeedbackWorkshopPanelProps {
  entries: AppFeedbackEntry[];
  onUpdateEntries: (next: AppFeedbackEntry[]) => void;
  defaultProjectName: string;
  screenLabel: string;
  onNotify: (msg: string) => void;
}

function inferAppFeedbackCategory(text: string): AppFeedbackCategory {
  if (/\b(?:idee|vorschlag|wunsch|verbesserung|feature)\b/i.test(text)) return 'idea';
  if (/\b(?:ux|design|layout|button|knopf|anzeige|darstellung)\b/i.test(text)) return 'ux';
  return 'bug';
}

/**
 * Gemeinsam genutzte App-Werkstatt (APP_FEEDBACK_LOG) für Zentrale (Bereich 5)
 * und App-Deck, damit Status-Haken, Quick-Capture und Markdown-Export
 * stets exakt denselben Datenstand nutzen.
 */
export const AppFeedbackWorkshopPanel: React.FC<AppFeedbackWorkshopPanelProps> = ({
  entries,
  onUpdateEntries,
  defaultProjectName,
  screenLabel,
  onNotify
}) => {
  const [newFeedbackTitle, setNewFeedbackTitle] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [showDoneEntries, setShowDoneEntries] = useState(true);

  const openEntries = entries.filter((e) => e.status !== 'done');
  const doneEntries = entries.filter((e) => e.status === 'done');

  const handleAddFeedbackManual = () => {
    const clean = newFeedbackTitle.trim();
    if (!clean) return;
    const commitStr = typeof __BUILD_COMMIT__ !== 'undefined' ? __BUILD_COMMIT__ : 'local';
    const entry: AppFeedbackEntry = {
      id: `fb-${Date.now()}`,
      createdAt: formatNow(),
      category: inferAppFeedbackCategory(clean),
      title: clean,
      details: clean,
      screen: screenLabel,
      projectName: defaultProjectName || 'Allgemein',
      buildCommit: commitStr,
      status: 'open'
    };
    onUpdateEntries([entry, ...entries]);
    setNewFeedbackTitle('');
    setAddOpen(false);
    onNotify('Eintrag unter „Fehler & Ideen“ gespeichert.');
  };

  const handleCopyFeedbackMarkdown = async () => {
    const md = formatAppFeedbackReportMarkdown(entries);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(md);
      } else if (typeof document !== 'undefined') {
        const ta = document.createElement('textarea');
        ta.value = md;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      onNotify('Liste kopiert.');
    } catch {
      onNotify('Kopieren fehlgeschlagen.');
    }
  };

  const renderEntryRow = (entry: AppFeedbackEntry) => {
    const isDone = entry.status === 'done';
    return (
      <div
        key={entry.id}
        data-testid={`app-feedback-item-${entry.id}`}
        className={`p-3 rounded-2xl bg-[#14171D] border border-white/[0.07] space-y-1.5 transition ${
          isDone ? 'opacity-65' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            data-testid={`btn-toggle-feedback-${entry.id}`}
            aria-label={isDone ? 'Als offen markieren' : 'Als erledigt markieren'}
            aria-pressed={isDone}
            onClick={() => {
              onUpdateEntries(
                entries.map((it) =>
                  it.id === entry.id
                    ? { ...it, status: isDone ? 'open' : 'done' }
                    : it
                )
              );
            }}
            className={`min-h-[44px] min-w-[44px] px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition ${
              isDone
                ? 'bg-[#2E9E6B]/20 border-[#34D399]/45 text-[#34D399]'
                : 'bg-[#252A34] border-white/10 text-[#CBD5E1] hover:text-white'
            }`}
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{isDone ? 'Erledigt' : 'Offen'}</span>
          </button>

          <div className="min-w-0 flex-1 pt-1">
            <span
              className={`text-sm font-semibold block break-words leading-snug ${
                isDone ? 'text-[#94A3B8]' : 'text-[#F1F5F9]'
              }`}
            >
              {entry.title}
            </span>
            {entry.details && entry.details !== entry.title && (
              <p
                className={`text-xs mt-1 leading-relaxed break-words ${
                  isDone ? 'text-[#94A3B8]/70' : 'text-[#CBD5E1]'
                }`}
              >
                {entry.details}
              </p>
            )}
            <div className="text-xs text-[#94A3B8]/80 mt-1 break-words">
              {entry.screen} · {entry.projectName} · {entry.createdAt}
            </div>
          </div>

          <button
            type="button"
            data-testid={`btn-delete-feedback-${entry.id}`}
            aria-label={`Eintrag ${entry.title} löschen`}
            onClick={() => {
              onUpdateEntries(entries.filter((it) => it.id !== entry.id));
              onNotify('App-Feedback gelöscht.');
            }}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#EF4444] hover:bg-[#EF4444]/10 shrink-0 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div data-testid="app-feedback-panel" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="px-1 text-[15px] text-[#CBD5E1]">
          {openEntries.length === 0 ? 'Nichts offen' : `${openEntries.length} offen`}
        </p>
        <button
          type="button"
          data-testid="btn-open-app-feedback"
          aria-label="Eintrag hinzufügen"
          onClick={() => setAddOpen(true)}
          className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-md active:scale-95 transition shrink-0 cursor-pointer"
          style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      <FloatingWindow
        open={addOpen}
        title="Fehler oder Idee"
        subtitle="Was ist dir aufgefallen?"
        onClose={() => setAddOpen(false)}
        testId="app-feedback-window"
      >
        <textarea
          data-testid="input-app-feedback-title"
          autoFocus
          rows={3}
          value={newFeedbackTitle}
          onChange={(e) => setNewFeedbackTitle(e.target.value)}
          placeholder="Zum Beispiel: Knopf ist zu klein"
          className="w-full min-w-0 px-3.5 py-3 rounded-2xl text-[15px] bg-[#14171D] text-[#F1F5F9] placeholder-[#64748B] border border-white/10 focus:outline-none focus:border-[#3B8B9E] resize-none"
        />
        <button
          type="button"
          data-testid="btn-add-app-feedback"
          disabled={!newFeedbackTitle.trim()}
          onClick={handleAddFeedbackManual}
          className="w-full min-h-[48px] rounded-2xl text-[15px] font-bold text-white active:scale-95 transition cursor-pointer disabled:opacity-40"
          style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
        >
          Speichern
        </button>
      </FloatingWindow>

      {/* Export & Erledigte leeren */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="btn-copy-feedback-markdown"
          onClick={() => void handleCopyFeedbackMarkdown()}
          className="flex-1 min-w-[160px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#14171D] text-[#3B8B9E] border border-[#3B8B9E]/40 flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
        >
          <Copy className="w-4 h-4 shrink-0" />
          <span>Liste kopieren</span>
        </button>
        <button
          type="button"
          data-testid="btn-clear-done-feedback"
          disabled={doneEntries.length === 0}
          onClick={() => {
            onUpdateEntries(entries.filter((e) => e.status !== 'done'));
            onNotify('Erledigte entfernt.');
          }}
          className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#EF4444]/10 text-[#EF4444] border border-[#EF4444]/25 flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer disabled:opacity-40"
        >
          <Trash2 className="w-4 h-4 shrink-0" />
          <span>Erledigte entfernen</span>
        </button>
      </div>

      {/* Einstellungen Sammelliste: Offene oben, Erledigte sauber abgetrennt/ausklappbar */}
      {entries.length === 0 ? (
        <p className="text-xs text-[#94A3B8]">
          Noch nichts notiert. Tipp auf „+“ oder sag Gisela zum Beispiel „App-Fehler: …“.
        </p>
      ) : (
        <div data-testid="app-feedback-list" className="space-y-2.5">
          {openEntries.length > 0 && (
            <div data-testid="app-feedback-open-list" className="space-y-2">
              {openEntries.map(renderEntryRow)}
            </div>
          )}

          {doneEntries.length > 0 && (
            <div className="pt-1 border-t border-white/10 space-y-2">
              <button
                type="button"
                data-testid="btn-toggle-done-feedback-section"
                aria-expanded={showDoneEntries}
                onClick={() => setShowDoneEntries((v) => !v)}
                className="w-full min-h-[44px] px-3 py-1.5 rounded-xl bg-[#14171D] border border-white/[0.07] text-xs font-semibold text-[#94A3B8] hover:text-white flex items-center justify-between cursor-pointer transition"
              >
                <span>Erledigt ({doneEntries.length})</span>
                {showDoneEntries ? (
                  <ChevronUp className="w-4 h-4 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" />
                )}
              </button>
              {showDoneEntries && (
                <div data-testid="app-feedback-done-list" className="space-y-2">
                  {doneEntries.map(renderEntryRow)}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
