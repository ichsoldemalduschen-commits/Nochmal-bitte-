import { test, expect, Page } from '@playwright/test';
import { at, block, MONDAY, noOverflow, openProject, start, STATE_KEY, store } from './helpers';
import { applyDayChange, getDayEntries, shiftEnd } from '../src/services/weekSchedule';
import { claimsUnsavedDate } from '../src/services/inbox';
import { beschreibeWissen, ergaenzeWissen, leseMasse, schreibeMasse } from '../src/services/masse';
import { findeZiel, leseOeffnenWunsch } from '../src/services/oeffnen';
import { parseStageWish } from '../src/services/shortCommand';
import { pickHeadsetMic } from '../src/services/offlineAudioQueue';

/** Gisela speichert, was sie zusagt, liest das Wissen und öffnet Einträge. Alle Werte sind erfunden. */
const stage1 = (page: Page) => page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
const stage2 = (page: Page) => page.locator('div[role="dialog"][aria-label="KI-Sprachassistent Dialog"]');
const openCompanion = (page: Page) => page.locator('button[aria-label="Daumen-Steuerung"]').click();
const say = async (page: Page, text: string) => {
  const input = stage1(page).locator('input[placeholder*="Befehl oder Notiz"]');
  await input.fill(text);
  await input.press('Enter');
};

async function mockGemini(page: Page, plans: Array<Record<string, unknown>>) {
  const texts: string[] = [];
  await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
    const body = route.request().postDataJSON();
    texts.push(body.contents[0].parts[0].text);
    const plan = plans[Math.min(texts.length, plans.length) - 1];
    const text = JSON.stringify({ isQuestion: false, needsClarification: false, summary: '', actions: [], ...plan });
    await route.fulfill({ json: { candidates: [{ content: { parts: [{ text }] } }] } });
  });
  return texts;
}

const wissen = (id: string, title: string, content: string, extra = {}) => ({
  id, title, content, kind: 'info', lastModified: '', changeReason: '', source: '', aiTouched: false, customMeta: {}, ...extra
});

/** Trägt in das erste Projekt etwas ein und lädt neu. */
async function patchProject(page: Page, patch: Record<string, unknown>) {
  const state = await store(page, STATE_KEY);
  await page.goto('./manifest.webmanifest');
  await store(page, STATE_KEY, { ...state, projects: state.projects.map((p: any, i: number) => (i === 0 ? { ...p, ...patch } : p)) });
  await page.goto('./');
}

const week = [
  block('b-mo', 'mon', '09:00', '17:00', 'Werkstatt', { projectId: 'proj-a' }),
  block('b-phy', 'mon', '16:30', '17:30', 'Physiotherapie')
];
const action = (extra: Record<string, unknown>) => ({
  targetProjectId: 'proj-a', shortCheckableTitle: 'Termin', detailedExplanation: '', changeFooterNote: '', priority: 'Mittel', ...extra
});

