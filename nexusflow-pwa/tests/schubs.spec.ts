import { test, expect, Page } from '@playwright/test';
import {
  getDueSchubsNudges,
  getFinishedRunNudges,
  HOME_IDEAS,
  ideaForTask,
  logOutcome,
  normalizeSchubs,
  outcomeText,
  parseOutcome,
  pickSchubs,
  SCHUBS_WISH_REGEX,
  startRun
} from '../src/services/schubs';
import { at, block, MONDAY, noOverflow, PREFS_KEY, project, start, STATE_KEY, store, task, WEEK_KEY } from './helpers';

/** Umbau Paket 6: Schubs mich und das Daumenrad. */
const work = block('b-mo', 'mon', '09:00', '17:00', 'Werkstatt', { projectId: 'proj-a', theme: 'Elektrik' });

test.describe('Schubs-Logik', () => {
  const projects = [
    project('proj-a', 'Anhänger', 'business', [
      task('t1', 'Boden schleifen'),
      task('t2', 'Kabel ziehen', { assemblyGroup: 'elektrik' }),
      task('t3', 'Schon fertig', { completed: true }),
      task('t4', 'Erst morgen', { plannedDay: '2026-12-15' }),
      task('t5', 'Mit Termin', { reminderAt: '2026-12-14T21:00' })
    ]),
    project('proj-b', 'Zuhause', 'private', [task('t6', 'Wäsche falten')]),
    { ...project('proj-c', 'Weg', 'private', [task('t9', 'Archiviert')]), archived: true }
  ];
  const ctx = (now: Date, extra = {}) => ({ schubs: {}, blocks: [work], changes: [], projects, now, ...extra });
  const all = (context: any) => {
    const found: string[] = [];
    for (let i = 0; i < 30; i++) {
      const idea = pickSchubs(context, found, () => 0);
      if (!idea) break;
      found.push(idea.key);
    }
    return found.sort();
  };

  test('Im Arbeitsblock nur Arbeit, Haushalt erst danach', () => {
    expect(all(ctx(at(14, 10)))).toEqual(['task:proj-a/t1', 'task:proj-a/t2']);
    const evening = all(ctx(at(14, 18)));
    expect(evening).toEqual(expect.arrayContaining(['task:proj-b/t6', 'home:dishes', 'desk:mails']));
    expect(evening).toHaveLength(3 + HOME_IDEAS.length);
    // Vor der Arbeit kein Haushalt, am freien Dienstag schon
    expect(all(ctx(at(14, 8))).some((k) => k.startsWith('home:'))).toBe(false);
    expect(all(ctx(at(15, 9)))).toContain('home:dishes');
  });

  test('Der Grund stimmt, und der nächste kleine Schritt zählt', () => {
    const reason = (extra: object, schubs = {}) =>
      ideaForTask(projects[0], task('x', 'Regal bauen', extra), schubs, at(14, 10)).reason;
    expect(reason({ reminderAt: '2026-12-13T09:00' })).toContain('erinnert');
    expect(reason({ isHurdleTask: true })).toContain('Schweinehund');
    expect(reason({ plannedDay: '2026-12-14' })).toContain('vorgenommen');
    expect(reason({ capturedAt: '2026-11-24T10:00:00.000Z' })).toContain('seit 20 Tagen');
    expect(reason({}, { log: [{ at: '2026-12-12T10:00:00.000Z', key: 'task:proj-a/x', title: 'x', outcome: 'started' }] })).toContain('Angefangen');

    const withSteps = task('x', 'Regal bauen', {
      subTasks: [
        { id: 's1', title: 'Messen', completed: true, order: 0 },
        { id: 's2', title: 'Bretter holen', completed: false, order: 1 }
      ]
    });
    expect(ideaForTask(projects[0], withSteps, {}, at(14, 10))).toMatchObject({
      title: 'Bretter holen',
      partOf: 'Regal bauen',
      subTaskId: 's2'
    });
    expect(
      ideaForTask(projects[0], task('x', 'Regal', { customMeta: { description: 'Erster 2-Minuten-Handgriff: Zollstock holen' } }), {}, at(14, 10)).firstStep
    ).toBe('Zollstock holen');
  });

  test('Erledigtes und Abgelehntes kommt nicht gleich wieder', () => {
    const now = at(15, 18);
    const idea = { key: 'home:dishes', title: 'Geschirr', reason: '' };
    const done = logOutcome({}, idea, 'done', at(15, 12));
    expect(all(ctx(now, { schubs: done }))).not.toContain('home:dishes');
    expect(all(ctx(at(16, 18), { schubs: done }))).toContain('home:dishes');
    expect(all(ctx(now, { schubs: logOutcome({}, idea, 'nope', at(15, 12)) }))).not.toContain('home:dishes');
    expect(outcomeText(logOutcome(done, idea, 'done', now), 'done', now)).toContain('Nummer 2');
  });

  test('Von selbst höchstens einmal am Tag und nur im erlaubten Fenster', () => {
    const window = { from: '10:00', until: '20:00' };
    const due = (now: Date, extra = {}) => getDueSchubsNudges(ctx(now, extra), window);
    const minutes = (day: number, extra = {}) =>
      Array.from({ length: 24 * 12 }, (_, i) => at(day, 0, i * 5)).filter((t) => due(t, extra).length > 0);

    for (let day = 14; day <= 20; day++) {
      const times = minutes(day);
      expect(times.length, `Tag ${day}`).toBeGreaterThan(0);
      for (const t of times) {
        expect(t.getHours()).toBeGreaterThanOrEqual(day === 14 ? 17 : 10);
        expect(t.getHours()).toBeLessThan(20);
      }
    }
    // Nach der Arbeit erst eine halbe Stunde Ruhe, vor einem Termin gar nicht
    expect(due(at(14, 17, 20))).toEqual([]);
    const late = at(14, 19, 45);
    expect(due(late)).toHaveLength(1);
    expect(due(late)[0].key).toBe('schubs:2026-12-14');
    expect(due(late)[0].idea).toEqual(due(at(14, 19, 50))[0].idea);
    expect(due(late, { blocks: [work, block('b2', 'mon', '20:00', '21:00', 'Sport')] })).toEqual([]);
    expect(due(late, { blocks: [work, block('b2', 'mon', '19:30', '21:00', 'Sport')] })).toEqual([]);
    expect(due(late, { changes: [{ id: 'x', date: '2026-12-14', kind: 'day-off', updatedAt: '' }] })).toEqual([]);
    expect(due(late, { blocks: [] })).toEqual([]);
    expect(due(late, { schubs: logOutcome({}, { key: 'a', title: 'a', reason: '' }, 'nope', at(14, 9)) })).toEqual([]);
  });

  test('Timer, Antworten und Speichern', () => {
    const run = startRun({ key: 'home:dishes', title: 'Geschirr', reason: 'x' }, at(14, 18));
    expect(getFinishedRunNudges({ run }, at(14, 18, 9))).toEqual([]);
    expect(getFinishedRunNudges({ run }, at(14, 18, 10))[0]).toMatchObject({ target: 'schubs', urgent: true });
    expect(getFinishedRunNudges({ run }, at(15, 9))).toEqual([]);
    expect(normalizeSchubs({ run, log: [{ at: 'x' }, null], mist: 1 })).toEqual({ run });
    expect(normalizeSchubs('kaputt')).toEqual({});

    for (const text of ['Geschafft!', 'ja, bin fertig', 'hat geklappt']) expect(parseOutcome(text), text).toBe('done');
    expect(parseOutcome('angefangen')).toBe('started');
    expect(parseOutcome('nee, nicht geschafft')).toBe('nope');
    for (const text of ['Das Kabel ist fertig', 'fertig machen Regal', 'Mehl kaufen']) expect(parseOutcome(text), text).toBeNull();

    for (const text of ['Schubs mich', 'motivier mich mal', 'gib mir Antrieb', 'ich hab gerade keinen Antrieb.'])
      expect(SCHUBS_WISH_REGEX.test(text), text).toBe(true);
    for (const text of ['Antrieb am Anhänger prüfen', 'Schubskarre kaufen']) expect(SCHUBS_WISH_REGEX.test(text), text).toBe(false);
  });
});

