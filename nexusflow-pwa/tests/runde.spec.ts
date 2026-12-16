import { test, expect, Page } from '@playwright/test';
import {
  buildWeekPicks,
  getDueRoundNudges,
  isDayCloseDue,
  listOpenToday,
  listThemes,
  planningWeekStart,
  resolveTaskPlan
} from '../src/services/rounds';
import { pickTodayTasks, toDateKey } from '../src/services/weekSchedule';
import { at, block, MONDAY, noOverflow, project, start, STATE_KEY, store, task } from './helpers';

/** Umbau Paket 4: Sonntagsrunde, Tagesabschluss und Themen. */
const work = block('b-mo', 'mon', '09:00', '17:00', 'Werkstatt', { projectId: 'proj-a', theme: 'Elektrik' });

test.describe('Runden-Logik', () => {
  const projects = [
    project('proj-a', 'Anhänger', 'business', [
      task('t1', 'Boden schleifen'),
      task('t2', 'Kabel ziehen', { assemblyGroup: 'elektrik' }),
      task('t3', 'Fertig', { assemblyGroup: 'Elektrik', completed: true })
    ]),
    project('proj-b', 'Zuhause', 'private', [task('t6', 'Wäsche')])
  ];
  const ctx = (extra = {}) => ({
    rounds: {},
    blocks: [work],
    changes: [],
    projects,
    roundTime: '18:00',
    feierabendTime: '',
    ...extra
  });
  const keys = (context: any, now: Date) => getDueRoundNudges(context, now).map((n) => n.key.split(':')[0]);

  test('Wann die Runden dran sind', () => {
    expect(keys(ctx(), at(13, 8))).toEqual([]);
    expect(keys(ctx(), at(13, 10))).toEqual(['week-round-morning']);
    expect(keys(ctx(), at(13, 14))).toEqual([]);
    expect(keys(ctx(), at(13, 18, 5))).toEqual(['week-round']);
    expect(keys(ctx(), at(13, 22, 30))).toEqual([]);
    // Schon gemacht, egal ob morgens oder am Samstag davor
    expect(keys(ctx({ rounds: { weekDone: '2026-12-14' } }), at(13, 18, 5))).toEqual([]);
    expect(toDateKey(planningWeekStart(at(12, 10)))).toBe('2026-12-14');
    expect(toDateKey(planningWeekStart(at(16, 10)))).toBe('2026-12-14');

    expect(keys(ctx(), at(14, 16, 59))).toEqual([]);
    expect(keys(ctx(), at(14, 17))).toEqual(['day-close']);
    expect(keys(ctx({ rounds: { dayClosed: '2026-12-14' } }), at(14, 17))).toEqual([]);
    // Ohne Arbeit zählt nur eine selbst eingestellte Uhrzeit, freie Tage bleiben frei
    expect(keys(ctx(), at(15, 19))).toEqual([]);
    expect(keys(ctx({ feierabendTime: '18:30' }), at(15, 19))).toEqual(['day-close']);
    const off = [{ id: 'x', date: '2026-12-14', kind: 'day-off' as const, updatedAt: '' }];
    expect(isDayCloseDue(ctx({ changes: off, feierabendTime: '18:30' }), at(14, 19))).toBe(false);
    // Nicht mitten in einen Termin
    const sport = block('b-sp', 'mon', '17:00', '18:00', 'Sport');
    expect(keys(ctx({ blocks: [work, sport] }), at(14, 17, 10))).toEqual([]);
    expect(keys(ctx({ blocks: [work, sport] }), at(14, 18))).toEqual(['day-close']);
  });

  test('Aussuchen, vormerken und was davon unter Heute vorn steht', () => {
    const picks = buildWeekPicks(projects, [work], [], at(14, 0));
    expect(picks.planned.map((g) => [g.title, g.days, g.tasks.map((t) => t.task.id)])).toEqual([
      ['Anhänger · Elektrik', 'Mo', ['t2']]
    ]);
    expect(picks.rest.map((g) => g.tasks.map((t) => t.task.id))).toEqual([['t1'], ['t6']]);
    expect(listThemes(projects[0], [work])).toEqual(['Elektrik']);

    const planned = [
      project('proj-a', 'Anhänger', 'business', [
        task('n1', 'Normal'),
        task('w1', 'Woche', { plannedWeek: '2026-12-14' }),
        task('d1', 'Vorgemerkt', { plannedDay: '2026-12-14' }),
        task('a1', 'Alte Woche', { plannedWeek: '2026-12-07' })
      ])
    ];
    expect(pickTodayTasks(planned, null, MONDAY).map((t) => t.task.id)).toEqual(['d1']);
    expect(pickTodayTasks(planned, work, MONDAY).map((t) => t.task.id)).toEqual(['d1', 'w1', 'n1', 'a1']);
    expect(listOpenToday(planned, [], [], MONDAY).map((t) => t.task.id)).toEqual(['d1']);
    expect(listOpenToday(planned, [{ ...work, theme: undefined }], [], MONDAY).map((t) => t.task.id)).toEqual(['w1', 'd1']);
    expect(resolveTaskPlan('next-week', at(13, 18))).toEqual({ plannedWeek: '2026-12-14' });
    expect(resolveTaskPlan('tomorrow', at(13, 18))).toEqual({ plannedDay: '2026-12-14' });
  });
});

