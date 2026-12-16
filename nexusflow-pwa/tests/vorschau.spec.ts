import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';

/**
 * Die Vorschau-App teilt sich die Adresse mit der echten App. Diese Tests sichern ab,
 * dass sie deren Daten nie anfasst und eine Sicherung vollständig übernimmt.
 * Voraussetzung: `npm run build` und danach `npm run build:vorschau`.
 */
const ECHT = '/Nochmal-bitte-/';
const VORSCHAU = '/Nochmal-bitte-/vorschau/';
const PREFIX = 'vorschau__';

type Store = Record<string, unknown>;

async function readAll(page: Page): Promise<{ idb: Store; ls: Store }> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('keyval-store');
      req.onupgradeneeded = () => req.result.createObjectStore('keyval');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const idb: Record<string, unknown> = {};
    await new Promise<void>((resolve, reject) => {
      const req = db.transaction('keyval').objectStore('keyval').openCursor();
      req.onsuccess = () => {
        const cur = req.result;
        if (!cur) return resolve();
        idb[String(cur.key)] = cur.value;
        cur.continue();
      };
      req.onerror = () => reject(req.error);
    });
    db.close();
    return { idb, ls: { ...localStorage } };
  });
}

const pick = (store: Store, preview: boolean): Store =>
  Object.fromEntries(
    Object.entries(store)
      .filter(([k]) => k.startsWith(PREFIX) === preview)
      .map(([k, v]) => [preview ? k.slice(PREFIX.length) : k, v])
  );

async function openApp(page: Page, url: string) {
  await page.goto(url);
  await expect(page.getByRole('button', { name: 'Daumen-Steuerung' })).toBeVisible();
}

/** Legt erfundene Daten in allen Speichern der echten App ab. */
async function fillRealApp(page: Page) {
  await openApp(page, ECHT);
  await page.waitForTimeout(1200);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const req = indexedDB.open('keyval-store');
      req.onsuccess = () => resolve(req.result);
    });
    const now = new Date().toISOString();
    const read = (key: string) =>
      new Promise<any>((resolve) => {
        const r = db.transaction('keyval').objectStore('keyval').get(key);
        r.onsuccess = () => resolve(r.result);
      });
    const write = (key: string, value: unknown) =>
      new Promise<void>((resolve) => {
        const tx = db.transaction('keyval', 'readwrite');
        tx.objectStore('keyval').put(value, key);
        tx.oncomplete = () => resolve();
      });
    const state = await read('nexusflow_pwa_v1_state');
    const first = state.projects[0];
    first.name = 'Testprojekt Ahorn';
    first.tasks[0] = { ...first.tasks[0], title: 'Testaufgabe Ahorn', reminderAt: '2027-03-01T09:00', assemblyGroup: 'Testthema' };
    first.cart[0] = { ...first.cart[0], title: 'Testartikel Ahorn', quantity: '3 Stk' };
    first.knowledge[0] = { ...first.knowledge[0], title: 'Testwissen Ahorn' };
    await write('nexusflow_pwa_v1_state', state);
    await write('banditos_inventory_items_v1', [
      { id: 'inv-1', name: 'Testmehl', quantity: 12, unit: 'kg', projectId: first.id, updatedAt: now }
    ]);
    await write('banditos_weekly_plan_blocks_v1', [
      { id: 'wb-1', weekday: 'mo', startTime: '10:30', endTime: '17:00', title: 'Testblock', projectId: first.id, enabled: true, updatedAt: now }
    ]);
    await write('banditos_app_feedback_log_v1', [
      { id: 'fb-1', category: 'bug', title: 'Testfehler', description: '', status: 'open', createdAt: now }
    ]);
    await write('banditos_cloud_sync_config_v4', {
      enabled: true,
      endpointUrl: 'https://cloud.invalid/stand.json',
      apiKeyOrToken: 'testwert',
      workspaceId: 'test',
      autoSyncOnChange: true,
      lastSyncedAt: null
    });
    db.close();
  });
}

