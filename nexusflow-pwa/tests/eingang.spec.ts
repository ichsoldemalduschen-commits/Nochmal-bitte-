import { test, expect, Page } from '@playwright/test';
import { waitForHome } from './helpers';
import { decideThoughtOutcome, mergeThoughts, stripThoughtCommand } from '../src/services/inbox';
import { formatReminderSpoken, parseSpokenReminder } from '../src/services/reminderText';
import { buildCalendarEventUrl } from '../src/services/calendarLink';

/** Umbau Paket 2: Gedanken gehen nie verloren. */
const STATE_KEY = 'nexusflow_pwa_v1_state';
const PREFS_KEY = 'banditos_user_prefs_v3';
const MEMO_KEY = 'banditos_offline_audio_memos_v1';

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

const thought = (id: string, text: string, extra: Record<string, unknown> = {}) => ({
  id,
  text,
  createdAt: '2026-12-01T08:00:00.000Z',
  source: 'voice',
  status: 'waiting',
  ...extra
});

/** Zwei leere Projekte, eins für die Arbeit, eins privat. Bleibt auf der Startseite. */
async function start(
  page: Page,
  options: { key?: string; inbox?: unknown[]; memos?: unknown[]; dropInbox?: boolean } = {}
) {
  await page.goto('./');
  await waitForHome(page);
  await expect.poll(async () => (await store(page, STATE_KEY))?.projects?.length ?? 0).toBeGreaterThan(0);
  const state = await store(page, STATE_KEY);
  const prefs = await store(page, PREFS_KEY);
  await page.goto('./manifest.webmanifest');
  const empty = { tasks: [], cart: [], knowledge: [], enabledPlugins: [] };
  const next = {
    ...state,
    userApiKey: options.key || '',
    inbox: options.inbox || [],
    projects: [
      { ...state.projects[0], ...empty, id: 'proj-a', name: 'Anhänger', domain: 'business' },
      { ...state.projects[0], ...empty, id: 'proj-b', name: 'Zuhause', domain: 'private' }
    ]
  };
  if (options.dropInbox) delete next.inbox;
  await store(page, STATE_KEY, next);
  if (options.memos) await store(page, MEMO_KEY, options.memos);
  await store(page, PREFS_KEY, { ...(prefs || {}), onboardingCompleted: true });
  await page.goto('./');
  await waitForHome(page);
}

/** Nachgestellte KI: je nach Text eine andere Antwort. */
async function mockGemini(page: Page, answer: (input: string) => Record<string, unknown>, known: string[]) {
  const seen: string[] = [];
  const bodies: any[] = [];
  await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
    const body = route.request().postDataJSON();
    const raw = JSON.stringify(body.contents[body.contents.length - 1]);
    // Der Verlauf steht davor: gemeint ist, was zuletzt gesagt wurde
    const input = [...known].sort((a, b) => raw.lastIndexOf(b) - raw.lastIndexOf(a))[0];
    seen.push(input);
    bodies.push(body);
    const text = JSON.stringify({
      isQuestion: false,
      needsClarification: false,
      spokenFeedback: 'Ist erledigt.',
      summary: '',
      actions: [],
      ...answer(input)
    });
    await route.fulfill({ json: { candidates: [{ content: { parts: [{ text }] } }] } });
  });
  return { seen, bodies };
}

const task = (title: string, targetProjectId = 'proj-b', extra: Record<string, unknown> = {}) => ({
  actions: [{ actionType: 'ADD_TASK', targetProjectId, shortCheckableTitle: title, detailedExplanation: '', ...extra }]
});

const stage1 = (page: Page) => page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
const inboxOf = async (page: Page) => (await store(page, STATE_KEY)).inbox || [];
const inboxTexts = async (page: Page) => (await inboxOf(page)).map((i: any) => i.text);
const tasksOf = async (page: Page, id: string) =>
  (await store(page, STATE_KEY)).projects.find((p: any) => p.id === id).tasks;
const titles = async (page: Page, id: string) => (await tasksOf(page, id)).map((t: any) => t.title);

