import { readFileSync } from 'fs';
import { test, expect, Locator, Page } from '@playwright/test';
import { splitOfflineCartItem } from '../src/services/offlineQuantity';

/**
 * Schutznetz gegen Datenverlust: prüft die Pfade, auf denen echte Projektdaten
 * früher durch Beispieldaten ersetzt oder unbemerkt nicht gespeichert wurden.
 */
const STATE_KEY = 'nexusflow_pwa_v1_state';

/** Öffnet einen Bereich der Einstellungen samt „Für Fortgeschrittene“. */
async function openSettingsSection(page: Page, id: string) {
  await page.locator(`[data-testid="settings-${id}"]`).click();
  await page.locator(`[data-testid="advanced-${id}"]`).click();
}

async function readStore<T = any>(page: Page, key: string): Promise<T> {
  return page.evaluate(
    (k) =>
      new Promise<any>((resolve, reject) => {
        const open = indexedDB.open('keyval-store');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction('keyval').objectStore('keyval').get(k);
          req.onsuccess = () => {
            db.close();
            resolve(req.result);
          };
        };
      }),
    key
  );
}

async function writeStore(page: Page, key: string, value: unknown) {
  await page.evaluate(
    ([k, v]) =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('keyval-store');
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('keyval', 'readwrite');
          tx.objectStore('keyval').put(v, k as string);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
        };
      }),
    [key, value] as [string, unknown]
  );
}

async function projectNames(page: Page): Promise<string[]> {
  const state = await readStore(page, STATE_KEY);
  return (state?.projects || []).map((p: any) => p.name);
}

/** Startet die App und ersetzt den Stand durch ein eindeutig erkennbares eigenes Projekt. */
async function startWithOwnProject(page: Page) {
  await page.goto('./');
  await expect(page.locator('[data-testid^="home-project-card-"]').first()).toBeVisible();
  await expect.poll(async () => (await projectNames(page)).length).toBeGreaterThan(0);
  const state = await readStore(page, STATE_KEY);
  // Seite verlassen, damit das laufende Autosave den Teststand nicht überschreibt
  await page.goto('./manifest.webmanifest');
  await writeStore(page, STATE_KEY, {
    ...state,
    projects: [{ ...state.projects[0], id: 'proj-eigen', name: 'Mein Anhänger' }]
  });
}

