import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX
} from 'lucide-react';
import {
  Attachment,
  KnowledgeItem,
  KnowledgeKind,
  Project
} from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { speakText, stopAllSpeech, stopSpeaking, triggerHapticFeedback, unlockAudioPlayback } from '../../services/aiRouter';
import { formatCaptureTimestamp, getCompanionName } from '../../services/storage';
import { extractKnowledgeBlocks } from '../../services/knowledgeBlocks';
import { useSoftList } from '../../hooks/useSoftList';
import { ChangeLogAccordion } from './ChangeLogAccordion';
import { AiTouchedDot } from './AiTouchedDot';
import { EmptyHint } from './EmptyHint';
import { FloatingWindow } from './FloatingWindow';
import { ThemeColors } from './FrontHeader';

interface KnowledgeViewProps {
  activeProject: Project;
  allProjects: Project[];
  themeColors: ThemeColors;
  knowledgeStepReadAloudEnabled?: boolean;
  changeHistoryEnabled?: boolean;
  searchQuery: string;
  highlightedItemId: string | null;
  userApiKey?: string;
  onAddKnowledge?: (
    projectId: string,
    kind: KnowledgeKind,
    title: string,
    content: string,
    attachments?: Attachment[]
  ) => void;
  onUpdateKnowledge?: (
    projectId: string,
    itemId: string,
    title: string,
    content: string
  ) => void;
  onDeleteKnowledge?: (projectId: string, knowledgeId: string) => void;
  onRestoreKnowledge?: (projectId: string, item: KnowledgeItem, insertIndex?: number) => void;
  onUploadKnowledgeAttachment?: (
    projectId: string,
    itemId: string,
    file: File
  ) => void;
  onPreviewAttachment: (att: Attachment) => void;
  onConfirmRedDot: (
    projectId: string,
    section: 'tasks' | 'cart' | 'knowledge',
    itemId: string
  ) => void;
  onMoveKnowledge?: (fromProjectId: string, toProjectId: string, itemId: string) => void;
  onSetActiveAudioGuideExp: (exp: any) => void;
  onOpenSettings?: () => void;
  onAskAi?: (prompt: string) => void;
  onNotify: (msg: string) => void;
  onRegisterUndo?: (action: { message: string; undo: () => void }) => void;
  onConfigMissing?: (msg: string) => void;
}

