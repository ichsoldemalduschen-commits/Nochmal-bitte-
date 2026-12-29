import { expect, Page, test } from '@playwright/test';
import { MONDAY, noOverflow, openSettings, start, STATE_KEY, store } from './helpers';
import { baueStand, pruefeAdresse, wendeAn } from '../src/services/wandtablet';

/** Verbindung zum Wandtablet: was hinausgeht, was zurückkommt, und die Karte selbst. */

const URL_OK = 'https://haus.example/api/webhook/0123456789abcdef0123456789abcdef';
const KARTE = 'home-assistant/gisela/gisela-karte.js';

test.describe('Wandtablet: Logik', () => {
  test('Übernimmt jede Änderung genau einmal, Unbekanntes schadet nicht', () => {
    const task = (id: string) => ({ id, title: id, completed: false });
    const projects: any[] = [
      { id: 'a', name: 'A', domain: 'private', tasks: [task('t1')], cart: [{ id: 'c1', title: 'Milch', completed: false }] },
      { id: 'b', name: 'B', domain: 'work', tasks: [], cart: [] }
    ];
    const incoming = [
      { id: '1', art: 'aufgabe_erledigt', ziel: 't1', zeit: '2026-12-28T10:00:00+00:00' },
      { id: '2', art: 'einkauf_gekauft', ziel: 'c1' },
      { id: '3', art: 'einkauf_neu', titel: '2x Brot, Eier', projekt: 'b' },
      { id: '4', art: 'aufgabe_neu', titel: 'Reifen' },
      { id: '5', art: 'aufgabe_neu', titel: 'Kabel', projekt: 'b' },
      { id: '6', art: 'gibt_es_nicht' }
    ];
    const once = wendeAn({ projects, inbox: [], seen: [] }, incoming, 'jetzt');
    expect(once.count).toBe(5);
    expect(once.projects[0].tasks[0]).toMatchObject({ completed: true, completedAt: '2026-12-28T10:00:00.000Z' });
    expect(once.projects[0].cart[0].completed).toBe(true);
    expect(once.projects[1].cart.map((c) => c.title)).toEqual(['Brot', 'Eier']);
    expect(once.projects[1].tasks[0]).toMatchObject({ title: 'Kabel', aiTouched: false });
    expect(once.inbox.map((i) => i.text)).toEqual(['Reifen']);
    const twice = wendeAn(once, incoming, 'später');
    expect(twice.count).toBe(0);
    expect(twice.projects).toEqual(once.projects);
    expect(twice.seen).toEqual(['1', '2', '3', '4', '5', '6']);
  });

  test('Privates bleibt auf dem Handy, die Adresse wird geprüft', () => {
    const block = (id: string, title: string, extra = {}) => ({
      id, weekday: 'mon', startTime: '10:00', endTime: '11:00', title, enabled: true, updatedAt: '', ...extra
    });
    const projects: any[] = [{
      id: 'a', name: 'A', domain: 'private', cart: [],
      tasks: [{ id: 't', title: 'Hecke', completed: false, description: 'GEHEIM-TEXT', reminderAt: '', customMeta: {} }],
      knowledge: [{ id: 'k', title: 'GEHEIM-WISSEN', content: '' }]
    }];
    const out = JSON.stringify(
      baueStand(projects, [block('1', 'Werkstatt'), block('2', 'GEHEIM-ARZT', { isPrivate: true })] as any, [], new Date(2026, 11, 28, 9))
    );
    expect(out).toContain('Hecke');
    expect(out).not.toContain('GEHEIM');
    expect(pruefeAdresse(URL_OK)).toBeNull();
    expect(pruefeAdresse(URL_OK.replace('https', 'http'))).toContain('https');
    expect(pruefeAdresse('https://haus.example/lovelace')).toBeTruthy();
    expect(pruefeAdresse('haus')).toBeTruthy();
  });
});