const banner = (page: Page) => page.locator('[data-testid="nudge-banner"]');
const tasksOf = async (page: Page) =>
  (await store(page, STATE_KEY)).projects.flatMap((p: any) => p.tasks) as any[];

test.describe('Sonntagsrunde und Tagesabschluss', () => {
  test.use({ serviceWorkers: 'block' });

  test('Sonntagabend: vom Hinweis durch alle Schritte bis zur fertigen Woche', async ({ page }) => {
    await start(page, at(13, 18, 10), {
      weeklyPlanBlocks: [work],
      userApiKey: '',
      inbox: [{ id: 'i1', text: 'Farbe besorgen', createdAt: '2026-12-13T10:00:00Z', source: 'typed', status: 'unclear' }]
    });
    await expect(page.locator('[data-testid="today-week-round"]')).toBeVisible();
    await page.clock.runFor(1000);
    await expect(banner(page)).toContainText('Sonntagsrunde');
    await page.locator('[data-testid="nudge-action"]').click();

    const round = page.locator('[data-testid="week-round-view"]');
    const title = round.locator('[data-testid="week-round-title"]');
    const next = round.locator('[data-testid="week-round-next"]');
    await expect(banner(page)).toHaveCount(0);
    await expect(round).toContainText('Schritt 1 von 3 · Woche ab Montag, 14.12.');
    await expect(round).toContainText('Farbe besorgen');
    await noOverflow(page);
    await round.locator('[data-testid="inbox-file-task-i1"]').click();
    await expect(round).toContainText('Alles einsortiert.');

    await next.click();
    await expect(title).toHaveText('So läuft die Woche');
    await expect(round.locator('[data-testid="week-day-2026-12-13"]')).toHaveCount(0);
    await expect(round.locator('[data-testid="week-day-2026-12-14"]')).toContainText('Werkstatt');
    await noOverflow(page);

    await next.click();
    await expect(round.locator('[data-testid="week-pick-group"]').first()).toContainText('Anhänger · Elektrik');
    await round.locator('[data-testid="week-pick-t4"]').click();
    await expect(round.locator('[data-testid="week-pick-t4"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(round.locator('[data-testid="week-pick-count"]')).toContainText('1 Aufgabe für die Woche');
    await round.locator('[data-testid="week-round-back"]').click();
    await next.click();
    await round.locator('[data-testid="week-pick-rest"]').click();
    await expect(round).toContainText('Wäsche');
    await noOverflow(page);
    await next.click();

    await expect(page.locator('[data-testid="today-panel"]')).toBeVisible();
    await expect(page.locator('[data-testid="today-week-round"]')).toHaveCount(0);
    await page.clock.runFor(1500);
    const saved = await store(page, STATE_KEY);
    expect(saved.rounds).toMatchObject({ weekDone: '2026-12-14' });
    expect((await tasksOf(page)).find((t) => t.id === 't4').plannedWeek).toBe('2026-12-14');

    // Am Montag steht die ausgesuchte Aufgabe vorn
    await page.clock.setFixedTime(at(14, 10));
    await page.reload();
    await expect(page.locator('[data-testid^="today-task-"]').first()).toContainText('Lampe testen');
  });

  test('Tagesabschluss: abhaken, für morgen vormerken, Kopf leeren, Feierabend bis zum Morgen', async ({ page }) => {
    await start(page, at(14, 17, 5), {
      weeklyPlanBlocks: [work, block('b-di', 'tue', '08:00', '12:00', 'Kurs', { takeAlong: 'Heft' })],
      projects: [
        project('proj-a', 'Anhänger', 'business', [
          task('t1', 'Kabel ziehen', { assemblyGroup: 'Elektrik', plannedWeek: '2026-12-14' }),
          task('t2', 'Lampe testen', { assemblyGroup: 'Elektrik', plannedWeek: '2026-12-14' }),
          task('t3', 'Stecker prüfen', { completed: true, completedAt: at(14, 11).toISOString() })
        ])
      ].map((p) => ({ ...p, cart: [], knowledge: [], enabledPlugins: [] }))
    });
    await page.locator('[data-testid="today-day-close"]').click();
    const view = page.locator('[data-testid="day-close-view"]');
    await expect(view.locator('[data-testid="day-close-done"]')).toContainText('Stecker prüfen');
    await expect(view.locator('[data-testid="day-close-tomorrow"]')).toContainText('Mitnehmen: Heft');
    await noOverflow(page);
    await view.locator('[data-testid="day-close-task-t1"]').click();
    await expect(view.locator('[data-testid="day-close-task-t1"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(view.locator('.line-through')).toHaveCount(0);
    await view.locator('[data-testid="day-close-tomorrow-t2"]').click();
    await view.locator('[data-testid="day-close-thought"]').fill('Schrauben nachbestellen');
    await view.locator('[data-testid="day-close-quiet"]').check();
    await view.locator('[data-testid="day-close-finish"]').click();

    await expect(page.locator('[data-testid="today-panel"]')).toBeVisible();
    await expect(page.locator('[data-testid="today-day-close"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="home-inbox-btn"]')).toContainText('Eingang · 1');
    await page.clock.runFor(1500);
    const saved = await store(page, STATE_KEY);
    expect(saved.rounds).toMatchObject({ dayClosed: '2026-12-14', feierabendSince: '2026-12-14' });
    expect(saved.projects[0].tasks[0]).toMatchObject({ completed: true, completedAt: expect.any(String) });
    expect(saved.projects[0].tasks[1].plannedDay).toBe('2026-12-15');
    const prefs = () => store(page, 'banditos_user_prefs_v3');
    expect(await prefs()).toMatchObject({ companionMode: 'feierabend' });
    expect(new Date((await prefs()).quietUntilIso).getTime()).toBe(at(15, 7).getTime());

    // Am nächsten Morgen ist der Feierabend von selbst vorbei
    await page.clock.setSystemTime(at(15, 6, 30));
    await page.clock.runFor(61_000);
    await expect.poll(async () => (await prefs()).companionMode).toBe('workshop');
    await expect(page.locator('[data-testid="today-tasks"]')).toContainText('Lampe testen');
  });

  test('Themen: Gisela schlägt vor, es gilt erst nach dem Übernehmen, mit Rückgängig', async ({ page }) => {
    await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
      const text = JSON.stringify({
        tasks: [
          { id: 'a', theme: 'ELEKTRIK' },
          { id: 'b', theme: 'Papierkram' },
          { id: 'fremd', theme: 'Unsinn' }
        ]
      });
      await route.fulfill({ json: { candidates: [{ content: { parts: [{ text }] } }] } });
    });
    await start(page, at(13, 15), {
      weeklyPlanBlocks: [work],
      userApiKey: 'test-key',
      projects: [
        project('proj-a', 'Anhänger', 'business', [
          task('a', 'Kabel ziehen'),
          task('b', 'Rechnung schreiben'),
          task('c', 'Irgendwas')
        ])
      ].map((p) => ({ ...p, cart: [], knowledge: [], enabledPlugins: [] }))
    });
    await page.getByTestId('bar-tools').click();
    await page.locator('[data-testid="appdeck-tile-weekly-plan"]').click();
    await page.locator('[data-testid="week-start-round"]').click();
    const sorter = page.locator('[data-testid="theme-sorter"]');
    await sorter.locator('[data-testid="theme-suggest"]').click();
    await expect(sorter.locator('[data-testid="theme-select-a"]')).toHaveValue('Elektrik');
    await expect(sorter.locator('[data-testid="theme-select-b"]')).toHaveValue('Papierkram');
    await expect(sorter.locator('[data-testid="theme-select-c"]')).toHaveValue('');
    await expect(sorter.locator('[data-testid="ai-touched-dot"]')).toHaveCount(2);
    expect((await tasksOf(page)).some((t) => t.assemblyGroup)).toBe(false);
    await sorter.locator('[data-testid="theme-select-c"]').selectOption({ label: 'Neues Thema …' });
    await sorter.locator('[data-testid="theme-input-c"]').fill('Boden');
    await noOverflow(page);
    await sorter.locator('[data-testid="theme-apply"]').click();
    await expect(page.getByText('Alles hat ein Thema.')).toBeVisible();
    await page.clock.runFor(1500);
    expect((await tasksOf(page)).map((t) => t.assemblyGroup)).toEqual(['Elektrik', 'Papierkram', 'Boden']);
    await page.locator('[data-testid="undo-toast-bar"]').getByText('Rückgängig').click();
    await expect(sorter).toBeVisible();
  });

  test('Abschaltbar, und „Feierabend“ geht auch auf Zuruf', async ({ page }) => {
    await start(page, at(14, 17, 5), { weeklyPlanBlocks: [work], userApiKey: '' });
    await page.locator('[data-testid="home-zentrale-btn"]').click();
    await page.locator('[data-testid="settings-automation"]').click();
    await page.locator('[data-testid="toggle-rounds"]').click();
    await expect(page.locator('[data-testid="input-week-round-time"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Zurück', exact: true }).click();
    await expect(page.locator('[data-testid="today-day-close"]')).toHaveCount(0);

    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    const field = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"] input[placeholder*="Befehl oder Notiz"]');
    await field.fill('Feierabend');
    await field.press('Enter');
    await page.clock.runFor(2000);
    await expect(page.locator('[data-testid="day-close-view"]')).toBeVisible();
    await page.goBack();
    await expect(page.locator('[data-testid="today-panel"]')).toBeVisible();
    expect((await store(page, 'banditos_user_prefs_v3')).companionMode).not.toBe('feierabend');
  });
});
