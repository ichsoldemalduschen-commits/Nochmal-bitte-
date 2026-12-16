import { test, expect, Page } from '@playwright/test';
import { waitForHome } from './helpers';
import { decideThoughtOutcome } from '../src/services/inbox';
import {
  isOutdatedDirectModel,
  isRetiredModel,
  thinkingConfigFor
} from '../src/services/geminiModels';

/** Günstige Modelle im Alltag, nichts verschwindet still aus dem Eingang, Ideenliste ohne Kasten. */
const STATE_KEY = 'nexusflow_pwa_v1_state';
const PREFS_KEY = 'banditos_user_prefs_v3';
const MODEL_KEY = 'banditos_preferred_gemini_model';
const FEEDBACK_KEY = 'banditos_app_feedback_log_v1';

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

async function start(
  page: Page,
  options: { key?: string; inbox?: unknown[]; extra?: Record<string, unknown> } = {}
) {
  await page.goto('./');
  await waitForHome(page);
  await expect.poll(async () => (await store(page, STATE_KEY))?.projects?.length ?? 0).toBeGreaterThan(0);
  const state = await store(page, STATE_KEY);
  const prefs = await store(page, PREFS_KEY);
  await page.goto('./manifest.webmanifest');
  const empty = { tasks: [], cart: [], knowledge: [], enabledPlugins: [] };
  await store(page, STATE_KEY, {
    ...state,
    userApiKey: options.key || '',
    inbox: options.inbox || [],
    projects: [
      { ...state.projects[0], ...empty, id: 'proj-a', name: 'Anhänger', domain: 'business' },
      { ...state.projects[0], ...empty, id: 'proj-b', name: 'Zuhause', domain: 'private' }
    ]
  });
  await store(page, PREFS_KEY, { ...(prefs || {}), onboardingCompleted: true });
  for (const [k, v] of Object.entries(options.extra || {})) await store(page, k, v);
  await page.goto('./');
  await waitForHome(page);
}

/** Nachgestellte KI, merkt sich Modell und Anfrage */
async function mockGemini(page: Page, answer: Record<string, unknown>) {
  const calls: Array<{ model: string; body: any }> = [];
  await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
    const url = route.request().url();
    const model = url.match(/models\/([^:?]+)/)?.[1] || '';
    calls.push({ model, body: route.request().postDataJSON() });
    const text = JSON.stringify({
      isQuestion: false,
      needsClarification: false,
      spokenFeedback: 'Ist erledigt.',
      summary: '',
      actions: [],
      ...answer
    });
    await route.fulfill({ json: { candidates: [{ content: { parts: [{ text }] } }] } });
  });
  return calls;
}

const stage1 = (page: Page) => page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
const inboxOf = async (page: Page) => (await store(page, STATE_KEY)).inbox || [];

async function say(page: Page, text: string) {
  if (!(await stage1(page).isVisible())) await page.locator('button[aria-label="Daumen-Steuerung"]').click();
  const field = stage1(page).locator('input[placeholder*="Befehl oder Notiz"]');
  await field.fill(text);
  await field.press('Enter');
}

