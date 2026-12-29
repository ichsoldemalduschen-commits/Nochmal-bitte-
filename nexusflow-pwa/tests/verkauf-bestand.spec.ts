import { test, expect } from '@playwright/test';
import { MONDAY, noOverflow, openProject, start, STATE_KEY, store } from './helpers';

/** Verkaufs-Klicker am Wagen und wohin neuer Bestand gehört. */
test.describe('Verkauf und Bestand', () => {
  test.use({ serviceWorkers: 'block' });

  test('Klicker: Zahlen überstehen den Neustart, Nullen lässt sich zurückholen, Abschluss räumt auf', async ({ page }) => {
    await start(page, MONDAY);
    const state = await store(page, STATE_KEY);
    await page.goto('./manifest.webmanifest');
    await store(page, STATE_KEY, {
      ...state,
      projects: state.projects.map((p: any, i: number) => (i ? p : { ...p, enabledPlugins: ['pos-tap-clicker'] }))
    });
    await page.goto('./');
    const openClicker = async () => {
      await openProject(page, 'proj-a');
      await page.locator('button:has-text("Extras")').first().click();
      await expect(page.locator('[aria-label="POS Pizza-Slots"]')).toBeVisible();
    };
    await openClicker();
    const tiles = page.locator('[data-testid^="pos-slot-"]');
    const plus = tiles.first().locator('button[aria-label$="plus"]');
    const box = (await plus.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(110);
    await noOverflow(page);
    for (let i = 0; i < 3; i += 1) await plus.click();
    await tiles.first().locator('button[aria-label$="minus"]').click();
    await page.getByRole('button', { name: '5 Euro Trinkgeld hinzufügen' }).click();
    await expect(page.getByTestId('pos-sum')).toContainText('2 Pizzen');
    await expect.poll(async () => (await store(page, 'banditos_pos_running_v1_proj-a'))?.tip).toBe(5);

    await page.goto('./');
    await openClicker();
    await expect(page.getByTestId('pos-sum')).toContainText('2 Pizzen');

    await page.getByRole('button', { name: 'Zähler nullen' }).click();
    await expect(page.getByTestId('pos-sum')).toContainText('0 Pizzen');
    await page.getByTestId('pos-undo-reset').click();
    await expect(page.getByTestId('pos-sum')).toContainText('2 Pizzen');

    await page.getByTestId('pos-checkout').click();
    await expect(page.getByTestId('pos-sum')).toContainText('0 Pizzen');
    await expect.poll(async () => (await store(page, STATE_KEY)).eventSalesLogs[0]?.totalPizzas).toBe(2);
  });

  test('Neuer Bestand gehört ohne Ansage zum Verkaufswagen, sonst zum genannten Projekt', async ({ page }) => {
    await start(page, MONDAY, { userApiKey: 'test-schluessel' });
    const state = await store(page, STATE_KEY);
    await page.goto('./manifest.webmanifest');
    await store(page, STATE_KEY, {
      ...state,
      projects: state.projects.map((p: any, i: number) => (i ? p : { ...p, enabledPlugins: ['pos-tap-clicker'] }))
    });
    await page.goto('./');
    const names = ['Mehl', 'Kerzen'];
    let turn = 0;
    await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
      const text = JSON.stringify({
        isQuestion: false, needsClarification: false, spokenFeedback: 'Notiert.', directAnswer: 'Notiert.', summary: '',
        actions: [{
          actionType: 'UPSERT_INVENTORY_ITEM', targetProjectId: 'proj-b', shortCheckableTitle: names[turn], inventoryName: names[turn],
          inventoryQuantity: 4, inventoryUnit: 'Stk.', inventoryMode: 'set', detailedExplanation: '', changeFooterNote: '', priority: 'Mittel'
        }]
      });
      turn += 1;
      await route.fulfill({ json: { candidates: [{ content: { parts: [{ text }] } }] } });
    });
    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    const input = page.locator('div[aria-label="KI-Begleiter Kompakt"] input[placeholder*="Befehl oder Notiz"]');
    const places = async () =>
      Object.fromEntries(((await store(page, 'banditos_inventory_items_v1')) || []).map((i: any) => [i.name, i.projectId]));
    await input.fill('Bestand 4 Säcke Mehl');
    await input.press('Enter');
    await expect.poll(places).toMatchObject({ Mehl: 'proj-a' });
    await input.fill('Bestand Zuhause 4 Kerzen');
    await input.press('Enter');
    await expect.poll(places).toMatchObject({ Mehl: 'proj-a', Kerzen: 'proj-b' });
  });
});
