import { expect, Page } from '@playwright/test';

/** Wartet, bis die Startseite mit den geladenen Daten steht. */
export async function waitForHome(page: Page) {
  await expect(page.locator('[data-testid="today-panel"]')).toBeVisible({ timeout: 10000 });
}

/** Von der Startseite in die Projektliste. */
export async function openProjectList(page: Page) {
  await waitForHome(page);
  await page.locator('[data-testid="bar-projects"]').click();
  await expect(page.locator('[data-testid="projects-view"]')).toBeVisible();
}

/** Von der Startseite in ein Projekt, ohne Angabe in das erste. */
export async function openProject(page: Page, id?: string) {
  await openProjectList(page);
  const card = id
    ? page.locator(`[data-testid="home-project-card-${id}"]`)
    : page.locator('[data-testid^="home-project-card-"]').first();
  await card.click();
  await expect(page.locator('[data-testid="header-project-logo"]')).toBeVisible();
}

/**
 * Einstellungen öffnen, ohne den Ort zu verlieren: im Projekt über das Projektmenü
 * (Zurück führt dann ins Projekt), sonst über „Heute“ und das Zahnrad.
 */
export async function openSettings(page: Page) {
  const projectMenu = page.locator('[data-testid="header-more-menu-btn"]');
  if (await projectMenu.isVisible()) {
    await projectMenu.click();
    await page.locator('[data-testid="header-menu-task-settings"]').click();
    const focus = page.locator('[data-testid="settings-focus"]');
    // Kann fehlen, etwa wenn der Programmteil der Einstellungen nicht lädt
    const expanded = await focus.getAttribute('aria-expanded', { timeout: 3000 }).catch(() => null);
    if (expanded === 'true') await focus.click();
    return;
  }
  await page.getByTestId('bar-today').click();
  await page.getByTestId('home-zentrale-btn').click();
}

export const STATE_KEY = 'nexusflow_pwa_v1_state';
export const PREFS_KEY = 'banditos_user_prefs_v3';
export const WEEK_KEY = 'banditos_weekly_plan_blocks_v1';

export async function store<T = any>(page: Page, key: string, value?: unknown): Promise<T> {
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

export const block = (id: string, weekday: string, startTime: string, endTime: string, title: string, extra = {}): any => ({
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

export const task = (id: string, title: string, extra = {}): any => ({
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

export const project = (id: string, name: string, domain: string, tasks: any[]): any => ({ id, name, domain, tasks });

// Montag, 14. Dezember 2026, 10 Uhr
export const MONDAY = new Date(2026, 11, 14, 10, 0);
export const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);

/** Startet an einem festen Zeitpunkt mit eigener Woche. */
export async function start(page: Page, now: Date, { weeklyPlanBlocks = [], prefs = {}, ...patch }: Record<string, unknown> = {}) {
  await page.clock.install({ time: now });
  await page.goto('./');
  await waitForHome(page);
  await expect.poll(async () => (await store(page, STATE_KEY))?.projects?.length ?? 0).toBeGreaterThan(0);
  const state = await store(page, STATE_KEY);
  const saved = await store(page, PREFS_KEY);
  await page.goto('./manifest.webmanifest');
  // Der erste Aufruf hat schon gemeldet, was an diesem Tag ansteht
  await page.evaluate(() => window.localStorage.removeItem('banditos_nudge_log_v1'));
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
  await store(page, PREFS_KEY, { ...(saved || {}), onboardingCompleted: true, ...(prefs as object) });
  await page.goto('./');
  await waitForHome(page);
}

export const noOverflow = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
