import { test, expect, Page } from '@playwright/test';
import { openProject, store, waitForHome, STATE_KEY, PREFS_KEY, task } from './helpers';
import {
  formatCm,
  formatMasse,
  normalizeBauplan,
  offeneAufgabenFuerBereich,
  parseBauplanImport,
  parseCmInput
} from '../src/services/bauplan';

/** Bauplan-Baustein: Teile mit Maßen, Platz und Stand. Werte hier sind frei erfunden. */

async function openBauplan(page: Page, project: Record<string, unknown> = {}) {
  await page.goto('./');
  await waitForHome(page);
  await expect.poll(async () => (await store(page, STATE_KEY))?.projects?.length ?? 0).toBeGreaterThan(0);
  const state = await store(page, STATE_KEY);
  const prefs = await store(page, PREFS_KEY);
  await page.goto('./manifest.webmanifest');
  await store(page, STATE_KEY, {
    ...state,
    projects: [
      {
        ...state.projects[0],
        id: 'proj-a',
        name: 'Werkstatt',
        tasks: [],
        cart: [],
        knowledge: [],
        enabledPlugins: ['bauplan'],
        customMeta: {},
        ...project
      }
    ]
  });
  await store(page, PREFS_KEY, { ...(prefs || {}), onboardingCompleted: true });
  await page.goto('./');
  await openProject(page, 'proj-a');
  await page.locator('[data-testid="project-tile-extras"]').click();
  await expect(page.locator('[data-testid="bauplan-plugin"]')).toBeVisible();
}

const savedBauplan = async (page: Page) =>
  (await store(page, STATE_KEY))?.projects?.find((p: any) => p.id === 'proj-a')?.customMeta?.bauplan;