async function say(page: Page, text: string) {
  if (!(await stage1(page).isVisible())) await page.locator('button[aria-label="Daumen-Steuerung"]').click();
  const field = stage1(page).locator('input[placeholder*="Befehl oder Notiz"]');
  await field.fill(text);
  await field.press('Enter');
}

test.describe('Eingang', () => {
  test.use({ serviceWorkers: 'block' });

  test('Ohne KI: Gedanke bleibt liegen, übersteht den Neustart und lässt sich selbst einsortieren', async ({
    page
  }) => {
    await start(page);
    await expect(page.locator('[data-testid="home-inbox-btn"]')).not.toContainText('Eingang');
    await say(page, 'Vielleicht wäre eine zweite Arbeitsfläche hinten am Fenster ganz schön');
    await expect(stage1(page)).toContainText('Liegt im Eingang');
    await expect.poll(() => inboxTexts(page)).toHaveLength(1);

    await page.reload();
    await expect(page.locator('[data-testid="home-inbox-btn"]')).toContainText('Eingang · 1');
    await page.locator('[data-testid="home-inbox-btn"]').click();
    const sheet = page.locator('[data-testid="inbox-sheet"]');
    await expect(sheet).toContainText('zweite Arbeitsfläche');
    const id = (await inboxOf(page))[0].id;
    // Ohne geöffnetes Projekt ist Privat vorausgewählt
    await expect(page.locator(`[data-testid="inbox-project-${id}"]`)).toHaveValue('proj-b');
    await page.locator(`[data-testid="inbox-project-${id}"]`).selectOption('proj-a');
    // Fenster schwebt fertig ein, dann messen
    await page.waitForFunction(() => document.getAnimations().every((a) => !String((a as CSSAnimation).animationName ?? '').startsWith('bandit-float') || a.playState !== 'running'));
    for (const button of await sheet.locator('button').all()) {
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await page.locator(`[data-testid="inbox-file-task-${id}"]`).click();
    await expect.poll(async () => (await tasksOf(page, 'proj-a')).length).toBe(1);
    expect((await tasksOf(page, 'proj-a'))[0].description).toContain('hinten am Fenster');
    await expect.poll(() => inboxTexts(page)).toEqual([]);

    await page.locator('[data-testid="undo-toast-bar"] button').click();
    await expect.poll(async () => (await tasksOf(page, 'proj-a')).length).toBe(0);
    await expect.poll(() => inboxTexts(page)).toHaveLength(1);
  });

  test('Zehn Gedanken, zwei davon im Funkloch: alle zehn kommen an', async ({ page, context }) => {
    const texts = Array.from({ length: 10 }, (_, i) => `Gedanke Nummer ${String.fromCharCode(65 + i)} merken`);
    await mockGemini(page, (input) => task(input.replace(' merken', '')), texts);
    await start(page, { key: 'test-key' });

    for (const [i, text] of texts.entries()) {
      if (i === 4) await context.setOffline(true);
      if (i === 6) await context.setOffline(false);
      await say(page, text);
      if (i === 4 || i === 5) {
        await expect(stage1(page)).toContainText('Liegt sicher im Eingang');
        await expect.poll(() => inboxTexts(page)).toContain(text);
      } else {
        await expect.poll(() => titles(page, 'proj-b')).toContain(text.replace(' merken', ''));
      }
    }
    await expect
      .poll(async () => (await titles(page, 'proj-b')).sort(), { timeout: 15000 })
      .toEqual(texts.map((t) => t.replace(' merken', '')).sort());
    await expect.poll(() => inboxTexts(page)).toEqual([]);
  });

  test('Nachsortieren beim Start: meldet sich, lässt sich zurücknehmen, springt nirgends hin', async ({
    page
  }) => {
    const { bodies } = await mockGemini(page, () => task('Reifendruck prüfen', 'proj-a'), ['Reifendruck']);
    await start(page, { key: 'test-key', inbox: [thought('t1', 'Reifendruck am Wagen prüfen')] });
    const undo = page.locator('[data-testid="undo-toast-bar"]');
    await expect(undo).toContainText('Reifendruck prüfen');
    await expect(undo).toContainText('Anhänger');
    await expect(page.locator('[data-testid="home-screen-view"]')).toBeVisible();
    await expect.poll(() => titles(page, 'proj-a')).toEqual(['Reifendruck prüfen']);
    expect(await inboxTexts(page)).toEqual([]);
    // „morgen“ muss sich auf den Tag des Gedankens beziehen
    expect(JSON.stringify(bodies[0])).toContain('NACHTRAG');

    await undo.locator('button').click();
    await expect.poll(() => titles(page, 'proj-a')).toEqual([]);
    await expect.poll(async () => (await inboxOf(page))[0]?.status).toBe('unclear');
    await page.waitForTimeout(1500);
    expect(bodies).toHaveLength(1);
  });

  test('Im Hintergrund wird nie gelöscht, Rückfragen bleiben beim Gedanken stehen', async ({ page }) => {
    await mockGemini(
      page,
      (input) =>
        input === 'alte Aufgabe'
          ? { actions: [{ actionType: 'DELETE_TASK', targetProjectId: 'proj-a', targetItemId: 'x' }] }
          : { needsClarification: true, spokenFeedback: 'Welche Lampe meinst du?' },
      ['alte Aufgabe', 'Lampe']
    );
    await start(page, {
      key: 'test-key',
      inbox: [thought('t1', 'Lösch die alte Aufgabe'), thought('t2', 'Die Lampe ist kaputt')]
    });
    await expect
      .poll(async () => (await inboxOf(page)).map((i: any) => i.status), { timeout: 15000 })
      .toEqual(['unclear', 'unclear']);
    await page.locator('[data-testid="home-inbox-btn"]').click();
    await expect(page.locator('[data-testid="inbox-item-t2"]')).toContainText('Welche Lampe meinst du?');
  });

  test('KI nicht erreichbar: erst beruhigen, später von selbst nachholen', async ({ page }) => {
    let broken = true;
    await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
      if (broken) return route.fulfill({ status: 500, body: 'kaputt' });
      const text = JSON.stringify({ ...task('Gasflasche tauschen'), spokenFeedback: 'Erledigt.' });
      return route.fulfill({ json: { candidates: [{ content: { parts: [{ text }] } }] } });
    });
    await start(page, { key: 'test-key' });
    await say(page, 'Gasflasche tauschen nicht vergessen');
    await expect(stage1(page)).toContainText('Liegt sicher im Eingang', { timeout: 30000 });
    await expect(stage1(page)).not.toContainText('nichts angelegt');
    await expect.poll(() => inboxTexts(page)).toEqual(['Gasflasche tauschen nicht vergessen']);
    broken = false;
    await page.reload();
    await expect.poll(() => titles(page, 'proj-b')).toEqual(['Gasflasche tauschen']);
    await expect.poll(() => inboxTexts(page)).toEqual([]);
  });

  test('Nicht abgeschickter Text liegt nach dem Schließen im Eingang', async ({ page }) => {
    await start(page);
    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    await stage1(page).locator('input[placeholder*="Befehl oder Notiz"]').fill('Halber Gedanke zur Theke');
    await stage1(page).locator('button[aria-label="Chat schließen"]').click();
    await expect(page.locator('[data-testid="home-inbox-btn"]')).toContainText('Eingang · 1');
    expect((await inboxOf(page))[0]).toMatchObject({ text: 'Halber Gedanke zur Theke', status: 'unclear' });
  });

  test('Rückfrage und Antwort gehören zusammen und sind danach beide erledigt', async ({ page }) => {
    await mockGemini(
      page,
      (input) =>
        input === 'die hintere'
          ? task('Hintere Lampe tauschen', 'proj-a')
          : { needsClarification: true, spokenFeedback: 'Welche Lampe meinst du?' },
      ['die hintere', 'Lampe']
    );
    await start(page, { key: 'test-key' });
    await say(page, 'Lampe tauschen');
    await expect(stage1(page)).toContainText('Welche Lampe meinst du?');
    await expect.poll(() => inboxTexts(page)).toEqual(['Lampe tauschen']);
    await say(page, 'die hintere');
    await expect.poll(() => titles(page, 'proj-a')).toEqual(['Hintere Lampe tauschen']);
    await expect.poll(() => inboxTexts(page)).toEqual([]);
  });

  test('Erinnerung „morgen um 9“ klappt auch ohne Netz', async ({ page, context }) => {
    await start(page, { key: 'test-key' });
    await context.setOffline(true);
    await say(page, 'Erinnere mich morgen um 9 an den Gasprüfer');
    await expect.poll(async () => (await tasksOf(page, 'proj-b')).length).toBe(1);
    const entry = (await tasksOf(page, 'proj-b'))[0];
    expect(entry.title).toContain('Gasprüfer');
    const due = new Date(entry.reminderAt);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    expect([due.getDate(), due.getHours(), due.getMinutes()]).toEqual([tomorrow.getDate(), 9, 0]);
    await expect.poll(() => inboxTexts(page)).toEqual([]);
  });

  test('Termin ohne Google-Verbindung: fertiger Eintrag zum Antippen, danach erledigt', async ({
    page,
    context
  }) => {
    await context.route('https://calendar.google.com/**', (route) => route.fulfill({ body: 'ok' }));
    await mockGemini(
      page,
      () => ({
        actions: [
          {
            actionType: 'CREATE_GOOGLE_CALENDAR_EVENT',
            shortCheckableTitle: 'Gasprüfung',
            title: 'Gasprüfung',
            dateIso: '2027-03-02',
            startTime: '10:00',
            endTime: '11:00'
          }
        ]
      }),
      ['Gasprüfung']
    );
    await start(page, { key: 'test-key' });
    await say(page, 'Termin Gasprüfung am 2. März um 10');
    const link = stage1(page).locator('[data-testid="calendar-link"]');
    await expect(link).toContainText('Gasprüfung');
    expect(await link.getAttribute('href')).toContain('20270302T100000');
    await expect.poll(async () => (await inboxOf(page)).length).toBe(1);
    await link.click();
    await expect.poll(async () => (await inboxOf(page)).length).toBe(0);
  });

  test('Funkloch-Aufnahme wandert von selbst ins Projekt der Aufnahme', async ({ page }) => {
    await mockGemini(
      page,
      (input) =>
        input === 'Transkribiere'
          ? {}
          : { actions: [{ actionType: 'ADD_CART_ITEM', targetProjectId: 'proj-a', shortCheckableTitle: 'Backpapier', quantityOrMeasure: '2x' }] },
      ['Backpapier']
    );
    await start(page, {
      key: 'test-key',
      memos: [
        {
          id: 'm1',
          projectId: 'proj-a',
          createdAt: '01.12.2026, 10:00 Uhr',
          durationSec: 0,
          mimeType: 'text/plain',
          noteText: 'Kaufe 2x Backpapier',
          status: 'queued'
        }
      ]
    });
    await expect
      .poll(async () => (await store(page, STATE_KEY)).projects[0].cart.map((c: any) => c.title))
      .toEqual(['Backpapier']);
    await expect.poll(async () => (await store(page, MEMO_KEY)).length).toBe(0);
    expect(await inboxTexts(page)).toEqual([]);
  });

  test('Ohne Netz nimmt das Sechseck die Stimme auf', async ({ page, context }) => {
    await page.addInitScript(() => {
      // Künstliches Mikrofon: ein leiser Ton
      navigator.mediaDevices.getUserMedia = async () => {
        const ctx = new AudioContext();
        const tone = ctx.createOscillator();
        const out = ctx.createMediaStreamDestination();
        tone.connect(out);
        tone.start();
        return out.stream;
      };
    });
    await start(page, { key: 'test-key', inbox: [thought('t1', 'Liegt schon da', { status: 'unclear' })] });
    // Ohne Service Worker muss die Ansicht einmal mit Netz geladen sein
    await page.locator('[data-testid="home-inbox-btn"]').click();
    await page.locator('[data-testid="inbox-close-btn"]').click();
    await expect(page.locator('[data-testid="inbox-sheet"]')).toHaveCount(0);
    await context.setOffline(true);
    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    const hint = stage1(page).locator('[data-testid="memo-recording-hint"]');
    if (!(await hint.isVisible())) {
      await page.waitForTimeout(700);
      if (!(await hint.isVisible())) await stage1(page).locator('[data-testid="stage1-hex-action"]').click();
    }
    await expect(hint).toContainText('Kein Netz');
    await page.waitForTimeout(1500);
    await stage1(page).locator('[data-testid="stage1-hex-action"]').click();
    await expect(hint).toHaveCount(0);
    await expect.poll(async () => (await store(page, MEMO_KEY))?.length ?? 0).toBe(1);
    expect((await store(page, MEMO_KEY))[0].audioDataUrl).toMatch(/^data:audio/);
    await stage1(page).locator('button[aria-label="Chat schließen"]').click();
    await page.locator('[data-testid="home-inbox-btn"]').click();
    await expect(page.locator('[data-testid="inbox-sheet"] audio')).toBeVisible();
  });

  test('Alter Stand ohne Eingang lädt sauber und wird vorher aufgehoben', async ({ page }) => {
    await start(page, { dropInbox: true });
    await say(page, 'Irgendein Gedanke ohne klares Ziel, der bleiben soll');
    await expect.poll(async () => (await inboxOf(page)).length).toBe(1);
    expect((await store(page, STATE_KEY)).projects).toHaveLength(2);
    const before = await store(page, 'banditos_state_before_umbau_v1');
    expect(before.projects).toHaveLength(2);
    expect(before.inbox).toBeUndefined();
  });

  test('Regeln: Zeitangaben, Ergebnis, Zusammenführen, Kalenderlink', () => {
    const now = new Date(2026, 11, 13, 15, 0); // Sonntag
    const at = (text: string) => {
      const r = parseSpokenReminder(text, now);
      if (!r) return null;
      const d = new Date(r.reminderAt);
      return [d.getDate(), d.getHours(), d.getMinutes()];
    };
    expect(at('Erinnere mich morgen um 9 an den Müll')).toEqual([14, 9, 0]);
    expect(at('Erinnere mich morgen um halb zehn an den Müll')).toEqual([14, 9, 30]);
    expect(at('Erinnere mich in 20 Minuten an den Teig')).toEqual([13, 15, 20]);
    expect(at('Der Teig war gestern gut')).toBeNull();
    const weekly = parseSpokenReminder('Erinnere mich jeden Montag um 8 an die Tonne', now)!;
    expect(weekly.recurrence).toBe('weekly');
    expect(new Date(weekly.reminderAt).getDay()).toBe(1);
    expect(formatReminderSpoken(weekly.reminderAt, 'weekly')).toContain('8');

    expect(decideThoughtOutcome({ isErrorFallback: true }, 0)).toBe('waiting');
    expect(decideThoughtOutcome({ actions: [{ actionType: 'ADD_TASK' }] }, 1)).toBe('done');
    expect(decideThoughtOutcome({ actions: [] }, 0)).toBe('unclear');
    expect(decideThoughtOutcome({ isQuestion: true }, 0)).toBe('done');

    const items: any[] = [thought('neu', 'die hintere'), thought('alt', 'Lampe tauschen')];
    expect(mergeThoughts(items, 'alt', 'neu').map((i) => i.text)).toEqual(['Lampe tauschen\ndie hintere']);
    expect(mergeThoughts(items, 'weg', 'neu')).toHaveLength(2);
    expect(stripThoughtCommand('Aufgabe: reifendruck prüfen')).toBe('Reifendruck prüfen');
    expect(buildCalendarEventUrl({ title: 'A & B', dateIso: '2027-03-02' })).toContain('A+%26+B');
  });
});
