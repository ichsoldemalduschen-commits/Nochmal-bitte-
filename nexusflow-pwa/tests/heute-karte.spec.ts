import { test, expect } from '@playwright/test';
import { buildTodayCards } from '../src/services/weekSchedule';
import { at, block, noOverflow, openSettings, PREFS_KEY, project, start, task } from './helpers';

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
      await expect(page.locator('[data-testid="home-title"]')).toContainText('Heist');
      await expect(page.locator('[data-testid="home-date"]')).toHaveText(
        /^(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag), \d{1,2}\. \S+$/
      );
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

    test('Notiz, Einkauf und Beleg liegen im Daumenrad, nicht mehr auf den Karten', async ({ page }) => {
      await start(page, at(14, 9), { weeklyPlanBlocks: day, projects });
      await expect(page.locator('[data-testid^="today-tool-"]')).toHaveCount(0);
      const openWheel = async () => {
        await page.locator('button[aria-label="Daumen-Steuerung"]').click();
        await page.locator('button[aria-label="Schnellauswahl öffnen"]').click();
        await expect(page.locator('[data-testid="thumb-wheel"]')).toBeVisible();
      };
      await openWheel();
      await expect(page.locator('[data-testid="thumb-wheel"] button')).toHaveText(['Foto', 'Notiz', 'Einkauf', 'Beleg', 'Schieb mich']);
      await page.locator('[data-testid="wheel-note"]').click();
      await expect(page.locator('[aria-label="KI-Begleiter Kompakt"]')).toBeVisible();
      await page.goBack();
      await expect(page.locator('[aria-label="KI-Begleiter Kompakt"]')).toHaveCount(0);

      await openWheel();
      await page.locator('[data-testid="wheel-shopping"]').click();
      await expect(page.getByRole('heading', { name: 'Einkauf' })).toBeVisible();

      await openWheel();
      await page.locator('[data-testid="wheel-receipt"]').click();
      await expect(page.locator('[data-testid="receipt-view"]')).toBeVisible();
    });

    test('Daumenrad lässt sich in den Einstellungen zusammenstellen, eins bleibt immer an', async ({ page }) => {
      await start(page, at(14, 9), { weeklyPlanBlocks: day, projects });
      await openSettings(page);
      await page.locator('[data-testid="settings-focus"]').click();
      const chip = (id: string) => page.locator(`[data-testid="wheel-target-${id}"]`);
      await expect(chip('receipt')).toHaveAttribute('aria-pressed', 'true');
      await chip('receipt').click();
      await chip('shopping').click();
      await expect(chip('receipt')).toHaveAttribute('aria-pressed', 'false');
      await expect
        .poll(() => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}').wheelTargets, PREFS_KEY))
        .toEqual(['photo', 'note', 'schubs']);
      // Das letzte Ziel lässt sich nicht ausschalten
      await chip('photo').click();
      await chip('note').click();
      await expect(chip('schubs')).toBeDisabled();
      await chip('photo').click();
      await chip('note').click();
      // Erst neu laden, wenn alles gespeichert ist
      await expect
        .poll(() => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) || '{}').wheelTargets || []).length, PREFS_KEY))
        .toBe(3);

      await page.reload();
      await page.locator('button[aria-label="Daumen-Steuerung"]').click();
      await page.locator('button[aria-label="Schnellauswahl öffnen"]').click();
      await expect(page.locator('[data-testid="thumb-wheel"] button')).toHaveText(['Foto', 'Notiz', 'Schieb mich']);
      await noOverflow(page);
    });

    test('Leiste unten führt zu jedem Bereich, kein Seitenmenü mehr', async ({ page }) => {
      await start(page, at(14, 9), { weeklyPlanBlocks: day, projects });
      await expect(page.locator('button[aria-label="Navigation öffnen"]')).toHaveCount(0);
      await expect(page.locator('.bandit-drawer')).toHaveCount(0);
      await expect(page.locator('[data-testid="bar-today"]')).toHaveAttribute('aria-current', 'page');

      await page.locator('[data-testid="bar-cart"]').click();
      await expect(page.locator('[data-testid="bar-cart"]')).toHaveAttribute('aria-current', 'page');
      await expect(page.getByRole('heading', { name: 'Einkauf' })).toBeVisible();
      await expect(page.locator('[data-testid="app-deck-back-btn"]')).toHaveCount(0);

      await page.locator('[data-testid="bar-tools"]').click();
      await expect(page.getByRole('heading', { name: 'Werkzeuge' })).toBeVisible();
      // Einkauf und Projekte stehen nur noch in der Leiste
      await expect(page.locator('[data-testid="app-deck-card-cart"], [data-testid="appdeck-tile-projects"]')).toHaveCount(0);

      await page.locator('[data-testid="bar-projects"]').click();
      await page.locator('[data-testid^="home-project-card-"]', { hasText: 'Anhänger' }).click();
      await expect(page.locator('[data-testid="bar-projects"]')).toHaveAttribute('aria-current', 'page');

      await page.locator('[data-testid="bar-today"]').click();
      await expect(page.locator('[data-testid="today-panel"]')).toBeVisible();
      await expect(page.locator('[data-testid^="home-app-tile-"]')).toHaveCount(0);
    });

    test('Sechseck links: die Leiste lässt dort Platz', async ({ page }) => {
      await start(page, at(14, 9), { weeklyPlanBlocks: day, projects });
      await page.locator('[data-testid="home-zentrale-btn"]').click();
      await page.locator('[data-testid="settings-focus"]').click();
      await page.locator('[data-testid="hex-position-left"]').click();
      await expect(page.locator('[data-testid="hex-position-left"]')).toHaveAttribute('aria-pressed', 'true');
      await page.locator('[data-testid="settings-back-btn"]').click();
      const hex = (await page.locator('button[aria-label="Daumen-Steuerung"]').boundingBox())!;
      const today = (await page.locator('[data-testid="bar-today"]').boundingBox())!;
      expect(hex.x + hex.width).toBeLessThanOrEqual(today.x + 4);
      await noOverflow(page);
    });

    test('Sprechtempo lässt sich einstellen und bleibt', async ({ page }) => {
      await start(page, at(14, 9), { weeklyPlanBlocks: day, projects });
      await page.locator('[data-testid="home-zentrale-btn"]').click();
      await page.locator('[data-testid="settings-gisela"]').click();
      await expect(page.locator('[data-testid="voice-speed-normal"]')).toHaveAttribute('aria-pressed', 'true');
      await page.locator('[data-testid="voice-speed-slow"]').click();
      await expect(page.locator('[data-testid="voice-speed-slow"]')).toHaveAttribute('aria-pressed', 'true');
      await page.waitForTimeout(300);
      await page.reload();
      await page.locator('[data-testid="home-zentrale-btn"]').click();
      await page.locator('[data-testid="settings-gisela"]').click();
      await expect(page.locator('[data-testid="voice-speed-slow"]')).toHaveAttribute('aria-pressed', 'true');
    });

    test('Feierabend und Ruhe lassen sich auf Heute beenden', async ({ page }) => {
      await start(page, at(14, 20), { weeklyPlanBlocks: day, projects, prefs: { companionMode: 'feierabend' } });
      const box = page.locator('[data-testid="quiet-controls"]');
      await expect(box).toContainText('Feierabend');
      await page.locator('[data-testid="quiet-10h-btn"]').click();
      await expect(page.locator('[data-testid="quiet-status-label"]')).toContainText('Ruhe bis');
      await page.locator('[data-testid="quiet-end-btn"]').click();
      await expect(page.locator('[data-testid="quiet-status-label"]')).toHaveCount(0);
      await page.locator('[data-testid="feierabend-end-btn"]').click();
      await expect(box).toHaveCount(0);
    });
  });
});
