import { test, expect, Page } from '@playwright/test';
import { openProject, waitForHome } from './helpers';

/** Paket 3: Scroll-Stelle, ruhige Fenster, weiche Listen, Bildschirmränder, Schriften. */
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

const makeTasks = (projectId: string, count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `${projectId}-t${i}`,
    title: `Aufgabe ${projectId} ${i + 1}`,
    description: `Notiz zu Aufgabe ${i + 1}`,
    completed: false,
    priority: 'Mittel',
    estimatedMinutes: 15,
    dayBlock: null,
    reminderAt: '',
    aiTouched: false,
    lastModified: '',
    customMeta: {}
  }));

/** Acht Projekte, das letzte hat viele Aufgaben. */
async function openHome(page: Page, prefs: Record<string, unknown> = {}) {
  await page.goto('./');
  await waitForHome(page);
  await expect.poll(async () => (await store(page, STATE_KEY))?.projects?.length ?? 0).toBeGreaterThan(0);
  const state = await store(page, STATE_KEY);
  const savedPrefs = await store(page, PREFS_KEY);
  await page.goto('./manifest.webmanifest');
  await store(page, STATE_KEY, {
    ...state,
    projects: Array.from({ length: 8 }, (_, i) => ({
      ...state.projects[0],
      id: `proj-${i}`,
      name: `Projekt ${i + 1}`,
      tasks: makeTasks(`p${i}`, i === 7 ? 15 : 3),
      cart: [],
      knowledge: [],
      enabledPlugins: []
    }))
  });
  await store(page, PREFS_KEY, { ...(savedPrefs || {}), onboardingCompleted: true, ...prefs });
  await page.goto('./');
  await waitForHome(page);
}

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

async function scrollToAndSettle(page: Page, y: number) {
  await page.evaluate((top) => window.scrollTo(0, top), y);
  await expect.poll(() => scrollY(page)).toBe(y);
  await page.waitForTimeout(100);
}

/** Einstellungen aus dem Projekt heraus: über das Projektmenü, ohne erst nach oben zu rollen */
const openSettingsFromProject = async (page: Page) => {
  await page.locator('[data-testid="header-more-menu-btn"]').dispatchEvent('click');
  await page.locator('[data-testid="header-menu-task-settings"]').click();
};

/**
 * Klickt im Browser und hält die dabei gestarteten Bewegungen an festen Zeitpunkten an.
 * Unabhängig davon, wie schnell der Testrechner Bilder zeichnet.
 */
async function positionsDuring(page: Page, clickSelector: string, watchSelector: string) {
  return page.evaluate(
    async ([click, watch]) => {
      const topOf = () => document.querySelector(watch)!.getBoundingClientRect().top;
      const before = topOf();
      (document.querySelector(click) as HTMLElement).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      const running = document.getAnimations().filter((a) => !(a as any).animationName && !(a as any).transitionProperty);
      const at = (ms: number) => {
        running.forEach((a) => {
          a.pause();
          a.currentTime = ms;
        });
        return topOf();
      };
      const result = { before, start: at(0), middle: at(60), end: at(239.9), count: running.length };
      running.forEach((a) => a.finish());
      return { ...result, after: topOf() };
    },
    [clickSelector, watchSelector]
  );
}

/** Name und Dauer der Fensterbewegung direkt nach einer Aktion. */
const panelMotion = (page: Page, selector: string) =>
  page.evaluate((sel) => {
    const el = document.querySelector(sel);
    const style = el && getComputedStyle(el);
    return style ? `${style.animationName} ${style.animationDuration}` : 'nicht da';
  }, selector);