test.describe('Schubs und Daumenrad in der App', () => {
  test.use({ serviceWorkers: 'block' });
  const view = (page: Page) => page.locator('[data-testid="schubs-view"]');
  const projectOf = async (page: Page, id: string) =>
    (await store(page, STATE_KEY)).projects.find((p: any) => p.id === id);

  test('Los, zehn Minuten, geschafft: Aufgabe ist abgehakt und es geht zurück', async ({ page }) => {
    await start(page, MONDAY, { weeklyPlanBlocks: [work] });
    await page.locator('[data-testid="today-schubs"]').click();
    await expect(view(page)).toBeVisible();
    await noOverflow(page);
    const title = page.locator('[data-testid="schubs-title"]');
    const first = await title.innerText();
    await page.locator('[data-testid="schubs-other"]').click();
    await expect(title).not.toHaveText(first);
    const chosen = await title.innerText();

    await page.locator('[data-testid="schubs-start"]').click();
    await expect(page.locator('[data-testid="schubs-timer"]')).toContainText('10');
    await page.locator('[data-testid="schubs-hide"]').click();
    await expect(page.locator('[data-testid="today-schubs"]')).toContainText('Min.');

    // Läuft auch weiter, wenn die App zwischendurch zu war
    await page.clock.runFor(60_000);
    await page.reload();
    await expect(page.locator('[data-testid="today-schubs"]')).toContainText(chosen);
    await page.clock.runFor(9.5 * 60_000);
    const banner = page.locator('[data-testid="nudge-banner"]');
    await expect(banner).toContainText('Wie lief’s?');
    // Solange das Daumenrad offen ist, macht der Hinweis Platz
    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    await expect(banner).toBeVisible();
    await page.locator('button[aria-label="Schnellauswahl öffnen"]').click();
    await expect(banner).toBeHidden();
    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    await expect(banner).toBeVisible();
    await page.locator('[data-testid="nudge-action"]').click();
    await page.locator('[data-testid="schubs-done"]').click();
    await expect(view(page)).toHaveCount(0);

    const isDone = async () =>
      (await projectOf(page, 'proj-a')).tasks.find((t: any) => t.title === chosen).completed;
    await expect.poll(isDone).toBe(true);
    await expect.poll(async () => (await store(page, STATE_KEY)).schubs.log?.[0]?.outcome).toBe('done');
    await page.locator('[data-testid="undo-toast-bar"]').getByRole('button').first().click();
    await expect.poll(isDone).toBe(false);
  });

  test('Eine Aufgabe direkt schubsen, per Zurück-Taste schließen, alles liegen lassen', async ({ page }) => {
    await start(page, MONDAY);
    await page.locator('[data-testid="home-app-tile-projects"]').click();
    await page.locator('[data-testid="home-project-card-proj-a"]').click();
    await page.locator('#item-card-t1 .cursor-pointer').nth(1).click();
    await page.locator('[data-testid="task-schubs-t1"]').click();
    await expect(page.locator('[data-testid="schubs-title"]')).toHaveText('Boden schleifen');
    await page.goBack();
    await expect(view(page)).toHaveCount(0);

    await page.locator('#item-card-t1 .cursor-pointer').nth(1).click();
    await page.locator('[data-testid="task-schubs-t1"]').click();
    await page.locator('[data-testid="schubs-start"]').click();
    await page.locator('[data-testid="schubs-early"]').click();
    await noOverflow(page);
    await page.locator('[data-testid="schubs-nope"]').click();
    await expect(page.locator('[data-testid="undo-toast-bar"]')).toContainText('Auch gut');
    expect((await projectOf(page, 'proj-a')).tasks.find((t: any) => t.id === 't1').completed).toBe(false);
  });

  test('Daumenrad: ziehen und loslassen, kurz wischen und tippen, Hinweis nur am Anfang', async ({ page }) => {
    await start(page, MONDAY);
    await expect(page.locator('[data-testid="wheel-hint"]')).toBeVisible();
    const hex = page.locator('button[aria-label="Daumen-Steuerung"]');
    const wheel = page.locator('[data-testid="thumb-wheel"]');
    const drag = async (to: string) => {
      const box = (await hex.boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y - 40, { steps: 4 });
      await expect(wheel).toBeVisible();
      const target = (await page.locator(`[data-testid="wheel-${to}"]`).boundingBox())!;
      await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 6 });
      await expect(page.locator(`[data-testid="wheel-${to}"]`)).toHaveAttribute('data-hovered', 'true');
      await page.mouse.up();
      await expect(wheel).toHaveCount(0);
    };

    await drag('cart');
    await expect(page.locator('[data-testid="cart-view"]')).toBeVisible();
    await drag('projects');
    await expect(page.locator('[data-testid="projects-view"]')).toBeVisible();
    await drag('today');
    await expect(page.locator('[data-testid="today-panel"]')).toBeVisible();
    await drag('schubs');
    await expect(view(page)).toBeVisible();
    await view(page).locator('button[aria-label="Schließen"]').click();

    // Nur hochgewischt: das Rad bleibt stehen und nimmt Tipps an
    const box = (await hex.boundingBox())!;
    await page.mouse.move(box.x + 36, box.y + 36);
    await page.mouse.down();
    await page.mouse.move(box.x + 36, box.y - 14, { steps: 4 });
    await page.mouse.up();
    await expect(wheel.getByRole('button')).toHaveCount(5);
    await expect(page.locator('[data-testid="hex-outer-polygon"]')).toHaveCount(1);
    for (const button of await wheel.getByRole('button').all()) {
      const b = (await button.boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(390);
      expect(b.height).toBeGreaterThanOrEqual(44);
    }
    await page.locator('[data-testid="wheel-receipt"]').click();
    await expect(wheel).toHaveCount(0);

    await page.goto('./');
    await expect(page.locator('[data-testid="today-panel"]')).toBeVisible();
    await expect(page.locator('[data-testid="wheel-hint"]')).toHaveCount(0);
  });

  test('Alte Daten mit Antriebs-Modus ziehen um, ohne etwas zu verlieren', async ({ page }) => {
    await start(page, MONDAY);
    await page.goto('./manifest.webmanifest');
    const prefs = await store(page, PREFS_KEY);
    const { schubsEnabled: _gone, ...old } = prefs;
    await store(page, PREFS_KEY, { ...old, companionMode: 'drive', driveDiceEnabled: false });
    await store(page, WEEK_KEY, [block('b-alt', 'mon', '14:00', '15:00', 'Antriebsstunde', { targetMode: 'drive', notes: 'bleibt' })]);
    await store(page, 'banditos_companion_rules_v1', [{ id: 'r1', text: 'Sei frech', scope: 'drive', enabled: true, createdAt: '2026-01-01' }]);
    await page.goto('./');
    await expect(page.locator('[data-testid="today-panel"]')).toContainText('Antriebsstunde');

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await expect(page.locator('[data-testid="drawer-mode-feierabend"]')).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
    await page.locator('[data-testid="settings-automation"]').click();
    // Wer den Würfel abgeschaltet hatte, wird nicht von selbst geschubst
    await expect(page.locator('[data-testid="toggle-schubs"]')).toContainText('Aus');
    await page.locator('[data-testid="toggle-schubs"]').click();
    await expect.poll(async () => (await store(page, PREFS_KEY)).schubsEnabled).toBe(true);
    expect((await store(page, PREFS_KEY)).companionMode).toBe('workshop');
    await noOverflow(page);
  });
});
