import { test, expect, Page } from '@playwright/test';
import {
  buildShoppingLists,
  countProjectOpen,
  moveToList,
  parseQuickAdd,
  resolveListTarget
} from '../src/services/shopping';
import { splitOfflineCartItem } from '../src/services/offlineQuantity';
import { MONDAY, noOverflow, openProject, project, start, STATE_KEY, store } from './helpers';

/** Umbau Paket 5: Wocheneinkauf, eine Liste je Projekt, „Jetzt kaufen“ und „Irgendwann“. */
const article = (id: string, title: string, extra = {}): any => ({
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
const withCart = (p: any, cart: any[]) => ({ ...p, cart, knowledge: [], enabledPlugins: [] });
const projects = () => [
  withCart(project('proj-a', 'Anhänger', 'business', []), [
    article('a1', 'Holzschrauben', { quantity: '2x', price: '4,50' }),
    article('a2', 'Zweite Markise', { later: true })
  ]),
  withCart(project('proj-b', 'Zuhause', 'private', []), [
    article('b1', 'Glühbirne'),
    article('w1', 'Milch', { list: 'week' }),
    article('w2', 'Brot', { list: 'week' })
  ])
];

test('Listen-Logik: Wocheneinkauf ist nur eine Markierung, nichts verschwindet', () => {
  const lists = buildShoppingLists(projects());
  expect(lists.map((l) => [l.name, l.openCount, l.entries.length])).toEqual([
    ['Wocheneinkauf', 2, 2],
    ['Zuhause', 1, 1],
    ['Anhänger', 1, 2]
  ]);
  expect(projects().map(countProjectOpen)).toEqual([1, 1]);
  // Projekt ohne Einkauf erscheint nicht, außer es steht noch etwas darauf
  const noCart = projects().map((p) => ({ ...p, enabledTabs: ['tasks'] }));
  expect(buildShoppingLists(noCart).map((l) => l.id)).toEqual(['week', 'proj-b', 'proj-a']);
  const emptyNoCart = [{ ...projects()[0], enabledTabs: ['tasks'], cart: [] }, projects()[1]];
  expect(buildShoppingLists(emptyNoCart as any).map((l) => l.id)).toEqual(['week', 'proj-b']);
  // Archiviertes Projekt nimmt den Wocheneinkauf nicht mit
  const archived = projects().map((p) => (p.id === 'proj-b' ? { ...p, archived: true } : p));
  expect(buildShoppingLists(archived)[0].entries).toHaveLength(2);
  expect(resolveListTarget(archived, 'week')).toEqual({ projectId: 'proj-a', list: 'week' });

  const moved = moveToList(projects(), 'proj-a', 'a2', 'week');
  expect(moved[0].cart.map((c) => c.id)).toEqual(['a1']);
  expect(moved[1].cart[0]).toMatchObject({ id: 'a2', list: 'week', later: true });
  const back = moveToList(moved, 'proj-b', 'a2', 'proj-a');
  expect(back[0].cart.find((c) => c.id === 'a2')).toEqual(projects()[0].cart[1]);
  // Im selben Projekt: nur die Markierung ändert sich
  expect(moveToList(projects(), 'proj-b', 'w1', 'proj-b')[1].cart.find((c) => c.id === 'w1')?.list).toBeUndefined();
  expect(moveToList(projects(), 'proj-a', 'a1', 'gibt-es-nicht')).toEqual(projects());

  expect(parseQuickAdd('2x Milch, Brot; 500 g Mehl\nSchraube 4,5 mm')).toEqual([
    { title: 'Milch', quantity: '2x' },
    { title: 'Brot', quantity: '1x' },
    { title: 'Mehl', quantity: '500 g' },
    { title: 'Schraube 4,5 mm', quantity: '1x' }
  ]);
});

test('Laden aus dem Satz: von der Metro, bei Lidl, auch mit Tippfehler im Wocheneinkauf', () => {
  expect(splitOfflineCartItem('Kaufe 5 kg Mehl von der Metro')).toEqual({ title: 'Mehl', quantity: '5 kg', store: 'Metro' });
  expect(splitOfflineCartItem('Tomaten bei Lidl zum Wocheneinkauf')).toEqual({ title: 'Tomaten', quantity: '1x', store: 'Lidl' });
  expect(splitOfflineCartItem('zum qocheneinkauf Milch')).toEqual({ title: 'Milch', quantity: '1x' });
  expect(splitOfflineCartItem('Schrauben von 4 mm')).toEqual({ title: 'Schrauben von 4 mm', quantity: '1x' });
  expect(parseQuickAdd('Mehl von der Metro, Kaffee')).toEqual([
    { title: 'Mehl', quantity: '1x', store: 'Metro' },
    { title: 'Kaffee', quantity: '1x' }
  ]);
});

const cartOf = async (page: Page, id: string) =>
  (await store(page, STATE_KEY)).projects.find((p: any) => p.id === id).cart as any[];
const card = (page: Page, id: string) => page.locator(`#item-card-${id}`);
const toggle = (page: Page, id: string) => card(page, id).locator('[data-testid="cart-item-toggle"]');

test.describe('Einkauf', () => {
  test.use({ serviceWorkers: 'block' });

  test('Suche, Projektfilter, feste Läden und das Plus-Fenster', async ({ page }) => {
    await start(page, MONDAY, { projects: projects(), prefs: { fixedStores: ['Metro', 'Lidl'] } });
    await page.locator('[data-testid="bar-cart"]').click();
    await page.locator('[data-testid="cart-list-merk"]').click();
    await expect(page.locator('[data-testid="cart-group"]')).toHaveText(['Zuhause', 'Anhänger']);

    await page.locator('[data-testid="cart-filter-proj-a"]').click();
    await expect(page.locator('[data-testid="cart-group"]')).toHaveText(['Anhänger']);
    await expect(card(page, 'b1')).toHaveCount(0);
    await expect(card(page, 'a1')).toBeVisible();

    // Das Plus übernimmt das gefilterte Projekt, feste Läden stehen bereit
    await page.locator('[data-testid="cart-add-open"]').click();
    await expect(page.locator('[data-testid="cart-add-project"]')).toHaveValue('proj-a');
    await expect(page.locator('[data-testid="cart-add-store"]')).toHaveText(['Metro', 'Lidl']);
    await noOverflow(page);
    await page.locator('[data-testid="cart-add-store"]', { hasText: 'Metro' }).click();
    await page.locator('[data-testid="cart-add-input"]').fill('Dübel');
    await page.locator('[data-testid="cart-add-now"]').click();
    await expect(page.locator('[data-testid="cart-add-window"]')).toHaveCount(0);
    await page.clock.runFor(1500);
    expect((await cartOf(page, 'proj-a')).find((c) => c.title === 'Dübel')).toMatchObject({ store: 'Metro' });

    await page.locator('[data-testid="cart-filter-all"]').click();
    await page.locator('[data-testid="cart-search"]').fill('glüh');
    await expect(card(page, 'b1')).toBeVisible();
    await expect(card(page, 'a1')).toHaveCount(0);
    await page.locator('[data-testid="cart-search-clear"]').click();
    await expect(card(page, 'a1')).toBeVisible();

    // Schließen ohne Eintrag
    await page.locator('[data-testid="cart-add-open"]').click();
    await page.locator('[data-testid="cart-add-window-close"]').click();
    await expect(page.locator('[data-testid="cart-add-window"]')).toHaveCount(0);
  });

  test('Feste Läden in den Einstellungen anlegen und wieder entfernen', async ({ page }) => {
    await start(page, MONDAY, { projects: projects() });
    await page.locator('[data-testid="home-zentrale-btn"]').click();
    await page.locator('[data-testid="settings-apps"]').click();
    await page.locator('[data-testid="fixed-store-input"]').fill('Metro');
    await page.locator('[data-testid="fixed-store-add"]').click();
    await page.locator('[data-testid="fixed-store-input"]').fill('Aldi');
    await page.locator('[data-testid="fixed-store-input"]').press('Enter');
    await expect(page.locator('[data-testid="fixed-store"]')).toHaveText(['Metro', 'Aldi']);
    await noOverflow(page);
    await page.locator('[data-testid="fixed-store-remove"]').first().click();
    await expect(page.locator('[data-testid="fixed-store"]')).toHaveText(['Aldi']);
    await page.locator('[data-testid="settings-back-btn"]').click();
    await page.locator('[data-testid="bar-cart"]').click();
    await page.locator('[data-testid="cart-add-open"]').click();
    await expect(page.locator('[data-testid="cart-add-store"]')).toHaveText(['Aldi']);
  });

  test('Wocheneinkauf: eintragen, antippen macht blass, „Einkauf fertig“ räumt weg', async ({ page }) => {
    await start(page, MONDAY, { projects: projects() });
    await expect(page.locator('[data-testid="bar-cart"]')).toContainText('4');
    await page.locator('[data-testid="bar-cart"]').click();
    await expect(page.locator('[data-testid="cart-list-week"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-testid="cart-open-count"]')).toHaveText('2 offen');
    await expect(card(page, 'b1')).toHaveCount(0);

    await page.locator('[data-testid="cart-add-open"]').click();
    await expect(page.locator('[data-testid="cart-add-window"]')).toBeVisible();
    await expect(page.locator('[data-testid="cart-add-input"]')).toBeFocused();
    await page.locator('[data-testid="cart-add-input"]').fill('3x Joghurt, Butter');
    await noOverflow(page);
    await page.locator('[data-testid="cart-add-now"]').click();
    await expect(page.locator('[data-testid="cart-open-count"]')).toHaveText('4 offen');
    await expect(page.locator('[data-testid="cart-add-window"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="cart-now"]')).toContainText('3x');

    await expect(page.locator('[data-testid="cart-finish"]')).toHaveCount(0);
    await toggle(page, 'w1').click();
    await expect(toggle(page, 'w1')).toBeChecked();
    await expect(page.locator('[data-testid="cart-view"] .line-through')).toHaveCount(0);
    await toggle(page, 'w1').click();
    await expect(toggle(page, 'w1')).not.toBeChecked();
    await toggle(page, 'w1').click();
    await page.clock.runFor(1200);
    await expect(page.locator('[data-testid="cart-now"] > div').last()).toContainText('Milch');

    await page.locator('[data-testid="cart-finish"]').click();
    await page.clock.runFor(600);
    await expect(card(page, 'w1')).toHaveCount(0);
    await expect(card(page, 'w2')).toBeVisible();
    await page.locator('[data-testid="undo-toast-bar"]').getByText('Rückgängig').click();
    await expect(toggle(page, 'w1')).toBeChecked();
    await page.clock.runFor(1500);
    expect((await cartOf(page, 'proj-b')).filter((c) => c.list === 'week')).toHaveLength(4);
    expect(await cartOf(page, 'proj-a')).toHaveLength(2);
  });

  test('Laden und Info nachträglich: Wocheneinkauf sortiert sich nach Laden', async ({ page }) => {
    await start(page, MONDAY, { projects: projects() });
    await page.locator('[data-testid="bar-cart"]').click();
    await expect(page.locator('[data-testid="cart-group"]')).toHaveCount(0);
    await card(page, 'w1').locator('[data-testid="cart-item-more"]').click();
    await page.locator('[data-testid="cart-edit-store-add"]').click();
    await page.locator('[data-testid="cart-edit-store-new"]').fill('Metro');
    await page.locator('[data-testid="cart-edit-note"]').fill('Die große Flasche');
    await noOverflow(page);
    await page.locator('[data-testid="cart-edit-save"]').click();
    await expect(page.locator('[data-testid="cart-group"]')).toHaveText(['Metro', 'Egal wo']);
    await expect(card(page, 'w1')).toContainText('Die große Flasche');
    // Der Laden steht beim nächsten Artikel als Knopf zur Wahl
    await card(page, 'w2').locator('[data-testid="cart-item-more"]').click();
    await page.locator('[data-testid="cart-edit-store"]', { hasText: 'Metro' }).click();
    await page.locator('[data-testid="cart-edit-save"]').click();
    await expect(page.locator('[data-testid="cart-group"]')).toHaveText(['Metro']);
    await page.clock.runFor(1500);
    expect((await cartOf(page, 'proj-b')).find((c) => c.id === 'w1')).toMatchObject({ store: 'Metro', note: 'Die große Flasche', list: 'week' });

    // Merkliste: nach Projekt, mit Farbpunkt, ohne Wocheneinkauf
    await page.locator('[data-testid="cart-list-merk"]').click();
    await expect(page.locator('[data-testid="cart-group"]')).toHaveText(['Zuhause', 'Anhänger']);
    await expect(card(page, 'w1')).toHaveCount(0);
    await page.locator('[data-testid="cart-add-open"]').click();
    await page.locator('[data-testid="cart-add-input"]').fill('Plane');
    await page.locator('[data-testid="cart-add-project"]').selectOption('proj-a');
    await page.locator('[data-testid="cart-add-now"]').click();
    await page.clock.runFor(1500);
    expect((await cartOf(page, 'proj-a')).find((c) => c.title === 'Plane')).toBeTruthy();
  });

  test('Irgendwann zählt nicht mit, geht mit einem Tipp auf jetzt und wandert auf andere Listen', async ({ page }) => {
    await start(page, MONDAY, { projects: projects() });
    await openProject(page, 'proj-b');
    await expect(page.locator('[data-testid="project-tile-cart"]')).toContainText('1');
    await page.goto('./');
    await openProject(page, 'proj-a');
    await page.locator('[data-testid="project-tile-cart"]').click();
    await expect(page.locator('[data-testid^="cart-list-"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="cart-open-count"]')).toHaveText('1 offen');
    await expect(card(page, 'a1')).toContainText('2x · 4,50 €');
    await expect(card(page, 'a2')).toHaveCount(0);
    await page.locator('[data-testid="cart-later-toggle"]').click();
    await noOverflow(page);
    await card(page, 'a2').locator('[data-testid="cart-item-now"]').click();
    await expect(page.locator('[data-testid="cart-open-count"]')).toHaveText('2 offen');
    await expect(page.locator('[data-testid="cart-later-toggle"]')).toHaveCount(0);

    // Ändern und auf den Wocheneinkauf legen, mit Rückgängig
    await card(page, 'a1').locator('[data-testid="cart-item-more"]').click();
    await noOverflow(page);
    await page.locator('[data-testid="cart-edit-quantity"]').fill('5x');
    await page.locator('[data-testid="cart-edit-save"]').click();
    await expect(card(page, 'a1')).toContainText('5x');
    await card(page, 'a1').locator('[data-testid="cart-item-more"]').click();
    await page.locator('[data-testid="cart-item-move"]').selectOption('week');
    await page.clock.runFor(1500);
    await expect(card(page, 'a1')).toHaveCount(0);
    expect((await cartOf(page, 'proj-b')).find((c) => c.id === 'a1')).toMatchObject({ list: 'week', quantity: '5x' });
    await page.locator('[data-testid="undo-toast-bar"]').getByText('Rückgängig').click();
    await expect(card(page, 'a1')).toBeVisible();

    await page.locator('[data-testid="cart-add-open"]').click();
    await page.locator('[data-testid="cart-add-input"]').fill('Neue Plane');
    await page.locator('[data-testid="cart-add-later"]').click();
    await expect(page.locator('[data-testid="cart-later"]')).toContainText('Neue Plane');
    await page.clock.runFor(1500);
    expect((await cartOf(page, 'proj-a')).find((c) => c.title === 'Neue Plane')).toMatchObject({ later: true });
  });

  test('Alter Stand: alles steht unter „Jetzt kaufen“ beim Projekt, keine Angabe geht verloren', async ({ page }) => {
    const old = article('alt', 'Dachlatte', { quantity: '6 m', price: '12 €', changeReason: 'Notiz', extraFeld: 'bleibt' });
    await start(page, MONDAY, {
      projects: [withCart(projects()[0], [old, article('alt2', 'Leim', { completed: true, boughtAt: '2026-12-01' })]), withCart(projects()[1], [])]
    });
    await page.locator('[data-testid="bar-cart"]').click();
    await expect(page.locator('[data-testid="cart-list-merk"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(card(page, 'alt')).toContainText('6 m · 12 €');
    await expect(toggle(page, 'alt2')).toBeChecked();
    await toggle(page, 'alt2').click();
    await page.clock.runFor(1500);
    const cart = await cartOf(page, 'proj-a');
    expect(cart.find((c) => c.id === 'alt')).toMatchObject({ ...old, lastModified: expect.any(String) });
    expect(cart.every((c) => !c.list && !c.later)).toBe(true);
  });

  test('Gisela legt auf den Wocheneinkauf, auf irgendwann und sortiert Vorhandenes um', async ({ page }) => {
    const add = (title: string, extra = {}) => ({
      actionType: 'ADD_CART_ITEM',
      targetProjectId: 'proj-a',
      shortCheckableTitle: title,
      detailedExplanation: '',
      ...extra
    });
    await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
      const text = JSON.stringify({
        isQuestion: false,
        needsClarification: false,
        spokenFeedback: 'Steht auf Einkauf.',
        summary: '',
        actions: [
          add('Hafermilch', { shoppingList: 'week' }),
          add('Seilwinde', { shoppingList: 'project', shoppingWhen: 'later' }),
          add('Glühbirne', { targetItemId: 'b1', shoppingList: 'week' })
        ]
      });
      await route.fulfill({ json: { candidates: [{ content: { parts: [{ text }] } }] } });
    });
    await start(page, MONDAY, { projects: projects(), userApiKey: 'test-key' });
    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    const stage = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
    const field = stage.locator('input[placeholder*="Befehl oder Notiz"]');
    await field.fill('Hafermilch, irgendwann eine Seilwinde und die Glühbirne auf den Wocheneinkauf');
    await field.press('Enter');
    await expect(stage).toContainText('3 Punkte erledigt');
    await page.clock.runFor(1500);
    const home = await cartOf(page, 'proj-b');
    expect(home.find((c) => c.title === 'Hafermilch')).toMatchObject({ list: 'week', aiTouched: true });
    expect(home.filter((c) => c.title === 'Glühbirne')).toMatchObject([{ id: 'b1', list: 'week' }]);
    expect((await cartOf(page, 'proj-a')).find((c) => c.title === 'Seilwinde')).toMatchObject({ later: true });
  });

  test('Ohne KI: „auf den Wocheneinkauf“ landet dort', async ({ page }) => {
    await start(page, MONDAY, { projects: projects(), userApiKey: '' });
    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    const field = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"] input[placeholder*="Befehl oder Notiz"]');
    await field.fill('2x Butter auf den Wocheneinkauf');
    await field.press('Enter');
    await page.clock.runFor(2000);
    await expect
      .poll(async () => (await cartOf(page, 'proj-b')).find((c) => c.title === 'Butter'))
      .toMatchObject({ list: 'week', quantity: '2x' });
  });
});
