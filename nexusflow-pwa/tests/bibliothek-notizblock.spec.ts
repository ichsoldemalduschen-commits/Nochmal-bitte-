import { test, expect, Page } from '@playwright/test';
import { block, MONDAY, noOverflow, start, STATE_KEY, store, task } from './helpers';
import { haengeAn, leseNotizWunsch } from '../src/services/notizblock';
import { sammleBibliothek, sucheBibliothek } from '../src/services/masse';
import { leseSeite } from '../src/services/oeffnen';

/** Bibliothek, Notizblock und die nächsten Tage auf der Startseite. Alle Werte sind erfunden. */
const stage1 = (page: Page) => page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
const say = async (page: Page, text: string) => {
  await page.locator('button[aria-label="Daumen-Steuerung"]').click();
  const input = stage1(page).locator('input[placeholder*="Befehl oder Notiz"]');
  await input.fill(text);
  await input.press('Enter');
};
const wissen = (id: string, title: string, content: string) => ({
  id, title, content, kind: 'info', lastModified: '', changeReason: '', source: '', aiTouched: false, customMeta: {}
});
const pad = async (page: Page) => (await store(page, STATE_KEY)).notepad;

test('Regeln: Seiten und Notizblock per Sprache, Suche in der Bibliothek', () => {
  expect(['Öffne die Bibliothek', 'Notizblock', 'Zeig mir meine Projekte', 'geh zum Heist', 'Notizen zum Ofen'].map(leseSeite))
    .toEqual(['library', 'notes', 'projects', 'home', null]);
  expect(leseNotizWunsch('Schreib auf den Notizblock: Mehl bestellen')).toEqual({ reiter: 'arbeit', text: 'Mehl bestellen' });
  expect(leseNotizWunsch('Notier mal auf den privaten Notizblock Zahnarzt anrufen')).toEqual({ reiter: 'privat', text: 'Zahnarzt anrufen' });
  expect(leseNotizWunsch('Notizblock öffnen')).toBeNull();
  expect(haengeAn('Eins\n', 'zwei')).toBe('Eins\nZwei');
  const projects: any[] = [
    { id: 'a', name: 'Anhänger', knowledge: [wissen('1', 'Regal', 'Breite: 111 cm'), wissen('2', 'Ablauf', 'Erst putzen')] },
    { id: 'b', name: 'Garten', knowledge: [wissen('3', 'Hochbeet', 'Höhe: 77 cm')] }
  ];
  expect(sammleBibliothek(projects).map((e) => e.name)).toEqual(['Hochbeet', 'Regal']);
  expect(sucheBibliothek(sammleBibliothek(projects, true), 'putzen').map((e) => e.name)).toEqual(['Ablauf']);
  expect(sucheBibliothek(sammleBibliothek(projects), 'garten 77').map((e) => e.name)).toEqual(['Hochbeet']);
});

