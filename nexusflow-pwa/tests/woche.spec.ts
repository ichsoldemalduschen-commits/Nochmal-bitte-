import { test, expect, Page } from '@playwright/test';
import {
  applyDayChange,
  describeNextDays,
  getActiveWeeklyBlock,
  getDayEntries,
  getDueLeadNudges,
  logNudge,
  MAX_NUDGES_PER_DAY,
  mayNudge,
  parseFreeDay,
  pickTodayTasks,
  restoreDay,
  runsOnDate
} from '../src/services/weekSchedule';
import { openProject, waitForHome } from './helpers';

/** Umbau Paket 3: Grundwoche, einzelne Tage, Heute und Anstupser. */
const STATE_KEY = 'nexusflow_pwa_v1_state';
const PREFS_KEY = 'banditos_user_prefs_v3';
const WEEK_KEY = 'banditos_weekly_plan_blocks_v1';

async function store<T = any>(page: Page, key: string, value?: unknown): Promise<T> {
  return page.evaluate(
    ([k, v]) =>
      new Promise<any>((resolve, reject) => {
        const open = indexedDB.open('keyval-store');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const write = v !== undefined;
          const tx = db.transaction('keyval', write ? 'readwrite' : 'readonly');
          const req = write
            ? tx.objectStore('keyval').put(v, k as string)
            : tx.objectStore('keyval').get(k as string);
          tx.oncomplete = () => {
            db.close();
            resolve(req.result);
          };
        };
      }),
    [key, value] as [string, unknown]
  );
}

const block = (id: string, weekday: string, startTime: string, endTime: string, title: string, extra = {}): any => ({
  id,
  weekday,
  startTime,
  endTime,
  title,
  enabled: true,
  autoQuiet: false,
  updatedAt: '',
  ...extra
});

const task = (id: string, title: string, extra = {}): any => ({
  id,
  title,
  completed: false,
  priority: 'Mittel',
  estimatedMinutes: 25,
  dayBlock: null,
  aiTouched: false,
  lastModified: '',
  customMeta: {},
  ...extra
});

const project = (id: string, name: string, domain: string, tasks: any[]): any => ({ id, name, domain, tasks });

// Montag, 14. Dezember 2026, 10 Uhr
const MONDAY = new Date(2026, 11, 14, 10, 0);
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);

const titlesOn = (blocks: any[], changes: any[], date: Date) =>
  getDayEntries(blocks, changes, date).map((e) => e.block.title);

