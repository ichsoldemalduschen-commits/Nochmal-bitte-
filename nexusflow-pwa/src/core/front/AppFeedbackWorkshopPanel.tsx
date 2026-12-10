import React, { useState } from 'react';
import {
  Check,
  Copy,
  Plus,
  Trash2
} from 'lucide-react';
import { AppFeedbackCategory, AppFeedbackEntry, THEME } from '../../types';
import { formatAppFeedbackReportMarkdown, formatNow } from '../../services/storage';

interface AppFeedbackWorkshopPanelProps {
  entries: AppFeedbackEntry[];
  onUpdateEntries: (next: AppFeedbackEntry[]) => void;
  defaultProjectName: string;
  screenLabel: string;
  onNotify: (msg: string) => void;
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
  const [newFeedbackCategory, setNewFeedbackCategory] = useState<AppFeedbackCategory>('bug');

  const doneFeedbackCount = entries.filter((e) => e.status === 'done').length;

  const handleAddFeedbackManual = () => {
    const clean = newFeedbackTitle.trim();
    if (!clean) return;
    const commitStr = typeof __BUILD_COMMIT__ !== 'undefined' ? __BUILD_COMMIT__ : 'local';
    const entry: AppFeedbackEntry = {
      id: `fb-${Date.now()}`,
      createdAt: formatNow(),
      category: newFeedbackCategory,
      title: clean,
      details: clean,
      screen: screenLabel,
      projectName: defaultProjectName || 'Allgemein',
      buildCommit: commitStr,
      status: 'open'
    };
    onUpdateEntries([entry, ...entries]);
    setNewFeedbackTitle('');
    onNotify('Eintrag im App-Werkstatt-Log gespeichert.');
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
      onNotify('Markdown-Report in Zwischenablage kopiert ✓');
    } catch {
      onNotify('Kopieren fehlgeschlagen.');
    }
  };

  return (
    <div data-testid="app-feedback-panel" className="space-y-3">
      {/* Kompakter Quick-Eintrag */}
      <div className="space-y-2">
        <div className="flex gap-1.5 flex-wrap">
          {(
            [
              { id: 'bug', label: 'Bug' },
              { id: 'idea', label: 'Idee' },
              { id: 'ux', label: 'UX' }
            ] as const
          ).map((cat) => (
            <button
              type="button"
              key={cat.id}
              onClick={() => setNewFeedbackCategory(cat.id)}
              className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                newFeedbackCategory === cat.id
                  ? 'bg-[#E5A93C]/20 border-[#E5A93C] text-[#E5A93C]'
                  : 'bg-[#181A1B] border-white/10 text-[#94A3B8] hover:text-white'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            data-testid="input-app-feedback-title"
            value={newFeedbackTitle}
            onChange={(e) => setNewFeedbackTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newFeedbackTitle.trim()) {
                handleAddFeedbackManual();
              }
            }}
            placeholder="App-Bug, UX-Wunsch oder Idee notieren..."
            className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-xl text-xs bg-[#181A1B] text-white border border-white/10"
          />
          <button
            type="button"
            data-testid="btn-add-app-feedback"
            disabled={!newFeedbackTitle.trim()}
            onClick={handleAddFeedbackManual}
            className="min-h-[44px] min-w-[44px] px-3.5 py-1.5 rounded-xl text-xs font-bold text-white flex items-center justify-center active:scale-95 transition shrink-0 cursor-pointer disabled:opacity-40"
            style={{ backgroundColor: THEME.accentPrimary }}
            aria-label="App-Feedback hinzufügen"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Export & Erledigte leeren */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="btn-copy-feedback-markdown"
          onClick={() => void handleCopyFeedbackMarkdown()}
          className="flex-1 min-w-[160px] min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#181A1B] text-[#14B8A6] border border-[#14B8A6]/40 flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
        >
          <Copy className="w-4 h-4 shrink-0" />
          <span>Report als Markdown kopieren</span>
        </button>
        <button
          type="button"
          data-testid="btn-clear-done-feedback"
          disabled={doneFeedbackCount === 0}
          onClick={() => {
            onUpdateEntries(entries.filter((e) => e.status !== 'done'));
            onNotify('Erledigte Feedback-Einträge geleert.');
          }}
          className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-[#181A1B] text-[#E5A93C] border border-[#E5A93C]/30 flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer disabled:opacity-40"
        >
          <Trash2 className="w-4 h-4 shrink-0" />
          <span>Erledigte leeren</span>
        </button>
      </div>

      {/* Liste der Feedback-Einträge */}
      {entries.length === 0 ? (
        <p className="text-xs text-[#94A3B8]">
          Noch keine App-Werkstatt-Einträge. Per Sprache z. B. „App-Bug: …“ einsprechen.
        </p>
      ) : (
        <div className="space-y-2 max-h-72 overflow-y-auto">
          {entries.map((entry) => {
            const isDone = entry.status === 'done';
            return (
              <div
                key={entry.id}
                data-testid={`app-feedback-item-${entry.id}`}
                className={`p-2.5 rounded-xl bg-[#181A1B] border border-white/5 space-y-1.5 ${
                  isDone ? 'opacity-55' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    data-testid={`btn-toggle-feedback-${entry.id}`}
                    aria-label={isDone ? 'Als offen markieren' : 'Als erledigt markieren'}
                    onClick={() => {
                      onUpdateEntries(
                        entries.map((it) =>
                          it.id === entry.id
                            ? { ...it, status: isDone ? 'open' : 'done' }
                            : it
                        )
                      );
                    }}
                    className={`min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 shrink-0 cursor-pointer transition ${
                      isDone
                        ? 'bg-[#14B8A6]/15 border-[#14B8A6]/40 text-[#14B8A6]'
                        : 'bg-[#242930] border-white/10 text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>{isDone ? 'Erledigt' : 'Offen'}</span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                          entry.category === 'bug'
                            ? 'bg-[#E5A93C]/15 text-[#E5A93C]'
                            : 'bg-[#14B8A6]/15 text-[#14B8A6]'
                        }`}
                      >
                        {entry.category.toUpperCase()}
                      </span>
                      <span
                        className={`text-xs font-semibold text-[#F1F5F9] break-words ${
                          isDone ? 'line-through text-[#94A3B8]' : ''
                        }`}
                      >
                        {entry.title}
                      </span>
                    </div>
                    {entry.details && entry.details !== entry.title && (
                      <p className="text-xs text-[#94A3B8] mt-1 leading-snug break-words">
                        {entry.details}
                      </p>
                    )}
                    <div className="text-xs font-mono text-[#94A3B8]/80 mt-1 break-all">
                      {entry.screen} · {entry.projectName} · {entry.buildCommit} ·{' '}
                      {entry.createdAt}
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
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#E5A93C] shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
