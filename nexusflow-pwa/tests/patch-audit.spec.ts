import { test, expect } from '@playwright/test';
import { moveAllDayEvent } from '../src/services/calendarLink';
import { ergaenzeWissen, leseMasse } from '../src/services/masse';
import { wendeAn } from '../src/services/wandtablet';
import { MONDAY, openProject, start, STATE_KEY, store } from './helpers';

/** Fehler aus der Durchsicht des Patches. Alle Werte sind erfunden. */
test.describe('Durchsicht: Logik', () => {
  test('Ein Ablauf behält seine Reihenfolge, wenn Gisela etwas ergänzt', () => {
    const ablauf = '1. Mehl sieben\n2. Teig: 250 g abwiegen\n3. Ofen: 300 °C vorheizen\n4. Backen';
    expect(leseMasse(ablauf).masse).toEqual([]);
    expect(ergaenzeWissen(ablauf, '5. Abkühlen lassen')).toBe(`${ablauf}\n\n5. Abkühlen lassen`);
  });

  test('Ein geändertes Maß steht an seinem alten Platz, zweimal „Breite“ bleibt unangetastet', () => {
    const text = 'Vorne links\nMaße:\n• Breite: 60 cm\nliegt im Regal\n• Höhe: 90 cm\nEnde';
    expect(ergaenzeWissen(text, 'Breite: 64 cm')).toBe(text.replace('60 cm', '64 cm'));
    const zwei = 'Tisch\nBreite: 60 cm\nRegal\nBreite: 80 cm';
    const neu = ergaenzeWissen(zwei, 'Breite: 99 cm');
    expect(neu).toContain('Breite: 60 cm');
    expect(neu).toContain('Breite: 80 cm');
    expect(neu).toContain('Breite: 99 cm');
  });

  test('Ein ganztägiger Termin bleibt ganztägig und gleich lang', () => {
    const urlaub = { startIso: '2026-12-28', endIso: '2026-12-31' };
    expect(moveAllDayEvent(urlaub, 'Urlaub', '2027-03-27')).toEqual({
      summary: 'Urlaub', startIso: '2027-03-27', endIso: '2027-03-30', allDay: true
    });
    expect(moveAllDayEvent(urlaub, 'Frei')).toMatchObject({ startIso: '2026-12-28', endIso: '2026-12-31' });
  });

  test('Das Handy meldet nur, was sich vom Tablet wirklich geändert hat', () => {
    const projects: any[] = [{ id: 'a', name: 'A', domain: 'work', tasks: [{ id: 't', title: 'T', completed: true }], cart: [] }];
    const out = wendeAn({ projects, inbox: [], seen: [] }, [
      { id: '1', art: 'aufgabe_erledigt', ziel: 't' },
      { id: '2', art: 'einkauf_gekauft', ziel: 'gibt-es-nicht' }
    ], 'jetzt');
    expect(out.count).toBe(0);
    expect(out.seen).toEqual(['1', '2']);
  });
});

test.describe('Durchsicht: App', () => {
  test.use({ serviceWorkers: 'block' });

  test('Notizblock: privat Diktiertes bleibt privat, auch wenn man vorher den Reiter wechselt oder geht', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.enumerateDevices = async () => [];
      navigator.mediaDevices.getUserMedia = async () => {
        const ctx = new AudioContext();
        const out = ctx.createMediaStreamDestination();
        const tone = ctx.createOscillator();
        tone.connect(out);
        tone.start();
        return out.stream;
      };
    });
    await start(page, MONDAY, { userApiKey: 'test-schluessel', prefs: { headsetMicEnabled: true } });
    let nr = 0;
    let release = () => {};
    await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
      nr += 1;
      await new Promise<void>((resolve) => (release = resolve));
      await route.fulfill({ json: { candidates: [{ content: { parts: [{ text: `Privater Gedanke ${nr}` }] } }] } });
    });
    const pad = async () => (await store(page, STATE_KEY)).notepad;
    const dictatePrivately = async (leave: string) => {
      await page.getByTestId('notepad-tab-privat').click();
      await page.getByTestId('notepad-dictate').click();
      await expect(page.getByTestId('notepad-dictate')).toHaveText('Fertig');
      await page.clock.runFor(1500);
      await page.waitForTimeout(700);
      const before = nr;
      await page.getByTestId(leave).click();
      await expect.poll(() => nr).toBe(before + 1);
    };
    await page.getByTestId('bar-notes').click();
    await dictatePrivately('notepad-tab-arbeit');
    release();
    await expect.poll(async () => { await page.clock.runFor(600); return (await pad())?.privat; }).toBe('Privater Gedanke 1');
    expect((await pad()).arbeit).toBe('');

    // Seite verlassen, zurückkommen und weiterschreiben, während die Aufnahme noch umgeschrieben wird
    await dictatePrivately('bar-cart');
    await page.getByTestId('bar-notes').click();
    await page.getByTestId('notepad-text').fill('Neu getippt');
    await page.getByTestId('notepad-text').blur();
    release();
    await expect.poll(async () => { await page.clock.runFor(600); return (await pad()).privat; }).toBe('Privater Gedanke 1\nPrivater Gedanke 2');
    expect((await pad()).arbeit).toBe('Neu getippt');
  });

  test('Verkaufs-Klicker zählt je Projekt für sich', async ({ page }) => {
    await start(page, MONDAY);
    const state = await store(page, STATE_KEY);
    await page.goto('./manifest.webmanifest');
    await store(page, STATE_KEY, {
      ...state,
      projects: state.projects.map((p: any) => ({ ...p, enabledPlugins: ['pos-tap-clicker'] }))
    });
    const ids = state.projects.filter((p: any) => !p.archived).map((p: any) => p.id).slice(0, 2);
    expect(ids).toHaveLength(2);
    const open = async (id: string) => {
      await page.goto('./');
      await openProject(page, id);
      await page.locator('button:has-text("Extras")').first().click();
      await expect(page.locator('[aria-label="POS Pizza-Slots"]')).toBeVisible();
    };
    await open(ids[0]);
    await page.locator('[data-testid^="pos-slot-"]').first().locator('button[aria-label$="plus"]').click();
    await expect(page.getByTestId('pos-sum')).toContainText('1 Pizza');
    await page.waitForTimeout(200);
    await open(ids[1]);
    await page.waitForTimeout(200);
    await expect(page.getByTestId('pos-sum')).toContainText('0 Pizzen');
    await open(ids[0]);
    await expect(page.getByTestId('pos-sum')).toContainText('1 Pizza');
  });
});
