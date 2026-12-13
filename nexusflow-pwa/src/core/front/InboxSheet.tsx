import React, { useEffect, useState } from 'react';
import { Inbox, Trash2, X } from 'lucide-react';
import { InboxItem, OfflineAudioMemo, Project } from '../../types';
import { findPrivateDefaultProject } from '../../config/brandConfig';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { getCompanionName } from '../../services/storage';
import { CalendarLinkButtons } from '../companion/CalendarLinkButtons';

type ThoughtKind = 'task' | 'cart' | 'knowledge';

interface InboxSheetProps {
  items: InboxItem[];
  memos: OfflineAudioMemo[];
  projects: Project[];
  hasAiAccess: boolean;
  onFile: (item: InboxItem, kind: ThoughtKind, projectId: string) => void;
  onAskCompanion: (item: InboxItem) => void;
  onCalendarSaved: (item: InboxItem) => void;
  onDelete: (item: InboxItem) => void;
  onDeleteMemo: (memo: OfflineAudioMemo) => void;
  onClose: () => void;
}

const KINDS: Array<{ kind: ThoughtKind; label: string }> = [
  { kind: 'task', label: 'Aufgabe' },
  { kind: 'cart', label: 'Einkauf' },
  { kind: 'knowledge', label: 'Notiz' }
];

function formatWhen(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const time = date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  if (date.toDateString() === new Date().toDateString()) return `Heute, ${time}`;
  return `${date.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })}, ${time}`;
}

const DeleteButton: React.FC<{ label: string; onClick: () => void }> = ({ label, onClick }) => (
  <button
    type="button"
    aria-label={label}
    onClick={onClick}
    className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-1.5 -mt-1.5 rounded-xl text-[#94A3B8] hover:text-white flex items-center justify-center shrink-0 active:scale-95 transition cursor-pointer"
  >
    <Trash2 className="w-4 h-4" />
  </button>
);

const InboxCard: React.FC<
  { item: InboxItem; defaultProjectId: string } & Pick<
    InboxSheetProps,
    'projects' | 'hasAiAccess' | 'onFile' | 'onAskCompanion' | 'onCalendarSaved' | 'onDelete'
  >
> = ({
  item,
  defaultProjectId,
  projects,
  hasAiAccess,
  onFile,
  onAskCompanion,
  onCalendarSaved,
  onDelete
}) => {
  const [projectId, setProjectId] = useState(
    projects.some((p) => p.id === item.projectId) ? item.projectId! : defaultProjectId
  );
  const hint =
    item.status === 'unclear'
      ? item.note
      : hasAiAccess
        ? 'Wird automatisch einsortiert, sobald es geht.'
        : undefined;

  return (
    <li
      data-testid={`inbox-item-${item.id}`}
      className="rounded-2xl border border-white/[0.07] bg-[#14171D] p-3.5 space-y-2.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm text-[#F1F5F9] leading-snug break-words whitespace-pre-line">{item.text}</p>
          <p className="text-xs text-[#94A3B8] mt-1">{formatWhen(item.createdAt)}</p>
        </div>
        <DeleteButton label="Gedanke löschen" onClick={() => onDelete(item)} />
      </div>

      {hint && (
        <p className="text-xs text-[#CBD5E1] leading-relaxed break-words whitespace-pre-line line-clamp-6">{hint}</p>
      )}

      <CalendarLinkButtons links={item.calendarLinks} onOpened={() => onCalendarSaved(item)} />

      <label className="block text-xs text-[#94A3B8]">
        Wohin?
        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          data-testid={`inbox-project-${item.id}`}
          className="mt-1 w-full min-h-[44px] px-3 rounded-xl bg-[#252A34] border border-white/10 text-[#F1F5F9] text-sm"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>

      <div className="grid grid-cols-3 gap-2">
        {/* Der Einkauf kann keine Fotos halten */}
        {KINDS.filter(({ kind }) => kind !== 'cart' || !item.attachment).map(({ kind, label }) => (
          <button
            key={kind}
            type="button"
            data-testid={`inbox-file-${kind}-${item.id}`}
            onClick={() => onFile(item, kind, projectId)}
            className="min-h-[44px] px-2 rounded-xl text-xs font-semibold bg-[#252A34] border border-white/10 text-[#F1F5F9] active:scale-95 transition cursor-pointer"
          >
            {label}
          </button>
        ))}
      </div>

      {hasAiAccess && !item.attachment && (
        <button
          type="button"
          data-testid={`inbox-ask-${item.id}`}
          onClick={() => onAskCompanion(item)}
          className="w-full min-h-[44px] px-3 rounded-xl text-xs font-semibold text-[#3B8B9E] border border-[#3B8B9E]/40 active:scale-95 transition cursor-pointer"
        >
          Mit {getCompanionName()} klären
        </button>
      )}
    </li>
  );
};

/** Alles, was noch keinen Platz hat. Hier geht nichts von selbst verloren. */
export const InboxSheet: React.FC<InboxSheetProps> = ({
  items,
  memos,
  projects,
  onDeleteMemo,
  onClose,
  ...cardProps
}) => {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const defaultProjectId = (findPrivateDefaultProject(projects) || projects[0])?.id || '';

  return (
    <div
      className="fixed inset-0 z-[58] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 bandit-overlay"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Eingang"
        data-testid="inbox-sheet"
        className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[#1C2028] border border-white/[0.07] shadow-2xl overflow-hidden bandit-panel bandit-safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-white/[0.07] flex items-center justify-between gap-3 bg-[#14171D]/75 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Inbox className="w-5 h-5 text-[#E5A93C] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-[#F1F5F9]">Eingang</h2>
              <p className="text-xs text-[#94A3B8]">Gedanken, die noch keinen Platz haben</p>
            </div>
          </div>
          <button
            type="button"
            data-testid="inbox-close-btn"
            onClick={onClose}
            aria-label="Eingang schließen"
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl text-[#F1F5F9] border border-white/10 flex items-center justify-center active:scale-95 transition cursor-pointer shrink-0"
            style={{ backgroundColor: DESIGN_TOKENS.surfaceElevated }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 pb-20">
          {items.length + memos.length === 0 ? (
            <p className="text-sm text-[#94A3B8] text-center py-8">Alles einsortiert.</p>
          ) : (
            <ul className="space-y-3">
              {memos.map((memo) => (
                <li
                  key={memo.id}
                  data-testid={`inbox-memo-${memo.id}`}
                  className="rounded-2xl border border-white/[0.07] bg-[#14171D] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm text-[#F1F5F9]">Aufnahme, {memo.durationSec} s</p>
                      <p className="text-xs text-[#94A3B8] mt-1">{formatWhen(memo.createdAt)}</p>
                    </div>
                    <DeleteButton label="Aufnahme löschen" onClick={() => onDeleteMemo(memo)} />
                  </div>
                  {memo.audioDataUrl && <audio controls src={memo.audioDataUrl} className="w-full h-11" />}
                  <p className="text-xs text-[#CBD5E1] leading-relaxed">
                    {cardProps.hasAiAccess
                      ? 'Wird aufgeschrieben und einsortiert, sobald es geht.'
                      : 'Zum Aufschreiben fehlt noch der Zugang zur KI (Einstellungen).'}
                  </p>
                </li>
              ))}
              {items.map((item) => (
                <InboxCard
                  key={item.id}
                  item={item}
                  defaultProjectId={defaultProjectId}
                  projects={projects}
                  {...cardProps}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