test.describe('Modelle und Eingang', () => {
  test.use({ serviceWorkers: 'block' });

  test('Regeln: ausgemusterte und teure Modelle, Denkgrenzen, „liegt im Eingang“', () => {
    expect(isRetiredModel('gemini-4-argon')).toBe(true);
    expect(isRetiredModel('gemini-2.5-pro')).toBe(true);
    expect(isRetiredModel('gemini-2.5-flash')).toBe(true);
    expect(isRetiredModel('gemini-2.5-flash-lite')).toBe(false);
    expect(isRetiredModel('gemini-3.8-flash')).toBe(false);
    expect(isOutdatedDirectModel('gemini-4-argon')).toBe(true);
    expect(isOutdatedDirectModel('gemini-4-carbon')).toBe(true);
    expect(isOutdatedDirectModel('gemini-3.8-flash')).toBe(false);
    expect(isOutdatedDirectModel('SMART_PRO')).toBe(false);

    expect(thinkingConfigFor('gemini-3.5-flash-lite', 'blitz')).toEqual({ thinkingLevel: 'minimal' });
    expect(thinkingConfigFor('gemini-3.8-flash', 'standard')).toEqual({ thinkingLevel: 'low' });
    expect(thinkingConfigFor('gemini-4-neon', 'deep')).toEqual({ thinkingLevel: 'medium' });
    expect(thinkingConfigFor('gemini-2.5-flash-lite', 'blitz')).toEqual({ thinkingBudget: 0 });

    expect(decideThoughtOutcome({ openThought: false }, 0, 'Liegt im Eingang.')).toBe('unclear');
    expect(decideThoughtOutcome({ openThought: false }, 0, 'Hab ich im Eingang gespeichert.')).toBe('unclear');
    expect(decideThoughtOutcome({ isQuestion: true }, 0, 'Im Eingang liegen drei Gedanken.')).toBe('done');
    expect(decideThoughtOutcome({ openThought: false }, 0, 'Alles klar.')).toBe('dropped');
  });

  test('Alte Argon-Wahl wird zurückgesetzt, kurze Befehle laufen über das günstige Modell', async ({ page }) => {
    const calls = await mockGemini(page, {
      actions: [
        { actionType: 'ADD_CART_ITEM', targetProjectId: 'proj-b', shortCheckableTitle: 'Milch', detailedExplanation: '' }
      ]
    });
    await start(page, { key: 'test-key', extra: { [MODEL_KEY]: 'gemini-4-argon' } });
    await say(page, 'Milch kaufen');
    await expect.poll(() => calls.length).toBeGreaterThan(0);
    expect(calls.some((c) => c.model.includes('argon'))).toBe(false);
    expect(calls[0].model).toBe('gemini-3.5-flash-lite');
    expect(calls[0].body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'minimal' });
    await expect.poll(() => store(page, MODEL_KEY)).toBe('SMART_PRO');
  });

  test('Normale Sätze gehen an Flash mit wenig Nachdenken', async ({ page }) => {
    const calls = await mockGemini(page, { openThought: true, spokenFeedback: 'Notiert.' });
    await start(page, { key: 'test-key' });
    await say(page, 'Ich überlege, ob die Theke hinten etwas tiefer sein sollte als vorne geplant');
    await expect.poll(() => calls.length).toBeGreaterThan(0);
    expect(calls[0].model).toBe('gemini-3.8-flash');
    expect(calls[0].body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low' });
  });

  test('Sagt Gisela „liegt im Eingang“, liegt er auch dort', async ({ page }) => {
    await mockGemini(page, { openThought: false, spokenFeedback: 'Liegt im Eingang.' });
    await start(page, { key: 'test-key' });
    await say(page, 'Irgendwas mit der Markise klären');
    await expect(stage1(page)).toContainText('Liegt im Eingang');
    await expect.poll(async () => (await inboxOf(page)).map((i: any) => i.text)).toEqual([
      'Irgendwas mit der Markise klären'
    ]);
  });

  test('Fehler & Ideen: die Liste läuft bis nach unten statt im kleinen Kasten', async ({ page }) => {
    const entries = Array.from({ length: 30 }, (_, i) => ({
      id: `fb-${i}`,
      createdAt: '2026-12-10T10:00:00.000Z',
      category: 'idea',
      title: `Idee Nummer ${i + 1}`,
      details: 'Etwas längerer Text, damit die Karte Platz braucht.',
      screen: 'Front: tasks',
      projectName: 'Allgemein',
      buildCommit: 'test',
      status: 'open'
    }));
    await start(page, { extra: { [FEEDBACK_KEY]: entries } });
    await page.getByTestId('bar-tools').click();
    await page.locator('[data-testid="app-deck-card-workshop"]').click();
    await expect(page.locator('[data-testid="app-deck-workshop-view"]')).toBeVisible();
    const list = page.locator('[data-testid="app-feedback-list"]');
    await expect(list).toBeVisible();
    const box = await list.evaluate((el) => ({ scroll: el.scrollHeight, client: el.clientHeight }));
    // Kein eigenes Scrollfenster mehr: die Liste ist so hoch wie ihr Inhalt
    expect(box.scroll).toBeLessThanOrEqual(box.client + 1);
    expect(box.client).toBeGreaterThan(page.viewportSize()!.height);

    // Der letzte Eintrag lässt sich über die Seite erreichen und liegt nicht unter Gisela
    const last = page.locator('text=Idee Nummer 30');
    await last.scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 4000);
    await page.waitForTimeout(300);
    const lastBox = (await last.boundingBox())!;
    const hex = page.locator('button[aria-label="Daumen-Steuerung"]');
    const hexBox = (await hex.boundingBox())!;
    expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(hexBox.y + 1);
  });
});