export const KnowledgeView: React.FC<KnowledgeViewProps> = ({
  activeProject,
  allProjects,
  themeColors,
  knowledgeStepReadAloudEnabled = true,
  changeHistoryEnabled = true,
  searchQuery,
  highlightedItemId: _highlightedItemId,
  userApiKey,
  onAddKnowledge,
  onUpdateKnowledge,
  onDeleteKnowledge,
  onRestoreKnowledge,
  onUploadKnowledgeAttachment,
  onPreviewAttachment,
  onConfirmRedDot,
  onMoveKnowledge,
  onSetActiveAudioGuideExp,
  onOpenSettings,
  onAskAi,
  onNotify,
  onRegisterUndo,
  onConfigMissing
}) => {
  const sectionRef = useSoftList<HTMLElement>();
  const listRef = useSoftList<HTMLDivElement>();
  const [knowledgeFilter, setKnowledgeFilter] = useState<'ALL' | 'explanation' | 'info'>('ALL');
  const [openKnowledge, setOpenKnowledge] = useState<Record<string, boolean>>({});
  const [speakingKnowledgeId, setSpeakingKnowledgeId] = useState<string | null>(null);
  const [speakingBlockKey, setSpeakingBlockKey] = useState<string | null>(null);
  const [isAddingKnowledge, setIsAddingKnowledge] = useState(false);
  const [newKnowledgeKind, setNewKnowledgeKind] = useState<KnowledgeKind>('explanation');
  const [newKnowledgeTitle, setNewKnowledgeTitle] = useState('');
  const [newKnowledgeContent, setNewKnowledgeContent] = useState('');
  const [editingKnowledgeId, setEditingKnowledgeId] = useState<string | null>(null);
  const [editKnowledgeTitle, setEditKnowledgeTitle] = useState('');
  const [editKnowledgeContent, setEditKnowledgeContent] = useState('');

  const projectKnowledge: KnowledgeItem[] = useMemo(() => {
    return Array.isArray(activeProject.knowledge) ? activeProject.knowledge : [];
  }, [activeProject]);

  const filteredKnowledge = useMemo(() => {
    return projectKnowledge.filter((k) => {
      if (knowledgeFilter !== 'ALL' && k.kind !== knowledgeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return k.title.toLowerCase().includes(q) || k.content.toLowerCase().includes(q);
      }
      return true;
    });
  }, [projectKnowledge, knowledgeFilter, searchQuery]);

  const handleSpeakKnowledge = (item: KnowledgeItem) => {
    setSpeakingBlockKey(null);
    if (speakingKnowledgeId === item.id) {
      stopAllSpeech();
      setSpeakingKnowledgeId(null);
      return;
    }
    unlockAudioPlayback();
    stopSpeaking();
    setSpeakingKnowledgeId(item.id);
    triggerHapticFeedback(12);
    speakText(`${item.title}.\n${item.content}`, () => {
      setSpeakingKnowledgeId(null);
    });
  };

  const handleSpeakBlock = (itemId: string, blockIdx: number, blockText: string) => {
    const key = `${itemId}:${blockIdx}`;
    setSpeakingKnowledgeId(null);
    if (speakingBlockKey === key) {
      stopAllSpeech();
      setSpeakingBlockKey(null);
      return;
    }
    unlockAudioPlayback();
    stopAllSpeech();
    setSpeakingBlockKey(key);
    triggerHapticFeedback(12);
    speakText(blockText, () => {
      setSpeakingBlockKey((current) => (current === key ? null : current));
    });
  };

  const handleAskAiClick = (item: KnowledgeItem) => {
    const prompt = `Wissenseintrag "${item.title}":\n${item.content}`;
    if (!userApiKey?.trim()) {
      onConfigMissing?.('Gemini API-Key fehlt. In den Einstellungen hinterlegen.');
      return;
    }
    if (onAskAi) {
      onAskAi(prompt);
    } else {
      navigator.clipboard.writeText(prompt);
      onNotify('Wissen für KI-Assistenten kopiert.');
    }
  };

  const handleDeleteWithUndo = (item: KnowledgeItem) => {
    if (!onDeleteKnowledge) return;
    const itemIndex = projectKnowledge.findIndex((k) => k.id === item.id);
    const backupItem: KnowledgeItem = {
      ...item,
      attachments: item.attachments ? [...item.attachments] : [],
      customMeta: item.customMeta ? { ...item.customMeta } : {}
    };
    triggerHapticFeedback(15);
    onDeleteKnowledge(activeProject.id, item.id);
    setOpenKnowledge((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    if (editingKnowledgeId === item.id) {
      setEditingKnowledgeId(null);
    }
    onRegisterUndo?.({
      message: 'Wissenseintrag gelöscht',
      undo: () => {
        if (onRestoreKnowledge) {
          onRestoreKnowledge(
            activeProject.id,
            backupItem,
            itemIndex >= 0 ? itemIndex : undefined
          );
        } else if (onAddKnowledge) {
          onAddKnowledge(
            activeProject.id,
            backupItem.kind,
            backupItem.title,
            backupItem.content,
            backupItem.attachments
          );
        }
        onNotify('Wissenseintrag wiederhergestellt.');
      }
    });
    onNotify('Wissenseintrag gelöscht.');
  };

  return (
    <section ref={sectionRef} className="space-y-3.5">
      {/* Sektions-Kopf ohne äußeren Kasten */}
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-[18px] h-[18px] text-[#3B8B9E] shrink-0" />
          <h3 className="text-base font-bold text-[#F1F5F9] tracking-wide">
            Wissen
          </h3>
          <span className="text-xs font-semibold text-[#94A3B8] px-2 py-0.5 rounded-full bg-[#1C2028] border border-white/[0.07] font-mono">
            {projectKnowledge.length} Einträge
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsAddingKnowledge((v) => !v)}
          className={`min-h-[44px] min-w-[44px] px-3.5 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer ${isAddingKnowledge
            ? 'bg-[#013C4A] text-white border-[#3B8B9E]/50'
            : 'bg-[#1C2028] hover:bg-[#252A34] text-[#F1F5F9] border-white/[0.07]'
            }`}
          aria-label="Wissenseintrag hinzufügen"
          title="Wissenseintrag hinzufügen"
        >
          <Plus className={`w-4 h-4 ${isAddingKnowledge ? 'text-white' : 'text-[#3B8B9E]'}`} />
          <span className="hidden sm:inline">Eintrag</span>
        </button>
      </div>

      {/* SCHNELLE FILTER-CHIPS: Alle / Abläufe / Infos */}
      <div className="flex items-center gap-2 pb-1 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setKnowledgeFilter('ALL')}
          className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold border shrink-0 transition active:scale-95 cursor-pointer ${knowledgeFilter === 'ALL'
            ? 'bg-[#163A44] text-white border-[#3B8B9E] shadow-sm'
            : 'bg-[#1C2028] text-[#94A3B8] border-white/[0.07] hover:text-white'
            }`}
        >
          Alle ({projectKnowledge.length})
        </button>
        <button
          type="button"
          onClick={() =>
            setKnowledgeFilter((prev) => (prev === 'explanation' ? 'ALL' : 'explanation'))
          }
          className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold border shrink-0 transition active:scale-95 cursor-pointer ${knowledgeFilter === 'explanation'
            ? 'bg-[#163A44] text-white border-[#3B8B9E] shadow-sm'
            : 'bg-[#1C2028] text-[#94A3B8] border-white/[0.07] hover:text-white'
            }`}
        >
          Abläufe ({projectKnowledge.filter((k) => k.kind === 'explanation').length})
        </button>
        <button
          type="button"
          onClick={() =>
            setKnowledgeFilter((prev) => (prev === 'info' ? 'ALL' : 'info'))
          }
          className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold border shrink-0 transition active:scale-95 cursor-pointer ${knowledgeFilter === 'info'
            ? 'bg-[#163A44] text-white border-[#3B8B9E] shadow-sm'
            : 'bg-[#1C2028] text-[#94A3B8] border-white/[0.07] hover:text-white'
            }`}
        >
          Infos ({projectKnowledge.filter((k) => k.kind !== 'explanation').length})
        </button>
      </div>

      {/* Neues Wissen im schwebenden Fenster */}
      <FloatingWindow
        open={isAddingKnowledge}
        title={newKnowledgeKind === 'explanation' ? 'Neuer Ablauf' : 'Neue Info'}
        subtitle={activeProject.name}
        icon={<Plus className="w-5 h-5 text-[#3B8B9E]" />}
        testId="knowledge-add-window"
        onClose={() => {
          setIsAddingKnowledge(false);
          setNewKnowledgeTitle('');
          setNewKnowledgeContent('');
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newKnowledgeTitle.trim()) return;
            onAddKnowledge?.(
              activeProject.id,
              newKnowledgeKind,
              newKnowledgeTitle.trim(),
              newKnowledgeContent.trim()
            );
            setNewKnowledgeTitle('');
            setNewKnowledgeContent('');
            setIsAddingKnowledge(false);
            onNotify('Wissenseintrag gespeichert.');
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-2 bg-[#14171D] p-1 rounded-xl border border-white/10">
            <button
              type="button"
              onClick={() => setNewKnowledgeKind('explanation')}
              className={`min-h-[44px] rounded-lg text-xs font-bold transition cursor-pointer ${newKnowledgeKind === 'explanation'
                ? 'bg-[#163A44] text-white border border-[#3B8B9E]/60 shadow'
                : 'text-[#94A3B8] hover:text-white'
                }`}
            >
              Ablauf / Checkliste
            </button>
            <button
              type="button"
              onClick={() => setNewKnowledgeKind('info')}
              className={`min-h-[44px] rounded-lg text-xs font-bold transition cursor-pointer ${newKnowledgeKind === 'info'
                ? 'bg-[#163A44] text-white border border-[#3B8B9E]/60 shadow'
                : 'text-[#94A3B8] hover:text-white'
                }`}
            >
              Info / Maße / Notiz
            </button>
          </div>

          <input
            type="text"
            autoFocus
            value={newKnowledgeTitle}
            onChange={(e) => setNewKnowledgeTitle(e.target.value)}
            placeholder={
              newKnowledgeKind === 'explanation'
                ? 'Titel des Ablaufs (z. B. Ofen einbrennen)...'
                : 'Titel der Info / Maße (z. B. Gasanschluss-Maße)...'
            }
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm bg-[#14171D] text-[#F1F5F9] border border-white/10 placeholder-[#94A3B8] focus:outline-none focus:border-[#3B8B9E]"
          />
          <textarea
            rows={4}
            value={newKnowledgeContent}
            onChange={(e) => setNewKnowledgeContent(e.target.value)}
            placeholder={
              newKnowledgeKind === 'explanation'
                ? 'Einzelschritte (Zeile für Zeile notieren)...'
                : 'Details, technische Daten, Notizen...'
            }
            className="w-full p-3.5 rounded-xl text-sm bg-[#14171D] text-[#F1F5F9] border border-white/10 placeholder-[#94A3B8] focus:outline-none focus:border-[#3B8B9E]"
          />
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setIsAddingKnowledge(false);
                setNewKnowledgeTitle('');
                setNewKnowledgeContent('');
              }}
              className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-[#94A3B8] hover:text-white transition cursor-pointer"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={!newKnowledgeTitle.trim()}
              className="min-h-[44px] px-5 rounded-xl text-xs font-bold text-white border border-[#3B8B9E]/40 shadow-md active:scale-95 transition disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
            >
              Speichern
            </button>
          </div>
        </form>
      </FloatingWindow>

      {/* WISSENS-LISTE: Karten direkt auf dem Canvas */}
      <div ref={listRef} className="space-y-2.5">
        {filteredKnowledge.length === 0 && !isAddingKnowledge && (
          <EmptyHint testId="knowledge-empty">
            {projectKnowledge.length > 0
              ? 'Kein Eintrag passt zu dieser Auswahl.'
              : `Noch kein Wissen gespeichert – tippe auf das Plus oder sag es ${getCompanionName()}.`}
          </EmptyHint>
        )}
        {filteredKnowledge.map((item) => {
          const isOpen = !!openKnowledge[item.id];
          const isEditing = editingKnowledgeId === item.id;
          const isSpeaking = speakingKnowledgeId === item.id;
          const readableBlocks =
            knowledgeStepReadAloudEnabled !== false ? extractKnowledgeBlocks(item) : [];

          return (
            <div
              key={item.id}
              id={`item-card-${item.id}`}
              className="relative rounded-2xl border transition-all duration-300 overflow-hidden shadow-sm"
              style={{
                backgroundColor: DESIGN_TOKENS.surface,
                borderColor: DESIGN_TOKENS.borderSubtle
              }}
            >
              <div
                className="absolute left-0 top-0 bottom-0 w-[3px]"
                style={{ backgroundColor: themeColors.primary }}
                aria-hidden="true"
              />
              {/* Karten-Ruhezustand */}
              <div
                onClick={() =>
                  setOpenKnowledge((p) => ({ ...p, [item.id]: !p[item.id] }))
                }
                className="p-4 pl-5 flex items-center justify-between gap-3 cursor-pointer select-none"
              >
                <div className="min-w-0 flex-1 flex items-start gap-2.5">
                  {item.aiTouched && (
                    <AiTouchedDot className="w-2.5 h-2.5 mt-1.5" title="Automatisch von KI bearbeitet" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-semibold text-[#94A3B8] uppercase tracking-wider">
                        {item.kind === 'explanation' ? '• Ablauf' : '• Info'}
                      </span>
                      {item.attachments && item.attachments.length > 0 && (
                        <span className="text-xs text-[#3B8B9E] font-medium font-mono">
                          ({item.attachments.length} Anhang{item.attachments.length > 1 ? 'e' : ''})
                        </span>
                      )}
                    </div>
                    <h4 className="text-base sm:text-[17px] font-semibold text-[#F1F5F9] leading-snug break-words">
                      {item.title}
                    </h4>
                  </div>
                </div>

                <div className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#94A3B8] shrink-0">
                  {isOpen ? (
                    <ChevronUp className="w-5 h-5" />
                  ) : (
                    <ChevronDown className="w-5 h-5" />
                  )}
                </div>
              </div>

              {/* Aufgeklappter Zustand */}
              {isOpen && (
                <div className="px-4 pb-4 pt-2.5 border-t border-white/[0.06] space-y-3 bg-[#14171D]/75 animate-fadeIn">
                  {isEditing ? (
                    <div className="space-y-3 pt-2">
                      <input
                        type="text"
                        value={editKnowledgeTitle}
                        onChange={(e) => setEditKnowledgeTitle(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl text-sm bg-[#1C2028] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E]"
                      />
                      <textarea
                        rows={5}
                        value={editKnowledgeContent}
                        onChange={(e) => setEditKnowledgeContent(e.target.value)}
                        className="w-full p-3 rounded-xl text-sm bg-[#1C2028] text-[#F1F5F9] border border-white/10 font-mono focus:outline-none focus:border-[#3B8B9E]"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingKnowledgeId(null)}
                          className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-[#94A3B8] hover:text-white cursor-pointer"
                        >
                          Abbrechen
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!editKnowledgeTitle.trim()) return;
                            onUpdateKnowledge?.(
                              activeProject.id,
                              item.id,
                              editKnowledgeTitle.trim(),
                              editKnowledgeContent
                            );
                            onNotify('Wissenseintrag aktualisiert.');
                            setEditingKnowledgeId(null);
                          }}
                          className="min-h-[44px] px-5 rounded-xl text-xs font-bold text-white border border-[#3B8B9E]/40 shadow-md cursor-pointer"
                          style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
                        >
                          Speichern
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {readableBlocks.length >= 2 ? (
                        <div
                          data-testid={`knowledge-step-blocks-${item.id}`}
                          className="space-y-2 py-2"
                        >
                          {readableBlocks.map((block, idx) => {
                            const blockKey = `${item.id}:${idx}`;
                            const isBlockSpeaking = speakingBlockKey === blockKey;
                            return (
                              <div
                                key={blockKey}
                                className="rounded-xl bg-[#1C2028] border border-white/[0.07] p-3 flex items-start justify-between gap-2.5"
                              >
                                <div className="text-sm text-[#E2E8F0] leading-relaxed whitespace-pre-line break-words min-w-0 flex-1">
                                  {block}
                                </div>
                                <button
                                  type="button"
                                  data-testid={`knowledge-step-read-${item.id}-${idx}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSpeakBlock(item.id, idx, block);
                                  }}
                                  className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 border shrink-0 active:scale-95 transition cursor-pointer ${isBlockSpeaking
                                    ? 'bg-[#163A44] text-white border-[#3B8B9E] animate-pulse'
                                    : 'bg-[#14171D] hover:bg-[#252A34] text-[#3B8B9E] hover:text-white border-white/10'
                                    }`}
                                  aria-label={
                                    isBlockSpeaking
                                      ? `Vorlesen von Punkt ${idx + 1} stoppen`
                                      : `Punkt ${idx + 1} vorlesen`
                                  }
                                >
                                  {isBlockSpeaking ? (
                                    <>
                                      <VolumeX className="w-4 h-4 shrink-0" />
                                      <span>Stopp</span>
                                    </>
                                  ) : (
                                    <>
                                      <Volume2 className="w-4 h-4 shrink-0" />
                                      <span>Vorlesen</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-sm text-[#E2E8F0] leading-relaxed whitespace-pre-line py-2">
                          {item.content}
                        </div>
                      )}

                      {(item.capturedAt || item.captureContext) && (
                        <div
                          data-testid={`knowledge-captured-meta-${item.id}`}
                          className="text-xs font-mono text-[#94A3B8] flex items-center flex-wrap gap-x-2 gap-y-0.5 pb-1"
                        >
                          {item.capturedAt && <span>{formatCaptureTimestamp(item.capturedAt)}</span>}
                          {item.captureContext && <span>· {item.captureContext}</span>}
                        </div>
                      )}

                      {/* KI-Bestätigung: ruhige Fläche, nur der Punkt ist rot */}
                      {item.aiTouched && (
                        <div className="p-3 rounded-xl bg-[#1C2028] border border-white/[0.07] flex items-center justify-between gap-2">
                          <span className="text-xs text-[#F1F5F9] font-medium flex items-center gap-2 min-w-0">
                            <AiTouchedDot className="w-2 h-2" />
                            <span className="min-w-0 break-words">
                              KI-Änderung prüfen: {item.changeReason || 'KI-Zuordnung'}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onConfirmRedDot(
                                activeProject.id,
                                'knowledge',
                                item.id
                              )
                            }
                            className="min-h-[44px] px-3.5 rounded-xl bg-[#252A34] hover:bg-[#2C3340] text-[#F1F5F9] border border-white/10 text-xs font-bold shrink-0 transition cursor-pointer"
                          >
                            Bestätigen
                          </button>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] flex-wrap gap-2">
                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (item.kind === 'explanation') {
                                onSetActiveAudioGuideExp(item);
                              } else {
                                handleSpeakKnowledge(item);
                              }
                            }}
                            className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 border active:scale-95 transition cursor-pointer ${isSpeaking
                              ? 'bg-[#163A44] text-white border-[#3B8B9E] animate-pulse'
                              : 'bg-[#1C2028] hover:bg-[#252A34] text-[#3B8B9E] hover:text-white border-white/[0.07]'
                              }`}
                            title={
                              item.kind === 'explanation'
                                ? 'Freihändigen Audio-Guide starten'
                                : isSpeaking
                                  ? 'Vorlesen anhalten'
                                  : 'Text flüssig vorlesen'
                            }
                          >
                            {isSpeaking ? (
                              <>
                                <VolumeX className="w-4 h-4" />
                                <span>Stopp</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-4 h-4" />
                                <span>{item.kind === 'explanation' ? 'Audio-Guide' : 'Vorlesen'}</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigator.clipboard.writeText(`${item.title}\n\n${item.content}`);
                              triggerHapticFeedback(10);
                              onNotify('Wissenseintrag in die Zwischenablage kopiert.');
                            }}
                            className="min-h-[44px] px-3.5 rounded-xl bg-[#1C2028] hover:bg-[#252A34] text-[#F1F5F9] hover:text-[#3B8B9E] text-xs font-semibold flex items-center gap-2 border border-white/[0.07] active:scale-95 transition cursor-pointer"
                          >
                            <Copy className="w-4 h-4 text-[#3B8B9E]" />
                            <span>Kopieren</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingKnowledgeId(item.id);
                              setEditKnowledgeTitle(item.title);
                              setEditKnowledgeContent(item.content);
                            }}
                            className="min-h-[44px] px-3.5 rounded-xl bg-[#1C2028] hover:bg-[#252A34] text-[#94A3B8] hover:text-white text-xs font-semibold flex items-center gap-2 border border-white/[0.07] active:scale-95 transition cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                            <span>Bearbeiten</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAskAiClick(item);
                            }}
                            className="min-h-[44px] px-3.5 rounded-xl bg-[#1C2028] hover:bg-[#163A44] text-[#3B8B9E] hover:text-white text-xs font-semibold flex items-center gap-2 border border-[#3B8B9E]/35 active:scale-95 transition cursor-pointer"
                            title="Diesen Eintrag direkt an die KI übergeben"
                          >
                            <Sparkles className="w-4 h-4" />
                            <span>KI fragen</span>
                          </button>

                          {onDeleteKnowledge && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteWithUndo(item);
                              }}
                              className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold bg-[#EF4444]/10 hover:bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/25 flex items-center gap-2 active:scale-95 transition cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4 shrink-0" />
                              <span>Löschen</span>
                            </button>
                          )}
                        </div>

                        <label
                          className="cursor-pointer min-h-[44px] px-4 rounded-xl text-xs font-bold text-white border border-[#3B8B9E]/40 flex items-center gap-2 shadow-sm active:scale-95 transition"
                          style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
                        >
                          <Upload className="w-4 h-4" />
                          <span>Foto / PDF anhängen</span>
                          <input
                            type="file"
                            accept="image/*,.pdf,.txt,.md"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) {
                                onUploadKnowledgeAttachment?.(activeProject.id, item.id, f);
                              }
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>

                      {/* Änderungs-Chronologie (standardmäßig zugeklappt) */}
                      {changeHistoryEnabled !== false &&
                        Array.isArray(item.changeLog) &&
                        item.changeLog.length > 0 && (
                          <ChangeLogAccordion itemId={item.id} entries={item.changeLog} />
                        )}

                      {/* In anderes Projekt verschieben */}
                      {allProjects.filter((p) => !p.archived && p.id !== activeProject.id).length > 0 && (
                        <div className="pt-2 border-t border-white/[0.06]">
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              if (e.target.value) {
                                onMoveKnowledge?.(activeProject.id, e.target.value, item.id);
                              }
                            }}
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl text-xs bg-[#14171D] text-[#F1F5F9] border border-white/10 focus:outline-none focus:border-[#3B8B9E] cursor-pointer"
                          >
                            <option value="" disabled>
                              In anderes Projekt verschieben...
                            </option>
                            {allProjects
                              .filter((p) => !p.archived && p.id !== activeProject.id)
                              .map((p) => (
                                <option key={p.id} value={p.id}>
                                  Verschieben nach: {p.name}
                                </option>
                              ))}
                          </select>
                        </div>
                      )}

                      {/* Anhänge-Liste */}
                      {item.attachments &&
                        item.attachments.map((att) => (
                          <div
                            key={att.id}
                            onClick={() => onPreviewAttachment(att)}
                            className="min-h-[48px] p-3 rounded-xl bg-[#1C2028] hover:bg-[#252A34] border border-white/[0.07] flex items-center justify-between text-xs cursor-pointer active:scale-[0.99] transition"
                          >
                            <span className="text-[#F1F5F9] font-medium truncate">
                              {att.name}
                            </span>
                            <span className="text-xs font-semibold text-[#3B8B9E] ml-2 shrink-0 font-mono">
                              Öffnen / Maß-Pin ({att.size})
                            </span>
                          </div>
                        ))}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* BEREICHS-EINSTELLUNGEN */}
      <div className="pt-2">
        <button
          type="button"
          onClick={() => onOpenSettings?.()}
          className="w-full min-h-[44px] py-2.5 px-4 rounded-xl text-xs font-semibold text-[#CBD5E1] hover:text-white bg-[#1C2028]/70 hover:bg-[#252A34] border border-white/[0.07] flex items-center justify-center gap-2 active:scale-95 transition cursor-pointer"
        >
          <Settings className="w-4 h-4 text-[#3B8B9E]" />
          <span>Wissen-Einstellungen &amp; Sprachausgabe</span>
        </button>
      </div>
    </section>
  );
};