test.describe('Bibliothek, Notizblock und nächste Tage', () => {
  test.use({ serviceWorkers: 'block' });

  test('Bibliothek: suchen, eintragen, ändern, über Projekte hinweg', async ({ page }) => {
    await start(page, MONDAY);
    const state = await store(page, STATE_KEY);
    await page.goto('./manifest.webmanifest');
    const add: Record<string, any[]> = {
      'proj-a': [wissen('k1', 'Klapptisch', 'Maße:\n• Breite: 111 cm\n• Höhe: 77 cm\n\nLiegt hinten.'), wissen('k2', 'Ablauf Aufbau', 'Erst Stützen, dann Strom.')],
      'proj-b': [wissen('k3', 'Kellerregal', 'Tiefe: 33 cm')]
    };
    await store(page, STATE_KEY, { ...state, projects: state.projects.map((p: any) => ({ ...p, knowledge: add[p.id] })) });
    await page.goto('./');
    await page.getByTestId('bar-tools').click();
    await page.getByTestId('appdeck-tile-library').click();
    const entries = page.getByTestId('library-entry');
    await expect(entries).toHaveCount(2);
    await noOverflow(page);
    await entries.filter({ hasText: 'Klapptisch' }).getByRole('button').first().click();
    await expect(entries.filter({ hasText: 'Klapptisch' })).toContainText('Liegt hinten.');

    await page.getByTestId('library-only-measures').click();
    await expect(entries).toHaveCount(3);
    await page.getByTestId('library-search').fill('strom');
    await expect(entries).toHaveCount(1);
    await page.getByTestId('library-search').fill('');
    await page.getByTestId('library-project-proj-b').click();
    await expect(entries).toHaveCount(1);
    await page.getByTestId('library-project-proj-b').click();

    // Ändern schreibt in denselben Eintrag
    await page.getByTestId('library-edit').click();
    await page.getByTestId('library-value-0').fill('120');
    await noOverflow(page);
    await page.getByTestId('library-save').click();
    await expect.poll(async () => (await store(page, STATE_KEY)).projects[0].knowledge[0].content)
      .toBe('Maße:\n• Breite: 120 cm\n• Höhe: 77 cm\n\nLiegt hinten.');

    await page.getByTestId('library-add').click();
    await page.getByTestId('library-name').fill('Kiste');
    await page.getByTestId('library-value-0').fill('40');
    await page.getByTestId('library-save').click();
    await expect(entries.filter({ hasText: 'Kiste' })).toContainText('Breite 40 cm');
    await expect.poll(async () => (await store(page, STATE_KEY)).projects[0].knowledge[0].title).toBe('Kiste');
  });

  test('Notizblock: speichert von selbst, zwei Reiter, leeren mit Rückgängig, per Sprache', async ({ page }) => {
    await start(page, MONDAY);
    await page.getByTestId('bar-notes').click();
    const sheet = page.getByTestId('notepad-text');
    await sheet.fill('Erste Zeile\nZweite Zeile');
    await expect.poll(async () => (await pad(page))?.arbeit).toBe('Erste Zeile\nZweite Zeile');
    await page.getByTestId('notepad-tab-privat').click();
    await expect(sheet).toHaveValue('');
    await sheet.fill('Nur für mich');
    // Sofort weg: Der Text ist trotzdem gespeichert
    await page.getByTestId('bar-today').click();
    await page.goto('./');
    await page.getByTestId('bar-notes').click();
    await expect(sheet).toHaveValue('Erste Zeile\nZweite Zeile');
    await page.getByTestId('notepad-tab-privat').click();
    await expect(sheet).toHaveValue('Nur für mich');
    await page.getByTestId('notepad-tab-arbeit').click();
    await noOverflow(page);
    for (const id of ['notepad-clear', 'notepad-sort', 'notepad-tab-arbeit', 'bar-notes', 'bar-today', 'bar-cart']) {
      const box = (await page.getByTestId(id).boundingBox())!;
      expect(Math.min(box.width, box.height), id).toBeGreaterThanOrEqual(44);
    }
    await page.getByTestId('notepad-clear').click();
    await expect(sheet).toHaveValue('');
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(sheet).toHaveValue('Erste Zeile\nZweite Zeile');

    await page.getByTestId('notepad-sort').click();
    await expect.poll(async () => (await store(page, STATE_KEY)).inbox.length).toBe(1);
    await expect(sheet).toHaveValue('Erste Zeile\nZweite Zeile');
    await say(page, 'Schreib auf den Notizblock: Hefe holen');
    await expect(stage1(page)).toContainText('Steht auf dem Notizblock');
    await expect.poll(async () => (await pad(page)).arbeit).toBe('Erste Zeile\nZweite Zeile\nHefe holen');
  });

  test('Notizblock: gesprochene Sätze kommen als Zeilen dazu', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as any;
      w.SpeechRecognition = w.webkitSpeechRecognition = class {
        start() {
          w.__rec = this;
        }
        stop() {}
        abort() {}
      };
      w.__say = (text: string) => {
        const result: any = [{ transcript: text }];
        result.isFinal = true;
        const rec = w.__rec;
        rec.onresult({ results: [result] });
        rec.onend();
      };
    });
    await start(page, MONDAY);
    await page.getByTestId('bar-notes').click();
    await page.getByTestId('notepad-dictate').click();
    await page.evaluate(() => (window as any).__say('erster Gedanke'));
    await page.clock.runFor(500);
    await page.evaluate(() => (window as any).__say('zweiter Gedanke'));
    await expect(page.getByTestId('notepad-text')).toHaveValue('Erster Gedanke\nZweiter Gedanke');
    await page.getByTestId('notepad-dictate').click();
    await expect(page.getByTestId('notepad-dictate')).toHaveText('Sprechen');
  });

  test('Startseite: Morgen und Übermorgen hinter heute, dort direkt ändern', async ({ page }) => {
    const reminder = new Date(2026, 11, 15, 9, 0).toISOString();
    await start(page, MONDAY, {
      weeklyPlanBlocks: [
        block('b-mo', 'mon', '09:00', '17:00', 'Werkstatt'),
        block('b-di', 'tue', '08:00', '12:00', 'Lieferung')
      ]
    });
    const state = await store(page, STATE_KEY);
    await page.goto('./manifest.webmanifest');
    await store(page, STATE_KEY, {
      ...state,
      projects: state.projects.map((p: any, i: number) => (i ? p : { ...p, tasks: [...p.tasks, task('t9', 'Pfand abgeben', { reminderAt: reminder })] }))
    });
    await page.goto('./');
    const tomorrow = page.getByTestId('today-ahead-2026-12-15');
    await expect(page.getByTestId('today-card-b-mo')).toBeInViewport({ ratio: 0.8 });
    await expect(tomorrow).toContainText('Morgen, Dienstag, 15.12.');
    await expect(tomorrow).toContainText('Pfand abgeben');
    await expect(page.getByTestId('today-ahead-2026-12-16')).toContainText('Nichts Festes');
    await tomorrow.scrollIntoViewIfNeeded();
    await tomorrow.getByTestId('week-day-entry').click();
    await tomorrow.getByTestId('week-entry-skip').click();
    await expect(tomorrow).not.toContainText('Lieferung');
    // Heute springt dabei nicht wieder nach vorn
    await expect(tomorrow).toBeInViewport({ ratio: 0.8 });
    await noOverflow(page);
    expect((await store(page, STATE_KEY)).weekChanges).toHaveLength(1);
  });

  test('„Öffne die Bibliothek“ geht ohne KI', async ({ page }) => {
    await start(page, MONDAY);
    await say(page, 'Öffne die Bibliothek');
    await expect(page.getByTestId('library-view')).toBeVisible();
  });
});
