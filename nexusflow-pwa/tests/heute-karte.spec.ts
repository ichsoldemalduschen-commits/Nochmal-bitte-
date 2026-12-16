import { test, expect } from '@playwright/test';
import { buildTodayCards } from '../src/services/weekSchedule';
import { at, block, noOverflow, project, start, task } from './helpers';

/** Heute-Karte (Entwurf 9): Tagesband, Karten zum Wischen, ganzer Tag zum Runterziehen. */
const projects = [
  project('proj-a', 'Anhänger', 'business', [
    task('t1', 'Kabel ziehen'),
    task('t2', 'Lampe testen'),
    task('t3', 'Elektrik prüfen', { assemblyGroup: 'Elektrik' })
  ]),
  project('proj-b', 'Zuhause', 'private', [
    task('t6', 'Paket wegbringen', { reminderAt: '2026-12-14T18:00' }),
    task('t7', 'Wäsche')
  ])
].map((p) => ({ ...p, cart: [], knowledge: [], enabledPlugins: [] }));

const day = [
  block('b-1', 'mon', '08:00', '12:00', 'Anhänger', { projectId: 'proj-a' }),
  block('b-2', 'mon', '13:00', '17:00', 'Elektrik', { theme: 'Elektrik' }),
  block('b-3', 'mon', '19:00', '21:00', 'Arzt', { isPrivate: true })
];

test.describe('Heute-Karte', () => {
  test('Jede Aufgabe steht auf genau einer Karte, vorne liegt, was jetzt dran ist', () => {
    const { cards, currentIndex } = buildTodayCards(projects as any, day, [], at(14, 14));
    expect(cards.map((c) => c.block?.id || 'loose')).toEqual(['b-1', 'b-2', 'b-3', 'loose']);
    expect(cards.map((c) => c.state)).toEqual(['past', 'now', 'later', 'loose']);
    expect(currentIndex).toBe(1);
    const ids = cards.flatMap((c) => c.tasks.map((t) => t.task.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(cards[0].tasks.map((t) => t.task.id)).toEqual(['t1', 't2', 't3']);
    expect(cards[1].tasks).toHaveLength(0);
    // Fälliges ohne Block landet bei „ohne feste Zeit“, Unfälliges gar nicht
    expect(cards[3].tasks.map((t) => t.task.id)).toEqual(['t6']);

    const evening = buildTodayCards(projects as any, day, [], at(14, 22));
    expect(evening.cards[evening.currentIndex].block).toBeNull();
    expect(buildTodayCards(projects as any, [], [], at(14, 9)).cards).toHaveLength(1);
  });

  test.describe('auf dem Handy', () => {
    test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

    test('Band, Wischen, ganzer Tag und Privates nur als „Termin“', async ({ page }) => {
      await start(page, at(14, 9), { weeklyPlanBlocks: day, projects });
      const today = page.locator('[data-testid="today-panel"]');
      await expect(page.locator('[data-testid="home-title"]')).toContainText('Heute');
      await expect(today.locator('[data-testid="today-now"]')).toContainText('Jetzt, bis 12:00 Uhr');
      await expect(today.locator('[data-testid="today-band"] button[aria-label*="Termin"]')).toHaveCount(1);
      await expect(today).not.toContainText('Arzt');
      await expect(page.locator('[data-testid="today-band-now"]')).toBeVisible();
      await noOverflow(page);

      // Antippen im Band legt die Karte nach vorne
      await today.locator('[data-testid="today-band"] button[aria-label^="19:00"]').click();
      await expect
        .poll(() =>
          page.evaluate(() => {
            const deck = document.querySelector('[data-testid="today-deck"]') as HTMLElement;
            const card = document.querySelector('[data-testid="today-card-b-3"]') as HTMLElement;
            const r = card.getBoundingClientRect();
            return r.left >= 0 && r.right <= deck.getBoundingClientRect().right + 1;
          })
        )
        .toBe(true);

      // Runterziehen öffnet den ganzen Tag, Hochziehen schließt ihn
      const band = await today.locator('[data-testid="today-band"]').boundingBox();
      const x = band!.x + band!.width / 2;
      const y = band!.y + 22;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + 60, { steps: 5 });
      await page.mouse.up();
      const dayList = page.locator('[data-testid="today-day"]');
      await expect(dayList).toContainText('Termin');
      await expect(dayList.locator('[data-testid="today-loose"]')).toContainText('Paket wegbringen');
      await dayList.locator('[data-testid="today-show-tomorrow"]').click();
      await noOverflow(page);
      await today.locator('[data-testid="today-band-toggle"]').click();
      await expect(dayList).toHaveCount(0);
    });

    test('Notiz und Foto gehen zu Gisela, Einkauf ins Projekt', async ({ page }) => {
      await start(page, at(14, 9), { weeklyPlanBlocks: day, projects });
      await page.locator('[data-testid="today-tool-note"]').click();
      await expect(page.locator('[aria-label="KI-Begleiter Kompakt"]')).toBeVisible();
      await page.goBack();
      await expect(page.locator('[aria-label="KI-Begleiter Kompakt"]')).toHaveCount(0);

      await page.locator('[data-testid="today-photo-input"]').setInputFiles({
        name: 'foto.png',
        mimeType: 'image/png',
        buffer: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
          'base64'
        )
      });
      await expect(page.getByText('Foto angehängt')).toBeVisible();
      await page.goBack();

      await page.locator('[data-testid="today-tool-shopping"]').click();
      await expect(page.locator('[data-testid="header-more-menu-btn"]')).toBeVisible();
      await expect(page.getByText('Anhänger').first()).toBeVisible();
    });

    test('Seitenmenü reicht bis ganz oben, auch im Projekt', async ({ page }) => {
      await start(page, at(14, 9), { weeklyPlanBlocks: day, projects });
      await page.locator('[data-testid="today-card-b-1"] button[aria-label="Anhänger öffnen"]').click();
      await page.locator('button[aria-label="Navigation öffnen"]').first().click();
      await expect(page.locator('.bandit-drawer')).toHaveCSS('opacity', '1');
      const top = await page.evaluate(() => document.querySelector('.bandit-drawer')!.getBoundingClientRect().top);
      expect(top).toBe(0);
    });
  });
});
