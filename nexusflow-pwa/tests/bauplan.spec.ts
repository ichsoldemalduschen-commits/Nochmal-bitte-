import { test, expect, Page } from '@playwright/test';
import { openProject, store, waitForHome, STATE_KEY, PREFS_KEY, task } from './helpers';
import {
  formatCm,
  formatMasse,
  namensPunkt,
  normalizeBauplan,
  offeneAufgabenFuerBereich,
  parseBauplanImport,
  parseCmInput,
  ueberlappendeTeile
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
  test('Ansicht von oben: Teile antippen zeigt Maße, Platz und offene Aufgaben', async ({ page }) => {
    await openBauplan(page, {
      tasks: [
        task('t1', 'Schrauben nachziehen', { assemblyGroup: 'Regal' }),
        task('t2', 'Erledigt', { assemblyGroup: 'Regal', completed: true })
      ],
      customMeta: {
        bauplan: {
          raum: { laengeMm: 3000, breiteMm: 2000 },
          teile: [
            { id: 'r', name: 'Regal', bereich: 'Regal', laengeMm: 1200, breiteMm: 500, hoeheMm: 1800, xMm: 0, yMm: 0, stand: 'fertig', quelle: 'gemessen', notiz: 'Oben schwer' },
            { id: 'k', name: 'Kiste', laengeMm: 400, breiteMm: 600, xMm: 1200, yMm: 2400, stand: 'fehlt' },
            { id: 'o', name: 'Ohne Platz', laengeMm: 100 }
          ]
        }
      }
    });
    const map = page.locator('[data-testid="bauplan-map"]');
    await expect(map).toBeVisible();
    await expect(page.locator('[data-testid="bauplan-map-unplaced"]')).toContainText('Ohne Platz');
    await expect(page.locator('[data-testid="bauplan-infoboard"]')).toHaveCount(0);

    const mapBox = await map.boundingBox();
    expect(mapBox?.width ?? 999).toBeLessThanOrEqual(390);

    await page.locator('[data-testid="bauplan-map-teil-r"]').click();
    const info = page.locator('[data-testid="bauplan-infoboard"]');
    await expect(info).toContainText('Regal');
    await expect(info).toContainText('120 × 50 × 180 cm');
    await expect(info).toContainText('0 cm von links');
    await expect(info).toContainText('Fertig');
    await expect(info).toContainText('Gemessen');
    await expect(info).toContainText('Oben schwer');
    await expect(page.locator('[data-testid="bauplan-info-tasks"]')).toContainText('Schrauben nachziehen');
    await expect(page.locator('[data-testid="bauplan-info-tasks"]')).not.toContainText('Erledigt');

    await page.locator('[data-testid="bauplan-map-teil-k"]').click();
    await expect(info).toContainText('Kiste');
    await expect(page.locator('[data-testid="bauplan-info-tasks"]')).toContainText('Gib dem Teil einen Bereich');

    await page.locator('[data-testid="bauplan-info-edit-btn"]').click();
    await expect(page.locator('[data-testid="bauplan-form"]')).toBeVisible();
    await expect(page.locator('[data-testid="bauplan-field-name"]')).toHaveValue('Kiste');

    await page.getByRole('button', { name: 'Infos schließen' }).click();
    await expect(info).toHaveCount(0);
  });

  test('Ohne Innenmaß erklärt die Ansicht, was fehlt', async ({ page }) => {
    await openBauplan(page, { customMeta: { bauplan: { teile: [{ name: 'Regal' }] } } });
    await expect(page.locator('[data-testid="bauplan-map-hint"]')).toContainText('Länge und Breite');
    await expect(page.locator('[data-testid="bauplan-map"]')).toHaveCount(0);
  });
  test('Übereinanderliegende Teile: Namen weichen aus, Nachbarn sind erreichbar', async ({ page }) => {
    const unten = normalizeBauplan({ teile: [{ id: 'u', name: 'Unten', laengeMm: 2000, breiteMm: 600, xMm: 0, yMm: 0 }] }).teile[0];
    const oben = normalizeBauplan({ teile: [{ id: 'o', name: 'Oben', laengeMm: 1000, breiteMm: 600, xMm: 0, yMm: 500 }] }).teile[0];
    const weg = normalizeBauplan({ teile: [{ id: 'w', name: 'Weg', laengeMm: 100, breiteMm: 100, xMm: 900, yMm: 0 }] }).teile[0];
    expect(namensPunkt(unten, [oben], 50)?.y).toBeCloseTo(55);
    expect(namensPunkt(oben, [], 50)).toEqual({ x: 300, y: 1000 });
    expect(namensPunkt(unten, [{ ...oben, yMm: 0, laengeMm: 2000 }], 50)).toBeNull();
    expect(ueberlappendeTeile(unten, [unten, oben, weg]).map((t) => t.id)).toEqual(['o']);

    await openBauplan(page, {
      customMeta: {
        bauplan: {
          raum: { laengeMm: 2000, breiteMm: 1000 },
          teile: [
            { id: 'u', name: 'Unten', laengeMm: 2000, breiteMm: 600, xMm: 0, yMm: 0 },
            { id: 'o', name: 'Oben', laengeMm: 1000, breiteMm: 600, xMm: 0, yMm: 500, zMm: 300 }
          ]
        }
      }
    });
    await page.locator('[data-testid="bauplan-map-teil-o"]').click();
    await expect(page.locator('[data-testid="bauplan-infoboard"]')).toContainText('Oben');
    await page.locator('[data-testid="bauplan-info-nachbar-u"]').click();
    await expect(page.locator('[data-testid="bauplan-infoboard"] h5')).toHaveText('Unten');
    await expect(page.locator('[data-testid="bauplan-map-teil-u"]')).toHaveAttribute('aria-pressed', 'true');
  });
});