test.describe('Gisela: Regeln', () => {
  test('Termin verlängern, verschieben und finden, auch ohne ID und mit anderem Titel', () => {
    const set = (extra: object) => applyDayChange(week, [], { dateIso: '2026-12-14', kind: 'set', ...extra }, MONDAY)!;
    const physio = (r: ReturnType<typeof set>) =>
      getDayEntries(week, r.changes, MONDAY).filter((e) => /physio/i.test(e.block.title)).map((e) => `${e.block.startTime}–${e.block.endTime} ${e.block.title}`);
    // „bis 19 Uhr“ verlängert, „auf 19 Uhr“ rückt den ganzen Termin
    expect(physio(set({ title: 'Physio', endTime: '19:00' }))).toEqual(['16:30–19:00 Physiotherapie']);
    expect(physio(set({ title: 'Termin Physio', startTime: '19 Uhr' }))).toEqual(['19:00–20:00 Physiotherapie']);
    expect(physio(set({ blockId: 'b-phy', startTime: '18:00' }))).toEqual(['18:00–19:00 Physiotherapie']);
    // Ohne Tag gilt der nächste, an dem der Eintrag steht
    expect(applyDayChange(week, [], { kind: 'set', blockId: 'b-phy', endTime: '19:00' }, at(15, 10))!.dateKey).toBe('2026-12-21');
    // Etwas Neues mit ähnlichem Namen bleibt etwas Neues
    const extra = applyDayChange(week, [], { dateIso: '2026-12-14', kind: 'set', title: 'Werkstatt aufräumen', startTime: '18:00' }, MONDAY)!;
    expect(getDayEntries(week, extra.changes, MONDAY)).toHaveLength(3);
    // Der lange Arbeitsblock fängt nur später an
    expect(shiftEnd('09:00', '17:00', '11:00')).toBe('17:00');
    expect(shiftEnd('16:30', '17:30', '23:30')).toBe('00:30');
  });

  test('„Ist geändert“ ohne Aktion fällt auf, eine Rückfrage nicht', () => {
    const plan = { directAnswer: 'Der Termin ist auf 19:00 Uhr verschoben.', actions: [] };
    expect(claimsUnsavedDate('Verschieb den Termin auf 19 Uhr', plan)).toBe(true);
    expect(claimsUnsavedDate('Verschieb den Termin auf 19 Uhr', { ...plan, actions: [{ actionType: 'CHANGE_DAY' }] })).toBe(false);
    expect(claimsUnsavedDate('Verschieb den Termin', { directAnswer: 'Welchen Termin soll ich ändern?' })).toBe(false);
    expect(claimsUnsavedDate('Wann ist der Termin?', plan)).toBe(false);
  });

  test('Maße werden gelesen, geschrieben und ergänzt', () => {
    const text = 'Maße:\n• Breite: 62,5 cm\n• Leistung: 3,2 kW\nFehlt für den Zuschnitt: Höhe\n\nLiegt links: hinten im Regal';
    const { masse, rest } = leseMasse(text);
    expect(masse).toEqual([{ label: 'Breite', wert: '62,5 cm' }, { label: 'Leistung', wert: '3,2 kW' }]);
    expect(rest).toContain('Fehlt für den Zuschnitt');
    expect(leseMasse(schreibeMasse(masse, rest))).toEqual({ masse, rest });
    const neu = leseMasse(ergaenzeWissen(text, 'Maße:\n• Breite: 64 cm\n• Höhe: 90 cm'));
    expect(neu.masse.map((m) => `${m.label} ${m.wert}`)).toEqual(['Breite 64 cm', 'Leistung 3,2 kW', 'Höhe 90 cm']);
    expect(neu.rest).toBe(rest);
  });

  test('Gisela bekommt den Inhalt von Wissen, auch aus anderen Projekten', () => {
    const projects: any[] = [
      { id: 'a', name: 'Anhänger', tasks: [], cart: [], knowledge: [wissen('k1', 'Ofen einbrennen', 'Erst 30 Minuten leer laufen lassen')] },
      { id: 'b', name: 'Garten', tasks: [], cart: [], knowledge: [wissen('k2', 'Hochbeet', 'Breite: 123 cm')] },
      { id: 'c', name: 'Alt', archived: true, tasks: [], cart: [], knowledge: [wissen('k3', 'Hochbeet alt', 'Breite: 99 cm')] }
    ];
    const asked = beschreibeWissen(projects, 'a', 'Wie breit ist das Hochbeet?', 'blitz');
    expect(asked).toContain('Breite: 123 cm');
    expect(asked).not.toContain('99 cm');
    const open = beschreibeWissen(projects, 'a', 'Hallo');
    expect(open).toContain('30 Minuten leer');
    expect(open).toContain('nur der Titel');
    expect(open).not.toContain('123 cm');
  });

  test('Öffnen, Fenstergröße und Kopfhörer-Mikrofon werden richtig erkannt', () => {
    expect(leseOeffnenWunsch('Öffne die Aufgabe Kabel ziehen')).toEqual({ art: 'aufgabe', name: 'kabel ziehen' });
    expect(leseOeffnenWunsch('Zeig mir mal die Maße vom Auszugtisch.')).toEqual({ art: 'wissen', name: 'auszugtisch' });
    expect(leseOeffnenWunsch('Mach mir das Hochbeet auf')).toEqual({ name: 'hochbeet' });
    expect(leseOeffnenWunsch('Zeig mir, was morgen ansteht')).toBeNull();
    expect(leseOeffnenWunsch('Mach Montag frei')).toBeNull();
    const ziele: any[] = [{ art: 'wissen', id: '1', titel: 'Hochbeet' }, { art: 'aufgabe', id: '2', titel: 'Hochbeet streichen' }];
    expect(findeZiel({ name: 'hochbeet' }, ziele)?.id).toBe('1');
    expect(findeZiel({ name: 'hoch' }, ziele)).toBeNull();
    expect(['Mach groß', 'Zeig den ganzen Chat', 'Fenster größer machen', 'Mach das Fenster wieder klein', 'Mach große Pizza', 'Das ist groß genug für heute'].map(parseStageWish))
      .toEqual([2, 2, 2, 1, null, null]);
    const mic = (label: string) => ({ kind: 'audioinput' as const, deviceId: label, label });
    expect(pickHeadsetMic([mic('Speakerphone'), mic('Headset earpiece'), mic('Bluetooth headset')])?.label).toBe('Bluetooth headset');
    expect(pickHeadsetMic([mic('Speakerphone'), mic('Headset earpiece')])).toBeNull();
  });
});