test.describe('App-Gefühl', () => {
  test.use({ serviceWorkers: 'block' });

  test('Auch wer direkt nach dem Rollen tippt, kommt an dieselbe Stelle zurück', async ({ page }) => {
    await openHome(page);
    await page.getByTestId('bar-projects').click();
    await scrollToAndSettle(page, 60);
    // Rollen und Tippen im selben Augenblick, bevor der Browser das Rollen gemeldet hat
    const card = page.locator('[data-testid="home-project-card-proj-7"]');
    const before = await card.evaluate((el: HTMLElement) => {
      window.scrollTo(0, 300);
      const seen = { y: window.scrollY, top: el.getBoundingClientRect().top };
      el.click();
      return seen;
    });
    expect(before.y).toBeGreaterThan(200);
    await expect(page.getByText('Aufgabe p7 1', { exact: true }).first()).toBeVisible();
    await page.goBack();
    await expect(page.locator('[data-testid="projects-view"]')).toBeVisible();
    // Die Kopfzeile wird beim Rollen kleiner, deshalb zählt der Platz der Karte und nicht die Rollzahl
    const drift = () => card.evaluate((el, top) => Math.abs(el.getBoundingClientRect().top - top), before.top);
    await expect.poll(drift).toBeLessThanOrEqual(1);
    await page.waitForTimeout(600);
    expect(await drift()).toBeLessThanOrEqual(1);
  });

  test('Ansichten beginnen oben, beim Zurückgehen steht man an der alten Stelle', async ({ page }) => {
    await openHome(page);
    // Die Projektliste ist lang genug zum Scrollen, Heute ist dafür oft zu kurz
    await page.getByTestId('bar-projects').click();
    await scrollToAndSettle(page, 60);
    // Playwright rollt vor dem Klick manchmal selbst weiter: es zählt die Stelle beim Antippen
    await page.evaluate(() => {
      document.addEventListener('click', () => ((window as any).tappedAt = window.scrollY), { capture: true, once: true });
    });
    await page.locator('[data-testid="home-project-card-proj-7"]').click();
    const listY = await page.evaluate(() => (window as any).tappedAt as number);
    expect(listY).toBeGreaterThan(0);
    await expect(page.getByText('Aufgabe p7 1', { exact: true }).first()).toBeVisible();
    expect(await scrollY(page)).toBe(0);

    // Zurück-Taste: Projektliste an alter Stelle
    await page.goBack();
    await expect(page.locator('[data-testid="projects-view"]')).toBeVisible();
    await expect.poll(() => scrollY(page)).toBe(listY);
    await page.getByTestId('bar-today').click();
    await waitForHome(page);

    // Projekt erneut geöffnet: wieder oben. Über die Zentrale und zurück: alte Stelle
    await openProject(page, 'proj-7');
    await expect(page.getByText('Aufgabe p7 1', { exact: true }).first()).toBeVisible();
    expect(await scrollY(page)).toBe(0);
    await scrollToAndSettle(page, 420);
    await openSettingsFromProject(page);
    const back = page.getByRole('button', { name: 'Zurück', exact: true });
    await expect(back).toBeInViewport();
    expect(await scrollY(page)).toBe(0);
    await back.click();
    await expect(page.getByText('Aufgabe p7 1', { exact: true }).first()).toBeAttached();
    await expect.poll(() => scrollY(page)).toBe(420);

    // Anderer Bereich im selben Projekt beginnt oben
    await page.getByRole('button', { name: 'Wissen', exact: true }).dispatchEvent('click');
    await expect(page.locator('[data-testid="knowledge-empty"]')).toBeInViewport();
    expect(await scrollY(page)).toBe(0);
  });

  test('Fenster gleiten ein und aus, Zurück-Taste und Schalter gelten weiter', async ({ page }) => {
    await openHome(page);
    await openProject(page, 'proj-7');
    const sheet = page.locator('[data-testid="project-settings-sheet"]');
    const openSettings = async () => {
      await page.locator('button[aria-label="Projekt-Menü"]').click();
      await page.locator('[data-testid="project-settings-btn"]').click();
    };
    const panel = '[data-testid="project-settings-sheet"]';

    await openSettings();
    await expect(sheet).toBeVisible();
    expect(await panelMotion(page, panel)).toBe('bandit-float-in 0.28s');

    // Zurück-Taste schließt mit derselben Bewegung, das Projekt bleibt offen
    const closing = await page.evaluate(async (sel) => {
      window.history.back();
      await new Promise((resolve) => window.addEventListener('popstate', () => setTimeout(resolve, 0), { once: true }));
      const el = document.querySelector(sel);
      return el ? getComputedStyle(el).animationName : 'nicht da';
    }, panel);
    expect(closing).toBe('bandit-float-out');
    await expect(sheet).toHaveCount(0);
    await expect(page.getByText('Aufgabe p7 1', { exact: true }).first()).toBeVisible();

    // Während des Ausblendens nimmt das Fenster keine Tipps mehr an
    await openSettings();
    await expect(sheet).toBeVisible();
    // Beobachter statt fester Wartezeit: auf langsamen Rechnern ist ein Bild länger als das Ausblenden
    const inertAfterClose = await page.evaluate(
      () =>
        new Promise<boolean | null>((resolve) => {
          const observer = new MutationObserver(() => {
            const closingLayer = document.querySelector('[data-modal="closing"]');
            if (!closingLayer) return;
            observer.disconnect();
            resolve(closingLayer.hasAttribute('inert'));
          });
          observer.observe(document.body, { subtree: true, childList: true, attributes: true });
          setTimeout(() => resolve(null), 3000);
          (document.querySelector('[data-testid="project-settings-close-btn"]') as HTMLElement).click();
        })
    );
    expect(inertAfterClose).toBe(true);
    await expect(sheet).toHaveCount(0);

    // Begleiter groß und wieder klein: danach steht nur ein Fenster und ein Sechseck da
    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    const compact = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
    await expect(compact).toBeVisible();
    await page.goBack();
    await expect(compact).toHaveCount(0);
    await expect(page.locator('[data-modal]')).toHaveCount(0);
    await expect(page.locator('button[aria-label="Daumen-Steuerung"]')).toHaveCount(1);
  });

  test('Ohne Animationen erscheinen Fenster und Listen sofort', async ({ page }) => {
    await openHome(page, { organicMotion: false });
    await openProject(page, 'proj-7');
    await page.locator('button[aria-label="Projekt-Menü"]').click();
    await page.locator('[data-testid="project-settings-btn"]').click();
    const sheet = page.locator('[data-testid="project-settings-sheet"]');
    await expect(sheet).toHaveCSS('animation-name', 'none');
    const leftovers = await page.evaluate(async () => {
      (document.querySelector('[data-testid="project-settings-close-btn"]') as HTMLElement).click();
      await new Promise((resolve) => requestAnimationFrame(resolve));
      return document.querySelectorAll('[data-modal]').length;
    });
    expect(leftovers).toBe(0);

    const jump = await positionsDuring(page, '#item-card-p7-t0 .cursor-pointer.select-none', '#item-card-p7-t1');
    expect(jump.count).toBe(0);
    expect(jump.start).toBeGreaterThan(jump.before + 20);
  });

  test('Aufklappen, Abhaken und Löschen verschieben die Liste ohne Sprung', async ({ page }) => {
    await openHome(page);
    await openProject(page, 'proj-7');
    const second = '#item-card-p7-t1';
    const third = '#item-card-p7-t2';
    const title = `${second} .cursor-pointer.select-none`;
    await expect(page.locator(second)).toBeVisible();

    for (const direction of ['Aufklappen', 'Zuklappen']) {
      const move = await positionsDuring(page, title, third);
      const way = move.after - move.before;
      expect(Math.abs(way), `${direction}: Liste bewegt sich`).toBeGreaterThan(20);
      expect(Math.abs(move.start - move.before), `${direction}: beginnt am alten Platz`).toBeLessThanOrEqual(1);
      expect((move.middle - move.before) / way, `${direction}: unterwegs`).toBeGreaterThan(0.2);
      expect((move.middle - move.before) / way, `${direction}: unterwegs`).toBeLessThan(0.95);
      expect(Math.abs(move.end - move.after), `${direction}: endet am neuen Platz`).toBeLessThanOrEqual(1);
    }

    // Abhaken: Die Aufgabe bleibt erst stehen und springt nicht kurz ganz nach oben
    const firstCardId = () =>
      page.evaluate(() => document.querySelector('[id^="item-card-"]')?.id);
    await page.locator(second).getByRole('button', { name: 'Als erledigt markieren' }).first().click();
    expect(await firstCardId()).toBe('item-card-p7-t0');
    await expect
      .poll(() => page.evaluate(() => [...document.querySelectorAll('[id^="item-card-"]')].pop()?.id))
      .toBe('item-card-p7-t1');

    // Löschen: Die nächste Aufgabe rückt weich nach
    await page.locator(third).locator('.cursor-pointer.select-none').click();
    const remove = page.locator(third).getByRole('button', { name: /löschen/i }).last();
    await remove.evaluate((el) => el.setAttribute('data-delete-me', ''));
    await page.waitForTimeout(400);
    const removal = await positionsDuring(page, '[data-delete-me]', '#item-card-p7-t3');
    expect(removal.after).toBeLessThan(removal.before - 40);
    expect(Math.abs(removal.start - removal.before)).toBeLessThanOrEqual(1);

    // Nichts bleibt hängen: feste Höhen oder Beschnitt sind danach wieder weg
    const leftovers = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('[id^="item-card-"], section, section > div')].flatMap((el) => {
          const running = el.getAnimations().filter((a) => a.playState === 'running' && !(a as any).animationName);
          const what = [el.style.overflow && 'Beschnitt', ...running.map((a) => (a as any).transitionProperty || 'Bewegung')];
          return what.filter(Boolean).map((w) => `${el.id || el.tagName}: ${w}`);
        })
      );
    await page.waitForTimeout(400);
    await expect.poll(leftovers, { timeout: 3000 }).toEqual([]);
  });

  test('Bildschirmränder: Inhalt rückt unter die Statusleiste, Ziehen lädt nicht neu', async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride' as any, {
      insets: { top: 47, bottom: 34, left: 0, right: 0 }
    } as any);
    await openHome(page);
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY)).toBe('contain');

    const top = async (selector: string) => (await page.locator(selector).first().boundingBox())!.y;
    expect(await top('[data-testid="home-zentrale-btn"]')).toBeGreaterThanOrEqual(47);
    const bar = (await page.locator('[data-testid="bottom-bar"]').boundingBox())!;
    expect(bar.y + bar.height).toBeLessThanOrEqual(844);
    const tools = (await page.locator('[data-testid="bar-tools"]').boundingBox())!;
    expect(tools.y + tools.height).toBeLessThanOrEqual(844 - 34);

    await openProject(page, 'proj-7');
    await expect(page.locator('button[aria-label="Projekt-Menü"]')).toBeVisible();
    expect(await top('button[aria-label="Projekt-Menü"]')).toBeGreaterThanOrEqual(47);
    const hex = (await page.locator('button[aria-label="Daumen-Steuerung"]').boundingBox())!;
    expect(hex.y + hex.height).toBeLessThanOrEqual(844 - 34);

    // Kopfzeile bleibt beim Scrollen unter der Statusleiste stehen
    await page.evaluate(() => window.scrollTo(0, 600));
    await expect(page.locator('[data-testid="page-header"]')).toHaveAttribute('data-compact', 'true');
    expect(await top('button[aria-label="Projekt-Menü"]')).toBeGreaterThanOrEqual(47);
  });

  test('Große Aufgabe im Projekt lässt sich mit dem Finger durchblättern', async ({ page }) => {
    await openHome(page, { nowStageEnabled: true });
    await page.getByTestId('bar-projects').click();
    await page.locator('[data-testid="home-project-card-proj-7"]').click();
    const card = page.getByTestId('now-stage-swipe');
    const counter = page.getByTestId('now-stage-counter');
    await expect(counter).toHaveText(/^1 \/ /);
    const total = Number((await counter.textContent())!.split('/')[1]);
    expect(total).toBeGreaterThan(2);

    const cdp = await page.context().newCDPSession(page);
    const finger = async (from: { x: number; y: number }, dx: number, dy: number) => {
      const at = (p: number) => [{ x: from.x + dx * p, y: from.y + dy * p }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
      for (let i = 1; i <= 4; i += 1) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i / 4) });
        await page.waitForTimeout(16);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const middle = async (testId: string) => {
      const box = (await page.getByTestId(testId).boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const resting = () => expect.poll(() => card.evaluate((el: HTMLElement) => el.style.transform)).toBe('');

    await finger(await middle('now-stage-swipe'), -150, 6);
    await expect(counter).toHaveText(`2 / ${total}`);
    await resting();
    await finger(await middle('now-stage-swipe'), 150, -6);
    await expect(counter).toHaveText(`1 / ${total}`);
    await resting();

    // Zu kurz gewischt: die Karte rutscht zurück. Auf einem Knopf angefangen: er wird nicht mitgedrückt
    await finger(await middle('now-stage-swipe'), -35, 0);
    await resting();
    await expect(counter).toHaveText(`1 / ${total}`);
    await finger(await middle('now-stage-next'), -120, 0);
    await expect(counter).toHaveText(`2 / ${total}`);
    await resting();
    await page.waitForTimeout(300);
    await expect(counter).toHaveText(`2 / ${total}`);
    await page.getByTestId('now-stage-next').tap();
    await expect(counter).toHaveText(`3 / ${total}`);

    // Rauf und runter rollt weiter die Seite
    await page.getByTestId('now-stage-toggle-list').tap();
    await finger(await middle('now-stage-swipe'), 4, -160);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50);
    await expect(counter).toHaveText(`3 / ${total}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
});

test('Schriften liegen in der App und sind auch ohne Internet da', async ({ page, context }) => {
  const foreign: string[] = [];
  page.on('request', (req) => {
    if (/fonts\.(googleapis|gstatic)\.com/.test(req.url())) foreign.push(req.url());
  });
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('[data-testid="home-screen-view"]')).toBeAttached();
  const loaded = await page.evaluate(async () => {
    const inter = await document.fonts.load('600 16px Inter', 'Anhänger');
    const mono = await document.fonts.load("500 16px 'JetBrains Mono'", '12:30');
    return [inter.length, mono.length];
  });
  expect(loaded[0]).toBeGreaterThan(0);
  expect(loaded[1]).toBeGreaterThan(0);
  expect(foreign).toEqual([]);
  await context.setOffline(false);
});
