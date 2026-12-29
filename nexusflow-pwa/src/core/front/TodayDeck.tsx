import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Zap
} from 'lucide-react';
import { GoogleCalendarEventItem, Project, SchubsRun, TaskItem, WeekChange, WeeklyPlanBlock } from '../../types';
import { DESIGN_TOKENS } from '../../config/designTokens';
import { resolveProjectThemeColors } from '../../config/brandConfig';
import { CHECK_GLOW_MS } from '../../config/runtimeConfig';
import { triggerHapticFeedback } from '../../services/storage';
import { formatReminderBadge } from '../../services/cloudSyncAndPush';
import {
  addDays,
  buildDayTimeline,
  buildTodayCards,
  publicTitle,
  sameTheme,
  TimelineItem,
  toDateKey,
  TodayCard,
  TodayTask
} from '../../services/weekSchedule';
import { isDayCloseDue, isWeekRoundDue, RoundContext } from '../../services/rounds';
import { ProjectAvatar } from '../../components/RaccoonAvatar';
import { NextDaysView } from './NextDaysView';

/** Wie viele Aufgaben eine Karte zeigt, ohne dass man aufklappt */
const TASKS_AT_A_GLANCE = 3;
/** So weit muss man das Band ziehen, bis der ganze Tag aufgeht */
const PULL_OPEN_PX = 36;
/** So viele Tage liegen hinter den Karten von heute: morgen und übermorgen */
const DAYS_AHEAD = [1, 2];


interface TodayDeckProps {
  projects: Project[];
  blocks: WeeklyPlanBlock[];
  changes: WeekChange[];
  /** Fehlt, wenn sich hier nichts ändern lässt; dann bleiben die nächsten Tage weg */
  onUpdateChanges?: (changes: WeekChange[]) => void;
  onNotify: (msg: string) => void;
  googleEvents: GoogleCalendarEventItem[];
  onToggleTask: (projectId: string, taskId: string) => void;
  onOpenTask: (project: Project, task: TaskItem) => void;
  onOpenProject: (project: Project) => void;
  onOpenWeek: () => void;
  /** Foto, Notiz, Einkauf, Beleg unten auf der Karte; ohne Projekt gilt es allgemein */
  /** Fehlt, wenn Sonntagsrunde und Tagesabschluss ausgeschaltet sind */
  roundSettings?: Pick<RoundContext, 'rounds' | 'roundTime' | 'feierabendTime'>;
  onOpenRound: (round: 'week-round' | 'day-close') => void;
  schubsRun?: SchubsRun | null;
  onOpenSchubs: () => void;
  onRegisterUndo: (action: { message: string; undo: () => void }) => void;
}

const clock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
/** 08:00 → 8, 17:30 → 17:30 */
const shortClock = (min: number) => (min % 60 === 0 ? String(Math.floor(min / 60)) : clock(min));
const spokenClock = (hhmm: string) => hhmm.replace(/^0(\d)/, '$1').replace(/:00$/, '');

function cardHead(card: TodayCard, dayOff: boolean): string {
  const block = card.block;
  if (!block) return dayOff ? 'Alles andere wartet, bis du wieder magst.' : 'Ohne feste Zeit';
  const span = `${spokenClock(block.startTime)} bis ${spokenClock(block.endTime)} Uhr`;
  const head =
    card.state === 'now'
      ? `Jetzt, bis ${block.endTime} Uhr`
      : card.state === 'next'
        ? `Als Nächstes, ${span}`
        : card.state === 'later'
          ? `Später, ${span}`
          : `Vorhin, ${span}`;
  return [head, block.theme && `Thema ${block.theme}`].filter(Boolean).join(' · ');
}

function cardTitle(card: TodayCard, dayOff: boolean, hasEntries: boolean): string {
  if (card.block) return publicTitle(card.block);
  if (dayOff) return 'Heute ist frei';
  return hasEntries ? (card.tasks.length > 0 ? 'Noch zu erledigen' : 'Nichts Festes mehr heute') : 'Heute nichts Festes';
}