test.describe('Gisela in der App', () => {
  test.use({ serviceWorkers: 'block' });

  test('Terminänderung steht wirklich im Plan, sonst sagt Gisela es ehrlich', async ({ page }) => {
    await start(page, MONDAY, { weeklyPlanBlocks: week, userApiKey: 'test-schluessel' });
    const asked = await mockGemini(page, [
      // Erst nur behauptet, auf Nachhaken mit Aktion
      { spokenFeedback: 'Ist auf 19 Uhr verlängert.', directAnswer: 'Ist auf 19 Uhr verlängert.' },
      { spokenFeedback: 'Verlängert.', directAnswer: 'Verlängert.', actions: [action({ actionType: 'CHANGE_DAY', dayChange: 'set', dateIso: '2026-12-14', weeklyTitle: 'Physio', weeklyEndTime: '19:00' })] },
      { spokenFeedback: 'Ist verschoben.', directAnswer: 'Ist verschoben.' }
    ]);
    await openCompanion(page);
    await say(page, 'Verlänger den Termin Physio bis 19 Uhr');
    await expect(stage1(page)).toContainText('Heute 16:30–19:00: Physiotherapie.');
    expect(asked).toHaveLength(2);
    expect(asked[1]).toContain('Es wurde nichts gespeichert');
    const changes = await store(page, 'banditos_week_changes_v1').catch(() => null);
    if (changes) expect(JSON.stringify(changes)).toContain('19:00');

    await say(page, 'Verschieb den Termin beim Amt auf Freitag');
    await expect(stage1(page)).toContainText('noch nicht gespeichert');
    expect(asked).toHaveLength(4);
  });

  test('Wissen: Inhalt geht mit, Ergänzung landet im selben Eintrag', async ({ page }) => {
    await start(page, MONDAY, { userApiKey: 'test-schluessel' });
    await patchProject(page, { knowledge: [wissen('k1', 'Klapptisch', 'Maße:\n• Breite: 111 cm\n\nLiegt hinten.')] });
    const asked = await mockGemini(page, [
      { isQuestion: true, spokenFeedback: '111 Zentimeter.', directAnswer: '111 cm breit.' },
      { spokenFeedback: 'Ergänzt.', directAnswer: 'Ergänzt.', actions: [action({ actionType: 'ADD_INFO', targetItemId: 'k1', shortCheckableTitle: 'Klapptisch', detailedExplanation: 'Maße:\n• Höhe: 77 cm' })] }
    ]);
    await openCompanion(page);
    await say(page, 'Wie breit ist der Klapptisch?');
    await expect(stage1(page)).toContainText('111 cm breit');
    expect(asked[0]).toContain('Breite: 111 cm');
    await say(page, 'Der Klapptisch ist 77 cm hoch, ergänze das');
    await expect.poll(async () => (await store(page, STATE_KEY)).projects[0].knowledge.map((k: any) => k.content)).toEqual([
      'Maße:\n• Breite: 111 cm\n• Höhe: 77 cm\n\nLiegt hinten.'
    ]);
  });

  test('„Öffne ...“ zeigt den Eintrag, ohne KI', async ({ page }) => {
    await start(page, MONDAY);
    await patchProject(page, { knowledge: [wissen('k1', 'Klapptisch', 'Breite: 111 cm')] });
    await openCompanion(page);
    await say(page, 'Öffne die Maße vom Klapptisch');
    await expect(stage1(page)).toHaveCount(0);
    await expect(page.locator('#item-card-k1')).toContainText('Breite: 111 cm');
    await openCompanion(page);
    await say(page, 'Öffne die Aufgabe Kabel ziehen');
    await expect(page.locator('#item-card-t2')).toBeInViewport();
  });

  test('Chatfenster: groß per Wort und Griff, Lesen schließt nicht, langer Verlauf steht sofort unten', async ({ page }) => {
    await start(page, MONDAY, { userApiKey: 'test-schluessel' });
    const answer = 'Letzte Antwort. '.repeat(60);
    await mockGemini(page, [{ isQuestion: true, spokenFeedback: 'Bitte lesen.', directAnswer: answer }]);
    const long = Array.from({ length: 30 }, (_, i) => ({
      id: `m${i}`, role: i % 2 ? 'assistant' : 'user', timestamp: '10:00',
      text: `Nachricht ${i} `.repeat(12)
    }));
    await page.goto('./manifest.webmanifest');
    await store(page, 'banditos_persistent_ai_chat_v3', long);
    await page.goto('./');
    await openCompanion(page);
    const reading = stage1(page).locator('[data-reading-area]');
    await say(page, 'Erklär mir das bitte ausführlich');
    await expect(reading).toContainText('Letzte Antwort');
    // Mit dem Finger durch die lange Antwort: das Fenster bleibt, wie es ist
    const box = (await reading.boundingBox())!;
    for (const [from, to] of [[20, 90], [90, 20]]) {
      await reading.dispatchEvent('touchstart', { touches: [{ identifier: 1, clientX: 100, clientY: box.y + from }] as any });
      await reading.dispatchEvent('touchend', { changedTouches: [{ identifier: 1, clientX: 100, clientY: box.y + to }] as any });
    }
    await expect(stage1(page)).toBeVisible();
    await expect(stage2(page)).toHaveCount(0);

    await say(page, 'Mach groß');
    await expect(stage2(page)).toBeVisible();
    const list = page.getByTestId('companion-chat-list');
    const fromEnd = () => list.evaluate((el) => Math.round(el.scrollHeight - el.clientHeight - el.scrollTop));
    expect(await fromEnd()).toBeLessThanOrEqual(2);
    await noOverflow(page);

    // Antwortleiste: zwei Knöpfe und drei Punkte
    await expect(list.getByTestId('msg-research-btn')).toHaveCount(0);
    const more = list.getByTestId('msg-more-btn').last();
    const size = (await more.boundingBox())!;
    expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);
    await more.click();
    await expect(list.getByTestId('msg-more-menu')).toContainText('Genauer nachforschen');
  });

  test('Google-Termin wird geändert statt doppelt angelegt', async ({ page }) => {
    const calls: Array<{ method: string; url: string; body: any }> = [];
    await page.route('https://www.googleapis.com/calendar/**', async (route) => {
      const request = route.request();
      if (request.method() === 'GET') return route.fulfill({ json: { items: [] } });
      const body = request.postDataJSON();
      calls.push({ method: request.method(), url: request.url(), body });
      return route.fulfill({ json: { id: 'ev-1', ...body } });
    });
    await start(page, MONDAY, { userApiKey: 'test-schluessel', prefs: { googleCalendarSyncEnabled: true } });
    await page.goto('./manifest.webmanifest');
    await store(page, 'banditos_google_calendar_cache_v1', {
      lastSyncedAt: MONDAY.toISOString(),
      events: [{ id: 'ev-1', summary: 'Beratung', allDay: false, startIso: at(15, 16, 30).toISOString(), endIso: at(15, 17, 30).toISOString() }]
    });
    await page.evaluate(
      ([key, until]) => sessionStorage.setItem(key as string, JSON.stringify({ accessToken: 'test-zugang', expiresAt: until })),
      ['banditos_gcal_oauth_token_v1', MONDAY.getTime() + 3_600_000] as const
    );
    await page.goto('./');
    const asked = await mockGemini(page, [
      { spokenFeedback: 'Verlängert.', directAnswer: 'Verlängert.', actions: [action({ actionType: 'CREATE_GOOGLE_CALENDAR_EVENT', targetItemId: 'ev-1', endTime: '19:00' })] }
    ]);
    await openCompanion(page);
    await say(page, 'Verlänger die Beratung bis 19 Uhr');
    await expect.poll(() => calls.length).toBe(1);
    expect(asked[0]).toContain('[Termin id: ev-1]');
    expect(calls[0].method).toBe('PATCH');
    expect(calls[0].url).toContain('/events/ev-1');
    expect(calls[0].body.summary).toBe('Beratung');
    expect(calls[0].body.start.dateTime).toContain('2026-12-15T16:30');
    expect(calls[0].body.end.dateTime).toContain('2026-12-15T19:00');
    await expect(stage1(page)).toContainText('16:30–19:00');
    await expect.poll(async () => (await store(page, 'banditos_google_calendar_cache_v1')).events.length).toBe(1);
  });

  test('Über Kopfhörer: nimmt dessen Mikrofon, hört bei Pause auf und schickt den Text ab', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as any;
      w.__mics = [];
      navigator.mediaDevices.enumerateDevices = async () =>
        [
          { kind: 'audioinput', deviceId: 'handy', label: 'Speakerphone' },
          { kind: 'audioinput', deviceId: 'kopf', label: 'Bluetooth headset' }
        ] as any;
      // Künstliches Mikrofon: ein Ton als Stimme, danach Ruhe
      navigator.mediaDevices.getUserMedia = async (wish: any) => {
        w.__mics.push(wish.audio?.deviceId?.exact || 'standard');
        const ctx = new AudioContext();
        const tone = ctx.createOscillator();
        const out = ctx.createMediaStreamDestination();
        tone.connect(out);
        tone.start(ctx.currentTime + 0.3);
        tone.stop(ctx.currentTime + 1.5);
        return out.stream;
      };
    });
    await start(page, MONDAY, { userApiKey: 'test-schluessel', prefs: { headsetMicEnabled: true } });
    const seen: string[] = [];
    await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
      const parts = route.request().postDataJSON().contents.at(-1).parts;
      const memo = parts.some((p: any) => p.inlineData);
      seen.push(memo ? 'aufnahme' : parts[0].text);
      const text = memo
        ? 'Wie weit ist der Anhänger?'
        : JSON.stringify({ isQuestion: true, spokenFeedback: 'Gut dabei.', directAnswer: 'Gut dabei.', summary: '', actions: [] });
      await route.fulfill({ json: { candidates: [{ content: { parts: [{ text }] } }] } });
    });
    await openCompanion(page);
    await expect(stage1(page).getByTestId('memo-recording-hint')).toContainText('Ich nehme dich auf');
    await expect(stage1(page)).toContainText('Gut dabei.', { timeout: 15000 });
    expect(await page.evaluate(() => (window as any).__mics)).toEqual(['standard', 'kopf']);
    expect(seen[0]).toBe('aufnahme');
    expect(seen[1]).toContain('Wie weit ist der Anhänger?');
  });

  test('App im Hintergrund: Text bleibt und Gisela hört beim Zurückkommen weiter zu', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as any;
      w.__starts = 0;
      w.SpeechRecognition = w.webkitSpeechRecognition = class {
        start() {
          w.__starts += 1;
          w.__rec = this;
          setTimeout(() => (this as any).onstart?.(), 0);
        }
        stop() {}
      };
      w.__hide = (hidden: boolean) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
        document.dispatchEvent(new Event('visibilitychange'));
      };
    });
    await start(page, MONDAY);
    await openCompanion(page);
    await expect.poll(() => page.evaluate(() => (window as any).__starts)).toBe(1);
    await page.evaluate(() => {
      const result: any = [{ transcript: 'Schrauben für das Regal' }];
      result.isFinal = false;
      (window as any).__rec.onresult?.({ results: [result], resultIndex: 0 });
    });
    const input = stage1(page).locator('input[placeholder*="Befehl oder Notiz"]');
    await expect(input).toHaveValue('Schrauben für das Regal');
    await page.evaluate(() => (window as any).__hide(true));
    await page.clock.runFor(20_000);
    await expect(input).toHaveValue('Schrauben für das Regal');
    await page.evaluate(() => (window as any).__hide(false));
    await expect.poll(() => page.evaluate(() => (window as any).__starts)).toBe(2);
    await expect(stage1(page)).toContainText('dein Text ist noch da');

    // Räumt das Handy die App weg, liegt der Satz beim nächsten Start im Eingang
    await page.evaluate(() => (window as any).__hide(true));
    await page.goto('./');
    await expect.poll(async () => JSON.stringify((await store(page, STATE_KEY)).inbox || '')).toContain('Schrauben für das Regal');
  });
});
