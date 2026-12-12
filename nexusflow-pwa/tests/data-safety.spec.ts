import { test, expect, Page } from '@playwright/test';

/**
 * Schutznetz gegen Datenverlust: prüft die Pfade, auf denen echte Projektdaten
 * früher durch Beispieldaten ersetzt oder unbemerkt nicht gespeichert wurden.
 */
const STATE_KEY = 'nexusflow_pwa_v1_state';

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
});
