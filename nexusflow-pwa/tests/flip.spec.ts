import { test, expect } from '@playwright/test';
import { at, block, project, start, STATE_KEY, store, task } from './helpers';

/** Außendisplay (Flip 7): ganzer Bildschirm, Heute, Projekte, Einkauf und Gisela. */
const cartItem = (id: string, title: string, extra = {}): any => ({
  id,
  title,
  quantity: '1x',
  price: '',
  completed: false,
  aiTouched: false,
  lastModified: '',
  changeReason: '',
  source: 'Manuell',
  customMeta: {},
  ...extra
});
const projects = () => [
  {
    ...project('proj-a', 'Anhänger', 'business', [task('t1', 'Boden schleifen'), task('t2', 'Kabel ziehen')]),
    cart: [],
    knowledge: [],
    enabledPlugins: []
  },
  {
    ...project('proj-b', 'Zuhause', 'private', [task('t6', 'Wäsche')]),
    cart: [cartItem('w1', 'Milch', { list: 'week' }), cartItem('w2', 'Brot', { list: 'week', store: 'Lidl' })],
    knowledge: [],
    enabledPlugins: []
  }
];
const day = [
  block('b-1', 'mon', '08:00', '12:00', 'Anhänger', { projectId: 'proj-a' }),
  block('b-3', 'mon', '19:00', '21:00', 'Arzt', { isPrivate: true })
];

test.describe('Außendisplay', () => {
  test.use({ serviceWorkers: 'block' });

  test('Füllt den Bildschirm, zeigt Heute, Projekte und Einkauf, Privates nur als „Termin“', async ({ page }) => {
    await start(page, at(14, 9), { weeklyPlanBlocks: day, projects: projects() });
    // Kleiner Außenbildschirm erst nach dem Einrichten, sonst springt schon die Startseite um
    await page.setViewportSize({ width: 360, height: 380 });
    await page.goto('./?mode=cover');
    const cover = page.locator('[data-testid="flip-cover"]');
    await expect(cover).toBeVisible();
    const box = (await cover.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(359);
    expect(box.height).toBeGreaterThanOrEqual(379);

    const timeline = page.locator('[data-testid="flip-timeline"]');
    await expect(timeline).toContainText('Jetzt');
    await expect(timeline).toContainText('Termin');
    await expect(timeline).not.toContainText('Arzt');
    // Aufgaben des laufenden Blocks stehen vorne
    await expect(page.locator('[data-testid="flip-task"]').first()).toContainText('Boden schleifen');
    await page.locator('[data-testid="flip-task"]').first().click();
    await expect.poll(async () => (await store(page, STATE_KEY)).projects[0].tasks[0].completed).toBe(true);

    await page.locator('[data-testid="flip-tab-projects"]').click();
    await page.locator('[data-testid="flip-project-proj-b"]').click();
    await expect(page.locator('[data-testid="flip-project-task"]')).toHaveText(['Wäsche']);

    await page.locator('[data-testid="flip-tab-cart"]').click();
    await expect(page.locator('[data-testid="flip-cart-item"]')).toHaveCount(2);
    await expect(page.locator('[data-testid="flip-cart-item"]').nth(1)).toContainText('Lidl');
    await page.locator('[data-testid="flip-cart-item"]').first().click();
    await expect(page.locator('[data-testid="flip-cart-item"]')).toHaveCount(1);

    await expect(page.locator('[data-testid="flip-voice"]')).toContainText('Mit Gisela sprechen');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    await page.locator('[data-testid="flip-exit"]').click();
    await expect(cover).toHaveCount(0);
  });
});
