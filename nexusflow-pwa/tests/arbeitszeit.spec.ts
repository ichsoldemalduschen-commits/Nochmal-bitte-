import { test, expect, Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { MONDAY, block, noOverflow, start, store } from './helpers';

/** Arbeitszeit: Kommen, Pause, Gehen, nachtragen und der Monat auf einen Blick. */
const WORK_KEY = 'banditos_work_times_v1';

async function openWorkTime(page: Page) {
  await page.getByTestId('bar-tools').click();
  await page.getByTestId('appdeck-tile-worktime').click();
  await expect(page.getByTestId('worktime-view')).toBeVisible();
}

test.describe('Arbeitszeit', () => {
  test('Kommen, Pause, Gehen: der Monat zählt nur die Arbeit', async ({ page }) => {
    await start(page, MONDAY);
    await openWorkTime(page);
    await expect(page.getByTestId('worktime-empty')).toBeVisible();
    await noOverflow(page);

    await page.getByTestId('worktime-project-proj-a').click();
    await page.getByTestId('worktime-start').click();
    const status = page.getByTestId('worktime-status');
    await expect(status).toContainText('Läuft · Anhänger');
    await expect(status).toContainText('seit 10:00 Uhr');

    await page.clock.fastForward('02:00:00');
    await page.getByTestId('worktime-pause').click();
    await expect(status).toContainText('Pause · Anhänger');
    await page.clock.fastForward('00:30:00');
    await page.getByTestId('worktime-pause').click();
    await page.clock.fastForward('01:30:00');
    await page.getByTestId('worktime-stop').click();

    await expect(page.getByTestId('worktime-start')).toBeVisible();
    await expect(page.getByTestId('worktime-total')).toHaveText('3:30 Std.');
    await expect(page.getByTestId('worktime-days')).toHaveText('an 1 Tag');
    await expect(page.getByTestId('worktime-month')).toContainText('10:00–14:00 · Pause 30 Min.');

    await expect
      .poll(async () => {
        const rows = (await store(page, WORK_KEY)) || [];
        return rows.map((r: any) => [r.projectId, r.pauseMinutes, Boolean(r.end)]);
      })
      .toEqual([['proj-a', 30, true]]);
  });

  test('Nachtragen über Mitternacht, ändern, blättern und als Tabelle speichern', async ({ page }) => {
    await start(page, MONDAY);
    await openWorkTime(page);

    await page.getByTestId('worktime-add').click();
    const form = page.getByTestId('worktime-form');
    await form.getByTestId('worktime-form-project').selectOption('proj-b');
    await form.getByTestId('worktime-form-date').fill('2026-11-30');
    await form.getByTestId('worktime-form-from').fill('22:00');
    await form.getByTestId('worktime-form-to').fill('06:00');
    await form.getByTestId('worktime-form-pause').fill('30');
    await form.getByTestId('worktime-form-save').click();

    // Springt in den Monat der nachgetragenen Zeit
    await expect(page.getByTestId('worktime-month-label')).toHaveText('November 2026');
    await expect(page.getByTestId('worktime-total')).toHaveText('7:30 Std.');
    await page.getByTestId('worktime-next').click();
    await expect(page.getByTestId('worktime-month-label')).toHaveText('Dezember 2026');
    await expect(page.getByTestId('worktime-empty')).toBeVisible();
    await expect(page.getByTestId('worktime-next')).toBeDisabled();
    await page.getByTestId('worktime-prev').click();

    // Ändern: zu lange Pause wird abgelehnt
    await page.locator('[data-testid^="worktime-entry-"]').first().click();
    await expect(form).toContainText('Zeit ändern');
    await form.getByTestId('worktime-form-pause').fill('600');
    await form.getByTestId('worktime-form-save').click();
    await expect(page.getByTestId('worktime-form-error')).toContainText('länger als die Arbeitszeit');
    await form.getByTestId('worktime-form-pause').fill('0');
    await form.getByTestId('worktime-form-save').click();
    await expect(page.getByTestId('worktime-total')).toHaveText('8:00 Std.');

    const download = page.waitForEvent('download');
    await page.getByTestId('worktime-export').click();
    const file = await download;
    expect(file.suggestedFilename()).toContain('arbeitszeit-2026-11');
    const text = readFileSync(await file.path(), 'utf8');
    expect(text).toContain('Datum;Projekt;Kommen;Gehen;Pause (Min.);Stunden;Notiz');
    expect(text).toContain('30.11.2026;Zuhause;22:00;06:00;0;8,00;');
    expect(text).toContain('Summe;;;;;8,00;');

    // Löschen
    await page.locator('[data-testid^="worktime-entry-"]').first().click();
    await form.getByTestId('worktime-form-delete').click();
    await expect(page.getByTestId('worktime-empty')).toBeVisible();
  });

  test('Heute bietet Kommen an, wenn laut Woche ein erfasstes Projekt dran ist', async ({ page }) => {
    const weeklyPlanBlocks = [block('b-1', 'mon', '08:00', '12:00', 'Anhänger', { projectId: 'proj-a' })];
    await start(page, MONDAY, { weeklyPlanBlocks });
    // Noch nie Zeit erfasst: kein Hinweis
    await expect(page.getByTestId('home-worktime')).toHaveCount(0);

    await store(page, WORK_KEY, [
      {
        id: 'wt-alt',
        projectId: 'proj-a',
        start: new Date(2026, 11, 10, 9, 0).toISOString(),
        end: new Date(2026, 11, 10, 12, 0).toISOString(),
        pauseMinutes: 0
      }
    ]);
    await page.reload();
    const hint = page.getByTestId('home-worktime');
    await expect(hint).toContainText('Anhänger laut Woche');
    await page.getByTestId('home-worktime-start').click();
    await expect(page.getByTestId('home-worktime-label')).toContainText('seit 10:00');

    // Werkzeuge zeigen, dass die Zeit läuft
    await page.getByTestId('bar-tools').click();
    await expect(page.getByTestId('appdeck-tile-worktime')).toContainText('läuft');
    await page.getByTestId('bar-today').click();

    await page.clock.fastForward('01:00:00');
    await page.getByTestId('home-worktime-stop').click();
    // Heute schon erfasst: der Hinweis verschwindet
    await expect(hint).toHaveCount(0);
  });
});