test.describe('Wandtablet: App', () => {
  test.use({ serviceWorkers: 'block' });

  test('Schickt den Stand, holt Änderungen ab und quittiert sie', async ({ page }) => {
    const sent: any[] = [];
    let pending: any[] = [{ id: 'x1', art: 'aufgabe_neu', titel: 'Vom Tablet notiert', projekt: 'proj-a' }];
    await page.route('https://haus.example/**', async (route) => {
      const body = JSON.parse(route.request().postData() || '{}');
      sent.push(body);
      pending = pending.filter((a) => !(body.quittung || []).includes(a.id));
      await route.fulfill({ json: { ok: true, v: 1, aenderungen: pending }, headers: { 'access-control-allow-origin': '*' } });
    });
    await start(page, MONDAY);
    await openSettings(page);
    await page.getByTestId('settings-connections').click();
    await page.getByTestId('toggle-smart-home').click();
    await page.getByTestId('input-wall-tablet').fill('https://haus.example/falsch');
    await page.getByTestId('btn-check-wall-tablet').click();
    await expect(page.getByTestId('wall-tablet-status')).toContainText('ganze Adresse');
    expect(sent).toHaveLength(0);
    await page.getByTestId('input-wall-tablet').fill(URL_OK);
    await page.getByTestId('btn-check-wall-tablet').click();
    await expect(page.getByTestId('wall-tablet-status')).toContainText('Verbunden');
    await noOverflow(page);

    const titles = async () =>
      (await store(page, STATE_KEY)).projects.find((p: any) => p.id === 'proj-a').tasks.filter((t: any) => t.title === 'Vom Tablet notiert').length;
    await expect.poll(titles).toBe(1);
    // Die nächste Übersicht enthält die Aufgabe und bestätigt sie
    await page.clock.runFor(4000).catch(() => {});
    await expect.poll(() => sent.some((b) => b.quittung?.includes('x1') && b.stand?.aufgaben.some((a: any) => a.titel === 'Vom Tablet notiert')), { timeout: 15000 }).toBe(true);
    expect(pending).toEqual([]);
    expect(await titles()).toBe(1);

    // Smart Home aus heißt: nichts geht mehr hinaus
    await page.getByTestId('toggle-smart-home').click();
    await page.waitForTimeout(500);
    const before = sent.length;
    await page.reload();
    await expect(page.getByTestId('today-panel')).toBeVisible();
    await page.waitForTimeout(4000);
    expect(sent).toHaveLength(before);
  });
});

const ANSICHT = {
  zeit: '2026-12-28T08:30:00Z',
  tage: [{ datum: '2026-12-28', plan: [
    { id: 'b1', von: '07:00', bis: '09:00', titel: 'Frühstück und Kinder' },
    { id: 'b2', von: '10:00', bis: '13:00', titel: 'Werkstatt' },
    { id: 'b3', von: '15:00', bis: '16:30', titel: 'Wocheneinkauf' }
  ] }],
  projekte: [{ id: 'p1', name: 'Alltag' }, { id: 'p2', name: 'Garten' }, { id: 'p3', name: 'Foodtruck' }, { id: 'p4', name: 'Werkstatt' }],
  listen: [{ id: 'week', name: 'Wocheneinkauf' }, { id: 'p3', name: 'Foodtruck' }],
  aufgaben: [
    { id: 't1', projekt: 'p1', titel: 'Müll rausbringen', heute: true, erledigt: true },
    { id: 't2', projekt: 'p2', titel: 'Hecke schneiden', heute: true, erledigt: false },
    { id: 't3', projekt: 'p3', titel: 'Kühlung prüfen', heute: true, erledigt: false },
    { id: 't4', projekt: 'p2', titel: 'Zaun streichen', heute: false, erledigt: false }
  ],
  einkauf: ['Milch', 'Brot', 'Äpfel', 'Kaffee', 'Spülmittel'].map((titel, i) => ({ id: `c${i}`, liste: 'week', titel, menge: i ? '1x' : '2x', erledigt: false })),
  wartend: 1
};