test.describe('Bauplan', () => {
  test('Maße in cm werden sauber gelesen und gezeigt', () => {
    expect(parseCmInput('150')).toBe(1500);
    expect(parseCmInput('1,8')).toBe(18);
    expect(parseCmInput('')).toBeUndefined();
    expect(parseCmInput('abc')).toBeUndefined();
    expect(parseCmInput('-3')).toBeUndefined();
    expect(formatCm(1500)).toBe('150');
    expect(formatCm(18)).toBe('1,8');
    expect(formatMasse({ laengeMm: 1000, breiteMm: 500 })).toBe('100 × 50 × ? cm');
    expect(formatMasse({})).toBe('Maße fehlen');
  });

  test('Kaputte oder fremde Daten werden aufgeräumt statt übernommen', () => {
    const d = normalizeBauplan({
      raum: { laengeMm: '2000', breiteMm: -5, quelle: 'quatsch' },
      teile: [
        { id: 'a', name: '  Regal ', laengeMm: 400, stand: 'fertig' },
        { id: 'a', name: 'Kiste' },
        { name: '' },
        'kein Objekt'
      ]
    });
    expect(d.raum.laengeMm).toBe(2000);
    expect(d.raum.breiteMm).toBeUndefined();
    expect(d.raum.quelle).toBe('geschaetzt');
    expect(d.teile.map((t) => t.name)).toEqual(['Regal', 'Kiste']);
    expect(new Set(d.teile.map((t) => t.id)).size).toBe(2);
    expect(d.teile[1].stand).toBe('im-bau');

    expect(parseBauplanImport('kein json')).toBeNull();
    expect(parseBauplanImport('{"foo":1}')).toBeNull();
    expect(parseBauplanImport('{"bauplan":{"teile":[{"name":"Tür"}]}}')?.teile).toHaveLength(1);
  });

  test('Offene Aufgaben passen über das Thema zum Bereich', () => {
    const tasks = [
      task('t1', 'Schrauben nachziehen', { assemblyGroup: 'Regal' }),
      task('t2', '[regal] Brett kürzen'),
      task('t3', 'Erledigt', { assemblyGroup: 'Regal', completed: true }),
      task('t4', 'Anderes', { assemblyGroup: 'Tür' })
    ];
    expect(offeneAufgabenFuerBereich(tasks, 'Regal').map((t) => t.id)).toEqual(['t1', 't2']);
    expect(offeneAufgabenFuerBereich(tasks, '')).toEqual([]);
  });

  test('Teil anlegen, ändern und löschen, Raummaß bleibt gespeichert', async ({ page }) => {
    await openBauplan(page);
    await expect(page.locator('[data-testid="bauplan-empty"]')).toBeVisible();
    await expect(page.locator('[data-testid="bauplan-export-btn"]')).toBeDisabled();

    await page.locator('[data-testid="bauplan-raum-laenge"]').fill('200');
    await page.locator('[data-testid="bauplan-raum-breite"]').fill('100,5');
    await page.locator('[data-testid="bauplan-raum-hoehe"]').click();
    await expect.poll(async () => (await savedBauplan(page))?.raum?.breiteMm).toBe(1005);

    await page.locator('[data-testid="bauplan-add-btn"]').click();
    await page.locator('[data-testid="bauplan-save-btn"]').click();
    await expect(page.locator('[data-testid="bauplan-form-error"]')).toBeVisible();

    await page.locator('[data-testid="bauplan-field-name"]').fill('Regal');
    await page.locator('[data-testid="bauplan-field-bereich"]').fill('Lager');
    await page.locator('[data-testid="bauplan-field-laenge"]').fill('80');
    await page.locator('[data-testid="bauplan-field-breite"]').fill('40');
    await page.locator('[data-testid="bauplan-quelle-gemessen"]').click();
    await page.locator('[data-testid="bauplan-save-btn"]').click();

    const row = page.locator('[data-testid^="bauplan-teil-"]').first();
    await expect(row).toContainText('Regal');
    await expect(row).toContainText('80 × 40 × ? cm');
    await expect(row).toContainText('Gemessen');
    await expect(page.locator('[data-testid="bauplan-count"]')).toHaveText('1 Teil');

    const box = await row.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

    await row.click();
    await page.locator('[data-testid="bauplan-field-hoehe"]').fill('120');
    await page.locator('[data-testid="bauplan-stand-fertig"]').click();
    await page.locator('[data-testid="bauplan-save-btn"]').click();
    await expect(row).toContainText('80 × 40 × 120 cm');
    await expect(row).toContainText('Fertig');
    await expect.poll(async () => (await savedBauplan(page))?.teile?.[0]?.hoeheMm).toBe(1200);

    await page.reload();
    await openProject(page, 'proj-a');
    await page.locator('[data-testid="project-tile-extras"]').click();
    await expect(page.locator('[data-testid="bauplan-raum-breite"]')).toHaveValue('100,5');
    await expect(page.locator('[data-testid^="bauplan-teil-"]').first()).toContainText('80 × 40 × 120 cm');

    await page.locator('[data-testid^="bauplan-teil-"]').first().click();
    await page.locator('[data-testid="bauplan-delete-btn"]').click();
    await expect(page.locator('[data-testid="bauplan-delete-btn"]')).toHaveText('Wirklich löschen?');
    await page.locator('[data-testid="bauplan-delete-btn"]').click();
    await expect(page.locator('[data-testid="bauplan-empty"]')).toBeVisible();
  });

  test('Bauplan-Datei laden fragt vor dem Ersetzen', async ({ page }) => {
    await openBauplan(page, {
      customMeta: { bauplan: { raum: { laengeMm: 1000 }, teile: [{ id: 'x', name: 'Alt' }] } }
    });
    await expect(page.locator('[data-testid^="bauplan-teil-"]')).toHaveCount(1);

    await page.locator('[data-testid="bauplan-import-input"]').setInputFiles({
      name: 'plan.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ bauplan: { teile: [{ name: 'Neu A' }, { name: 'Neu B' }] } }))
    });
    await expect(page.locator('[data-testid="bauplan-replace-confirm"]')).toContainText('durch 2 Teile');
    await page.locator('[data-testid="bauplan-replace-yes"]').click();
    await expect(page.locator('[data-testid^="bauplan-teil-"]')).toHaveCount(2);
    await expect.poll(async () => (await savedBauplan(page))?.teile?.length).toBe(2);
  });
});