test.describe('Datensicherheit', () => {
  test.use({ serviceWorkers: 'block' });

  test('Starter-Link ersetzt keine vorhandenen Projekte', async ({ page }) => {
    await startWithOwnProject(page);
    await page.goto('./?starter=neutral');
    await expect(page.locator('[data-testid="home-project-card-proj-eigen"]')).toBeVisible();
    await expect(page.getByText('Deine vorhandenen Projekte bleiben erhalten')).toBeVisible();
    await expect(page.locator('[data-testid="byok-onboarding-modal"]')).toHaveCount(0);
    expect(await projectNames(page)).toEqual(['Mein Anhänger']);
  });

  test('Dauerhafter Lesefehler: Hinweis statt Beispieldaten, nichts wird überschrieben', async ({ page }) => {
    await startWithOwnProject(page);
    await page.evaluate(() => sessionStorage.setItem('test_fail_reads', '99'));
    await page.addInitScript((key) => {
      const original = IDBObjectStore.prototype.get;
      IDBObjectStore.prototype.get = function (k: any) {
        const left = Number(sessionStorage.getItem('test_fail_reads') || '0');
        if (k === key && left > 0) {
          sessionStorage.setItem('test_fail_reads', String(left - 1));
          throw new Error('simulierter Lesefehler');
        }
        return original.call(this, k);
      };
    }, STATE_KEY);

    await page.goto('./');
    await expect(page.locator('[data-testid="storage-read-failed"]')).toBeVisible();
    await page.evaluate(() => sessionStorage.setItem('test_fail_reads', '0'));
    expect(await projectNames(page)).toEqual(['Mein Anhänger']);

    await page.locator('[data-testid="storage-read-retry"]').click();
    await expect(page.locator('[data-testid="home-project-card-proj-eigen"]')).toBeVisible();

    // Kurzer Aussetzer: wird still wiederholt, ohne Hinweis
    await page.evaluate(() => sessionStorage.setItem('test_fail_reads', '1'));
    await page.goto('./');
    await expect(page.locator('[data-testid="home-project-card-proj-eigen"]')).toBeVisible();
    await expect(page.locator('[data-testid="storage-read-failed"]')).toHaveCount(0);
  });

  test('Schreibfehler: Notkopie wird beim nächsten Start übernommen', async ({ page }) => {
    await startWithOwnProject(page);
    const state = await readStore(page, STATE_KEY);
    await page.evaluate((s) => {
      localStorage.setItem('nexusflow_pwa_v1_fallback', JSON.stringify(s));
    }, {
      ...state,
      savedAt: '2999-01-01T00:00:00.000Z',
      projects: [{ ...state.projects[0], name: 'Neuerer Stand' }]
    });
    await page.goto('./');
    await expect(page.locator('[data-testid="home-project-card-proj-eigen"]')).toContainText('Neuerer Stand');
    await expect.poll(() => projectNames(page)).toEqual(['Neuerer Stand']);
    expect(await page.evaluate(() => localStorage.getItem('nexusflow_pwa_v1_fallback'))).toBeNull();
  });

  test('Speicher voll: sichtbare Warnung mit Backup-Knopf', async ({ page }) => {
    await page.addInitScript((key) => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (v: any, k?: any) {
        if (k === key) throw new DOMException('voll', 'QuotaExceededError');
        return put.call(this, v, k);
      };
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k: string, v: string) {
        if (k === 'nexusflow_pwa_v1_fallback') throw new DOMException('voll', 'QuotaExceededError');
        return setItem.call(this, k, v);
      };
    }, STATE_KEY);
    await page.goto('./');
    const alert = page.locator('[data-testid="storage-write-failed"]');
    await expect(alert).toBeVisible();
    const box = await alert.boundingBox();
    expect((box?.x ?? -1) >= 0 && (box?.x ?? 0) + (box?.width ?? 999) <= 390).toBe(true);
    const download = page.waitForEvent('download');
    await page.locator('[data-testid="storage-write-backup"]').click();
    expect((await download).suggestedFilename()).toContain('vollbackup');
  });

  const CLOUD_URL = 'https://cloud.example.test/state.json';
  const CLOUD_KEY = 'banditos_cloud_sync_config_v4';

  /** Eigener Stand mit hinterlegten Test-Schlüsseln und einer nachgebauten Cloud. */
  async function startWithCloud(page: Page, remote: { body: any }, puts: string[]) {
    await startWithOwnProject(page);
    const state = await readStore(page, STATE_KEY);
    await writeStore(page, STATE_KEY, { ...state, userApiKey: 'GEMINI-TESTWERT' });
    await writeStore(page, 'banditos_azure_speech_key_v1', 'AZURE-TESTWERT');
    await writeStore(page, CLOUD_KEY, {
      enabled: false,
      endpointUrl: CLOUD_URL,
      apiKeyOrToken: 'CLOUD-TESTWERT',
      workspaceId: 'ws',
      autoSyncOnChange: false,
      lastSyncedAt: null
    });
    await page.route(CLOUD_URL, async (route) => {
      if (route.request().method() === 'PUT') {
        puts.push(route.request().postData() || '');
        remote.body = JSON.parse(route.request().postData() || 'null');
      }
      await route.fulfill({
        status: 200,
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' },
        contentType: 'application/json',
        body: JSON.stringify(remote.body)
      });
    });
    await openSystemSection(page);
  }

  async function openSystemSection(page: Page) {
    await page.goto('./');
    await page.locator('[data-testid^="home-project-card-"]').first().click();
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
    await openSettingsSection(page, 'system');
    await expect(page.getByText('Jetzt hochladen')).toBeVisible();
  }

  test('Cloud-Upload ohne Schlüssel, fremder Cloud-Stand wird nicht still überschrieben', async ({ page }) => {
    const remote: { body: any } = { body: null };
    const puts: string[] = [];
    await startWithCloud(page, remote, puts);

    await page.getByText('Jetzt hochladen').click();
    await expect.poll(() => puts.length).toBe(1);
    expect(puts[0]).toContain('Mein Anhänger');
    expect(puts[0]).not.toMatch(/GEMINI-TESTWERT|AZURE-TESTWERT|CLOUD-TESTWERT/);

    // Erneuter Upload desselben Geräts: kein Fehlalarm
    await expect(page.getByText('Zuletzt synchronisiert')).toBeVisible();
    await page.getByText('Jetzt hochladen').click();
    await expect.poll(() => puts.length).toBe(2);

    // Anderes Gerät hat inzwischen hochgeladen
    remote.body = { ...remote.body, updatedAt: '2999-01-01T00:00:00.000Z' };
    await page.getByText('Jetzt hochladen').click();
    await expect(page.locator('[data-testid="cloud-push-conflict"]')).toBeVisible();
    expect(puts.length).toBe(2);
    await page.locator('[data-testid="cloud-push-conflict-confirm"]').click();
    await expect.poll(() => puts.length).toBe(3);
  });

  test('Cloud-Download: Rückfrage, lückenhafte Daten stürzen nicht ab, Stand ist zurückholbar', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const remote = {
      body: {
        updatedAt: '2026-12-01T10:00:00.000Z',
        // Firebase lässt leere Listen weg: kein tasks/cart/knowledge, keine aiLogs usw.
        snapshot: { projects: [{ id: 'proj-cloud', name: 'Cloud-Projekt', domain: 'business' }] }
      }
    };
    await startWithCloud(page, remote, []);
    await page.getByText('Jetzt herunterladen').click();
    await expect(page.locator('[data-testid="cloud-pull-confirm"]')).toBeVisible();
    expect(await projectNames(page)).toEqual(['Mein Anhänger']);
    await page.locator('[data-testid="cloud-pull-confirm-confirm"]').click();
    await expect.poll(() => projectNames(page)).toEqual(['Cloud-Projekt']);
    expect((await readStore(page, STATE_KEY)).userApiKey).toBe('GEMINI-TESTWERT');

    await page.locator('[data-testid="btn-undo-restore"]').click();
    await page.locator('[data-testid="backup-restore-confirm-confirm"]').click();
    await expect.poll(() => projectNames(page)).toEqual(['Mein Anhänger']);
    expect((await readStore(page, STATE_KEY)).userApiKey).toBe('GEMINI-TESTWERT');
    expect(await readStore(page, 'banditos_azure_speech_key_v1')).toBe('AZURE-TESTWERT');
    expect((await readStore(page, CLOUD_KEY)).apiKeyOrToken).toBe('CLOUD-TESTWERT');
    expect(errors).toEqual([]);
  });

  /** Zwei Projekte wie im Alltag: Anhänger (geöffnet) und Bäckerei. */
  async function startWithTwoProjects(page: Page) {
    await startWithOwnProject(page);
    const state = await readStore(page, STATE_KEY);
    const base = { ...state.projects[0], tasks: [], cart: [], knowledge: [] };
    await writeStore(page, STATE_KEY, {
      ...state,
      projects: [
        { ...base, id: 'proj-a', name: 'Anhänger' },
        { ...base, id: 'proj-b', name: 'Backstube' }
      ]
    });
  }

  const entriesOf = async (page: Page, projectId: string) => {
    const state = await readStore(page, STATE_KEY);
    const p = state.projects.find((x: any) => x.id === projectId);
    return [...p.tasks, ...p.cart, ...p.knowledge].map((x: any) => x.title as string);
  };

  test('Erledigte Aufgaben und Schritte bleiben undurchgestrichen, KI-Punkt bleibt', async ({ page }) => {
    await startWithTwoProjects(page);
    const state = await readStore(page, STATE_KEY);
    state.projects[0].tasks = [
      {
        id: 't1',
        title: 'Fertige Aufgabe',
        completed: true,
        priority: 'Mittel',
        estimatedMinutes: 5,
        aiTouched: true,
        subTasks: [{ id: 's1', title: 'Fertiger Schritt', completed: true, order: 0 }]
      }
    ];
    await writeStore(page, STATE_KEY, state);
    await page.goto('./');
    await page.locator('[data-testid="home-project-card-proj-a"]').click();
    const title = page.getByText('Fertige Aufgabe', { exact: true }).first();
    await expect(title).toBeVisible();
    await title.click();
    await expect(page.locator('main .line-through')).toHaveCount(0);
    expect((await readStore(page, STATE_KEY)).projects[0].tasks[0].aiTouched).toBe(true);
    await expectAiDots(page.locator('#item-card-t1'), 2);
  });

  const COMPANION = 'rgb(20, 184, 166)';

  /** Aufgeklappte Karte: Punkt in der Zeile und in der Bestätigung, beide in der KI-Farbe und wirklich sichtbar. */
  async function expectAiDots(card: Locator, count: number) {
    const dots = card.locator('[data-testid="ai-touched-dot"]');
    await expect(dots).toHaveCount(count);
    for (let i = 0; i < count; i += 1) {
      await expect(dots.nth(i)).toBeVisible();
      await expect(dots.nth(i)).toHaveCSS('background-color', COMPANION);
      expect((await dots.nth(i).boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(6);
    }
  }

  const cartEntry = (id: string, title: string, aiTouched = false) => ({
    id,
    title,
    quantity: '1x',
    price: '',
    completed: false,
    aiTouched,
    lastModified: '',
    changeReason: '',
    source: '',
    customMeta: {}
  });

  async function openFan(page: Page) {
    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    await page.locator('button[aria-label="Schnellauswahl öffnen"]').click();
    const fan = page.locator('div[role="region"][aria-label="Daumen-Fächer"]');
    await expect(fan).toBeVisible();
    return fan;
  }

  test('KI-Punkt erscheint auch in Wissen und Einkauf', async ({ page }) => {
    await startWithTwoProjects(page);
    const state = await readStore(page, STATE_KEY);
    state.projects[0].cart = [cartEntry('c1', 'Schrauben-Set', true)];
    state.projects[0].knowledge = [
      {
        id: 'k1',
        kind: 'info',
        title: 'Achslast',
        content: '750 kg',
        lastModified: '',
        changeReason: '',
        source: '',
        aiTouched: true,
        customMeta: {}
      }
    ];
    await writeStore(page, STATE_KEY, state);
    await page.goto('./');
    await page.locator('[data-testid="home-project-card-proj-a"]').click();

    await page.getByText('Schrauben-Set', { exact: true }).first().click();
    await expectAiDots(page.locator('#item-card-c1'), 2);

    await page.getByText('Achslast', { exact: true }).first().click();
    await expectAiDots(page.locator('#item-card-k1'), 2);
  });

  test('Einkauf im Projekt zeigt nur dieses Projekt, „Alle“ bleibt wählbar', async ({ page }) => {
    await startWithTwoProjects(page);
    const state = await readStore(page, STATE_KEY);
    state.projects[1].cart = [cartEntry('c-b', 'Backpapier')];
    await writeStore(page, STATE_KEY, state);
    await page.goto('./');
    await page.locator('[data-testid="home-project-card-proj-a"]').click();

    // Leeres Projekt: kein fremder Artikel
    const select = page.locator('[data-testid="cart-project-select"]');
    const foreignItem = page.locator('#item-card-c-b');
    await expect(select).toHaveValue('proj-a');
    await expect(foreignItem).toHaveCount(0);
    await select.selectOption('ALL');
    await expect(foreignItem).toBeVisible();

    // Projektwechsel zieht die Auswahl mit, auch nach „Alle“
    await (await openFan(page)).getByRole('button', { name: 'Backstube' }).click();
    await expect(select).toHaveValue('proj-b');
    await expect(foreignItem).toBeVisible();
    await (await openFan(page)).getByRole('button', { name: 'Anhänger' }).click();
    await expect(select).toHaveValue('proj-a');
    await expect(foreignItem).toHaveCount(0);

    // Schwebender Einkauf aus dem Projekt heraus: gleiche Auswahl, auch im geparkten Zähler
    await (await openFan(page)).locator('button:has-text("Einkauf (Schwebend)")').click();
    const floating = page.locator('div[role="dialog"][aria-label="Schwebender Einkaufswagen"]');
    await expect(floating.locator('[data-testid="cart-project-select"]')).toHaveValue('proj-a');
    await expect(foreignItem).toHaveCount(0);
    await floating.locator('button[aria-label="Einkaufswagen minimieren"]').click();
    const pill = page.locator('button[aria-label="Einkaufswagen Pill wiederherstellen"]');
    await expect(pill).toContainText('0 offen');
    await pill.click();

    // Vollbild im App-Deck: weiterhin alle Projekte
    await floating.locator('button[aria-label="Einkaufswagen Vollbild"]').click();
    await expect(floating).toHaveCount(0);
    await expect(select).toHaveValue('ALL');
    await expect(foreignItem).toBeVisible();

    // Von der Startseite geöffnet: ebenfalls alle
    await page.goto('./?action=cart');
    await expect(floating.locator('[data-testid="cart-project-select"]')).toHaveValue('ALL');
    await expect(foreignItem).toBeVisible();
  });

  const task = (id: string, title: string, patch: Record<string, unknown> = {}) => ({
    id,
    title,
    completed: false,
    priority: 'Mittel',
    estimatedMinutes: 0,
    ...patch
  });

  const tasksOf = async (page: Page, projectId: string) =>
    (await readStore(page, STATE_KEY)).projects.find((p: any) => p.id === projectId).tasks;

  test('Gelöschte Aufgabe kommt vollständig zurück, Checkliste lässt sich wiederherstellen', async ({ page }) => {
    await startWithTwoProjects(page);
    const state = await readStore(page, STATE_KEY);
    state.projects[0].tasks = [
      task('t1', 'Licht prüfen', {
        priority: 'Hoch',
        estimatedMinutes: 40,
        subTasks: [{ id: 's1', title: 'Blinker links', completed: true, order: 0 }]
      }),
      task('t2', 'Reifen prüfen', { completed: true })
    ];
    await writeStore(page, STATE_KEY, state);
    await page.goto('./');
    await page.locator('[data-testid="home-project-card-proj-a"]').click();
    const undo = page.locator('[data-testid="undo-toast-bar"]').getByRole('button', { name: 'Rückgängig' });

    const card = page.locator('#item-card-t1');
    await card.getByText('Licht prüfen', { exact: true }).click();
    await card.getByRole('button', { name: 'Löschen', exact: true }).click();
    await expect(card).toHaveCount(0);
    await undo.click();
    await expect(card).toBeVisible();
    await expect.poll(async () => (await tasksOf(page, 'proj-a')).map((t: any) => t.id)).toEqual(['t1', 't2']);
    expect((await tasksOf(page, 'proj-a'))[0]).toMatchObject({
      priority: 'Hoch',
      estimatedMinutes: 40,
      subTasks: [{ id: 's1', title: 'Blinker links', completed: true }]
    });

    const done = async () => {
      const [t1, t2] = await tasksOf(page, 'proj-a');
      return [t1.subTasks[0].completed, t2.completed];
    };
    await page.locator('button[aria-label="Aufgaben-Aktionen"], button[aria-label="Weitere Aufgaben-Aktionen"]').last().click();
    await page.getByRole('menuitem', { name: 'Checkliste zurücksetzen' }).click();
    await expect.poll(done).toEqual([false, false]);
    await undo.click();
    await expect.poll(done).toEqual([true, true]);
  });

  test('Einkauf unter „Alle“ landet ohne Auswahl bei Privat', async ({ page }) => {
    await startWithTwoProjects(page);
    const state = await readStore(page, STATE_KEY);
    state.projects[1].domain = 'private';
    state.projects[1].businessDomain = 'private';
    await writeStore(page, STATE_KEY, state);
    await page.goto('./?action=cart');
    const cart = page.locator('div[role="dialog"][aria-label="Schwebender Einkaufswagen"]');
    await cart.locator('button[aria-label="Artikel hinzufügen"]').click();
    const target = cart.locator('[data-testid="cart-add-target"]');
    await expect(target).toHaveValue('proj-b');
    await cart.locator('input[placeholder*="Material / Artikel"]').fill('Hafermilch');
    await cart.locator('form button[type="submit"]').click();
    await expect.poll(() => entriesOf(page, 'proj-b')).toEqual(['Hafermilch']);
    expect(await entriesOf(page, 'proj-a')).toEqual([]);
  });

  test('Erfundene Dauern und die alte Standardfarbe verschwinden einmalig, eigene Angaben bleiben', async ({ page }) => {
    await startWithTwoProjects(page);
    const { clarityMigrated: _done, ...state } = await readStore(page, STATE_KEY);
    state.projects[0] = {
      ...state.projects[0],
      id: 'proj-foodtruck',
      accentColor: '#14B8A6',
      tasks: [
        task('t1', 'Automatisch', { estimatedMinutes: 25 }),
        task('t2', 'Selbst gesetzt', {
          estimatedMinutes: 25,
          changeLog: [{ id: 'c1', timestamp: '', summary: 'Dauer geändert' }]
        }),
        task('t3', 'Andere Dauer', { estimatedMinutes: 40 })
      ]
    };
    state.projects[1].accentColor = '#14B8A6';
    await writeStore(page, STATE_KEY, state);
    await page.goto('./');
    await page.locator('[data-testid="home-project-card-proj-foodtruck"]').click();
    const stored = () => readStore(page, STATE_KEY);
    await expect.poll(async () => (await stored()).clarityMigrated).toBe(true);
    const [truck, own] = (await stored()).projects;
    expect(truck.tasks.map((t: any) => t.estimatedMinutes)).toEqual([0, 25, 40]);
    expect(truck.accentColor).toBe('#3D84A8');
    expect(own.accentColor).toBe('#14B8A6');
    await expect(page.locator('#item-card-t1')).not.toContainText('Min.');
    await expect(page.locator('#item-card-t3')).toContainText('40 Min.');
  });

  test('Beispieldaten laden legt vorher eine Kopie ab', async ({ page }) => {
    await startWithOwnProject(page);
    await page.goto('./');
    await page.locator('[data-testid^="home-project-card-"]').first().click();
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
    await openSettingsSection(page, 'projects');
    await page.getByRole('button', { name: 'Alle Projekte durch Beispieldaten ersetzen' }).click();
    await page.getByRole('button', { name: 'Ja, ersetzen' }).click();
    await expect.poll(async () => (await projectNames(page)).length).toBeGreaterThan(1);
    expect(JSON.stringify(await readStore(page, 'banditos_pre_restore_backup_v1'))).toContain('Mein Anhänger');
  });

  test('Mengen werden ohne KI-Schlüssel richtig erkannt', () => {
    const cases: Array<[string, string, string]> = [
      ['Kaufe 2x Backpapier', 'Backpapier', '2x'],
      ['Ich brauche noch 3 Rollen Klebeband', 'Klebeband', '3 Rollen'],
      ['Bitte 50 kg Mehl bestellen', 'Mehl', '50 kg'],
      ['zwei Kartuschen Silikon', 'Silikon', '2 Kartuschen'],
      ['3 Stk. Winkel', 'Winkel', '3x'],
      ['Füge 2x USB-Kabel zum Einkauf hinzu', 'USB-Kabel', '2x'],
      ['2x 25 kg Mehl', '25 kg Mehl', '2x'],
      ['Backpapier 2x', 'Backpapier', '2x'],
      ['Kaufe Backpapier', 'Backpapier', '1x'],
      ['3 Kisten mit Deckel', 'Kisten mit Deckel', '3x'],
      // Maße sind keine Stückzahl
      ['4 x 80 mm Schrauben', '4 x 80 mm Schrauben', '1x'],
      ['10 mm Schrauben', '10 mm Schrauben', '1x'],
      ['Balken 10 cm', 'Balken 10 cm', '1x']
    ];
    for (const [input, title, quantity] of cases) {
      expect(splitOfflineCartItem(input), input).toEqual({ title, quantity });
    }
  });

  test('Projekt-Import landet nur im gewählten Projekt', async ({ page }) => {
    await startWithTwoProjects(page);
    await openSystemSection(page);
    await page.locator('label:has-text("Projekt importieren") input').setInputFiles({
      name: 'liste.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ name: 'Fremd', tasks: [{ title: 'Gärkörbe prüfen' }] }))
    });
    const confirm = page.locator('[data-testid="project-import-confirm-confirm"]');
    await expect(confirm).toBeDisabled();
    await page.locator('[data-testid="project-import-target"]').selectOption('proj-b');
    await confirm.click();
    await expect.poll(() => entriesOf(page, 'proj-b')).toEqual(['Gärkörbe prüfen']);
    expect(await entriesOf(page, 'proj-a')).toEqual([]);
  });

  test('Offline-Memo landet im Projekt der Aufnahme, nicht im geöffneten', async ({ page }) => {
    await startWithTwoProjects(page);
    await writeStore(page, 'banditos_offline_audio_memos_v1', [
      {
        id: 'm1',
        projectId: 'proj-b',
        createdAt: '01.12.2026, 10:00 Uhr',
        durationSec: 0,
        mimeType: 'text/plain',
        noteText: 'Kaufe 2x Backpapier',
        status: 'queued'
      }
    ]);
    await page.goto('./');
    await page.locator('[data-testid="home-project-card-proj-a"]').click();
    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    await page.locator('[data-testid="offline-buffer-toggle"]').click();
    await page.locator('[data-testid="btn-process-offline-memo-m1"]').click();
    await expect.poll(() => entriesOf(page, 'proj-b')).toEqual(['Backpapier']);
    const state = await readStore(page, STATE_KEY);
    expect(state.projects.find((p: any) => p.id === 'proj-b').cart[0].quantity).toBe('2x');
    expect(await entriesOf(page, 'proj-a')).toEqual([]);
    expect((await readStore(page, 'banditos_offline_audio_memos_v1')).length).toBe(0);
  });

  test('Eigener Name eines Standardprojekts übersteht den Neustart', async ({ page }) => {
    await page.goto('./');
    const cards = page.locator('[data-testid^="home-project-card-"]');
    await expect(cards.first()).toContainText('Pizza Bandit (Foodtruck)');
    const state = await readStore(page, STATE_KEY);
    await page.goto('./manifest.webmanifest');
    state.projects[0].name = 'Mein Wagen';
    await writeStore(page, STATE_KEY, state);
    await page.goto('./');
    await expect(cards.first()).toContainText('Mein Wagen');
    await expect.poll(async () => (await projectNames(page))[0]).toBe('Mein Wagen');
  });

  test('Fehlender Programmteil: einmal neu laden, danach Auffangseite mit Backup', async ({ page }) => {
    await startWithOwnProject(page);
    await page.route('**/assets/BackofficeWorkspace*', (route) => route.abort());
    const openZentrale = async () => {
      await page.locator('[data-testid^="home-project-card-"]').first().click();
      await page.locator('button[aria-label="Navigation öffnen"]').click();
      await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
    };
    await page.goto('./');
    const reloaded = page.waitForEvent('load');
    await openZentrale();
    await reloaded;
    await openZentrale();
    await expect(page.locator('[data-testid="app-crash-screen"]')).toBeVisible();
    const download = page.waitForEvent('download');
    await page.locator('[data-testid="app-crash-backup"]').click();
    expect((await download).suggestedFilename()).toContain('vollbackup');
  });

  test('Backup-Datei enthält keine Schlüssel; Laden fragt nach und behält lokale Schlüssel', async ({ page }) => {
    await startWithCloud(page, { body: null }, []);
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Backup speichern' }).click();
    const file = await (await downloadPromise).path();
    const text = readFileSync(file, 'utf8');
    expect(text).toContain('Mein Anhänger');
    expect(text).not.toMatch(/GEMINI-TESTWERT|AZURE-TESTWERT|CLOUD-TESTWERT/);

    const changed = JSON.parse(text);
    changed.appState.projects[0].name = 'Aus Backup';
    await page.locator('label:has-text("Backup laden") input').setInputFiles({
      name: 'sicherung.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(changed))
    });
    await expect(page.locator('[data-testid="backup-restore-confirm"]')).toContainText('sicherung.json');
    expect(await projectNames(page)).toEqual(['Mein Anhänger']);
    await page.locator('[data-testid="backup-restore-confirm-confirm"]').click();
    await expect.poll(() => projectNames(page)).toEqual(['Aus Backup']);
    expect((await readStore(page, STATE_KEY)).userApiKey).toBe('GEMINI-TESTWERT');
    expect(await readStore(page, 'banditos_azure_speech_key_v1')).toBe('AZURE-TESTWERT');
    expect((await readStore(page, CLOUD_KEY)).apiKeyOrToken).toBe('CLOUD-TESTWERT');
  });
});
