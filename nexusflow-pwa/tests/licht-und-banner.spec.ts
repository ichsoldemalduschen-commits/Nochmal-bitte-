import { test, expect, Page } from '@playwright/test';
import { MONDAY, noOverflow, openProject, openProjectList, start, STATE_KEY, store } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

/** Kleines Testbild, im Browser gemalt: keine echten Markenbilder im Repo. */
async function testPng(page: Page): Promise<Buffer> {
  const url = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 470;
    c.height = 200;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#013C4A';
    ctx.fillRect(0, 0, 470, 200);
    ctx.fillStyle = '#E5A93C';
    ctx.fillRect(300, 40, 120, 120);
    return c.toDataURL('image/png');
  });
  return Buffer.from(url.split(',')[1], 'base64');
}

async function openSettings(page: Page) {
  await page.locator('[data-testid="header-more-menu-btn"]').click();
  await page.locator('[data-testid="project-settings-btn"]').click();
  await expect(page.locator('[data-testid="project-settings-sheet"]')).toBeVisible();
}

const bannerOf = async (page: Page, id: string) =>
  ((await store(page, STATE_KEY))?.projects || []).find((p: any) => p.id === id)?.bannerUrl;

test('Eigenes Banner macht die Projektkarte zur Bildkarte und lässt sich wieder entfernen', async ({ page }) => {
  await start(page, MONDAY);
  await openProject(page, 'proj-a');
  await openSettings(page);

  const chooser = page.waitForEvent('filechooser');
  await page.locator('[data-testid="project-banner-pick"]').click();
  await (await chooser).setFiles({ name: 'banner.png', mimeType: 'image/png', buffer: await testPng(page) });
  await expect(page.locator('[data-testid="project-banner-preview"]')).toBeVisible();
  await expect.poll(() => bannerOf(page, 'proj-a')).toMatch(/^data:image\//);
  await expect(page.locator('[data-testid="project-banner-pick"]')).toHaveText('Banner ändern');

  await page.goto('./');
  await openProjectList(page);
  const card = page.locator('[data-testid="home-project-card-proj-a"]');
  await expect(card).toHaveAttribute('data-banner', 'true');
  await expect(card).toHaveAttribute('aria-label', 'Anhänger');
  await expect(card.locator('img')).toBeVisible();
  // Ganzes Bild im eigenen Seitenverhältnis (Testbild 470 × 200)
  const box = await card.boundingBox();
  expect(box!.width / box!.height).toBeGreaterThan(2.2);
  expect(box!.width / box!.height).toBeLessThan(2.5);
  // Andere Projekte bleiben ruhige Karten
  await expect(page.locator('[data-testid="home-project-card-proj-b"]')).not.toHaveAttribute('data-banner', 'true');
  await noOverflow(page);

  await card.click();
  await expect(page.locator('[data-testid="header-drawer-logo-btn"]')).toBeVisible();
  await openSettings(page);
  await page.locator('[data-testid="project-banner-remove"]').click();
  await expect(page.locator('[data-testid="project-banner-preview"]')).toHaveCount(0);
  await expect.poll(() => bannerOf(page, 'proj-a')).toBeUndefined();
});

test('Ein Banner von außerhalb (Adresse statt Bild) wird beim Laden verworfen', async ({ page }) => {
  await start(page, MONDAY);
  const state = await store(page, STATE_KEY);
  state.projects[0].bannerUrl = 'https://example.invalid/bild.png';
  await store(page, STATE_KEY, state);
  await page.goto('./');
  await openProjectList(page);
  await expect(page.locator('[data-testid="home-project-card-proj-a"]')).not.toHaveAttribute('data-banner', 'true');
});

test('Gisela ist ein Licht im Sechseck, ohne Mikrofon, und steht still, wenn Bewegung aus ist', async ({ page }) => {
  await start(page, MONDAY);
  const hex = page.locator('button[aria-label="Daumen-Steuerung"]');
  const light = hex.locator('[data-companion-light="rest"]');
  await expect(light).toHaveCount(1);
  await expect(hex.locator('svg.lucide-mic')).toHaveCount(0);
  await expect(hex.locator('.gl-move')).toHaveCount(1);
  const name = await hex.locator('.gl-w1').evaluate((el) => getComputedStyle(el).animationName);
  expect(name).toBe('gl-drift');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const still = await hex.locator('.gl-w1').evaluate((el) => getComputedStyle(el).animationName);
  expect(still).toBe('none');

  // Stufe 1: das Sechseck dort ist ebenfalls Licht
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await hex.click();
  const hex1 = page.locator('[data-testid="stage1-hex-action"]');
  await expect(hex1.locator('[data-companion-light]')).toHaveCount(1);
  await expect(hex1.locator('svg.lucide-mic')).toHaveCount(0);
});
