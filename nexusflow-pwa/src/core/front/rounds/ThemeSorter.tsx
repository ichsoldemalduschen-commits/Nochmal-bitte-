import React, { useState } from 'react';
import { Project, TaskItem, WeeklyPlanBlock } from '../../../types';
import { DESIGN_TOKENS } from '../../../config/designTokens';
import { getCompanionName } from '../../../services/storage';
import { listThemes } from '../../../services/rounds';
import { suggestThemes } from '../../../services/themeSorter';
import { sameTheme } from '../../../services/weekSchedule';
import { AiTouchedDot } from '../AiTouchedDot';
import { RoundCard, roundPrimaryClass, roundQuietClass } from './RoundParts';

interface ThemeSorterProps {
  projects: Project[];
  blocks: WeeklyPlanBlock[];
  userApiKey: string;
  /** Übernimmt die Themen auf einen Schlag, mit Rückgängig */
  onApply: (themes: Array<{ projectId: string; taskId: string; theme: string }>) => void;
}

const NEW_THEME = '__neu__';

/** Aufgaben ohne Thema: erst Vorschläge, dann drüberschauen, dann übernehmen. */
export const ThemeSorter: React.FC<ThemeSorterProps> = ({ projects, blocks, userApiKey, onApply }) => {
  const groups = projects
    .filter((p) => !p.archived)
    .map((project) => ({
      project,
      tasks: project.tasks.filter((t) => !t.completed && !t.assemblyGroup?.trim())
    }))
    .filter((g) => g.tasks.length > 0);
  const [choice, setChoice] = useState<Map<string, string>>(new Map());
  const [fromAi, setFromAi] = useState<Set<string>>(new Set());
  const [typing, setTyping] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const choose = (taskId: string, theme: string) => {
    setChoice((prev) => new Map(prev).set(taskId, theme));
    setFromAi((prev) => {
      const next = new Set(prev);
      next.delete(taskId);
      return next;
    });
  };

  const suggest = async () => {
    setBusy(true);
    setNote('');
    const nextChoice = new Map(choice);
    const nextAi = new Set<string>();
    let usedAi = false;
    for (const { project, tasks } of groups) {
      const open = tasks.filter((t) => !choice.get(t.id));
      const res = await suggestThemes(project, open, listThemes(project, blocks), userApiKey);
      usedAi = usedAi || res.usedAi;
      for (const p of res.proposals) {
        if (!p.theme) continue;
        nextChoice.set(p.taskId, p.theme);
        if (p.byAi) nextAi.add(p.taskId);
      }
    }
    setChoice(nextChoice);
    setFromAi(nextAi);
    setBusy(false);
    setNote(
      usedAi
        ? 'Schau kurz drüber. Es gilt erst, wenn du übernimmst.'
        : nextChoice.size > 0
          ? 'Ohne KI habe ich nur gleiche Wörter gefunden. Den Rest kannst du selbst wählen.'
          : 'Gerade ohne KI. Du kannst die Themen selbst wählen.'
    );
  };

  const chosen = groups.flatMap(({ project, tasks }) =>
    tasks
      .map((t) => ({ projectId: project.id, taskId: t.id, theme: (choice.get(t.id) || '').trim() }))
      .filter((entry) => entry.theme)
  );

  const renderTask = (project: Project, task: TaskItem) => {
    const value = choice.get(task.id) || '';
    const known = listThemes(project, blocks);
    const options = [...known];
    // Vorschläge für dieses Projekt stehen auch bei den anderen Aufgaben zur Wahl
    project.tasks.forEach((t) => {
      const theme = choice.get(t.id)?.trim();
      if (theme && t.id !== typing && !options.some((o) => sameTheme(o, theme))) options.push(theme);
    });
    return (
      <li key={task.id} className="space-y-1.5 py-1.5">
        <p className="text-[15px] text-[#F1F5F9] leading-snug break-words flex items-center gap-2">
          {fromAi.has(task.id) && <AiTouchedDot />}
          <span className="min-w-0">{task.title}</span>
        </p>
        {typing === task.id ? (
          <input
            autoFocus
            aria-label={`Neues Thema für „${task.title}“`}
            data-testid={`theme-input-${task.id}`}
            value={value}
            maxLength={40}
            placeholder="Neues Thema"
            onChange={(e) => choose(task.id, e.target.value)}
            onBlur={() => setTyping(null)}
            onKeyDown={(e) => e.key === 'Enter' && setTyping(null)}
            className="w-full min-h-[44px] px-3 rounded-xl bg-[#14171D] border border-white/10 text-[#F1F5F9] text-sm"
          />
        ) : (
          <select
            aria-label={`Thema für „${task.title}“`}
            data-testid={`theme-select-${task.id}`}
            value={value}
            onChange={(e) => {
              if (e.target.value === NEW_THEME) {
                choose(task.id, '');
                setTyping(task.id);
              } else {
                choose(task.id, e.target.value);
              }
            }}
            className="w-full min-h-[44px] px-3 rounded-xl bg-[#14171D] border border-white/10 text-[#F1F5F9] text-sm"
          >
            <option value="">Ohne Thema</option>
            {options.map((theme) => (
              <option key={theme} value={theme}>
                {theme}
              </option>
            ))}
            <option value={NEW_THEME}>Neues Thema …</option>
          </select>
        )}
      </li>
    );
  };

  return (
    <div data-testid="theme-sorter" className="space-y-3">
      <button
        type="button"
        data-testid="theme-suggest"
        disabled={busy}
        onClick={() => void suggest()}
        className="w-full min-h-[48px] px-4 rounded-2xl text-sm font-semibold text-[#F1F5F9] bg-[#14171D] border border-[#3B8B9E]/40 disabled:opacity-60 active:scale-[0.98] transition cursor-pointer"
      >
        {busy ? `${getCompanionName()} sortiert …` : `${getCompanionName()} soll vorschlagen`}
      </button>
      {note && (
        <p role="status" className="text-sm text-[#CBD5E1] px-1">
          {note}
        </p>
      )}
      {groups.map(({ project, tasks }) => (
        <RoundCard key={project.id} title={project.name} hint={`${tasks.length} ohne Thema`}>
          <ul>{tasks.map((t) => renderTask(project, t))}</ul>
        </RoundCard>
      ))}
      {chosen.length > 0 && (
        <button
          type="button"
          data-testid="theme-apply"
          disabled={busy}
          onClick={() => {
            onApply(chosen);
            setChoice(new Map());
            setFromAi(new Set());
            setNote('');
          }}
          className={`${roundPrimaryClass} disabled:opacity-60`}
          style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
        >
          {chosen.length === 1 ? 'Ein Thema übernehmen' : `${chosen.length} Themen übernehmen`}
        </button>
      )}
      {chosen.length > 0 && (
        <button
          type="button"
          onClick={() => {
            setChoice(new Map());
            setFromAi(new Set());
            setNote('');
          }}
          className={roundQuietClass}
        >
          Auswahl verwerfen
        </button>
      )}
    </div>
  );
};