test.describe('Wochenlogik', () => {
  const week = [
    block('b-mo', 'mon', '09:00', '17:00', 'Werkstatt', { projectId: 'proj-a', theme: 'Elektrik' }),
    block('b-di', 'tue', '08:00', '12:00', 'Kurs', { everyTwoWeeks: true, rhythmStart: '2026-12-15' }),
    block('b-mi', 'wed', '22:00', '02:00', 'Spätschicht')
  ];

  test('Alle zwei Wochen, über Mitternacht und einzelne Tage', () => {
    expect([15, 22, 29].map((day) => runsOnDate(week[1], at(day, 9)))).toEqual([true, false, true]);
    // Vor dem Startdatum zählt derselbe Rhythmus
    expect(runsOnDate(week[1], at(1, 9))).toBe(true);
    expect(runsOnDate(week[1], at(8, 9))).toBe(false);
    expect(getActiveWeeklyBlock(week, at(17, 1), [])?.block.title).toBe('Spätschicht');

    const free = applyDayChange(week, [], { dateIso: '2026-12-14', kind: 'free' }, MONDAY)!;
    expect(free.message).toBe('Heute ist frei.');
    expect(titlesOn(week, free.changes, MONDAY)).toEqual([]);
    expect(titlesOn(week, free.changes, at(21, 9))).toEqual(['Werkstatt']);
    expect(getActiveWeeklyBlock(week, MONDAY, free.changes)).toBeNull();
    expect(titlesOn(week, restoreDay(free.changes, '2026-12-14'), MONDAY)).toEqual(['Werkstatt']);

    const later = applyDayChange(week, [], { dateIso: '2026-12-14', kind: 'set', blockId: 'b-mo', startTime: '11:00' }, MONDAY)!;
    expect(getDayEntries(week, later.changes, MONDAY)[0]).toMatchObject({
      once: 'changed',
      block: { startTime: '11:00', endTime: '17:00', projectId: 'proj-a' }
    });
    expect(week[0].startTime).toBe('09:00');

    const extra = applyDayChange(week, later.changes, { dateIso: '2026-12-14', kind: 'set', title: 'Zahnarzt', startTime: '18:00' }, MONDAY)!;
    expect(titlesOn(week, extra.changes, MONDAY)).toEqual(['Werkstatt', 'Zahnarzt']);
    const skipped = applyDayChange(week, extra.changes, { dateIso: '2026-12-14', kind: 'skip', query: 'zahnarzt' }, MONDAY)!;
    expect(titlesOn(week, skipped.changes, MONDAY)).toEqual(['Werkstatt']);
    expect(applyDayChange(week, [], { dateIso: '2026-02-31', kind: 'free' }, MONDAY)).toBeNull();
  });

  test('„Montag mach ich nicht“ wird verstanden, anderes nicht', () => {
    const cases: Array<[string, string | null]> = [
      ['Montag mach ich nicht', '2026-12-14'],
      ['Morgen mach ich nichts', '2026-12-15'],
      ['Räum mir den Mittwoch frei', '2026-12-16'],
      ['Ich nehm mir Freitag frei', '2026-12-18'],
      ['Nee, Sonntag fällt aus', '2026-12-20'],
      ['Montag mach ich nichts, bin krank.', '2026-12-14'],
      ['Montag mach ich nicht so viel', null],
      ['Montag ist frei?', null],
      ['Montag mach ich den Boden', null],
      ['Morgen ist der TÜV', null],
      ['Frei machen für Montag', null]
    ];
    for (const [text, expected] of cases) expect(parseFreeDay(text, MONDAY), text).toBe(expected);
  });

  test('Heute zeigt erst Fälliges, dann das Thema, Privates nicht im Arbeitsblock', () => {
    const projects = [
      project('proj-a', 'Anhänger', 'business', [
        task('1', 'Boden'),
        task('2', 'Kabel', { assemblyGroup: 'elektrik' }),
        task('3', 'Wichtig', { priority: 'Hoch' })
      ]),
      project('proj-b', 'Zuhause', 'private', [
        task('4', 'Wäsche'),
        task('5', 'Anrufen', { reminderAt: '2026-12-14T16:00' }),
        task('6', 'Übermorgen', { reminderAt: '2026-12-16T16:00' })
      ])
    ];
    const pick = (focus: any) => pickTodayTasks(projects, focus, MONDAY).map((t) => t.task.title);
    expect(pick(week[0])).toEqual(['Anrufen', 'Kabel', 'Wichtig', 'Boden']);
    expect(pick(null)).toEqual(['Anrufen', 'Wichtig', 'Boden', 'Kabel', 'Wäsche', 'Übermorgen']);
    // Privater Termin ohne Projekt: nur was heute wirklich fällig ist
    expect(pick(block('p', 'mon', '09:00', '11:00', 'Arzt', { isPrivate: true }))).toEqual(['Anrufen']);
  });

  test('Anstupser: rechtzeitig, private Titel bleiben privat, Tagesgrenze gilt', () => {
    const blocks = [
      block('bus', 'mon', '10:20', '17:00', 'Büro', { leadMinutes: 30, takeAlong: 'Schlüssel' }),
      block('arzt', 'mon', '10:25', '11:00', 'Geheime Sache', { leadMinutes: 30, takeAlong: 'Befund', isPrivate: true }),
      block('nacht', 'tue', '00:10', '01:00', 'Nachtbus', { leadMinutes: 30 })
    ];
    const due = getDueLeadNudges(blocks, [], MONDAY);
    expect(due.map((n) => n.title)).toEqual(['In 20 Min.: Büro', 'In 25 Min.: Termin']);
    expect(due[0].text).toBe('Mitnehmen: Schlüssel');
    expect(JSON.stringify(due[1])).not.toMatch(/Geheime|Befund/);
    expect(getDueLeadNudges(blocks, [], at(14, 9, 49))).toEqual([]);
    expect(getDueLeadNudges(blocks, [], at(14, 23, 50))[0].title).toBe('In 20 Min.: Nachtbus');
    expect(describeNextDays(blocks, [], [], MONDAY, true)).not.toMatch(/Geheime|Befund/);

    let log = { date: '2026-12-13', fired: ['alt'] };
    for (let i = 0; i < MAX_NUDGES_PER_DAY; i += 1) log = logNudge(log, `n${i}`, '2026-12-14');
    const nudge = { key: 'neu', title: '', text: '' };
    expect(mayNudge(log, nudge, '2026-12-14')).toBe(false);
    expect(mayNudge(log, { ...nudge, urgent: true }, '2026-12-14')).toBe(true);
    expect(mayNudge(log, { ...nudge, key: 'n1', urgent: true }, '2026-12-14')).toBe(false);
    expect(mayNudge(log, nudge, '2026-12-15')).toBe(true);
  });
});