/** Heute: oben der Tag als Band, darunter je Block eine Karte zum Wischen. */
export const TodayDeck: React.FC<TodayDeckProps> = ({
  projects,
  blocks,
  changes,
  onUpdateChanges,
  onNotify,
  googleEvents,
  onToggleTask,
  onOpenTask,
  onOpenProject,
  onOpenWeek,
  roundSettings,
  onOpenRound,
  schubsRun,
  onOpenSchubs,
  onRegisterUndo
}) => {
  const [now, setNow] = useState(() => new Date());
  const [dayView, setDayView] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [glowId, setGlowId] = useState<string | null>(null);
  const [visibleIndex, setVisibleIndex] = useState<number | null>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  const pullStart = useRef<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const { cards, currentIndex, dayOff, entries } = useMemo(
    () => buildTodayCards(projects, blocks, changes, now),
    [projects, blocks, changes, now]
  );
  const projectOf = (block: WeeklyPlanBlock | null) =>
    block?.projectId ? projects.find((p) => p.id === block.projectId && !p.archived) : undefined;

  // Was am Tag eine Uhrzeit hat; Privates nur als „Termin“
  const timeline = useMemo(() => {
    const titles = new Map(entries.map(({ block }) => [block.id, block]));
    return buildDayTimeline(entries, googleEvents, now).map((item) => {
      const block = titles.get(item.id);
      return block
        ? {
            ...item,
            title:
              block.theme && !block.isPrivate && !sameTheme(block.title, block.theme)
                ? `${publicTitle(block)} · ${block.theme}`
                : publicTitle(block)
          }
        : item;
    });
  }, [entries, googleEvents, now]);
  const timed = timeline.filter((item) => item.startMin >= 0);
  const bandFrom = timed.length > 0 ? Math.min(...timed.map((i) => i.startMin)) : 0;
  const bandTo = timed.length > 0 ? Math.max(...timed.map((i) => i.endMin)) : 0;
  const bandSpan = Math.max(bandTo - bandFrom, 60);
  const pos = (min: number) => ((min - bandFrom) / bandSpan) * 100;
  const bandLabels = useMemo(() => {
    const marks = [...timed.map((i) => i.startMin), bandTo];
    const out: number[] = [];
    for (const m of marks) {
      if (out.length === 0 || pos(m) - pos(out[out.length - 1]) >= 12) out.push(m);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timed.map((i) => i.startMin).join(','), bandTo, bandFrom]);

  const cardIndexOf = (id: string) => cards.findIndex((c) => c.block?.id === id);
  const shownIndex = visibleIndex ?? currentIndex;

  const scrollToCard = (index: number, smooth = true) => {
    const deck = deckRef.current;
    const card = deck?.children[index] as HTMLElement | undefined;
    if (!deck || !card) return;
    // Karte mittig, die Nachbarn schauen links und rechts gleich weit herein
    const left = card.offsetLeft - deck.offsetLeft - (deck.clientWidth - card.offsetWidth) / 2;
    deck.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' });
    setVisibleIndex(index);
  };

  // Beim Öffnen liegt vorne, was jetzt dran ist
  useLayoutEffect(() => {
    // Wer gerade morgen plant, bleibt dort, auch wenn heute der nächste Block anfängt
    if (!dayView && (visibleIndex ?? 0) < cards.length) scrollToCard(currentIndex, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex, dayView, cards.length]);

  const onDeckScroll = () => {
    const deck = deckRef.current;
    if (!deck) return;
    const center = deck.scrollLeft + deck.clientWidth / 2;
    let best = 0;
    Array.from(deck.children).forEach((el, i) => {
      const node = el as HTMLElement;
      const mid = node.offsetLeft - deck.offsetLeft + node.offsetWidth / 2;
      const bestNode = deck.children[best] as HTMLElement;
      if (Math.abs(mid - center) < Math.abs(bestNode.offsetLeft - deck.offsetLeft + bestNode.offsetWidth / 2 - center)) {
        best = i;
      }
    });
    if (best !== shownIndex) setVisibleIndex(best);
  };

  const openFromBand = (item: TimelineItem) => {
    const index = cardIndexOf(item.id);
    if (index < 0) {
      setDayView(true);
      return;
    }
    setDayView(false);
    window.setTimeout(() => scrollToCard(index), 0);
  };

  const complete = ({ project, task }: TodayTask) => {
    if (glowId) return;
    triggerHapticFeedback([15, 40, 20]);
    setGlowId(task.id);
    window.setTimeout(() => {
      setGlowId(null);
      onToggleTask(project.id, task.id);
      onRegisterUndo({
        message: `„${task.title}“ erledigt`,
        undo: () => onToggleTask(project.id, task.id)
      });
    }, CHECK_GLOW_MS);
  };

  const dueRound = !roundSettings
    ? null
    : isWeekRoundDue(roundSettings.rounds, now, roundSettings.roundTime)
      ? 'week-round'
      : isDayCloseDue({ ...roundSettings, blocks, changes, projects }, now)
        ? 'day-close'
        : null;

  const daysAhead = onUpdateChanges ? DAYS_AHEAD.map((n) => addDays(now, n)) : [];
  const cardCount = cards.length + daysAhead.length;
  const looseCard = cards.find((c) => !c.block);
  const runLeft = schubsRun ? Math.ceil((Date.parse(schubsRun.endsAt) - now.getTime()) / 60_000) : 0;

  const TaskRow: React.FC<{ item: TodayTask; color: string; block: WeeklyPlanBlock | null }> = ({
    item,
    color,
    block
  }) => {
    const { project, task } = item;
    const details = [
      task.reminderAt ? formatReminderBadge(task.reminderAt) : '',
      project.id === block?.projectId ? '' : project.name,
      block?.theme && task.assemblyGroup === block.theme ? '' : task.assemblyGroup || ''
    ].filter(Boolean);
    return (
      <div data-testid={`today-task-${task.id}`} className="flex items-center gap-1">
        <button
          type="button"
          aria-label={`„${task.title}“ abhaken`}
          onClick={() => complete(item)}
          className="w-11 h-11 -ml-2 shrink-0 flex items-center justify-center cursor-pointer"
        >
          <span
            className="w-6 h-6 rounded-lg border flex items-center justify-center transition"
            style={{ borderColor: color, backgroundColor: glowId === task.id ? color : 'transparent' }}
          >
            {glowId === task.id && <Check className="w-4 h-4 text-white stroke-[3]" />}
          </span>
        </button>
        <button
          type="button"
          onClick={() => onOpenTask(project, task)}
          className="min-w-0 flex-1 min-h-[48px] py-1.5 text-left cursor-pointer"
        >
          <span className="block text-[17px] font-semibold text-[#F1F5F9] leading-snug break-words">{task.title}</span>
          {details.length > 0 && <span className="block text-sm text-[#94A3B8] truncate">{details.join(' · ')}</span>}
        </button>
      </div>
    );
  };

  const renderCard = (card: TodayCard, index: number) => {
    const project = projectOf(card.block);
    const colors = project ? resolveProjectThemeColors(project, project.domain) : null;
    const color = colors?.primary || DESIGN_TOKENS.neptune.highlight;
    const isCurrent = index === currentIndex;
    const open = expanded === card.key;
    const visible = open ? card.tasks : card.tasks.slice(0, TASKS_AT_A_GLANCE);
    const rest = card.tasks.length - TASKS_AT_A_GLANCE;
    const headTarget = () => (project ? onOpenProject(project) : onOpenWeek());
    return (
      <article
        key={card.key}
        data-testid={`today-card-${card.block?.id || 'loose'}`}
        data-current={isCurrent ? 'true' : undefined}
        className="snap-center shrink-0 w-full rounded-3xl overflow-hidden border flex flex-col"
        style={{
          borderColor: index === shownIndex ? `${color}99` : DESIGN_TOKENS.borderSubtle,
          background: `linear-gradient(180deg, ${colors?.subgroupBg || 'rgba(59,139,158,0.10)'} 0%, ${DESIGN_TOKENS.surface} 55%)`
        }}
      >
        {project && (
          <button
            type="button"
            onClick={() => onOpenProject(project)}
            aria-label={`${project.name} öffnen`}
            className="block w-full text-left cursor-pointer"
            style={{ backgroundColor: project.bannerUrl ? '#003D49' : colors?.subgroupBg }}
          >
            {project.bannerUrl ? (
              <img src={project.bannerUrl} alt="" className="block w-full h-[132px] object-cover" />
            ) : (
              <span className="flex items-center gap-3 px-4 h-[76px]">
                <ProjectAvatar project={project} sizeClass="w-10 h-10" />
                <span className="text-[22px] font-extrabold truncate" style={{ color: colors?.readableText }}>
                  {project.name}
                </span>
              </span>
            )}
          </button>
        )}
        <div className="p-4 pt-3 flex-1 flex flex-col gap-2">
          <button
            type="button"
            data-testid={isCurrent ? 'today-now' : undefined}
            onClick={headTarget}
            className="w-full min-h-[44px] text-left cursor-pointer active:scale-[0.99] transition"
          >
            <span
              className={`block text-[15px] break-words ${card.state === 'now' ? 'font-semibold' : 'text-[#CBD5E1]'}`}
              style={card.state === 'now' ? { color: '#E5A93C' } : undefined}
            >
              {cardHead(card, dayOff)}
            </span>
            <span className="block text-[22px] font-bold text-[#F1F5F9] leading-tight break-words mt-0.5">
              {cardTitle(card, dayOff, entries.length > 0)}
            </span>
          </button>

          {visible.length > 0 ? (
            <div data-testid={isCurrent ? 'today-tasks' : undefined} className="space-y-0.5">
              {visible.map((item) => (
                <TaskRow key={item.task.id} item={item} color={color} block={card.block} />
              ))}
            </div>
          ) : (
            !dayOff && (
              <p className="text-sm text-[#94A3B8]">
                {card.block ? 'Keine Aufgaben dazu.' : 'Alles Fällige ist erledigt.'}
              </p>
            )
          )}

          {(rest > 0 || open) && (
            <button
              type="button"
              data-testid={isCurrent ? 'today-more' : undefined}
              aria-expanded={open}
              onClick={() => setExpanded(open ? null : card.key)}
              className="self-start min-h-[44px] px-3 -mx-1 rounded-xl text-sm font-semibold text-[#3B8B9E] flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
            >
              <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
              {open ? 'Weniger' : `${rest} mehr`}
            </button>
          )}

        </div>
      </article>
    );
  };

  return (
    <section data-testid="today-panel" className="space-y-3">
      {timed.length > 0 && (
        <div
          data-testid="today-band"
          className="px-1 select-none touch-pan-x"
          onPointerDown={(e) => {
            pullStart.current = e.clientY;
          }}
          onPointerMove={(e) => {
            if (pullStart.current === null) return;
            const dy = e.clientY - pullStart.current;
            // Erst beim Ziehen festhalten, damit Antippen ein Antippen bleibt
            if (Math.abs(dy) > 6 && !e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.setPointerCapture(e.pointerId);
            }
            if (dy > PULL_OPEN_PX && !dayView) {
              pullStart.current = null;
              setDayView(true);
            } else if (dy < -PULL_OPEN_PX && dayView) {
              pullStart.current = null;
              setDayView(false);
            }
          }}
          onPointerUp={() => {
            pullStart.current = null;
          }}
          onPointerCancel={() => {
            pullStart.current = null;
          }}
        >
          <div className="relative h-11">
            {timed.map((item) => {
              const block = blocks.find((b) => b.id === item.id) || cards.find((c) => c.block?.id === item.id)?.block;
              const project = projectOf(block || null);
              const color = project ? resolveProjectThemeColors(project, project.domain).primary : '#475569';
              const shown = cards[shownIndex]?.block?.id === item.id && !dayView;
              return (
                <button
                  key={`${item.id}-${item.startMin}`}
                  type="button"
                  aria-label={`${item.time} ${item.title}`}
                  onClick={() => openFromBand(item)}
                  className="absolute top-1 bottom-1 min-w-[30px] rounded-xl flex items-center justify-center overflow-hidden cursor-pointer transition"
                  style={{
                    left: `${pos(item.startMin)}%`,
                    width: `calc(${pos(item.endMin) - pos(item.startMin)}% - 4px)`,
                    backgroundColor: shown ? color : `${color}66`,
                    boxShadow: shown ? `0 0 0 2px #F1F5F9` : undefined
                  }}
                >
                  {project ? (
                    <ProjectAvatar project={project} sizeClass="w-5 h-5" />
                  ) : (
                    <CalendarDays className="w-4 h-4 text-white/80" aria-hidden="true" />
                  )}
                </button>
              );
            })}
            {nowMin >= bandFrom && nowMin <= bandFrom + bandSpan && (
              <span
                data-testid="today-band-now"
                className="absolute -top-0.5 -bottom-0.5 w-[3px] rounded-full pointer-events-none"
                style={{ left: `calc(${pos(nowMin)}% - 1px)`, backgroundColor: '#E5A93C' }}
                aria-hidden="true"
              />
            )}
          </div>
          <div className="relative h-5 text-xs text-[#94A3B8]" aria-hidden="true">
            {bandLabels.map((m, i) => (
              <span
                key={m}
                className="absolute top-0.5"
                style={
                  i === bandLabels.length - 1 && pos(m) > 88
                    ? { right: 0 }
                    : { left: `${pos(m)}%` }
                }
              >
                {shortClock(m)}
              </span>
            ))}
          </div>
          <button
            type="button"
            data-testid="today-band-toggle"
            aria-expanded={dayView}
            onClick={() => setDayView((v) => !v)}
            className="w-full min-h-[32px] flex items-center justify-center gap-1 text-xs font-semibold text-[#94A3B8] cursor-pointer"
          >
            {dayView ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            {dayView ? 'Zurück zur Karte' : 'Ganzer Tag'}
          </button>
        </div>
      )}

      {dayView ? (
        <div data-testid="today-day" className="space-y-3 animate-fadeIn">
          <div data-testid="today-timeline" className="space-y-2">
            {timeline.map((item) => {
              const index = cardIndexOf(item.id);
              const card = index >= 0 ? cards[index] : null;
              const project = projectOf(card?.block || null);
              const color = project ? resolveProjectThemeColors(project, project.domain).primary : '#475569';
              const isNow = item.startMin <= nowMin && nowMin < item.endMin;
              const sub = card
                ? card.tasks.length > 0
                  ? `${card.tasks.length} offen`
                  : item.hint || 'Nichts offen'
                : item.hint;
              return (
                <button
                  key={`${item.id}-${item.startMin}`}
                  type="button"
                  onClick={() => openFromBand(item)}
                  className="w-full flex gap-3 items-stretch text-left cursor-pointer active:scale-[0.99] transition"
                >
                  <span className="w-[52px] shrink-0 pt-3 text-sm tabular-nums text-[#E5A93C]">
                    {item.startMin < 0 ? 'Ganzt.' : clock(item.startMin)}
                  </span>
                  <span
                    className="min-w-0 flex-1 rounded-2xl px-4 py-2.5 border"
                    style={{
                      backgroundColor: `${color}2E`,
                      borderColor: isNow ? `${color}` : 'transparent'
                    }}
                  >
                    <span className="block text-[16px] font-bold text-[#F1F5F9] break-words">{item.title}</span>
                    {sub && <span className="block text-sm text-[#CBD5E1] break-words">{sub}</span>}
                  </span>
                </button>
              );
            })}
          </div>

          {looseCard && looseCard.tasks.length > 0 && (
            <div data-testid="today-loose" className="space-y-1">
              <h3 className="text-sm font-semibold text-[#94A3B8]">Ohne feste Zeit</h3>
              {looseCard.tasks.map((item) => (
                <TaskRow key={item.task.id} item={item} color={DESIGN_TOKENS.neptune.highlight} block={null} />
              ))}
            </div>
          )}

          <div className="flex items-center justify-end gap-3">
            {roundSettings && (
              <button
                type="button"
                data-testid="today-day-view-close"
                onClick={() => onOpenRound('day-close')}
                className="min-h-[44px] text-[15px] font-semibold text-[#3B8B9E] cursor-pointer"
              >
                Tag abschließen
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          ref={deckRef}
          data-testid="today-deck"
          onScroll={onDeckScroll}
          className={`-mx-3 ${cardCount > 1 ? 'px-8 scroll-px-8' : 'px-3 scroll-px-3'} flex items-stretch gap-3 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
        >
          {cards.map(renderCard)}
          {onUpdateChanges &&
            daysAhead.map((date) => {
              const key = toDateKey(date);
              const due = projects
                .filter((p) => !p.archived)
                .flatMap((project) =>
                  project.tasks
                    .filter((t) => !t.completed && t.reminderAt && toDateKey(new Date(t.reminderAt)) === key)
                    .map((task) => ({ project, task }))
                );
              return (
                <div key={key} data-testid={`today-ahead-${key}`} className="snap-center shrink-0 w-full self-start space-y-2">
                  <NextDaysView
                    projects={projects}
                    blocks={blocks}
                    changes={changes}
                    onUpdateChanges={onUpdateChanges}
                    now={now}
                    firstDay={date}
                    days={1}
                    googleCalendarCache={{ events: googleEvents }}
                    onRegisterUndo={onRegisterUndo}
                    onNotify={onNotify}
                  />
                  {due.length > 0 && (
                    <div className="px-4 py-2 rounded-2xl bg-[#1C2028] border border-white/[0.07]">
                      {due.map((item) => (
                        <TaskRow key={item.task.id} item={item} color={DESIGN_TOKENS.neptune.highlight} block={null} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      )}

      {cardCount > 1 && !dayView && (
        <div className="flex justify-center gap-1.5" aria-hidden="true">
          {[...cards.map((card) => card.key), ...daysAhead.map(toDateKey)].map((key, i) => (
            <span
              key={key}
              className="h-1.5 rounded-full transition-all"
              style={{
                width: i === shownIndex ? 16 : 6,
                backgroundColor: i === shownIndex ? '#CBD5E1' : 'rgba(148,163,184,0.35)'
              }}
            />
          ))}
        </div>
      )}

      {blocks.length === 0 && googleEvents.length === 0 && (
        <button
          type="button"
          data-testid="today-setup-week"
          onClick={onOpenWeek}
          className="w-full min-h-[48px] px-4 rounded-2xl bg-[#1C2028] border border-white/10 flex items-center gap-3 text-left active:scale-[0.99] transition cursor-pointer"
        >
          <CalendarDays className="w-5 h-5 text-[#3B8B9E] shrink-0" aria-hidden="true" />
          <span className="text-sm font-medium text-[#F1F5F9]">Deine Grundwoche einrichten</span>
        </button>
      )}

      <div className="flex gap-2.5">
        <button
          type="button"
          data-testid="today-schubs"
          onClick={onOpenSchubs}
          className="flex-1 min-w-0 min-h-[48px] px-4 rounded-2xl bg-[#1C2028] border border-white/10 flex items-center gap-3 text-left active:scale-[0.99] transition cursor-pointer"
        >
          <Zap className="w-5 h-5 text-[#E5A93C] shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[#F1F5F9]">
            {schubsRun ? schubsRun.title : 'Schieb mich'}
          </span>
          {schubsRun && (
            <span className="shrink-0 text-sm text-[#E5A93C]">{runLeft > 0 ? `noch ${runLeft} Min.` : 'Wie lief’s?'}</span>
          )}
        </button>
        {dueRound && (
          <button
            type="button"
            data-testid={`today-${dueRound}`}
            onClick={() => onOpenRound(dueRound)}
            className="shrink-0 min-h-[48px] px-4 rounded-2xl text-[15px] font-bold text-white border border-[#3B8B9E]/40 active:scale-[0.98] transition cursor-pointer"
            style={{ backgroundColor: DESIGN_TOKENS.neptune.base }}
          >
            {dueRound === 'week-round' ? 'Sonntagsrunde' : 'Tag abschließen'}
          </button>
        )}
      </div>
    </section>
  );
};