test.describe('Vorschau-App', () => {
  test('liest und ändert nichts an den Daten der echten App', async ({ page }) => {
    await page.route('https://cloud.invalid/**', (r) => r.abort());
    await fillRealApp(page);
    await page.goto('about:blank');
    await openApp(page, ECHT);
    await page.getByTestId('bar-projects').click();
    await expect(page.getByText('Testprojekt Ahorn').first()).toBeVisible();
    await page.waitForTimeout(1500);
    const before = await readAll(page);

    await openApp(page, VORSCHAU);
    await expect(page.getByTestId('preview-badge')).toBeVisible();
    await expect(page.getByText('Testprojekt Ahorn')).toHaveCount(0);
    await page.locator('[data-testid="bar-projects"]').click();
    await page.locator('[data-testid^="home-project-card-"]').first().click();
    await page.getByRole('button', { name: 'Aufgabe hinzufügen' }).click();
    await page.getByPlaceholder('Neue Aufgabe beschreiben...').fill('Nur in der Vorschau');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1500);

    const after = await readAll(page);
    expect(pick(after.idb, false)).toEqual(pick(before.idb, false));
    expect(pick(after.ls, false)).toEqual(pick(before.ls, false));
    expect(JSON.stringify(pick(after.idb, true))).toContain('Nur in der Vorschau');
  });

  test('wird nicht von der gespeicherten echten App überdeckt', async ({ page }) => {
    await openApp(page, ECHT);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.reload();
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    await openApp(page, VORSCHAU);
    await expect(page.getByTestId('preview-badge')).toBeVisible();
    await openApp(page, ECHT);
    await expect(page.getByTestId('preview-badge')).toHaveCount(0);
  });

  test('übernimmt eine Sicherung vollständig und lädt nichts in die Cloud', async ({ page }) => {
    const cloudCalls: string[] = [];
    await page.route('https://cloud.invalid/**', (r) => {
      cloudCalls.push(`${r.request().method()} ${page.url()}`);
      return r.abort();
    });
    await fillRealApp(page);
    await page.goto('about:blank');
    await openApp(page, ECHT);
    await page.waitForTimeout(1200);

    const openBackup = async () => {
      await page.getByRole('button', { name: 'Zu den Einstellungen' }).first().click();
      await page.locator('[data-testid="settings-system"]').click();
    };
    await openBackup();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Backup speichern/ }).click()
    ]);
    const file = await download.path();
    const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(JSON.stringify(backup)).not.toContain('testwert');

    cloudCalls.length = 0;
    await openApp(page, VORSCHAU);
    await openBackup();
    await page.locator('label:has-text("Backup laden") input').setInputFiles(file);
    await page.getByTestId('backup-restore-confirm-confirm').click();
    await expect(page.getByText(/Backup wiederhergestellt/).first()).toBeVisible();
    // Das Autosave und ein möglicher Cloud-Upload laufen verzögert nach
    await page.waitForTimeout(7000);

    const { idb } = await readAll(page);
    const copy = pick(idb, true) as any;
    const state = copy.nexusflow_pwa_v1_state;
    // Über JSON vergleichen: leere Felder (undefined) stehen nicht in der Sicherungsdatei
    const content = (projects: any[]) =>
      JSON.parse(
        JSON.stringify(
          projects.map((p) => ({ id: p.id, name: p.name, tasks: p.tasks, cart: p.cart, knowledge: p.knowledge }))
        )
      );
    expect(JSON.stringify(backup.appState.projects)).toContain('Testaufgabe Ahorn');
    expect(content(state.projects)).toEqual(content(backup.appState.projects));
    expect(copy.banditos_inventory_items_v1).toEqual(backup.inventoryItems);
    expect(copy.banditos_weekly_plan_blocks_v1).toEqual(backup.weeklyPlanBlocks);
    expect(copy.banditos_app_feedback_log_v1).toEqual(backup.appFeedbackLog);
    expect(backup.inventoryItems).toHaveLength(1);
    expect(backup.weeklyPlanBlocks).toHaveLength(1);
    expect(backup.appFeedbackLog).toHaveLength(1);
    expect(cloudCalls).toEqual([]);
  });
});
