import { test, expect, Page } from '@playwright/test';
import { openProject, waitForHome } from './helpers';
import { countLabel } from '../src/services/germanCount';
import { moveMeasuresToDetails } from '../src/services/measureTitle';
import { resolveNoticeTone } from '../src/services/noticeTone';
import { isShortClearCommand } from '../src/services/shortCommand';

/** Paket 2: ruhiger Begleiter, leere Bereiche, ehrliche Meldungen. */
const STATE_KEY = 'nexusflow_pwa_v1_state';
const PREFS_KEY = 'banditos_user_prefs_v3';

async function store<T = any>(page: Page, key: string, value?: unknown): Promise<T> {
  return page.evaluate(
    ([k, v]) =>
      new Promise<any>((resolve, reject) => {
        const open = indexedDB.open('keyval-store');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const write = v !== undefined;
          const tx = db.transaction('keyval', write ? 'readwrite' : 'readonly');
          const req = write
            ? tx.objectStore('keyval').put(v, k as string)
            : tx.objectStore('keyval').get(k as string);
          tx.oncomplete = () => {
            db.close();
            resolve(req.result);
          };
        };
      }),
    [key, value] as [string, unknown]
  );
}

/** Ein leeres eigenes Projekt, geöffnet. */
async function openEmptyProject(
  page: Page,
  options: { state?: Record<string, unknown>; project?: Record<string, unknown>; prefs?: Record<string, unknown> } = {}
) {
  await page.goto('./');
  await waitForHome(page);
  await expect.poll(async () => (await store(page, STATE_KEY))?.projects?.length ?? 0).toBeGreaterThan(0);
  const state = await store(page, STATE_KEY);
  const prefs = await store(page, PREFS_KEY);
  await page.goto('./manifest.webmanifest');
  await store(page, STATE_KEY, {
    ...state,
    ...options.state,
    projects: [
      {
        ...state.projects[0],
        id: 'proj-a',
        name: 'Anhänger',
        tasks: [],
        cart: [],
        knowledge: [],
        enabledPlugins: [],
        ...options.project
      }
    ]
  });
  await store(page, PREFS_KEY, { ...(prefs || {}), onboardingCompleted: true, ...options.prefs });
  await page.goto('./');
  await openProject(page, 'proj-a');
}

const stage1 = (page: Page) => page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
const stage2 = (page: Page) =>
  page.locator('div[role="dialog"][aria-label="KI-Sprachassistent Dialog"]');
const tile = (page: Page) => page.locator('[data-testid="companion-action-tile"]');
const openCompanion = (page: Page) =>
  page.locator('button[aria-label="Daumen-Steuerung"]').click();

async function sendInStage1(page: Page, text: string) {
  await stage1(page).locator('input[placeholder*="Befehl oder Notiz"]').fill(text);
  // Enter sendet auch, während noch vorgelesen wird
  await stage1(page).locator('input[placeholder*="Befehl oder Notiz"]').press('Enter');
}

/** Fängt Anfragen an Gemini ab und antwortet mit einem festen Plan. */
async function mockGemini(page: Page, plan: Record<string, unknown>) {
  const requests: Array<{ url: string; body: any }> = [];
  const text = JSON.stringify({
    isQuestion: false,
    needsClarification: false,
    spokenFeedback: 'Ist erledigt.',
    summary: '',
    ...plan
  });
  await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
    requests.push({ url: route.request().url(), body: route.request().postDataJSON() });
    await route.fulfill({ json: { candidates: [{ content: { parts: [{ text }] } }] } });
  });
  return requests;
}

const cartTitles = async (page: Page) =>
  (await store(page, STATE_KEY)).projects[0].cart.map((c: any) => c.title);