/** Startet an einem festen Zeitpunkt mit eigener Woche. */
async function start(page: Page, now: Date, { weeklyPlanBlocks = [], ...patch }: Record<string, unknown> = {}) {
  await page.clock.install({ time: now });
  await page.goto('./');
  await waitForHome(page);
  await expect.poll(async () => (await store(page, STATE_KEY))?.projects?.length ?? 0).toBeGreaterThan(0);
  const state = await store(page, STATE_KEY);
  const saved = await store(page, PREFS_KEY);
  await page.goto('./manifest.webmanifest');
  const empty = { cart: [], knowledge: [], enabledPlugins: [] };
  await store(page, STATE_KEY, {
    ...state,
    projects: [
      {
        ...state.projects[0],
        ...empty,
        id: 'proj-a',
        name: 'Anhänger',
        domain: 'business',
        tasks: [
          task('t1', 'Boden schleifen'),
          task('t2', 'Kabel ziehen', { assemblyGroup: 'Elektrik' }),
          task('t3', 'Sicherung setzen', { assemblyGroup: 'Elektrik' }),
          task('t4', 'Lampe testen', { assemblyGroup: 'Elektrik' }),
          task('t5', 'Tür ölen', { completed: true })
        ]
      },
      { ...state.projects[0], ...empty, id: 'proj-b', name: 'Zuhause', domain: 'private', tasks: [task('t6', 'Wäsche')] }
    ],
    ...patch
  });
  await store(page, WEEK_KEY, weeklyPlanBlocks);
  await store(page, PREFS_KEY, { ...(saved || {}), onboardingCompleted: true });
  await page.goto('./');
  await waitForHome(page);
}

const noOverflow = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

const work = block('b-mo', 'mon', '09:00', '17:00', 'Werkstatt', {
  projectId: 'proj-a',
  theme: 'Elektrik',
  takeAlong: 'Schlüssel'
});