/** Seite mit der echten Karte und einem nachgebauten Home Assistant */
async function karte(page: Page, breite: number, hoehe: number, config = {}) {
  await page.setViewportSize({ width: breite, height: hoehe });
  await page.clock.setFixedTime(new Date(2026, 11, 28, 10, 40));
  await page.route('**/karte.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0;background:#14171D">' }));
  await page.goto('./karte.html');
  await page.addScriptTag({ path: KARTE });
  await page.evaluate(([ansicht, conf]) => {
    const w = window as any;
    w.rufe = [];
    const k: any = document.createElement('gisela-karte');
    k.setConfig({ type: 'custom:gisela-karte', ...(conf as object) });
    document.body.append(k);
    k.hass = {
      connection: { subscribeMessage: async (cb: any) => { w.schicken = cb; cb(ansicht); return () => {}; } },
      callWS: async (m: any) => { w.rufe.push(m); return m.type === 'gisela/frage' ? { antwort: 'Es fehlt: Milch, Brot und <b>Äpfel</b>.', gespraech: 'g1' } : null; }
    };
  }, [ANSICHT, config] as const);
}
const rufe = (page: Page) => page.evaluate(() => (window as any).rufe);

test.describe('Wandtablet: Karte', () => {
  for (const [breite, hoehe] of [[1280, 800], [1024, 600], [1920, 1080]]) {
    test(`Passt ohne Scrollen auf ${breite} × ${hoehe}`, async ({ page }) => {
      await karte(page, breite, hoehe);
      for (const seite of ['Heute', 'Einkauf', 'Projekte']) {
        await page.locator('nav').getByRole('button', { name: seite }).click();
        const zu = await page.evaluate(() => {
          const d = document.documentElement;
          const r = document.querySelector('gisela-karte')!.shadowRoot!;
          const klein = [...r.querySelectorAll('button, input')].filter((b) => (b as HTMLElement).offsetParent).map((b) => Math.min(b.getBoundingClientRect().height, b.getBoundingClientRect().width)).filter((x) => x < 44);
          const unten = Math.max(...[...r.querySelectorAll('form')].map((f) => f.getBoundingClientRect().bottom));
          return { h: d.scrollHeight - d.clientHeight, w: d.scrollWidth - d.clientWidth, klein, passt: unten <= innerHeight };
        });
        expect(zu).toEqual({ h: 0, w: 0, klein: [], passt: true });
      }
    });
  }

  test('Abhaken, aufschreiben, fragen; Getipptes übersteht eine Aktualisierung', async ({ page }) => {
    await karte(page, 1280, 800);
    await expect(page.locator('.p.jetzt')).toContainText('Werkstatt');
    await page.getByRole('button', { name: 'Hecke schneiden' }).click();
    await page.getByRole('button', { name: 'Müll rausbringen' }).click();
    await page.locator('nav').getByRole('button', { name: 'Einkauf' }).click();
    await page.getByLabel('Was fehlt?').fill('Butter');
    await page.evaluate((a) => (window as any).schicken({ ...a, wartend: 2 }), ANSICHT);
    await expect(page.getByText('2 Änderungen warten auf die App')).toBeVisible();
    await page.getByLabel('Was fehlt?').press('Enter');
    await page.locator('nav').getByRole('button', { name: 'Projekte' }).click();
    await page.getByRole('button', { name: /^Garten/ }).click();
    await page.getByLabel('Neue Aufgabe').fill('Rasen mähen');
    await page.getByLabel('Hinzufügen').click();
    await page.getByRole('button', { name: 'Was fehlt im Einkauf?' }).click();
    // Text aus Antworten wird nie als Seite gedeutet
    await expect(page.locator('#sie')).toHaveText('Es fehlt: Milch, Brot und <b>Äpfel</b>.');
    expect(await rufe(page)).toEqual([
      { type: 'gisela/aendern', art: 'aufgabe_erledigt', ziel: 't2' },
      { type: 'gisela/aendern', art: 'aufgabe_offen', ziel: 't1' },
      { type: 'gisela/aendern', art: 'einkauf_neu', titel: 'Butter', projekt: 'week' },
      { type: 'gisela/aendern', art: 'aufgabe_neu', titel: 'Rasen mähen', projekt: 'p2' },
      { type: 'gisela/frage', text: 'Was fehlt im Einkauf?', gespraech: null }
    ]);
  });

  test('Eigene Seiten und Vorschläge, auch schmal', async ({ page }) => {
    await karte(page, 390, 844, { seiten: ['einkauf', 'heute'], start: 'heute', vorschlaege: ['Licht aus'] });
    await expect(page.locator('nav button')).toHaveText([/Einkauf/, /Heute/]);
    await expect(page.locator('nav [aria-current]')).toContainText('Heute');
    await expect(page.locator('#vor button')).toHaveText(['Licht aus']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});