test.describe('Begleiter und Meldungen', () => {
  test.use({ serviceWorkers: 'block' });

  test('Bestätigungskachel: oben, ungekürzt, Rückgängig, verschwindet von selbst', async ({ page }) => {
    await openEmptyProject(page);
    await openCompanion(page);
    await sendInStage1(page, 'Kaufe 2x Backpapier');

    await expect(tile(page)).toBeVisible();
    await expect(tile(page)).toContainText('Auf den Einkauf gesetzt');
    await expect(tile(page)).toContainText('Backpapier');
    await expect(tile(page)).toContainText('2x · Anhänger · Einkauf');

    // Fährt oben ein und lässt den Projektnamen im Kopf frei
    const header = (await page.locator('header h1').boundingBox())!;
    await expect.poll(async () => (await tile(page).boundingBox())!.y).toBeGreaterThanOrEqual(
      header.y + header.height
    );
    expect((await tile(page).boundingBox())!.y).toBeLessThan(200);
    // Ersetzt Quittungszeile und untere Leiste
    await expect(page.locator('[data-testid="companion-stage1-receipt"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="undo-toast-bar"]')).toHaveCount(0);

    const undo = tile(page).locator('[data-testid="companion-tile-undo-btn"]');
    expect((await undo.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect.poll(() => cartTitles(page)).toEqual(['Backpapier']);
    await undo.click();
    await expect(tile(page)).toHaveCount(0);
    await expect.poll(() => cartTitles(page)).toEqual([]);
    await expect(stage1(page)).toContainText('Rückgängig gemacht.');
    // Meldung sitzt ebenfalls unter dem Kopf und trägt ein Häkchen
    const notice = page.locator('[data-testid="app-notice"]');
    await expect(notice).toHaveAttribute('data-tone', 'success');
    await expect
      .poll(async () => (await notice.boundingBox())?.y ?? 0)
      .toBeGreaterThanOrEqual(header.y + header.height);

    await sendInStage1(page, 'Kaufe Klebeband');
    await expect(tile(page)).toBeVisible();
    await page.waitForTimeout(4000);
    await expect(tile(page)).toBeVisible();
    await expect(tile(page)).toHaveCount(0, { timeout: 4000 });
    await expect.poll(() => cartTitles(page)).toEqual(['Klebeband']);

    // Alter Verlauf löst beim nächsten Öffnen keine Kachel aus
    await stage1(page).locator('button[aria-label="Chat schließen"]').click();
    await openCompanion(page);
    await expect(stage1(page)).toBeVisible();
    await expect(tile(page)).toHaveCount(0);
  });

  test('Was im großen Gespräch stand, meldet sich in Stufe 1 nicht noch einmal', async ({ page }) => {
    await openEmptyProject(page);
    await openCompanion(page);
    await sendInStage1(page, 'Kaufe Backpapier');
    await expect(tile(page)).toBeVisible();
    await stage1(page).locator('button[aria-label="Vergrößern zu Vollbild"]').click();
    await expect(stage2(page)).toContainText('Backpapier');
    await stage2(page).locator('button[aria-label="Verkleinern zu Stufe 1"]').click();
    await expect(stage1(page)).toBeVisible();
    await page.waitForTimeout(800);
    await expect(tile(page)).toHaveCount(0);
  });

  test('Kachel fragt vor dem Leeren nach und bleibt bis zur Antwort stehen', async ({ page }) => {
    const bought = { id: 'c1', title: 'Schrauben', quantity: '1x', price: '', completed: true, aiTouched: false, lastModified: '', changeReason: '', source: '', customMeta: {} };
    await mockGemini(page, {
      directAnswer: 'Soll ich die abgehakten Artikel wirklich leeren?',
      requiresConfirmation: true,
      actions: [
        {
          actionType: 'CLEAR_BOUGHT_CART_ITEMS',
          targetProjectId: 'proj-a',
          shortCheckableTitle: 'Abgehakte Artikel leeren',
          detailedExplanation: '',
          changeFooterNote: 'KI'
        }
      ]
    });
    await openEmptyProject(page, { state: { userApiKey: 'TESTWERT' }, project: { cart: [bought] } });
    await openCompanion(page);
    await sendInStage1(page, 'Leere die abgehakten Artikel im Einkaufswagen');
    await expect(tile(page)).toContainText('Bitte bestätigen');
    await page.waitForTimeout(7000);
    await expect(tile(page)).toBeVisible();
    await tile(page).locator('[data-testid="companion-tile-confirm-btn"]').click();
    await expect(tile(page)).toHaveCount(0);
    await expect.poll(() => cartTitles(page)).toEqual([]);
  });

  test('Ein Fingertipp auf den Rand des Sechsecks löst nichts darunter aus', async ({ page }) => {
    await openEmptyProject(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const hex = page.locator('button[aria-label="Daumen-Steuerung"]');
    const tap = async (x: number, y: number) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await page.waitForTimeout(60);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    for (const side of ['left', 'right'] as const) {
      const box = (await hex.boundingBox())!;
      const x = side === 'left' ? box.x + 14 : box.x + box.width - 14;
      await tap(x, box.y + box.height - 12);
      await expect(stage1(page)).toBeVisible();
      await page.waitForTimeout(500);
      await expect(stage1(page).locator('[data-testid="companion-listen-lock-btn"]')).toHaveAttribute('aria-pressed', 'false');
      await page.goBack();
      await expect(stage1(page)).toHaveCount(0);
    }
    // Ein späterer, eigener Tipp kommt wieder an
    await openCompanion(page);
    await page.waitForTimeout(500);
    await stage1(page).locator('button[aria-label="Schnellauswahl öffnen"]').click();
    await expect(page.locator('[data-testid="thumb-wheel"]')).toBeVisible();
  });

  test('Zuhören: gefülltes Sechseck mit Schallwellen in Stufe 1 und 2, immer nur ein Sechseck', async ({ page }) => {
    await page.addInitScript(() => {
      class MockRecognition {
        onstart: any = null;
        onend: any = null;
        start() {
          setTimeout(() => this.onstart?.(), 10);
        }
        stop() {
          setTimeout(() => this.onend?.(), 0);
        }
        abort() {}
      }
      (window as any).webkitSpeechRecognition = MockRecognition;
      (window as any).SpeechRecognition = MockRecognition;
    });
    await openEmptyProject(page);
    await openCompanion(page);

    const hex1 = page.locator('[data-testid="stage1-hex-action"]');
    const lock = page.locator('[data-testid="companion-listen-lock-btn"]');
    const LISTEN = 'rgb(45, 212, 191)';
    if ((await hex1.getAttribute('data-listening')) !== 'true') await lock.click();
    await expect(hex1).toHaveAttribute('data-listening', 'true');
    // Gisela ist ein Licht: beim Zuhören hell und pulsierend, ohne Zeichen
    await expect(hex1.locator('[data-companion-light="listening"]')).toHaveCount(1);
    await expect(hex1.locator('svg.lucide-mic, svg.lucide-audio-lines')).toHaveCount(0);

    await stage1(page).locator('button[aria-label="Vergrößern zu Vollbild"]').click();
    const hex2 = stage2(page).locator('[data-testid="companion-combined-action-btn"]');
    // Stufe 1 blendet kurz aus
    await expect(stage1(page)).toHaveCount(0);
    if ((await lock.getAttribute('aria-pressed')) !== 'true') await lock.click();
    await expect(lock).toHaveCSS('background-color', LISTEN);
    await expect(hex2).toHaveAttribute('data-listening', 'true');
    await expect(hex2.locator('[data-companion-light="listening"]')).toHaveCount(1);
    await expect(hex2.locator('polygon')).toHaveCount(1);
    await expect(page.locator('button[aria-label="Daumen-Steuerung"]')).toHaveCount(0);
    await lock.click();
    // Schutz gegen Doppeltipp auf das Mikrofon abwarten
    await page.waitForTimeout(400);
    await hex2.click();
    await expect(hex2).toHaveAttribute('data-listening', 'false');
    await expect(hex2.locator('[data-companion-light="rest"]')).toHaveCount(1);

    // Verdichten steckt im Drei-Punkte-Menü
    await stage2(page).locator('button[aria-label="Chat-Optionen"]').click();
    await expect(
      stage2(page).locator('[role="menu"] [data-testid="companion-distill-reset-btn"]')
    ).toBeVisible();
  });

  test('KI: kurzer Befehl läuft über Blitz, gründlich nur über „Genauer nachforschen“, Maße stehen in den Details', async ({ page }) => {
    const bodies = await mockGemini(page, {
      directAnswer: 'Tiefe 66,5 cm ist notiert, es fehlen noch Breite und Höhe.',
      actions: [
        {
          actionType: 'ADD_TASK',
          targetProjectId: 'proj-a',
          shortCheckableTitle: 'Maße Windfang-Verdeckung (Tiefe 66,5 cm)',
          detailedExplanation: 'Fehlt für den Zuschnitt: Breite, Höhe',
          changeFooterNote: 'KI'
        }
      ]
    });
    await openEmptyProject(page, { state: { userApiKey: 'TESTWERT' } });
    const budgets = () =>
      bodies
        .filter((b) => b.url.includes(':generateContent'))
        .map((b) => b.body?.generationConfig?.thinkingConfig?.thinkingLevel);

    await openCompanion(page);
    await sendInStage1(page, 'Notiere Aufgabe Windfang ausmessen');
    await expect(tile(page)).toContainText('Windfang-Verdeckung');
    await expect(tile(page)).not.toContainText('Maße Windfang');
    await expect(tile(page)).toContainText('Tiefe 66,5 cm');
    await expect(tile(page)).toContainText('Fehlt für den Zuschnitt');
    // Kurzer Befehl: günstiges Modell, fast ohne Nachdenken
    expect(budgets()).toEqual(['minimal']);
    expect(bodies[0].url).toContain('gemini-3.5-flash-lite');
    expect(JSON.stringify(bodies[0].body)).toContain('MASSE & ZUSCHNITT');

    // Länger und mit Zusammenhang: bleibt bei Standard
    await sendInStage1(page, 'Was sollte ich als Nächstes am Anhänger machen?');
    await expect.poll(() => budgets().length).toBe(2);
    expect(budgets()[1]).toBe('low');
    expect(bodies[bodies.length - 1].url).toContain('gemini-3.8-flash');

    // Eine Tiefenanalyse-Frage bleibt trotzdem beim mittleren Modell
    await sendInStage1(page, 'Mach eine Tiefenanalyse vom Anhänger');
    await expect.poll(() => budgets().length).toBe(3);
    expect(bodies[bodies.length - 1].url).toContain('gemini-3.8-flash');

    // Keine Tiefen-Auswahl mehr, gründlich nur über den Knopf unter der Antwort
    await expect(page.locator('[data-testid="depth-toggle-btn"]')).toHaveCount(0);
    await stage1(page).locator('button[aria-label="Vergrößern zu Vollbild"]').click();
    await stage2(page).getByTestId('msg-more-btn').last().click();
    const research = stage2(page).locator('[data-testid="msg-research-btn"]').last();
    await expect(research).toHaveText('Genauer nachforschen');
    await research.click();
    await expect.poll(() => budgets().length).toBe(4);
    expect(bodies[bodies.length - 1].url).toContain('gemini-4-neon');
  });

  test('Leere Bereiche erklären sich, Einkaufszähler liegt frei, alte Schalter stören nicht', async ({ page }) => {
    await openEmptyProject(page, { prefs: { feierabendQuickChipEnabled: true } });
    await expect(page.locator('[data-testid="tasks-empty"]')).toContainText('Noch keine Aufgaben');
    await page.locator('[data-testid="project-tile-knowledge"]').click();
    await expect(page.locator('[data-testid="knowledge-empty"]')).toContainText('Noch kein Wissen');
    await page.locator('[data-testid="project-back-btn"]').click();
    await page.locator('[data-testid="project-tile-cart"]').click();

    await expect(page.locator('[data-testid="cart-open-count"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="cart-empty"]')).toBeVisible();

    await openCompanion(page);
    await expect(stage1(page)).toBeVisible();
    await expect(page.locator('[data-testid="feierabend-quick-chip"]')).toHaveCount(0);

    await stage1(page).locator('button[aria-label="Chat schließen"]').click();
    await page.locator('[data-testid="project-back-btn"]').click();
    // Ohne Erweiterungen gibt es keine leere Extras-Kachel
    await expect(page.locator('[data-testid="project-tile-knowledge"]')).toBeVisible();
    await expect(page.locator('[data-testid="project-tile-extras"]')).toHaveCount(0);
  });

  test('Befehle, Maße, Meldungen und Mehrzahl werden richtig erkannt', () => {
    for (const text of ['Kaufe 2x Backpapier', 'Silikon kaufen', 'Mehl auf den Einkauf', 'Notiere Aufgabe Ofen prüfen']) {
      expect(isShortClearCommand(text), text).toBe(true);
    }
    for (const text of [
      'Lösche Aufgabe Ofen',
      'Wie viel Mehl haben wir?',
      'Notiere Windfang 66,5 cm tief',
      'Kaufe Mehl und dann erkläre mir, wie viel Wasser in den Teig gehört',
      'Trag Freitag Termin ein'
    ]) {
      expect(isShortClearCommand(text), text).toBe(false);
    }

    expect(moveMeasuresToDetails('Maße Windfang-Verdeckung (Tiefe 66,5 cm)', 'Laden')).toEqual({
      title: 'Windfang-Verdeckung',
      details: 'Maße:\n• Tiefe 66,5 cm\n\nLaden'
    });
    expect(moveMeasuresToDetails('Küche (2 Räume)', 'x').title).toBe('Küche (2 Räume)');

    for (const text of [
      'Backup-Fehler: kaputt',
      'CSV konnte nicht gelesen werden.',
      'Wie soll der Eintrag heißen?',
      'Keine offenen Aufgaben.'
    ]) {
      expect(resolveNoticeTone(text), text).toBe('hint');
    }
    for (const text of ['In Einkaufswagen übernommen.', 'Erinnerungen aktiviert.', 'Eintrag verschoben.']) {
      expect(resolveNoticeTone(text), text).toBe('success');
    }

    expect(countLabel(1, 'Eintrag', 'Einträge')).toBe('1 Eintrag');
    expect(countLabel(3, 'Eintrag', 'Einträge')).toBe('3 Einträge');
  });
});