test.describe('Heute und Woche', () => {
  test.use({ serviceWorkers: 'block' });

  test('Startseite: was läuft, drei passende Aufgaben, Rest hinter „mehr“', async ({ page }) => {
    await start(page, MONDAY, {
      weeklyPlanBlocks: [work, block('b-ab', 'mon', '19:00', '20:00', 'Sport')]
    });
    const today = page.locator('[data-testid="today-panel"]');
    await expect(today.locator('[data-testid="today-now"]')).toContainText('Werkstatt');
    await expect(today.locator('[data-testid="today-now"]')).toContainText('bis 17:00 Uhr · Thema Elektrik');
    const tasks = today.locator('[data-testid^="today-task-"]');
    await expect(tasks).toHaveCount(3);
    await expect(today).not.toContainText('Boden schleifen');
    await expect(today).not.toContainText('Wäsche');
    await expect(today.locator('[data-testid="today-timeline"]')).toContainText('Sport');
    await noOverflow(page);

    await today.locator('[data-testid="today-more"]').click();
    await expect(tasks).toHaveCount(4);

    // Abhaken mit Rückgängig, Antippen führt zur Aufgabe
    await today.getByRole('button', { name: '„Kabel ziehen“ abhaken' }).click();
    await page.clock.runFor(600);
    await expect(today).not.toContainText('Kabel ziehen');
    await page.locator('[data-testid="undo-toast-bar"]').getByText('Rückgängig').click();
    await expect(today).toContainText('Kabel ziehen');
    await today.getByText('Lampe testen').click();
    await expect(page.locator('#item-card-t4')).toBeInViewport();
  });

  test('Tag frei machen, einzelnes streichen und zurück zur Grundwoche', async ({ page }) => {
    await start(page, MONDAY, { weeklyPlanBlocks: [work, block('b-di', 'tue', '08:00', '12:00', 'Kurs')] });
    await page.locator('[data-testid="home-app-tile-weekly-plan"]').click();
    const monday = page.locator('[data-testid="week-day-2026-12-14"]');
    const tuesday = page.locator('[data-testid="week-day-2026-12-15"]');
    await expect(monday).toContainText('Werkstatt · Elektrik');
    await expect(monday).toContainText('Mitnehmen: Schlüssel');

    await tuesday.locator('[data-testid="week-day-entry"]').click();
    await tuesday.locator('[data-testid="week-entry-skip"]').click();
    await expect(tuesday).toContainText('Nichts Festes');
    await page.locator('[data-testid="week-more-days"]').click();
    await expect(page.locator('[data-testid="week-day-2026-12-22"]')).toContainText('Kurs');

    await monday.locator('[data-testid="week-day-add-2026-12-14"]').click();
    await page.locator('[data-testid="weekly-form-title"]').fill('Baumarkt');
    await page.locator('[data-testid="weekly-form-start"]').fill('18:00');
    await page.locator('[data-testid="weekly-form-end"]').fill('19:00');
    await noOverflow(page);
    await page.locator('[data-testid="weekly-form-save-btn"]').click();
    await expect(monday).toContainText('Baumarkt');
    await expect(monday).toContainText('nur dieses Mal');

    await page.locator('[data-testid="week-day-free-2026-12-14"]').click();
    await expect(monday).toContainText('Frei');
    await page.goBack();
    await expect(page.locator('[data-testid="today-now"]')).toContainText('Heute ist frei');
    await expect(page.locator('[data-testid^="today-task-"]')).toHaveCount(0);

    // Grundwoche unverändert, Ausnahmen überstehen den Neustart
    await page.clock.runFor(1500);
    const saved = await store(page, STATE_KEY);
    expect(await store(page, WEEK_KEY)).toHaveLength(2);
    expect(saved.weekChanges.map((c: any) => c.kind).sort()).toEqual(['day-off', 'skip']);
    await page.reload();
    await expect(page.locator('[data-testid="today-now"]')).toContainText('Heute ist frei');
    await page.locator('[data-testid="today-now"]').click();
    await page.locator('[data-testid="week-day-restore-2026-12-14"]').click();
    await expect(monday).toContainText('Werkstatt');
  });

  test('Grundwoche: alle zwei Wochen, Anstupser und Mitnehmen eintragen', async ({ page }) => {
    await start(page, MONDAY, { weeklyPlanBlocks: [] });
    await page.locator('[data-testid="today-setup-week"]').click();
    await page.locator('[data-testid="weekly-plan-add-btn"]').click();
    await page.locator('[data-testid="weekly-form-title"]').fill('Kurs');
    await page.locator('[data-testid="weekly-form-weekday"]').selectOption('tue');
    await page.locator('[data-testid="weekly-form-more"]').click();
    await page.locator('[data-testid="weekly-form-lead"]').selectOption('30');
    await page.locator('[data-testid="weekly-form-take-along"]').fill('Heft');
    await page.locator('[data-testid="weekly-form-two-weeks"]').click();
    await page.locator('[data-testid="weekly-form-rhythm-1"]').click();
    await page.locator('[data-testid="weekly-form-private"]').click();
    await noOverflow(page);
    await page.locator('[data-testid="weekly-form-save-btn"]').click();
    const card = page.locator('[data-testid="weekly-plan-card"]');
    await expect(card).toContainText('alle 2 Wochen ab 22.12.');
    await expect(card).toContainText('30 Min. vorher anstupsen');
    await expect(card).toContainText('privat');

    // Beim Ändern bleibt der Rhythmus stehen
    await card.locator('[data-testid="weekly-block-edit-btn"]').click();
    await page.locator('[data-testid="weekly-form-title"]').fill('Kurs abends');
    await page.locator('[data-testid="weekly-form-save-btn"]').click();
    await expect(card).toContainText('alle 2 Wochen ab 22.12.');

    await page.locator('[data-testid="week-tab-days"]').click();
    await page.locator('[data-testid="week-more-days"]').click();
    await expect(page.locator('[data-testid="week-day-2026-12-15"]')).not.toContainText('Kurs');
    await expect(page.locator('[data-testid="week-day-2026-12-22"]')).toContainText('Kurs abends');
  });

  test('Anstupser vor dem Bus erscheint einmal, auch in der Ruhezeit', async ({ page }) => {
    await start(page, at(14, 8, 20), {
      weeklyPlanBlocks: [{ ...work, leadMinutes: 30 }]
    });
    const banner = page.locator('[data-testid="nudge-banner"]');
    await page.clock.runFor(60_000);
    await expect(banner).toHaveCount(0);
    await page.clock.runFor(10 * 60_000);
    await expect(banner).toContainText('Werkstatt');
    await expect(banner).toContainText('Mitnehmen: Schlüssel');
    await noOverflow(page);
    await banner.locator('[data-testid="nudge-dismiss"]').click();
    await page.clock.runFor(5 * 60_000);
    await expect(banner).toHaveCount(0);
  });

  test('„Montag mach ich nicht“ geht ohne KI, mit Rückgängig', async ({ page }) => {
    await start(page, MONDAY, { weeklyPlanBlocks: [work], userApiKey: '' });
    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    const field = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"] input[placeholder*="Befehl oder Notiz"]');
    await field.fill('Heute mach ich nicht');
    await field.press('Enter');
    await page.clock.runFor(2000);
    await expect(page.locator('[data-testid="today-now"]')).toContainText('Heute ist frei');
    await page.getByText('Rückgängig').first().click();
    await expect(page.locator('[data-testid="today-now"]')).toContainText('Werkstatt');
  });

  test('Projekt: Aufgaben nach Themen, Einkauf und Wissen als Kacheln', async ({ page }) => {
    await start(page, MONDAY);
    await openProject(page, 'proj-a');
    await expect(page.locator('[data-testid="task-group-heading"]')).toHaveText([
      'Elektrik · 3',
      'Ohne Thema · 1',
      'Erledigt · 1'
    ]);
    await expect(page.locator('#item-card-t1')).not.toContainText('25 Min.');
    await expect(page.locator('h3:has-text("Einkaufswagen")')).toHaveCount(0);
    await noOverflow(page);
    await page.locator('[data-testid="project-tile-cart"]').click();
    await expect(page.locator('h3:has-text("Einkaufswagen")')).toBeVisible();
    await expect(page.locator('#item-card-t1')).toHaveCount(0);
    await page.goBack();
    await expect(page.locator('#item-card-t1')).toBeVisible();
    await page.locator('[data-testid="project-tile-knowledge"]').click();
    await page.locator('[data-testid="project-back-btn"]').click();
    await expect(page.locator('#item-card-t1')).toBeVisible();
  });

  test('Werkzeuge lassen sich ausblenden und bleiben im Menü', async ({ page }) => {
    await start(page, MONDAY);
    await expect(page.locator('[data-testid="home-app-tile-inventory"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="home-app-tile-research"]')).toBeVisible();
    await page.locator('[data-testid="home-zentrale-btn"]').click();
    await page.locator('[data-testid="settings-focus"]').click();
    await page.locator('[data-testid="advanced-focus"]').click();
    await page.locator('[data-testid="toggle-home-tool-research"]').click();
    await page.locator('[data-testid="toggle-home-tool-inventory"]').click();
    await page.getByRole('button', { name: 'Zurück', exact: true }).click();
    await expect(page.locator('[data-testid="home-app-tile-research"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="home-app-tile-inventory"]')).toBeVisible();
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();
    await expect(page.locator('[data-testid="app-deck-card-research"]')).toBeVisible();
  });

  test('Alter Stand ohne Ausnahmen und mit alten Wochenblöcken bleibt vollständig', async ({ page }) => {
    const old = { id: 'alt', weekday: 'mon', startTime: '09:00', endTime: '12:00', title: 'Alt', enabled: true, notes: 'bleibt', updatedAt: '' };
    await start(page, MONDAY, {
      weeklyPlanBlocks: [old],
      weekChanges: undefined
    });
    await expect(page.locator('[data-testid="today-now"]')).toContainText('Alt');
    await page.clock.runFor(1500);
    await expect.poll(async () => (await store(page, STATE_KEY)).weekChanges).toEqual([]);
    const saved = await store(page, STATE_KEY);
    expect((await store(page, WEEK_KEY))[0]).toMatchObject({ id: 'alt', title: 'Alt', notes: 'bleibt' });
    expect(saved.projects[0].tasks).toHaveLength(5);
  });
});
