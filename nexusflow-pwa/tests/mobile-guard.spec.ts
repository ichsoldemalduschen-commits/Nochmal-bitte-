import { test, expect, Page } from '@playwright/test';

/**
 * Helper to ensure there is no horizontal viewport overflow on 390px width.
 * Requirement: document.documentElement.scrollWidth <= window.innerWidth + 1
 */
async function assertNoHorizontalOverflow(page: Page, contextName: string) {
  const overflow = await page.evaluate(() => {
    const docEl = document.documentElement;
    const body = document.body;
    const scrollWidth = Math.max(docEl.scrollWidth, body.scrollWidth);
    const innerWidth = window.innerWidth;
    return {
      scrollWidth,
      innerWidth,
      hasOverflow: scrollWidth > innerWidth + 1,
    };
  });

  expect(
    overflow.hasOverflow,
    `Horizontaler 390px-Überlauf in [${contextName}]: scrollWidth (${overflow.scrollWidth}px) > innerWidth (${overflow.innerWidth}px)`
  ).toBe(false);
}

/**
 * Hilfsfunktion für Paket-3-Start über den zentralen Homescreen:
 * Öffnet die erste Projekt-Kachel vom Homescreen auf die aktive Projekt-Bühne.
 */
async function enterFirstProjectFromHome(page: Page) {
  const firstProjTile = page.locator('[data-testid^="home-project-card-"]').first();
  await expect(firstProjTile).toBeVisible({ timeout: 10000 });
  await firstProjTile.click();
  await expect(page.locator('[data-testid="header-drawer-logo-btn"]')).toBeVisible({
    timeout: 5000
  });
}

/**
 * Hilfsfunktion: Öffnet die Projekt-Einstellungen über das entschlackte Kopf-⋮-Menü.
 */
async function openProjectSettingsFromHeader(page: Page) {
  const moreBtn = page.locator('[data-testid="header-more-menu-btn"]');
  await expect(moreBtn).toBeVisible({ timeout: 5000 });
  await moreBtn.click();
  const settingsBtn = page.locator('[data-testid="project-settings-btn"]');
  await expect(settingsBtn).toBeVisible({ timeout: 5000 });
  await settingsBtn.click();
}

/**
 * Attach global error listeners for uncaught page errors and critical console errors.
 */
function attachGlobalErrorWatchers(page: Page, errorLog: string[]) {
  page.on('pageerror', (err) => {
    errorLog.push(`PageError: ${err.message}\n${err.stack || ''}`);
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      // Ignore benign offline / network fetch errors or service worker registration noise
      if (
        text.includes('Failed to load resource') ||
        text.includes('net::ERR_') ||
        text.includes('ServiceWorker') ||
        text.includes('serviceWorker') ||
        text.includes('favicon.ico') ||
        text.includes('manifest.webmanifest')
      ) {
        return;
      }
      errorLog.push(`ConsoleError: ${text}`);
    }
  });
}

test.describe('Block C: Mobile-Guard 390×844 px Gesamt-Schutznetz', () => {
  let capturedErrors: string[] = [];

  test.beforeEach(async ({ page }) => {
    capturedErrors = [];
    attachGlobalErrorWatchers(page, capturedErrors);
    // Explicit 390x844 viewport safeguard
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test.afterEach(async () => {
    expect(
      capturedErrors,
      `Kritische JavaScript- oder Konsolenfehler entdeckt:\n${capturedErrors.join('\n')}`
    ).toEqual([]);
  });

  test('Station 1 – Start & Kopfleiste: App lädt sauber, Projektname ungekürzt, kein alter Tausch-Knopf, kein Überlauf', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);

    // Header mit vollem Projektnamen
    const headerTitle = page.locator('h1');
    await expect(headerTitle).toBeVisible({ timeout: 10000 });
    const titleText = (await headerTitle.textContent()) || '';
    expect(titleText).toContain('Pizza Bandit');
    expect(titleText).not.toMatch(/Pizza…|Pizza\.\.\./);

    // Kein grüner Bild-Tausch-Knopf mehr im Header
    const oldHeaderSwapBtn = page.locator('header button:has(svg.lucide-camera), div:has(> button[aria-label="Navigation öffnen"]) button:has(svg.lucide-camera)');
    await expect(oldHeaderSwapBtn).toHaveCount(0);

    // Viewport-Überlauf prüfen
    await assertNoHorizontalOverflow(page, 'Station 1 – Start & Kopfleiste');
  });

  test('Station 2 – NavigationDrawer: ruhiger Apps-Eintrag (App-Deck), Einkauf, Beleg-Scan, Deep Research & Punkt „Zentrale“', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);

    // Drawer öffnen über Logo-/Navigation-Button
    const menuBtn = page.locator('button[aria-label="Navigation öffnen"]');
    await expect(menuBtn).toBeVisible();
    await menuBtn.click();

    // Drawer Titel sichtbar (schlicht App-Name + Homescreen-Knopf)
    await expect(page.locator('text=BANDIT.OS').first()).toBeVisible();
    await expect(page.locator('[data-testid="drawer-home-btn"]')).toBeVisible();

    // Alte 3er-Schnellleiste entfernt, dafür ruhiger „Apps“-Eintrag im Drawer
    await expect(page.locator('div[role="toolbar"][aria-label="Schnellzugriff"]')).toHaveCount(0);
    const appsBtn = page.locator('[data-testid="drawer-apps-btn"]');
    await expect(appsBtn).toBeVisible();
    expect((await appsBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

    // Alter Zeileneintrag "Zentraler Einkaufswagen" und alter Cloud-Eintrag existieren nicht mehr im Seitenmenü
    await expect(page.locator('button:has-text("Zentraler Einkaufswagen")')).toHaveCount(0);
    await expect(page.locator('div.space-y-3 button:has(svg.lucide-cloud)')).toHaveCount(0);

    // Punkt „Zentrale“ im Footer des Drawers vorhanden
    const zentraleBtn = page.getByRole('button', { name: 'Zentrale', exact: true });
    await expect(zentraleBtn).toBeVisible();

    // Überlauf im geöffneten Drawer prüfen
    await assertNoHorizontalOverflow(page, 'Station 2 – NavigationDrawer offen');

    // Klick auf „Apps“ öffnet projektübergreifendes App-Deck
    await appsBtn.click();
    await expect(page.locator('[data-testid="app-deck-view"]')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 2 – App-Deck geöffnet');

    // 1. Beleg-Scan aus App-Deck öffnen
    await page.locator('[data-testid="app-deck-card-receipt"]').click();
    await expect(page.locator('h3:has-text("Beleg-Scan")')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 2 – Beleg-Scan-Ansicht geöffnet');

    // 2. Zurück ins App-Deck und Deep Research öffnen
    await page.locator('[data-testid="app-deck-back-btn"]').click();
    await page.locator('[data-testid="app-deck-card-research"]').click();
    await expect(page.locator('h3:has-text("Deep Research")')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 2 – Deep-Research-Ansicht geöffnet');

    // 3. Zurück ins App-Deck und globalen Einkaufswagen öffnen
    await page.locator('[data-testid="app-deck-back-btn"]').click();
    await page.locator('[data-testid="app-deck-card-cart"]').click();
    await expect(page.locator('h3:has-text("Einkaufswagen")')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 2 – Einkaufswagen über App-Deck');
  });

  test('Station 3 – Aufgaben (TasksView): Kopfzeile mit + und ⋮-Menü, 1-Fokus & Reset im Menü, flache Zwei-Zonen-Karten, 4-Sekunden-Rückgängig', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);

    // Tasks-Sektion vorhanden
    const tasksHeading = page.locator('h3:has-text("Tasks")');
    await expect(tasksHeading).toBeVisible();

    // Kopfzeile beruhigt: Nur genau zwei Buttons (+ und ⋮) rechts neben Tasks
    const addTaskBtn = page.locator('button[aria-label="Aufgabe hinzufügen"]');
    const moreMenuBtn = page.locator('button[aria-label="Weitere Aufgaben-Aktionen"]');
    await expect(addTaskBtn).toBeVisible();
    await expect(moreMenuBtn).toBeVisible();

    // ⋮-Menü öffnen
    await moreMenuBtn.click();
    const overflowMenu = page.locator('div[role="menu"][aria-label="Aufgaben-Aktionen"]');
    await expect(overflowMenu).toBeVisible();
    await expect(overflowMenu.locator('button:has-text("1-Fokus")')).toBeVisible();
    await expect(overflowMenu.locator('button:has-text("Checkliste zurücksetzen")')).toBeVisible();
    await expect(overflowMenu.locator('button:has-text("Aufgaben-Einstellungen & ADHS")')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 3 – Tasks ⋮-Menü geöffnet');

    // Menü per Klick außerhalb / Escape schließen
    await page.keyboard.press('Escape');
    await expect(overflowMenu).toBeHidden();

    // Erste Task-Karte ansteuern
    const firstTaskCard = page.locator('div[id^="item-card-"]').first();
    await expect(firstTaskCard).toBeVisible();

    // Keine alten ••• Buttons auf der Karte
    const moreBtn = firstTaskCard.locator('button:has-text("•••"), button:has-text("...")');
    await expect(moreBtn).toHaveCount(0);

    // Antippen der Karte klappt In-Place Details & Aktionen auf (Zone 2)
    const cardTitleArea = firstTaskCard.locator('.cursor-pointer').nth(1);
    await cardTitleArea.click();

    // Kopieren-Button muss nun in-place sichtbar sein
    const copyBtn = firstTaskCard.locator('button:has-text("Kopieren")');
    await expect(copyBtn).toBeVisible();

    // Bearbeiten-Button muss ebenfalls sichtbar sein
    const editBtn = firstTaskCard.locator('button:has-text("Bearbeiten")');
    await expect(editBtn).toBeVisible();

    // Neuer 1-Fokus Button in der Task-Aktionsleiste
    const singleFocusBtn = firstTaskCard.locator('button:has-text("1-Fokus")');
    await expect(singleFocusBtn).toBeVisible();
    await singleFocusBtn.click();
    const taskFocusOverlay = page.locator('div[role="dialog"][aria-label="1-Fokus-Modus"]');
    await expect(taskFocusOverlay).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 3 – 1-Fokus-Overlay aus Task geöffnet');
    await taskFocusOverlay.locator('button[aria-label="Schließen"]').click();
    await expect(taskFocusOverlay).toBeHidden();

    // Überlauf bei aufgeklappter Task-Karte prüfen
    await assertNoHorizontalOverflow(page, 'Station 3 – Task-Karte aufgeklappt');

    // Linke Abhak-Zone (Zone 1) betätigen -> 4-Sekunden-Rückgängig-Leiste
    const checkBtn = firstTaskCard.locator('button[aria-label="Als erledigt markieren"]');
    await checkBtn.click();

    // 4-Sekunden-Rückgängig-Leiste erscheint
    const undoStatus = page.locator('[data-testid="undo-toast-bar"]');
    await expect(undoStatus).toBeVisible({ timeout: 3000 });
    const undoBtn = undoStatus.locator('button:has-text("Rückgängig")');
    await expect(undoBtn).toBeVisible();

    // Rückgängig machen
    await undoBtn.click();
    await expect(undoStatus).toBeHidden();

    // Überlauf nach Toggle prüfen
    await assertNoHorizontalOverflow(page, 'Station 3 – Aufgaben-Ansicht');
  });

  test('Station 4 – Einkauf (CartView): Globale Einkaufsliste öffnet, genau 1 Filterleiste, Preise sauber mit €, kein Überlauf', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);

    // Über Drawer -> Apps -> Einkaufswagen navigieren
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();
    await page.locator('[data-testid="app-deck-card-cart"]').click();

    // Einkaufswagen Ansicht sichtbar
    const cartHeading = page.locator('h3:has-text("Einkaufswagen")');
    await expect(cartHeading).toBeVisible();

    // Genau eine gepinnte Filterleiste (sticky, unter der Statusleiste) sichtbar mit Register-/Dropdown-Auswahl
    const stickyFilterBars = page.locator('section:has(h3:has-text("Einkaufswagen")) div.sticky');
    await expect(stickyFilterBars).toHaveCount(1);
    await expect(stickyFilterBars).toBeVisible();

    const projectSelect = stickyFilterBars.locator('[data-testid="cart-project-select"]');
    await expect(projectSelect).toBeVisible();
    await expect(projectSelect).toContainText('Alle Einkaufswagen');
    await expect(page.locator('[data-testid="cart-filter-toggle-btn"]')).toBeVisible();

    // Preise sauber mit € formatiert
    const euroPrices = page.locator('section:has(h3:has-text("Einkaufswagen")) span.font-mono:has-text("€")');
    const priceCount = await euroPrices.count();
    expect(priceCount).toBeGreaterThan(0);
    const firstPriceText = await euroPrices.first().textContent();
    expect(firstPriceText).toContain('€');

    // Überlauf prüfen
    await assertNoHorizontalOverflow(page, 'Station 4 – Einkauf (CartView)');
  });

  test('Station 5 – Wissen & Abläufe (KnowledgeView): Geschlossene Karten schlank ohne Außen-Buttons, In-Place Aktionen aufklappbar', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);

    // In Drawer Wissen für Pizza Bandit ansteuern
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    const knowledgeDrawerBtn = page.locator('button:has-text("Wissen")').first();
    await knowledgeDrawerBtn.click();

    // Wissen Sektion aktiv
    const knowledgeHeading = page.locator('h3:has-text("Wissen")');
    await expect(knowledgeHeading).toBeVisible();

    // Erste Wissenskarte
    const firstKnowledgeCard = page.locator('section:has(h3:has-text("Wissen")) div[id^="item-card-"]').first();
    await expect(firstKnowledgeCard).toBeVisible();

    // Im geschlossenen Zustand: Titel sichtbar, kein dominantes Vorlese-/Audio-Guide-Element in Kopfzeile
    const closedHeaderAudioBtn = firstKnowledgeCard.locator('> div.cursor-pointer button:has(svg.lucide-volume-2), > div.cursor-pointer button:has(svg.lucide-volume-x)');
    await expect(closedHeaderAudioBtn).toHaveCount(0);

    // Aufklappen per Antippen
    await firstKnowledgeCard.locator('> div.cursor-pointer').click();

    // In-Place Aktionen sichtbar: Vorlesen / Audio-Guide, Kopieren, Bearbeiten, Verschieben, KI
    const audioBtn = firstKnowledgeCard
      .locator('button:has-text("Vorlesen"), button:has-text("Audio-Guide")')
      .last();
    await expect(audioBtn).toBeVisible();

    const copyBtn = firstKnowledgeCard.locator('button:has-text("Kopieren")');
    await expect(copyBtn).toBeVisible();

    const editBtn = firstKnowledgeCard.locator('button:has-text("Bearbeiten")');
    await expect(editBtn).toBeVisible();

    const moveSelect = firstKnowledgeCard.locator('select');
    await expect(moveSelect).toBeVisible();

    const aiBtn = firstKnowledgeCard.locator('button:has-text("KI")');
    await expect(aiBtn).toBeVisible();

    // Überlauf prüfen
    await assertNoHorizontalOverflow(page, 'Station 5 – Wissen (KnowledgeView)');
  });

  test('Station 6 – Block D Daumen-Steuerung & Sprach-KI: 3-Stufen-Morph, Schnellauswahl-Menü, Schwebender Einkaufswagen & Umschalten auf klassische Leiste', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);

    // 1. Stufe 0: Präsenter Sechskant-Button (~72×72 px) sichtbar
    const hexBtn = page.locator('button[aria-label="Daumen-Steuerung"]');
    await expect(hexBtn).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 6 – Stufe 0 Sechskant-Button sichtbar');

    // 2. Stufe 0 -> Stufe 1: 1× Tipp auf Sechseck weckt kompakten Begleiter auf
    await hexBtn.click();
    const stage1Region = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
    await expect(stage1Region).toBeVisible();

    // Kein doppeltes Sechseck: schwebendes Daumen-Sechseck ist ausgeblendet, nur stage1-hex-action sichtbar
    await expect(hexBtn).toBeHidden();
    const stage1Hex = stage1Region.locator('[data-testid="stage1-hex-action"]');
    await expect(stage1Hex).toBeVisible();

    // Tastatur-Button entfernt; ⊞, ⤢ und ✕ sowie Denktiefe & Dauer-Ohr prüfen
    await expect(stage1Region.locator('button[aria-label="Textfeld öffnen"]')).toHaveCount(0);
    const fanFromStage1Btn = stage1Region.locator('button[aria-label="Schnellauswahl öffnen"]');
    const expandToStage2Btn = stage1Region.locator('button[aria-label="Vergrößern zu Vollbild"]');
    const closeStage1Btn = stage1Region.locator('button[aria-label="Begleiter schließen"]');
    await expect(fanFromStage1Btn).toBeVisible();
    await expect(expandToStage2Btn).toBeVisible();
    await expect(closeStage1Btn).toBeVisible();
    await expect(stage1Region.locator('[data-testid="depth-toggle-btn"]')).toBeVisible();
    await expect(stage1Region.locator('[data-testid="companion-listen-lock-btn"]')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 6 – Stufe 1 Kompakter Begleiter');

    // 3. Stufe 1 -> Stufe 2: Klick auf ⤢ vergrößert auf volles Gesprächs-Modal
    await expandToStage2Btn.click();
    const modalHeader = page.locator('div[role="dialog"][aria-label="KI-Sprachassistent Dialog"]');
    await expect(modalHeader).toBeVisible();
    await expect(stage1Region).toBeHidden();

    // Stufe 2 Kontrollen: ⤡ (Verkleinern) und ✕ (Schließen)
    const shrinkBtn = page.locator('button[aria-label="Verkleinern zu Stufe 1"]');
    const closeStage2Btn = page.locator('button[aria-label="Schließen"]').first();
    await expect(shrinkBtn).toBeVisible();
    await expect(closeStage2Btn).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 6 – Stufe 2 Volles Gesprächs-Modal');

    // 4. Stufe 2 -> Stufe 1: Klick auf ⤡ verkleinert zurück zu Stufe 1
    await shrinkBtn.click();
    await expect(stage1Region).toBeVisible();
    await expect(modalHeader).toBeHidden();

    // 5. Schnellauswahl-Menü über ⊞ öffnen
    await fanFromStage1Btn.click();
    const fanRegion = page.locator('div[role="region"][aria-label="Daumen-Fächer"]');
    await expect(fanRegion).toBeVisible();

    // Schnellauswahl-Inhalte prüfen: Projekte, Bereiche, Werkzeuge (1-Fokus, Einkauf Schwebend, Wächter)
    await expect(fanRegion.locator('text=Projekte')).toBeVisible();
    await expect(fanRegion.locator('button:has-text("Aufgaben")')).toBeVisible();
    await expect(fanRegion.locator('button:has-text("Einkauf")').first()).toBeVisible();
    await expect(fanRegion.locator('button:has-text("Wissen")')).toBeVisible();
    await expect(fanRegion.locator('button:has-text("1-Fokus")')).toBeVisible();
    await expect(fanRegion.locator('button:has-text("Einkauf (Schwebend)")')).toBeVisible();
    await expect(fanRegion.locator('button:has-text("Wächter ⚖️")')).toBeVisible();
    await expect(fanRegion.locator('input[placeholder*="Kurz tippen"]')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 6 – Schnellauswahl geöffnet');

    // 6. Test des Schwebenden Einkaufswagens (FloatingCartOverlay)
    const floatingCartBtn = fanRegion.locator('button:has-text("Einkauf (Schwebend)")');
    await floatingCartBtn.click();
    await expect(fanRegion).toBeHidden();

    const floatingCart = page.locator('div[role="dialog"][aria-label="Schwebender Einkaufswagen"]');
    await expect(floatingCart).toBeVisible();

    // 3 Kopfzeilen-Knöpfe im FloatingCart: —, ⤢, ✕
    const parkPillBtn = floatingCart.locator('button[aria-label="Einkaufswagen minimieren"]');
    const fullScreenCartBtn = floatingCart.locator('button[aria-label="Einkaufswagen Vollbild"]');
    const closeCartBtn = floatingCart.locator('button[aria-label="Einkaufswagen schließen"]');
    await expect(parkPillBtn).toBeVisible();
    await expect(fullScreenCartBtn).toBeVisible();
    await expect(closeCartBtn).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 6 – Schwebender Einkaufswagen geöffnet');

    // Pill-Minimierung testen: Klick auf —
    await parkPillBtn.click();
    await expect(floatingCart).toBeHidden();
    const restoredPill = page.locator('button[aria-label="Einkaufswagen Pill wiederherstellen"]');
    await expect(restoredPill).toBeVisible();
    await expect(restoredPill).toContainText('offen');

    // Pill antippen -> stellt schwebenden Einkaufswagen wieder her
    await restoredPill.click();
    await expect(floatingCart).toBeVisible();

    // Schließen testen: Klick auf ✕
    await closeCartBtn.click();
    await expect(floatingCart).toBeHidden();

    // 7. 1-Fokus-Overlay testen
    await hexBtn.click();
    await stage1Region.locator('button[aria-label="Schnellauswahl öffnen"]').click();
    await expect(fanRegion).toBeVisible();
    const focusBtn = fanRegion.locator('button:has-text("1-Fokus")');
    await focusBtn.click();

    const focusOverlay = page.locator('div[role="dialog"][aria-label="1-Fokus-Modus"]');
    await expect(focusOverlay).toBeVisible();
    const parkBtn = focusOverlay.locator('button:has-text("Erstmal parken")');
    const doneBtn = focusOverlay.locator('button:has-text("Erledigt ✓")');
    await expect(parkBtn).toBeVisible();
    await expect(doneBtn).toBeVisible();
    await expect(focusOverlay.locator('button:has-text("5-Min-Start")')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 6 – 1-Fokus-Overlay geöffnet');

    // 1-Fokus schließen
    await focusOverlay.locator('button[aria-label="Schließen"]').click();
    await expect(focusOverlay).toBeHidden();

    // 6b. Organischer Fluss: Stufe 1 erneut öffnen & über ✕ sauber schließen
    await hexBtn.click();
    await expect(stage1Region).toBeVisible();
    await stage1Region.locator('button[aria-label="Begleiter schließen"]').click();
    await expect(stage1Region).toBeHidden();
    await expect(hexBtn).toBeVisible(); // Sechseck wieder sichtbar (Stufe 0)
    await assertNoHorizontalOverflow(page, 'Station 6 – Stufe 1 schließt sauber zurück auf Stufe 0');

    // 8. Umschalten in der Zentrale auf die klassische Leiste
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();

    const section2Btn = page.locator('button:has-text("Fokus, Bedienung & Smartphone")');
    await section2Btn.click();

    // Umschalter für Sechskant-Daumenmodul betätigen -> ausschalten
    const thumbToggleBtn = page.locator('button[aria-label="Sechskant-Daumenmodul umschalten"]');
    await expect(thumbToggleBtn).toBeVisible();
    await expect(thumbToggleBtn).toContainText('Eingeschaltet');
    await thumbToggleBtn.click();
    await expect(thumbToggleBtn).toContainText('Ausgeschaltet');

    // Zurück zur Hauptansicht
    await page.locator('button:has-text("Zurück")').click();

    // Sechskant ist ausgeblendet, klassische Leiste ist eingeblendet
    await expect(hexBtn).toBeHidden();
    const bottomBarInput = page.locator('input[placeholder*="Frag mich"]');
    await expect(bottomBarInput).toBeVisible();
    const voiceBtn = page.locator('button[aria-label="Sofort sprechen"]');
    await expect(voiceBtn).toBeVisible();

    // VoiceModal über klassische Leiste öffnen
    await voiceBtn.click();
    const classicModalHeader = page.locator('div[role="dialog"][aria-label="KI-Sprachassistent Dialog"]');
    await expect(classicModalHeader).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 6 – VoiceModal geöffnet');

    // Modus-Schalter prüfen (kein Doppel-Blitz)
    const modeSwitchBtn = page.locator('button[aria-label="KI-Modus umschalten"]').first();
    await expect(modeSwitchBtn).toBeVisible();
    const zapIconsInModeBtn = modeSwitchBtn.locator('svg.lucide-zap');
    expect(await zapIconsInModeBtn.count()).toBeLessThanOrEqual(1);

    // VoiceModal schließen
    await page.locator('button[aria-label="Schließen"]').first().click();
    await expect(classicModalHeader).toBeHidden();

    // 9. Zurück zur Zentrale und Sechskant wieder aktivieren
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await section2Btn.click();
    const thumbOffBtn = page.locator('button[aria-label="Sechskant-Daumenmodul umschalten"]');
    await expect(thumbOffBtn).toContainText('Ausgeschaltet');
    await thumbOffBtn.click();
    await expect(thumbOffBtn).toContainText('Eingeschaltet');
    await page.locator('button:has-text("Zurück")').click();

    // Sechskant-Button ist wieder sichtbar
    await expect(hexBtn).toBeVisible();
  });

  test('Station 7 – Die „Zentrale“ (BackofficeWorkspace): Komplettes Inventar, 5 Bereiche zugeklappt, Fußzeile, alle Bereiche funktionstüchtig', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');

    // Über NavigationDrawer in die Zentrale navigieren
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();

    // Zentrale geöffnet
    const zentraleTitle = page.locator('text=BANDIT.OS Zentrale');
    await expect(zentraleTitle).toBeVisible();

    // 5 Überbereiche prüfen
    const section1Btn = page.locator('button:has-text("Projekte & Werkzeuge")');
    const section2Btn = page.locator('button:has-text("Fokus, Bedienung & Smartphone")');
    const section3Btn = page.locator('button:has-text("KI & Stimme")');
    const section4Btn = page.locator('button:has-text("Erinnerungen, Vorarbeiter & Smart Home")');
    const section5Btn = page.locator('button:has-text("Daten, Backup & System")');

    await expect(section1Btn).toBeVisible();
    await expect(section2Btn).toBeVisible();
    await expect(section3Btn).toBeVisible();
    await expect(section4Btn).toBeVisible();
    await expect(section5Btn).toBeVisible();

    // Standardmäßig alle 5 ZUGEKLAPPT (Inhalte verborgen)
    await expect(page.locator('text=Aktive Modul-Bereiche')).toBeHidden();
    await expect(page.locator('text=ADHS- & Fokus-Unterstützung')).toBeHidden();
    await expect(page.locator('input[placeholder*="Gemini API-Key"]')).toBeHidden();
    await expect(page.locator('text=Proaktive Erinnerungen (Banner & Desktop)')).toBeHidden();
    await expect(page.locator('text=Vorlagen-Tresor (Blueprints)')).toBeHidden();

    // Fußzeile: Build-Stempel und „Neu laden“-Button sichtbar
    const buildStamp = page.locator('text=/Build .+/');
    await expect(buildStamp).toBeVisible();
    const reloadBtn = page.locator('button:has-text("Neu laden")');
    await expect(reloadBtn).toBeVisible();

    // ── Bereich 1 aufklappen: Projekte & Werkzeuge ──
    await section1Btn.click();
    await assertNoHorizontalOverflow(page, 'Station 7 – Bereich 1 geöffnet');

    // Volle Projektnamen ohne Pi…/Ba…-Quetschung
    const pizzaCard = page.locator('button:has-text("Pizza Bandit")').first();
    const backstubeCard = page.locator('button:has-text("Baustelle Bäckerei")').first();
    const privatCard = page.locator('button:has-text("Privat & Alltag")').first();
    await expect(pizzaCard).toBeVisible();
    await expect(backstubeCard).toBeVisible();
    await expect(privatCard).toBeVisible();

    // Projekt Pizza Bandit aufklappen
    await pizzaCard.click();
    await assertNoHorizontalOverflow(page, 'Station 7 – Projekt Pizza Bandit aufgeklappt');

    // Schalter „Gesamt-Übersicht“ prüfen
    const overviewToggle = page.locator('button[aria-label="Gesamt-Übersicht für dieses Projekt umschalten"]');
    await expect(overviewToggle).toBeVisible();
    await expect(overviewToggle).toContainText('Aktiviert');

    // Farb-Presets, Bild-Tausch, enabledTabs/Module, JSON-Export, Archivieren, Vorschriften-Wächter Schalter vorhanden
    await expect(page.locator('text=Akzentfarbe:')).toBeVisible();
    await expect(page.locator('button:has-text("Bild ändern")')).toBeVisible();
    await expect(page.locator('text=Aktive Modul-Bereiche')).toBeVisible();
    await expect(page.locator('text=Vorschriften-Wächter (⚖️) im Fächer anzeigen')).toBeVisible();
    await expect(page.locator('button:has-text("JSON")').first()).toBeVisible();
    await expect(page.locator('button:has-text("Archivieren")').first()).toBeVisible();

    // ── Bereich 2 aufklappen: Fokus, Bedienung & Optik ──
    await section2Btn.click();
    await assertNoHorizontalOverflow(page, 'Station 7 – Bereich 2 geöffnet');

    // Sechskant-Daumenmodul & Parkplatz
    await expect(page.locator('text=Sechskant-Daumenmodul (Einhand-Steuerung)')).toBeVisible();
    await expect(page.locator('text=Parkplatz für Einhand-Bedienung:')).toBeVisible();

    // 3-Stufen Hintergrundbeleuchtung
    await expect(page.locator('text=Organische Hintergrundbeleuchtung')).toBeVisible();
    const ambientOffBtn = page.locator('button[aria-label="Hintergrundbeleuchtung Aus"]');
    const ambientStaticBtn = page.locator('button[aria-label="Hintergrundbeleuchtung Statisch"]');
    const ambientShimmerBtn = page.locator('button[aria-label="Hintergrundbeleuchtung Sanftes Schimmern"]');
    await expect(ambientOffBtn).toBeVisible();
    await expect(ambientStaticBtn).toBeVisible();
    await expect(ambientShimmerBtn).toBeVisible();

    // ADHS & Fokus
    await expect(page.locator('text=ADHS- & Fokus-Unterstützung')).toBeVisible();
    await expect(page.locator('text=ADHS-Unterstützung insgesamt')).toBeVisible();

    // Tagesplaner
    await expect(page.locator('text=Tagesplaner & Kalender-Export')).toBeVisible();
    await expect(page.locator('button:has-text(".ics Export")')).toBeVisible();

    // Cover-Display
    await expect(page.locator('text=Flip-7-Cover-Display & Selbst-Checks')).toBeVisible();
    await expect(page.locator('button:has-text("Frontdisplay-Kompaktansicht öffnen")')).toBeVisible();

    // ── Bereich 3 aufklappen: KI & Stimme ──
    await section3Btn.click();
    await assertNoHorizontalOverflow(page, 'Station 7 – Bereich 3 geöffnet');

    // Gemini API-Key
    const apiKeyInput = page.locator('input[placeholder*="Gemini API-Key"]');
    await expect(apiKeyInput).toBeVisible();

    // 3-Stufen-Denktiefe sichtbar & Experten-Modell-Fallback standardmäßig zugeklappt
    await expect(page.locator('[data-testid="thinking-depth-blitz"]')).toBeVisible();
    await expect(page.locator('[data-testid="thinking-depth-standard"]')).toBeVisible();
    await expect(page.locator('[data-testid="thinking-depth-deep"]')).toBeVisible();

    const fallbackAccordion = page.locator('[data-testid="toggle-advanced-model-fallback"]');
    await expect(fallbackAccordion).toBeVisible();
    await expect(fallbackAccordion).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('select:has(option[value="SMART_PRO"])')).toHaveCount(0);
    await fallbackAccordion.click();
    const modelSelect = page.locator('select:has(option[value="SMART_PRO"])');
    await expect(modelSelect).toBeVisible();
    await fallbackAccordion.click();

    // Stimme „Gisela“ (Azure Speech + Test-Button)
    await expect(page.locator('text=Stimme „Gisela" (Microsoft Azure Neural TTS)')).toBeVisible();
    await expect(page.locator('input[placeholder*="Azure Speech API-Key"]')).toBeVisible();
    await expect(page.locator('input[placeholder*="Azure Region"]')).toBeVisible();
    await expect(page.locator('button:has-text("Stimme Gisela testen")')).toBeVisible();

    // ── Bereich 4 aufklappen: Erinnerungen, Vorarbeiter & Smart Home ──
    await section4Btn.click();
    await assertNoHorizontalOverflow(page, 'Station 7 – Bereich 4 geöffnet');
    await expect(page.locator('text=Proaktive Erinnerungen (Banner & Desktop)')).toBeVisible();
    await expect(page.locator('[data-testid="toggle-reminders-enabled"]')).toBeVisible();

    // ── Bereich 5 aufklappen: Daten, Backup & System ──
    await section5Btn.click();
    await assertNoHorizontalOverflow(page, 'Station 7 – Bereich 5 geöffnet');

    // Cloud-Sync & Push-Konfiguration
    await expect(page.locator('text=Cloud-Synchronisation & Push-Zentrale')).toBeVisible();
    await expect(page.locator('input[placeholder*="https://sync.example.com"]')).toBeVisible();
    await expect(page.locator('input[placeholder*="ws_bandit_geheim"]')).toBeVisible();
    await expect(page.locator('button:has-text("Jetzt hochladen")')).toBeVisible();
    await expect(page.locator('button:has-text("Jetzt herunterladen")')).toBeVisible();

    // Backup, Export & Import
    await expect(page.locator('text=Backup, Export & Import')).toBeVisible();
    await expect(page.locator('button:has-text("Backup speichern")')).toBeVisible();
    await expect(page.locator('text=Backup laden')).toBeVisible();

    // Backup-Buttons touch-sicher prüfen (>= 44px)
    const backupSaveBtn = page.locator('button:has-text("Backup speichern")');
    const backupSaveBtnBox = await backupSaveBtn.boundingBox();
    expect(backupSaveBtnBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    const backupLoadLabel = page.locator('label:has-text("Backup laden")');
    await expect(backupLoadLabel).toBeVisible();
    const backupLoadBtnBox = await backupLoadLabel.boundingBox();
    expect(backupLoadBtnBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    const projectImportLabel = page.locator('label:has-text("Projekt importieren")');
    await expect(projectImportLabel).toBeVisible();
    const projectImportBtnBox = await projectImportLabel.boundingBox();
    expect(projectImportBtnBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    await assertNoHorizontalOverflow(page, 'Station 7 – Backup-Kontrollen touch-sicher');

    // Vorlagen-Tresor (Blueprints)
    await expect(page.locator('text=Vorlagen-Tresor (Blueprints)')).toBeVisible();
    await expect(page.locator('text=Aktuelles Projekt als wiederverwendbare Vorlage sichern')).toBeVisible();

    // Zurück zur Hauptansicht
    await page.locator('button:has-text("Zurück")').click();
    await expect(zentraleTitle).toBeHidden();
  });

  test('Station 8 – Deep-Links & Gesamt-Schalter: Aufgaben-⋮-Menü öffnet gezielt Fokus in Zentrale & Gesamt-Schalter verbirgt Gesamt-Tab', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);

    // 1. Im Tasks-⋮-Menü den Button "Aufgaben-Einstellungen & ADHS" anklicken
    const moreMenuBtn = page.locator('button[aria-label="Weitere Aufgaben-Aktionen"]');
    await expect(moreMenuBtn).toBeVisible();
    await moreMenuBtn.click();

    const taskSettingsBtn = page.locator('button:has-text("Aufgaben-Einstellungen & ADHS")');
    await expect(taskSettingsBtn).toBeVisible();
    await taskSettingsBtn.click();

    // Zentrale ist geöffnet
    const zentraleTitle = page.locator('text=BANDIT.OS Zentrale');
    await expect(zentraleTitle).toBeVisible();

    // Bereich „Fokus, Bedienung & Optik“ ist direkt gezielt aufgeklappt
    await expect(page.locator('text=ADHS- & Fokus-Unterstützung')).toBeVisible();
    await expect(page.locator('text=ADHS-Unterstützung insgesamt')).toBeVisible();

    // Kein Überlauf
    await assertNoHorizontalOverflow(page, 'Station 8 – Deep-Link Zentrale Fokus');

    // 2. Gesamt-Schalter in Bereich 1 testen: Wenn deaktiviert, verschwindet der Gesamt-Tab
    await page.locator('button:has-text("Projekte & Werkzeuge")').click();
    const pizzaCard = page.locator('button:has-text("Pizza Bandit")').first();
    await pizzaCard.click();

    const overviewToggle = page.locator('button[aria-label="Gesamt-Übersicht für dieses Projekt umschalten"]');
    await expect(overviewToggle).toBeVisible();
    await expect(overviewToggle).toContainText('Aktiviert');

    // Ausschalten
    await overviewToggle.click();
    await expect(overviewToggle).toContainText('Deaktiviert');

    // Zurück zur Hauptansicht
    await page.locator('button:has-text("Zurück")').click();

    // Drawer öffnen und prüfen, dass "Gesamt" für Pizza Bandit nicht mehr sichtbar ist
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    const gesamtTabBtn = page.locator('div.space-y-3 button:has-text("Gesamt")');
    await expect(gesamtTabBtn).toHaveCount(0);

    // Drawer wieder schließen
    await page.locator('button:has(svg.lucide-x)').first().click();
  });

  test('Station 9 – Werkzeuge / ExtrasView: 3 POS-Slots, touch-sichere Buttons, ⚙-Einstellungen, Katalog-Dropdown, lokale Überschreibung & Teigrechner-Einstellungen', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);

    // In Extras navigieren (über Drawer -> Werkzeuge oder direkt Tab)
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    // Suche nach Werkzeuge-Button im Drawer
    const extrasBtn = page.locator('button:has-text("Werkzeuge"), button:has-text("Extras")').first();
    await expect(extrasBtn).toBeVisible({ timeout: 5000 });
    await extrasBtn.click();

    // ExtrasView muss sichtbar sein (POS-Clicker oder Teigrechner vorhanden)
    await assertNoHorizontalOverflow(page, 'Station 9 – ExtrasView geöffnet');

    // ── 1. Genau 3 aktive Pizza-Slots mit touch-sicheren Minus-Buttons prüfen ──
    const posSection = page.locator('[aria-label="POS Pizza-Slots"]');
    await expect(posSection).toBeVisible({ timeout: 8000 });

    const slots = posSection.locator('[data-testid^="pos-slot-"]');
    await expect(slots).toHaveCount(3);

    // Minus-Buttons müssen >= 44px sein
    const firstSlot = slots.first();
    const minusBtn = firstSlot.locator('button[aria-label$="minus"]');
    await expect(minusBtn).toBeVisible();
    const minusBtnBox = await minusBtn.boundingBox();
    expect(minusBtnBox?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(minusBtnBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    // Plus-Button ebenfalls touch-sicher
    const plusBtn = firstSlot.locator('button[aria-label$="plus"]');
    await expect(plusBtn).toBeVisible();
    const plusBtnBox = await plusBtn.boundingBox();
    expect(plusBtnBox?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(plusBtnBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    await assertNoHorizontalOverflow(page, 'Station 9 – 3 POS-Slots sichtbar');

    // ── 2. ⚙-Einstellungsmenü öffnen ──
    const settingsBtn = page.locator('button[aria-label="Einstellungen öffnen"]').first();
    await expect(settingsBtn).toBeVisible();
    await settingsBtn.click();

    // Einstellungen-Panel muss sichtbar sein
    const slotsPanel = page.locator('[aria-label="Aktive Zähler-Slots Einstellungen"]');
    await expect(slotsPanel).toBeVisible({ timeout: 3000 });
    await assertNoHorizontalOverflow(page, 'Station 9 – ⚙ Einstellungen geöffnet');

    // ── 3. Katalog-Dropdown im ersten Slot ansteuern und andere Sorte wählen ──
    const firstDropdown = slotsPanel.locator('select[aria-label="Sorte aus Katalog wählen"]').first();
    await expect(firstDropdown).toBeVisible();

    // Optionen laden und zweite Option wählen
    const options = await firstDropdown.locator('option').all();
    expect(options.length).toBeGreaterThan(1);
    const secondOptionValue = await options[1].getAttribute('value') ?? '';
    if (secondOptionValue) {
      await firstDropdown.selectOption(secondOptionValue);
    }

    // ── 4. Titel lokal bearbeiten ──
    const titleInput = slotsPanel.locator('input[aria-label="Slot-Titel lokal bearbeiten"]').first();
    await expect(titleInput).toBeVisible();
    await titleInput.fill('Event-Spezial 🍕');

    // Event-Anpassung-Indikator muss in Haupt-Slot erscheinen
    // (isLocallyOverridden = true nach Titeländerung)
    // Einstellungen schließen und Bühne prüfen
    const closeSettingsBtn = page.locator('button[aria-label="Einstellungen schließen"]').first();
    await closeSettingsBtn.click();

    // Im Slot: Event-Anpassung-Badge muss sichtbar sein
    const overrideIndicator = firstSlot.locator('[aria-label="Event-Anpassung aktiv"]');
    await expect(overrideIndicator).toBeVisible({ timeout: 3000 });
    await assertNoHorizontalOverflow(page, 'Station 9 – Lokale Überschreibung angezeigt');

    // ── 5. Katalog-Tab prüfen: Original-Stammdaten unverändert ──
    // Einstellungen erneut öffnen
    await settingsBtn.click();
    // Zum Katalog-Tab wechseln
    const catalogTabBtn = page.locator('button[aria-label="Pizza-Katalog"]');
    await expect(catalogTabBtn).toBeVisible();
    await catalogTabBtn.click();

    const catalogSection = page.locator('[aria-label="Pizza-Katalog Stammdaten"]');
    await expect(catalogSection).toBeVisible({ timeout: 3000 });

    // Mindestens 3 Catalog-Einträge vorhanden (Stammdaten unverändert)
    const catalogEntries = catalogSection.locator('span.text-xs.font-semibold.text-white');
    const entryCount = await catalogEntries.count();
    expect(entryCount).toBeGreaterThanOrEqual(3);

    // Originaltitel aus Katalog noch vorhanden (nicht überschrieben)
    // "Margherita Klassik" ist der Standard-Erststart-Eintrag
    await expect(catalogSection.locator('span:has-text("Margherita Klassik")')).toBeVisible();

    await assertNoHorizontalOverflow(page, 'Station 9 – Katalog-Stammdaten unverändert');

    // ── 6. Einstellungen schließen ──
    await closeSettingsBtn.click();
    await expect(slotsPanel).toBeHidden({ timeout: 3000 });

    // ── 7. Teigrechner-⚙-Button prüfen: auf- und zuklappen, 0px Überlauf ──
    const doughSettingsBtn = page.locator('button[aria-label="Teigrechner-Einstellungen öffnen"]');
    await expect(doughSettingsBtn).toBeVisible({ timeout: 5000 });
    await doughSettingsBtn.click();

    const doughSettingsPanel = page.locator('[aria-label="Teigrechner Standard-Vorgaben"]');
    await expect(doughSettingsPanel).toBeVisible({ timeout: 3000 });
    await assertNoHorizontalOverflow(page, 'Station 9 – Teigrechner-Einstellungen geöffnet');

    // Zuklappen – den X-Button INNERHALB des Panels verwenden
    const doughClosePanelXBtn = doughSettingsPanel.locator('button[aria-label="Teigrechner-Einstellungen schließen"]');
    await doughClosePanelXBtn.click();
    await expect(doughSettingsPanel).toBeHidden({ timeout: 3000 });
    await assertNoHorizontalOverflow(page, 'Station 9 – Teigrechner-Einstellungen geschlossen');
  });

  test('Station 10 – Wissen-Löschen mit 4s-Rückgängig & konsolidiertes DeepResearch/Beleg-Scanner-Modal (390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);

    // 1. Wissen-Ansicht über Drawer öffnen
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('button:has-text("Wissen")').first().click();

    const knowledgeSection = page.locator('section:has(h3:has-text("Wissen"))');
    await expect(knowledgeSection).toBeVisible();

    const knowledgeCards = knowledgeSection.locator('div[id^="item-card-"]');
    const initialCount = await knowledgeCards.count();
    expect(initialCount).toBeGreaterThan(0);

    const firstCard = knowledgeCards.first();
    const firstTitle = ((await firstCard.locator('h4').textContent()) || '').trim();
    expect(firstTitle.length).toBeGreaterThan(0);

    // Wissenseintrag aufklappen
    await firstCard.locator('> div.cursor-pointer').click();

    // Touch-sicheren Löschen-Button (>= 44px) prüfen und klicken
    const deleteBtn = firstCard.locator('button:has-text("Löschen")');
    await expect(deleteBtn).toBeVisible();
    const deleteBox = await deleteBtn.boundingBox();
    expect(deleteBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await deleteBtn.click();

    await expect(knowledgeCards).toHaveCount(initialCount - 1);

    // 4-Sekunden-Rückgängig-Leiste prüfen & antippen
    const undoStatus = page.locator('[data-testid="undo-toast-bar"]');
    await expect(undoStatus).toBeVisible({ timeout: 3000 });
    const undoBtn = undoStatus.locator('button:has-text("Rückgängig")');
    await expect(undoBtn).toBeVisible();
    await undoBtn.click();
    await expect(undoStatus).toBeHidden();

    // Eintrag ist wiederhergestellt
    await expect(knowledgeCards).toHaveCount(initialCount);
    await expect(knowledgeSection.locator(`h4:has-text("${firstTitle}")`)).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 10 – Wissen Löschen & Rückgängig');

    // 2. Konsolidiertes Modal (Deep Research & Beleg-Scanner) über Hex-Button -> Schnellauswahl -> Wächter ⚖️ öffnen
    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    const stage1Region = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
    await expect(stage1Region).toBeVisible();
    await stage1Region.locator('button[aria-label="Schnellauswahl öffnen"]').click();

    const fanRegion = page.locator('div[role="region"][aria-label="Daumen-Fächer"]');
    await expect(fanRegion).toBeVisible();
    await fanRegion.locator('button:has-text("Wächter ⚖️")').click();

    const researchDialog = page.locator('div[role="dialog"][aria-label="Deep Research, Beleg-Scanner & Cloud"]');
    await expect(researchDialog).toBeVisible();
    await expect(researchDialog.locator('h3:has-text("Deep Research")')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 10 – Modal Deep Research');

    // Auf Beleg-Scanner umschalten & prüfen
    await researchDialog.locator('button:has-text("Beleg-Scanner")').click();
    await expect(researchDialog.locator('h3:has-text("Beleg-Scan")')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 10 – Modal Beleg-Scanner');

    // Modal sauber schließen
    await researchDialog.locator('button[aria-label="Schließen"]').click();
    await expect(researchDialog).toBeHidden();
  });

  test('Station 11 – Aufklappbare Sammel-Tasks: subTasks anlegen, Vorschau & Zähler (0/2 -> 1/2), Schritt-Rotation, Auto-Abschluss & Rückgängig', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);

    const tasksSection = page.locator('section:has(h3:has-text("Tasks"))');
    await expect(tasksSection).toBeVisible();

    // Ersten offenen Task ansteuern und über ID verfolgen
    const firstCard = tasksSection.locator('div[id^="item-card-"]').first();
    await expect(firstCard).toBeVisible();
    const cardId = await firstCard.getAttribute('id');
    expect(cardId).toBeTruthy();
    const card = page.locator(`#${cardId}`);

    // 1. Aufgabe aufklappen (Zone 2) & 2 Arbeitsschritte anlegen
    await card.locator('.cursor-pointer').nth(1).click();

    const subInput = card.locator('input[placeholder*="Arbeitsschritt hinzufügen"]');
    const subAddBtn = card.locator('button[aria-label="Arbeitsschritt hinzufügen"]');
    await expect(subInput).toBeVisible();

    await subInput.fill('Schritt A');
    await subAddBtn.click();
    await subInput.fill('Schritt B');
    await subAddBtn.click();

    await expect(card.locator('text=Schritt A')).toBeVisible();
    await expect(card.locator('text=Schritt B')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 11 – Arbeitsschritte angelegt');

    // 2. Karte zuklappen -> Mono-Zähler 0/2 und Vorschauzeile „Nächster: Schritt A“ prüfen
    await card.locator('.cursor-pointer').nth(1).click();
    await expect(card.locator('span.font-mono:has-text("0/2")')).toBeVisible();
    await expect(card.locator('text=Nächster:')).toBeVisible();
    await expect(card.locator('text=Schritt A')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 11 – Sammel-Task zugeklappt');

    // 3. Wieder aufklappen & Schritt A abhaken -> Zähler 1/2 & Rotation auf Schritt B
    await card.locator('.cursor-pointer').nth(1).click();
    await card.locator('button[aria-label="Arbeitsschritt Schritt A abhaken"]').click();
    await expect(card.locator('span.font-mono:has-text("1/2")')).toBeVisible({ timeout: 3000 });
    await expect(card.locator('[data-active-step="true"]:has-text("Schritt B")')).toBeVisible();

    // Zuklappen und verifizieren, dass Vorschau auf Schritt B rotiert ist
    await card.locator('.cursor-pointer').nth(1).click();
    await expect(card.locator('text=Schritt B')).toBeVisible();

    // 4. Wieder aufklappen & Schritt B abhaken -> Auto-Abschluss des Haupt-Tasks + 4s-Rückgängig-Leiste
    await card.locator('.cursor-pointer').nth(1).click();
    await card.locator('button[aria-label="Arbeitsschritt Schritt B abhaken"]').click();

    const undoStatus = page.locator('[data-testid="undo-toast-bar"]');
    await expect(undoStatus).toBeVisible({ timeout: 3000 });
    const undoBtn = undoStatus.locator('button:has-text("Rückgängig")');
    await expect(undoBtn).toBeVisible();

    // Haupt-Task ist nun automatisch als erledigt markiert
    await expect(card.locator('button[aria-label="Als unerledigt markieren"]')).toBeVisible();

    // Rückgängig tippen -> Haupt-Task & Schritt B wieder offen
    await undoBtn.click();
    await expect(undoStatus).toBeHidden();
    await expect(card.locator('button[aria-label="Als erledigt markieren"]')).toBeVisible();
    await expect(card.locator('span.font-mono:has-text("1/2")')).toBeVisible();
    await expect(card.locator('[data-active-step="true"]:has-text("Schritt B")')).toBeVisible();

    await assertNoHorizontalOverflow(page, 'Station 11 – Auto-Abschluss & Rückgängig');
  });

  test('Station 12 – Proaktive Erinnerungen: Schnell-Chip setzen, fälliges Honig-Gold-Banner auslösen & +30 Min Snooze (390px-Schutz)', async ({ page }) => {
    await page.clock.install({ time: new Date(2026, 11, 10, 14, 0, 0) });
    await page.clock.resume();
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);

    const tasksSection = page.locator('section:has(h3:has-text("Tasks"))');
    await expect(tasksSection).toBeVisible();

    const firstCard = tasksSection.locator('div[id^="item-card-"]').first();
    await expect(firstCard).toBeVisible();
    const cardId = await firstCard.getAttribute('id');
    expect(cardId).toBeTruthy();
    const card = page.locator(`#${cardId}`);

    // 1. Aufgabe aufklappen -> Bearbeiten öffnen -> Schnell-Chip „Abend-Check 20:00“ setzen & speichern
    await card.locator('.cursor-pointer').nth(1).click();
    await card.locator('button:has-text("Bearbeiten")').click();

    const eveningChip = card.locator('button:has-text("Abend-Check 20:00")');
    await expect(eveningChip).toBeVisible();
    await eveningChip.click();
    await card.locator('button:has-text("Speichern")').click();

    // Ruhiges Mono-Meta-Tag ⏰ 20:00 auf der Karte prüfen
    const reminderMeta = card.locator('span.font-mono:has-text("⏰")');
    await expect(reminderMeta).toBeVisible();
    await expect(reminderMeta).toContainText('20:00');
    await assertNoHorizontalOverflow(page, 'Station 12 – Erinnerung auf Karte gesetzt');

    // 2. Fällige Erinnerungszeit (2 Minuten in der Vergangenheit) setzen -> Honig-Gold-Banner erscheint
    await card.locator('button:has-text("Bearbeiten")').click();
    const pastLocalValue = await page.evaluate(() => {
      const d = new Date(Date.now() - 2 * 60 * 1000);
      const y = d.getFullYear();
      const mo = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const h = String(d.getHours()).padStart(2, '0');
      const mi = String(d.getMinutes()).padStart(2, '0');
      return `${y}-${mo}-${day}T${h}:${mi}`;
    });
    const dtInput = card.locator('input[type="datetime-local"]');
    await expect(dtInput).toBeVisible();
    await dtInput.fill(pastLocalValue);
    await card.locator('button:has-text("Speichern")').click();

    const reminderBanner = page.locator('[data-testid="in-app-reminder-banner"]');
    await expect(reminderBanner).toBeVisible({ timeout: 5000 });

    const doneBtn = reminderBanner.locator('button:has-text("Erledigt")');
    const snoozeBtn = reminderBanner.locator('button:has-text("+30 Min")');
    const okBtn = reminderBanner.locator('button:has-text("OK")');

    await expect(doneBtn).toBeVisible();
    await expect(snoozeBtn).toBeVisible();
    await expect(okBtn).toBeVisible();

    for (const btn of [doneBtn, snoozeBtn, okBtn]) {
      const box = await btn.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    await assertNoHorizontalOverflow(page, 'Station 12 – Erinnerungsbanner sichtbar');

    // 3. Auf +30 Min tippen -> Banner verschwindet sauber und poppt nicht erneut auf
    await snoozeBtn.click();
    await expect(reminderBanner).toBeHidden();
    await page.waitForTimeout(300);
    await expect(reminderBanner).toBeHidden();
    await assertNoHorizontalOverflow(page, 'Station 12 – Nach +30 Min Snooze');
  });

  test('Station 13 – Unsichtbare 3-Modi-Erkennung: Zentrale-Schalter (min-h-[44px]), Reload-Persistenz & VoiceModal ohne UI-Überladung (390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');

    // 1. Zentrale -> Sektion 3 KI & Stimme „Gisela“ öffnen
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("KI & Stimme")').click();
    await assertNoHorizontalOverflow(page, 'Station 13 – Zentrale Sektion 3 geöffnet');

    const continuousToggle = page.locator('button[aria-label="Durchgehendes Gespräch umschalten"]');
    const autoModeToggle = page.locator('button[aria-label="Automatische Gesprächsmodus-Erkennung umschalten"]');

    await expect(continuousToggle).toBeVisible();
    await expect(autoModeToggle).toBeVisible();
    await expect(continuousToggle).toContainText('Aktiv');
    await expect(autoModeToggle).toContainText('Aktiv');

    for (const btn of [continuousToggle, autoModeToggle]) {
      const box = await btn.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    // 2. Beide Schalter umschalten & nach Reload auf Persistenz prüfen
    await autoModeToggle.click();
    await expect(autoModeToggle).toContainText('Aus');
    await continuousToggle.click();
    await expect(continuousToggle).toContainText('Aus');
    await assertNoHorizontalOverflow(page, 'Station 13 – Schalter umgeschaltet');

    await page.reload();
    await page.waitForLoadState('domcontentloaded');

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("KI & Stimme")').click();

    await expect(autoModeToggle).toContainText('Aus');
    await expect(continuousToggle).toContainText('Aus');

    // Sauber wieder aktivieren & zurück zur Startansicht
    await autoModeToggle.click();
    await expect(autoModeToggle).toContainText('Aktiv');
    await continuousToggle.click();
    await expect(continuousToggle).toContainText('Aktiv');
    await page.locator('button:has-text("Zurück")').click();

    // 3. VoiceModal öffnen & prüfen, dass kein manueller 3-Modi-Klotz den Header überlädt
    const hexBtn = page.locator('button[aria-label="Daumen-Steuerung"]');
    await expect(hexBtn).toBeVisible();
    await hexBtn.click();

    const stage1Region = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
    await expect(stage1Region).toBeVisible();
    await stage1Region.locator('button[aria-label="Vergrößern zu Vollbild"]').click();

    const dialog = page.locator('div[role="dialog"][aria-label="KI-Sprachassistent Dialog"]');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('button[aria-label="KI-Modus umschalten"]')).toBeVisible();
    await expect(dialog.locator('button:has-text("Sammel")')).toHaveCount(0);
    await expect(dialog.locator('button:has-text("Quick")')).toHaveCount(0);

    await assertNoHorizontalOverflow(page, 'Station 13 – VoiceModal ohne 3-Modi-UI-Klotz');

    await dialog.locator('button[aria-label="Schließen"]').click();
    await expect(dialog).toBeHidden();
  });

  test('Station 14 – Sprach-KI Rundum-Sanierung: Satzende-Schutz, Stufe-1-Eingabe & Senden, 0 Fehler & 390px-Schutz', async ({ page }) => {
    // Kontrollierte Web-Speech-Simulation für Android/Mobile-STT-Prüfung (offener Satzanfang)
    await page.addInitScript(() => {
      class MockSpeechRecognition {
        lang = 'de-DE';
        continuous = true;
        interimResults = true;
        maxAlternatives = 1;
        onstart: (() => void) | null = null;
        onresult: ((ev: any) => void) | null = null;
        onerror: ((ev: any) => void) | null = null;
        onend: (() => void) | null = null;

        start() {
          setTimeout(() => {
            this.onstart?.();
            setTimeout(() => {
              const resultItem = [{ transcript: 'Notiere mal Aufgabe für' }];
              this.onresult?.({ results: [resultItem] });
            }, 60);
          }, 20);
        }

        stop() {
          this.onend?.();
        }
      }
      (window as any).webkitSpeechRecognition = MockSpeechRecognition;
      (window as any).SpeechRecognition = MockSpeechRecognition;
    });

    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);

    const hexBtn = page.locator('button[aria-label="Daumen-Steuerung"]');
    await expect(hexBtn).toBeVisible();

    // 1. Sechskant-Begleiter öffnen (Stufe 1) -> Synchroner Audio-Unlock & STT startet
    await hexBtn.click();
    const stage1Region = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
    await expect(stage1Region).toBeVisible();

    // Offener Satzanfang ("Notiere mal Aufgabe für") darf NICHT nach 2000ms durch Quick abgehackt werden
    const stage1Input = stage1Region.locator('input[placeholder*="Befehl oder Notiz"]');
    await expect(stage1Input).toHaveValue(/Notiere mal Aufgabe für/, { timeout: 3000 });
    await page.waitForTimeout(2300);
    await expect(stage1Region.locator('text=Höre zu...')).toBeVisible();
    await expect(stage1Input).toHaveValue(/Notiere mal Aufgabe für/);
    await assertNoHorizontalOverflow(page, 'Station 14 – Offener Satzanfang bleibt aktiv');

    // 2. Textfeld in Stufe 1 direkt befüllen (pausiert Auto-Send-Timer) & per Sechseck sofort absenden
    await expect(stage1Input).toBeVisible();
    await stage1Input.fill('Notiere mal Aufgabe für Pizzaofen prüfen');

    const stage1HexSend = stage1Region.locator('[data-testid="stage1-hex-action"]');
    await expect(stage1HexSend).toHaveAttribute('aria-label', 'Jetzt absenden');
    await stage1HexSend.click();

    // Aufgabe wurde lokal angelegt und in TasksView eingetragen
    const tasksSection = page.locator('section:has(h3:has-text("Tasks"))');
    await expect(tasksSection.locator('text=/Pizzaofen prüfen/i')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('[data-testid="companion-action-tile"]')).toContainText(/Pizzaofen prüfen/i);
    await assertNoHorizontalOverflow(page, 'Station 14 – Nach Stufe-1-Eingabe & Senden');

    // 2b. Langer Grübel-/Sabbel-Text (ohne API-Key / im Offline-Fallback) legt KEINEN unerwünschten Task automatisch an
    const taskCountBefore = await tasksSection.locator('div[id^="item-card-"]').count();
    await expect(stage1Input).toBeVisible();
    await stage1Input.fill(
      'Ich überlege gerade ob wir beim nächsten Event vielleicht den Arbeitstisch etwas weiter nach links schieben sollten damit alle genug Platz haben'
    );
    await expect(stage1HexSend).toHaveAttribute('aria-label', 'Jetzt absenden');
    await stage1HexSend.click();

    await expect(stage1Region.locator('text=/nichts automatisch|Offline|Gisela antwortet/i').first()).toBeVisible({
      timeout: 5000
    });
    await expect(tasksSection.locator('div[id^="item-card-"]')).toHaveCount(taskCountBefore);
    await expect(tasksSection).not.toContainText('Ich überlege gerade');
    await assertNoHorizontalOverflow(page, 'Station 14 – Langer Grübel-Text ohne blinde Task-Anlage');

    // 3. Sauberes Schließen zurück auf Stufe 0 über ✕
    await stage1Region.locator('button[aria-label="Begleiter schließen"]').click();
    await expect(stage1Region).toBeHidden();
    await expect(hexBtn).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 14 – Sauber geschlossen zurück auf Stufe 0');
  });

  test('Station 15 – Zentrale v2: 5 Bereiche standardmäßig zugeklappt, 390-px-Hygiene in allen 5 Bereichen, 2-Stufen-Reset-Schutz & Knowledge-Deep-Link auf KI', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);

    // 1. Zentrale normal öffnen -> alle 5 Überbereiche sind standardmäßig ZUGEKLAPPT, Build-Stempel sichtbar
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();

    await expect(page.locator('text=BANDIT.OS Zentrale')).toBeVisible();
    await expect(page.locator('text=/Build .+/')).toBeVisible();

    const sections = [
      { label: 'Projekte & Werkzeuge', name: 'Bereich 1' },
      { label: 'Fokus, Bedienung & Smartphone', name: 'Bereich 2' },
      { label: 'KI & Stimme', name: 'Bereich 3' },
      { label: 'Erinnerungen, Vorarbeiter & Smart Home', name: 'Bereich 4' },
      { label: 'Daten, Backup & System', name: 'Bereich 5' }
    ];

    for (const sec of sections) {
      const btn = page.locator(`button:has-text("${sec.label}")`);
      await expect(btn).toBeVisible();
      await expect(btn).toHaveAttribute('aria-expanded', 'false');
    }
    await assertNoHorizontalOverflow(page, 'Station 15 – Zentrale Start (alle 5 zugeklappt)');

    // 2. Alle 5 Bereiche nacheinander aufklappen & 390px-Überlauf + 2-Stufen-Schutz in Bereich 1 prüfen
    for (const sec of sections) {
      const btn = page.locator(`button:has-text("${sec.label}")`);
      await btn.click();
      await expect(btn).toHaveAttribute('aria-expanded', 'true');
      await assertNoHorizontalOverflow(page, `Station 15 – ${sec.name} aufgeklappt`);

      if (sec.name === 'Bereich 1') {
        const resetBtn = page.locator('button:has-text("Projekt-Stammdaten aktualisieren")');
        await expect(resetBtn).toBeVisible();
        await resetBtn.click();

        const warnText = page.locator('text=Setzt alle Projekte auf Werkszustand zurück');
        const cancelResetBtn = page.locator('button:has-text("Abbrechen")');
        const confirmResetBtn = page.locator('button:has-text("Ja, zurücksetzen")');
        await expect(warnText).toBeVisible();
        await expect(cancelResetBtn).toBeVisible();
        await expect(confirmResetBtn).toBeVisible();
        await assertNoHorizontalOverflow(page, 'Station 15 – 2-Stufen-Reset-Schutz sichtbar');

        await cancelResetBtn.click();
        await expect(warnText).toBeHidden();
        await expect(page.locator('button:has-text("Pizza Bandit")').first()).toBeVisible();
      }
    }

    // Zentrale schließen
    await page.locator('button:has-text("Zurück")').click();

    // 3. Deep-Link aus KnowledgeView -> landet direkt in Bereich 3 (KI & Stimme „Gisela“)
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('button:has-text("Wissen")').first().click();

    const knowledgeSettingsBtn = page.locator('button:has-text("Wissen-Einstellungen & Sprachausgabe")');
    await expect(knowledgeSettingsBtn).toBeVisible();
    await knowledgeSettingsBtn.click();

    await expect(page.locator('text=BANDIT.OS Zentrale')).toBeVisible();
    const section3Btn = page.locator('button:has-text("KI & Stimme")');
    await expect(section3Btn).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('input[placeholder*="Gemini API-Key"]')).toBeVisible();
    await expect(page.locator('button:has-text("Stimme Gisela testen")')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 15 – Knowledge-Deep-Link in Bereich 3');
  });

  test('Station 16 – Zentrale v2 Toggle-Offensive: uiDensity large (390px-Schutz), IDB-Persistenz neuer Toggles & Smart-Home geschlossene Schublade', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');

    // 1. Zentrale öffnen -> Bereich 2 (Fokus, Bedienung & Smartphone) aufklappen
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();

    const section2Btn = page.locator('button:has-text("Fokus, Bedienung & Smartphone")');
    await expect(section2Btn).toBeVisible();
    await section2Btn.click();
    await assertNoHorizontalOverflow(page, 'Station 16 – Bereich 2 geöffnet');

    // 2. uiDensity auf Groß umschalten -> data-density="large" & scrollWidth <= 390 prüfen -> zurück auf Standard
    const largeDensityBtn = page.locator('[data-testid="ui-density-large"]');
    const standardDensityBtn = page.locator('[data-testid="ui-density-standard"]');
    await expect(largeDensityBtn).toBeVisible();
    await largeDensityBtn.click();

    await expect
      .poll(async () => page.evaluate(() => document.documentElement.dataset.density))
      .toBe('large');
    await assertNoHorizontalOverflow(page, 'Station 16 – uiDensity large (17px root)');

    await standardDensityBtn.click();
    await expect
      .poll(async () => page.evaluate(() => document.documentElement.dataset.density))
      .toBe('standard');

    // 3. Neue Toggles prüfen, umschalten & Reload-Persistenz in IndexedDB verifizieren
    const organicMotionToggle = page.locator('[data-testid="toggle-organic-motion"]');
    const realityCheckToggle = page.locator('[data-testid="toggle-reality-check"]');
    const flipAutoDetectToggle = page.locator('[data-testid="toggle-flip-cover-auto-detect"]');
    const hapticsToggle = page.locator('[data-testid="toggle-haptics-enabled"]');

    await expect(organicMotionToggle).toContainText('An');
    await expect(realityCheckToggle).toContainText('An');
    await expect(flipAutoDetectToggle).toContainText('An');
    await expect(hapticsToggle).toContainText('An');

    // Selbst-Check-Verlauf standardmäßig zugeklappt prüfen
    const selfCheckHistoryBtn = page.locator('[data-testid="toggle-selfcheck-history"]');
    await expect(selfCheckHistoryBtn).toHaveAttribute('aria-expanded', 'false');
    await expect(selfCheckHistoryBtn).toContainText(/\d+\s+Eintr(ag|äge)/);
    await selfCheckHistoryBtn.click();
    await expect(selfCheckHistoryBtn).toHaveAttribute('aria-expanded', 'true');
    await assertNoHorizontalOverflow(page, 'Station 16 – Selbst-Check-Verlauf aufgeklappt');
    await selfCheckHistoryBtn.click();
    await expect(selfCheckHistoryBtn).toHaveAttribute('aria-expanded', 'false');

    await organicMotionToggle.click();
    await realityCheckToggle.click();
    await flipAutoDetectToggle.click();

    await expect(organicMotionToggle).toContainText('Aus');
    await expect(realityCheckToggle).toContainText('Aus');
    await expect(flipAutoDetectToggle).toContainText('Aus');
    await assertNoHorizontalOverflow(page, 'Station 16 – Toggles umgeschaltet');

    // Kurzes Warten bis IDB-Speicherung abgeschlossen ist, dann Reload
    await page.waitForTimeout(250);
    await page.reload();
    await page.waitForLoadState('domcontentloaded');

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Fokus, Bedienung & Smartphone")').click();

    await expect(page.locator('[data-testid="toggle-organic-motion"]')).toContainText('Aus');
    await expect(page.locator('[data-testid="toggle-reality-check"]')).toContainText('Aus');
    await expect(page.locator('[data-testid="toggle-flip-cover-auto-detect"]')).toContainText('Aus');

    // Sauber zurück auf An schalten
    await page.locator('[data-testid="toggle-organic-motion"]').click();
    await page.locator('[data-testid="toggle-reality-check"]').click();
    await page.locator('[data-testid="toggle-flip-cover-auto-detect"]').click();

    // 4. Bereich 4 (Erinnerungen, Vorarbeiter & Smart Home) öffnen -> Prinzip der geschlossenen Schublade
    const section4Btn = page.locator('button:has-text("Erinnerungen, Vorarbeiter & Smart Home")');
    await section4Btn.click();
    await assertNoHorizontalOverflow(page, 'Station 16 – Bereich 4 geöffnet');

    const smartHomeToggle = page.locator('[data-testid="toggle-smart-home"]');
    const haWebhookInput = page.locator('[data-testid="input-ha-webhook-url"]');
    const haEmbedInput = page.locator('[data-testid="input-ha-embed-url"]');

    await expect(smartHomeToggle).toBeVisible();
    await expect(smartHomeToggle).toContainText('Aus');
    await expect(haWebhookInput).toHaveCount(0);
    await expect(haEmbedInput).toHaveCount(0);

    // Smart Home einschalten -> HA-Felder erscheinen ohne 390-px-Überlauf
    await smartHomeToggle.click();
    await expect(smartHomeToggle).toContainText('An');
    await expect(haWebhookInput).toBeVisible();
    await expect(haEmbedInput).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 16 – Smart Home Felder eingeblendet');

    // Smart Home wieder ausschalten -> Felder wieder komplett versteckt
    await smartHomeToggle.click();
    await expect(smartHomeToggle).toContainText('Aus');
    await expect(haWebhookInput).toHaveCount(0);
    await expect(haEmbedInput).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 16 – Smart Home geschlossen');
  });

  test('Station 17 – Smartphone-Verfügbarkeit Stufe A: App-Shortcut ?action=receipt, Share-Target-Übernahme & Zentrale-Schalter inkl. Reload-Sperre', async ({ page }) => {
    // 1. Aufruf mit ?action=receipt -> Beleg-Scanner direkt sichtbar, ?action=receipt bereinigt
    await page.goto('./?action=receipt');
    await page.waitForLoadState('domcontentloaded');

    await expect(page.locator('h3:has-text("Beleg-Scan")')).toBeVisible({ timeout: 10000 });
    await expect.poll(() => page.url()).not.toContain('action=receipt');
    await assertNoHorizontalOverflow(page, 'Station 17 – ?action=receipt');

    // 2. Aufruf mit ?share_title & ?share_text -> VoiceModal öffnet mit vorbefülltem Text, Honig-Gold-Hinweis & URL bereinigt
    await page.goto('./?share_title=Bauhaus&share_text=2x+Silikon+fuer+Pizza+Bandit');
    await page.waitForLoadState('domcontentloaded');

    const stage1Region = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
    await expect(stage1Region).toBeVisible({ timeout: 10000 });

    const shareInput = stage1Region.locator('input[placeholder*="Befehl oder Notiz"]');
    await expect(shareInput).toBeVisible();
    await expect(shareInput).toHaveValue(/Bauhaus.*2x Silikon fuer Pizza Bandit/);

    const shareNotice = stage1Region.locator('[data-testid="share-intake-notice"]');
    await expect(shareNotice).toBeVisible();
    await expect(shareNotice).toContainText('Geteilter Inhalt übernommen');

    await expect.poll(() => page.url()).not.toContain('share_title');
    await expect.poll(() => page.url()).not.toContain('share_text');
    await assertNoHorizontalOverflow(page, 'Station 17 – Share-Target Übernahme');

    // Begleiter sauber schließen
    await stage1Region.locator('button[aria-label="Begleiter schließen"]').click();
    await expect(stage1Region).toBeHidden();

    // 3. Zentrale Bereich 2 öffnen -> alle 3 neuen Smartphone-Schalter prüfen
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Fokus, Bedienung & Smartphone")').click();
    await assertNoHorizontalOverflow(page, 'Station 17 – Zentrale Bereich 2 geöffnet');

    const wakeLockToggle = page.locator('[data-testid="toggle-wake-lock"]');
    const shareTargetToggle = page.locator('[data-testid="toggle-share-target"]');
    const appShortcutsToggle = page.locator('[data-testid="toggle-app-shortcuts"]');

    for (const toggle of [wakeLockToggle, shareTargetToggle, appShortcutsToggle]) {
      await expect(toggle).toBeVisible();
      await expect(toggle).toContainText('An');
      const box = await toggle.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    // shareTargetEnabled ausschalten -> Reload -> Persistenz prüfen
    await shareTargetToggle.click();
    await expect(shareTargetToggle).toContainText('Aus');
    await page.waitForTimeout(250);

    await page.reload();
    await page.waitForLoadState('domcontentloaded');

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Fokus, Bedienung & Smartphone")').click();
    await expect(page.locator('[data-testid="toggle-share-target"]')).toContainText('Aus');

    // Erneuter Aufruf mit ?share_text -> VoiceModal darf NICHT öffnen, URL wird bereinigt
    await page.goto('./?share_text=Soll+ignoriert+werden');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });
    await expect.poll(() => page.url()).not.toContain('share_text');

    await expect(page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]')).toHaveCount(0);
    await expect(page.locator('div[role="dialog"][aria-label="KI-Sprachassistent Dialog"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 17 – Share-Target im Aus-Zustand ignoriert');

    // Schalter sauber wieder einschalten
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Fokus, Bedienung & Smartphone")').click();
    const shareToggleAgain = page.locator('[data-testid="toggle-share-target"]');
    await shareToggleAgain.click();
    await expect(shareToggleAgain).toContainText('An');
    await assertNoHorizontalOverflow(page, 'Station 17 – Abschluss');
  });

  test('Station 18 – Beleg- & Rechnungs-Vorarbeiter: Zentrale-Schalter, geschlossene Schublade, Dubletten-Check, 1-Tipp-Abgleich & Steuerberater-CSV (390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    // 1. Zentrale Bereich 4 öffnen -> Toggle prüfen (min-h >= 44px) & ausschalten
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Erinnerungen, Vorarbeiter & Smart Home")').click();
    await assertNoHorizontalOverflow(page, 'Station 18 – Bereich 4 geöffnet');

    const foremanToggle = page.locator('[data-testid="toggle-receipt-foreman"]');
    await expect(foremanToggle).toBeVisible();
    await expect(foremanToggle).toContainText('An');
    const toggleBox = await foremanToggle.boundingBox();
    expect(toggleBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    await foremanToggle.click();
    await expect(foremanToggle).toContainText('Aus');
    await page.waitForTimeout(250);

    // Reload -> Persistenz prüfen & geschlossene Schublade in ReceiptScanView verifizieren
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Erinnerungen, Vorarbeiter & Smart Home")').click();
    await expect(page.locator('[data-testid="toggle-receipt-foreman"]')).toContainText('Aus');
    await page.locator('button:has-text("Zurück")').click();

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();
    await page.locator('[data-testid="app-deck-card-receipt"]').click();
    await expect(page.locator('h3:has-text("Beleg-Scan")')).toBeVisible();
    const taxAccordionOff = page.locator('[data-testid="receipt-tax-accordion"]');
    await expect(taxAccordionOff).toHaveAttribute('aria-expanded', 'false');
    await taxAccordionOff.click();
    await expect(page.locator('[data-testid="tax-advisor-package-card"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="receipt-duplicate-banner"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="foreman-cart-reconcile-card"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 18 – Beleg-Vorarbeiter im Aus-Zustand');

    // 2. Vorarbeiter wieder einschalten
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Erinnerungen, Vorarbeiter & Smart Home")').click();
    await page.locator('[data-testid="toggle-receipt-foreman"]').click();
    await expect(page.locator('[data-testid="toggle-receipt-foreman"]')).toContainText('An');
    await page.waitForTimeout(250);

    // 3. Deterministische Test-Belege (2 identische Bauhaus-Belege + passender Einkaufswagen-Artikel) in IDB ablegen
    await page.evaluate(async () => {
      const seededReceipts = [
        {
          id: 'rcpt-seed-1',
          projectId: 'proj-foodtruck',
          projectName: 'Pizza Bandit (TSA & Foodtruck)',
          storeName: 'Bauhaus',
          purchaseDate: '15.11.2026',
          totalAmount: '119,00',
          vatRate: 19,
          category: 'Material',
          items: [
            { title: 'Bauhaus Gasdruckregler 50 mbar', quantity: '1x', price: '54,90' },
            { title: 'Edelstahl Schrauben Set', quantity: '2x', price: '64,10' }
          ],
          createdAt: '15.11.2026, 12:00 Uhr',
          reconciled: false
        },
        {
          id: 'rcpt-seed-2',
          projectId: 'proj-foodtruck',
          projectName: 'Pizza Bandit (TSA & Foodtruck)',
          storeName: 'Bauhaus',
          purchaseDate: '15.11.2026',
          totalAmount: '119,00',
          vatRate: 19,
          category: 'Material',
          items: [
            { title: 'Bauhaus Gasdruckregler 50 mbar', quantity: '1x', price: '54,90' },
            { title: 'Edelstahl Schrauben Set', quantity: '2x', price: '64,10' }
          ],
          createdAt: '15.11.2026, 12:05 Uhr',
          reconciled: false
        }
      ];

      localStorage.setItem('banditos_scanned_receipts_v1', JSON.stringify(seededReceipts));
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('keyval-store');
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains('keyval')) {
            req.result.createObjectStore('keyval');
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('keyval', 'readwrite');
          tx.objectStore('keyval').put(seededReceipts, 'banditos_scanned_receipts_v1');
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });
    });

    await page.goto('./?action=receipt');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h3:has-text("Beleg-Scan")')).toBeVisible({ timeout: 10000 });

    // Unten liegendes Steuerberater-Monatspaket ist standardmäßig zugeklappt und sauber aufklappbar
    const taxAccordion = page.locator('[data-testid="receipt-tax-accordion"]');
    await expect(taxAccordion).toHaveAttribute('aria-expanded', 'false');
    await taxAccordion.click();
    await expect(taxAccordion).toHaveAttribute('aria-expanded', 'true');

    // Steuerberater-Monatspaket sichtbar mit korrekten Brutto-/Netto-Summen & CSV-Download
    const taxCard = page.locator('[data-testid="tax-advisor-package-card"]');
    await expect(taxCard).toBeVisible();
    await expect(page.locator('[data-testid="tax-summary-count"]')).toHaveText('2');
    await expect(page.locator('[data-testid="tax-summary-net"]')).toContainText('200,00 €');
    await expect(page.locator('[data-testid="tax-summary-vat"]')).toContainText('38,00 €');
    await expect(page.locator('[data-testid="tax-summary-gross"]')).toContainText('238,00 €');

    const csvBtn = page.locator('[data-testid="btn-download-tax-csv"]');
    await expect(csvBtn).toBeVisible();
    const csvBox = await csvBtn.boundingBox();
    expect(csvBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    const downloadPromise = page.waitForEvent('download');
    await csvBtn.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('banditos-belege-alle.csv');

    // Dubletten-Hinweis in Honig-Gold sichtbar
    const dupBanner = page.locator('[data-testid="receipt-duplicate-banner"]');
    await expect(dupBanner).toBeVisible();
    await expect(dupBanner).toContainText('Bauhaus');

    // 1-Tipp-Einkaufswagen-Abgleich sichtbar & ausführbar
    const reconcileCard = page.locator('[data-testid="foreman-cart-reconcile-card"]');
    await expect(reconcileCard).toBeVisible();
    await expect(reconcileCard).toContainText('Gewerbe-Gasdruckregler 50 mbar');
    await assertNoHorizontalOverflow(page, 'Station 18 – Vorarbeiter-Karten sichtbar');

    const reconcileBtn = page.locator('[data-testid="btn-reconcile-selected-cart"]');
    await expect(reconcileBtn).toBeVisible();
    const reconcileBox = await reconcileBtn.boundingBox();
    expect(reconcileBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await reconcileBtn.click();

    // Nach Abgleich: Karte verschwindet (oder Beleg als Abgeglichen markiert)
    await expect(page.locator('[data-testid="receipt-card-rcpt-seed-1"]')).toContainText('Abgeglichen');
    await assertNoHorizontalOverflow(page, 'Station 18 – Nach 1-Tipp-Abgleich');

    // Im Einkaufswagen verifizieren, dass der Artikel abgehakt wurde
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();
    await page.locator('[data-testid="app-deck-card-cart"]').click();
    const cartSection = page.locator('section:has(h3:has-text("Einkaufswagen"))');
    await expect(cartSection).toBeVisible();
    const gasReglerCard = cartSection.locator('div[id^="item-card-"]:has-text("Gewerbe-Gasdruckregler 50 mbar")');
    await expect(gasReglerCard.locator('button[aria-label="Als offen markieren"]')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 18 – Artikel im Einkaufswagen abgehakt');
  });

  test('Station 19 – Stiller Mitdenker & Nebenbei-Murmel-Autopilot: 2 Zentrale-Schalter, geschlossene Schublade, leere Bühne, Ja/Später/Nein-Freigabekarten & Hintergrund-Recherche (390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    // 1. Zentrale Bereich 4 öffnen -> beide neuen Schalter prüfen (min-h >= 44px, Default An) & ausschalten
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Erinnerungen, Vorarbeiter & Smart Home")').click();
    await assertNoHorizontalOverflow(page, 'Station 19 – Bereich 4 geöffnet');

    const thinkerToggle = page.locator('[data-testid="toggle-silent-thinker"]');
    const murmurToggle = page.locator('[data-testid="toggle-murmur-autopilot"]');
    await expect(thinkerToggle).toBeVisible();
    await expect(murmurToggle).toBeVisible();
    await expect(thinkerToggle).toContainText('An');
    await expect(murmurToggle).toContainText('An');

    for (const toggle of [thinkerToggle, murmurToggle]) {
      const box = await toggle.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    await thinkerToggle.click();
    await murmurToggle.click();
    await expect(thinkerToggle).toContainText('Aus');
    await expect(murmurToggle).toContainText('Aus');
    await page.waitForTimeout(250);

    // Reload -> Persistenz & Prinzip der geschlossenen Schublade verifizieren
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    // Im Aus-Zustand: kein Vorarbeiter-Posteingang auf der Front-Bühne & kein Vorarbeiter-Header-Button
    await expect(page.locator('[data-testid="foreman-inbox-header"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="header-foreman-btn"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 19 – Front im Aus-Zustand');

    // In Deep Research: Nebenbei-prüfen-Button komplett ausgeblendet
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();
    await page.locator('[data-testid="app-deck-card-research"]').click();
    await expect(page.locator('h3:has-text("Deep Research")')).toBeVisible();
    await expect(page.locator('[data-testid="btn-murmur-research"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 19 – Deep Research im Aus-Zustand');

    // Zentrale Bereich 4 -> beide Schalter wieder einschalten
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Erinnerungen, Vorarbeiter & Smart Home")').click();
    await expect(page.locator('[data-testid="toggle-silent-thinker"]')).toContainText('Aus');
    await expect(page.locator('[data-testid="toggle-murmur-autopilot"]')).toContainText('Aus');
    await page.locator('[data-testid="toggle-silent-thinker"]').click();
    await page.locator('[data-testid="toggle-murmur-autopilot"]').click();
    await expect(page.locator('[data-testid="toggle-silent-thinker"]')).toContainText('An');
    await expect(page.locator('[data-testid="toggle-murmur-autopilot"]')).toContainText('An');
    await page.waitForTimeout(250);
    await page.locator('button:has-text("Zurück")').click();

    // 2. Auf sauberes Projekt "Bäckerei" wechseln -> 0 Hinweise -> Bühne zu 100 % leer (kein "0 Hinweise"-Kasten)
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('button:has-text("Bäckerei")').first().click();
    await expect(page.locator('h1')).toContainText('Bäckerei');
    await expect(page.locator('[data-testid="foreman-inbox-header"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="header-foreman-btn"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 19 – Leere Bühne bei 0 Hinweisen');

    // 3. Deterministische Widersprüche (Checks 1, 2, 3) für proj-baeckerei in IDB einspeisen
    await page.evaluate(async () => {
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('keyval-store');
        req.onsuccess = () => {
          const db = req.result;
          const readTx = db.transaction('keyval', 'readonly');
          const getReq = readTx.objectStore('keyval').get('nexusflow_pwa_v1_state');
          getReq.onsuccess = () => {
            const snap = getReq.result;
            if (!snap || !Array.isArray(snap.projects)) {
              reject(new Error('Kein AppState in IDB gefunden'));
              return;
            }
            const nextProjects = snap.projects.map((p: any) => {
              if (p.id !== 'proj-baeckerei') return p;
              return {
                ...p,
                tasks: [
                  {
                    id: 'thinker-seed-t-measure',
                    title: 'Arbeitsplatte auf 140 cm zuschneiden',
                    completed: false,
                    priority: 'Hoch',
                    estimatedMinutes: 30,
                    dayBlock: null,
                    reminderAt: '',
                    aiTouched: false,
                    lastModified: '26.11.2026, 12:00 Uhr',
                    changeReason: 'Test-Seed Maßkonflikt',
                    source: 'Manuell',
                    customMeta: {}
                  },
                  {
                    id: 'thinker-seed-t-done',
                    title: 'Teigschaber reinigen und prüfen',
                    completed: true,
                    priority: 'Mittel',
                    estimatedMinutes: 10,
                    dayBlock: null,
                    reminderAt: '',
                    aiTouched: false,
                    lastModified: '26.11.2026, 12:00 Uhr',
                    changeReason: 'Test-Seed erledigt',
                    source: 'Manuell',
                    customMeta: {}
                  },
                  ...(p.tasks || [])
                ],
                knowledge: [
                  {
                    id: 'thinker-seed-k-measure',
                    kind: 'info',
                    title: 'Backstube Arbeitsplatte Vorgabe',
                    content: 'Arbeitsplatte: max. 120 cm Tiefe wegen Durchgang.',
                    attachments: [],
                    lastModified: '26.11.2026, 12:00 Uhr',
                    changeReason: 'Test-Seed Wissen',
                    source: 'Manuell',
                    aiTouched: false,
                    customMeta: {}
                  },
                  ...(p.knowledge || [])
                ],
                cart: [
                  {
                    id: 'thinker-seed-c-dup1',
                    title: '2x Silikon Kartusche',
                    quantity: '2x',
                    price: '',
                    completed: false,
                    aiTouched: false,
                    lastModified: '26.11.2026, 12:00 Uhr',
                    changeReason: 'Test-Seed Dublette 1',
                    source: 'Manuell',
                    customMeta: {}
                  },
                  {
                    id: 'thinker-seed-c-dup2',
                    title: 'Silikon Kartusche',
                    quantity: '1x',
                    price: '',
                    completed: false,
                    aiTouched: false,
                    lastModified: '26.11.2026, 12:00 Uhr',
                    changeReason: 'Test-Seed Dublette 2',
                    source: 'Manuell',
                    customMeta: {}
                  },
                  {
                    id: 'thinker-seed-c-done',
                    title: 'Teigschaber Silikon',
                    quantity: '1x',
                    price: '',
                    completed: false,
                    aiTouched: false,
                    lastModified: '26.11.2026, 12:00 Uhr',
                    changeReason: 'Test-Seed offener Kauf',
                    source: 'Manuell',
                    customMeta: {}
                  },
                  ...(p.cart || [])
                ]
              };
            });
            const writeTx = db.transaction('keyval', 'readwrite');
            writeTx.objectStore('keyval').put({ ...snap, projects: nextProjects }, 'nexusflow_pwa_v1_state');
            writeTx.oncomplete = () => resolve();
            writeTx.onerror = () => reject(writeTx.error);
          };
          getReq.onerror = () => reject(getReq.error);
        };
        req.onerror = () => reject(req.error);
      });
    });

    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('button:has-text("Bäckerei")').first().click();

    // 4. Kompakter Begleiter-Petrol-Vorarbeiter-Button mit Signal-Rot-Zähler 3 im Header sichtbar, Overlay noch zu
    const foremanBtn = page.locator('[data-testid="header-foreman-btn"]');
    await expect(foremanBtn).toBeVisible({ timeout: 5000 });
    await expect(page.locator('[data-testid="header-foreman-notif-dot"]')).toBeVisible();
    await expect(page.locator('[data-testid="header-foreman-count"]')).toHaveText('3');
    await expect(page.locator('[data-testid="foreman-overlay-sheet"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="foreman-inbox-list"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 19 – Zugeklappte Vorarbeiter-Kopfzeile');

    // Tippen -> Vorarbeiter-Overlay öffnet 3 ruhige Freigabekarten
    await foremanBtn.click();
    await expect(page.locator('[data-testid="foreman-overlay-sheet"]')).toBeVisible();
    const inboxList = page.locator('[data-testid="foreman-inbox-list"]');
    await expect(inboxList).toBeVisible();
    await expect(inboxList.locator('article')).toHaveCount(3);
    await assertNoHorizontalOverflow(page, 'Station 19 – Aufgeklappte Freigabekarten');

    // Touch-Ziele (>= 44px) auf erster Karte prüfen
    const measureCard = page.locator(
      '[data-testid="foreman-proposal-card-thinker:measure-conflict:proj-baeckerei:thinker-seed-t-measure:thinker-seed-k-measure:cm"]'
    );
    await expect(measureCard).toBeVisible();
    await expect(measureCard).toContainText('140 cm');
    await expect(measureCard).toContainText('120 cm');

    const acceptBtn = page.locator(
      '[data-testid="foreman-accept-thinker:measure-conflict:proj-baeckerei:thinker-seed-t-measure:thinker-seed-k-measure:cm"]'
    );
    const snoozeBtn = page.locator(
      '[data-testid="foreman-snooze-thinker:measure-conflict:proj-baeckerei:thinker-seed-t-measure:thinker-seed-k-measure:cm"]'
    );
    const dismissBtn = page.locator(
      '[data-testid="foreman-dismiss-thinker:measure-conflict:proj-baeckerei:thinker-seed-t-measure:thinker-seed-k-measure:cm"]'
    );
    for (const btn of [acceptBtn, snoozeBtn, dismissBtn]) {
      const box = await btn.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    // Später (Snooze 4h) auf Maßkonflikt -> Zähler sinkt auf 2
    await snoozeBtn.click();
    await expect(page.locator('[data-testid="foreman-inbox-count"]')).toHaveText('2');

    // Nein (dauerhaft stummschalten) auf Check 3 (erledigte Aufgabe vs. offener Einkauf) -> Zähler sinkt auf 1
    await page
      .locator('[data-testid="foreman-dismiss-thinker:cart-task:proj-baeckerei:thinker-seed-c-done"]')
      .click();
    await expect(page.locator('[data-testid="foreman-inbox-count"]')).toHaveText('1');

    // Ja (Doppelten Einkaufsposten bereinigen) auf Check 1 -> Posteingang & Overlay leeren sich komplett
    await page
      .locator('[data-testid="foreman-accept-thinker:dedupe-cart:proj-baeckerei:silikon-kartusche"]')
      .click();
    await expect(page.locator('[data-testid="foreman-overlay-sheet"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="header-foreman-btn"]')).toHaveCount(0);

    // Reload -> Snooze & Dismiss bleiben persistent unterdrückt
    await page.waitForTimeout(250);
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('button:has-text("Bäckerei")').first().click();
    await expect(page.locator('[data-testid="foreman-inbox-header"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="header-foreman-btn"]')).toHaveCount(0);

    // 5. „Nebenbei-Murmel“-Autopilot in Deep Research testen
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();
    await page.locator('[data-testid="app-deck-card-research"]').click();
    await expect(page.locator('h3:has-text("Deep Research")')).toBeVisible();

    const topicInput = page.locator('textarea[placeholder*="DVGW G 607"]');
    await topicInput.fill('DVGW G 607 Prüfung Pizzaofen');

    const murmurBtn = page.locator('[data-testid="btn-murmur-research"]');
    await expect(murmurBtn).toBeVisible();
    const murmurBox = await murmurBtn.boundingBox();
    expect(murmurBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await murmurBtn.click();

    // Ruhiger Honig-Gold-Hinweis erscheint sofort, UI bleibt bedienbar
    const murmurNotice = page.locator('[data-testid="murmur-background-notice"]');
    await expect(murmurNotice).toBeVisible();
    await expect(murmurNotice).toContainText('Vorarbeiter prüft im Hintergrund');
    await assertNoHorizontalOverflow(page, 'Station 19 – Nebenbei prüfen ausgelöst');

    // Zurück in die Projektansicht (Bäckerei -> Tasks/Gesamt) und entstandene Freigabekarte prüfen
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('button:has-text("Bäckerei")').first().click();

    const researchForemanBtn = page.locator('[data-testid="header-foreman-btn"]');
    await expect(researchForemanBtn).toBeVisible({ timeout: 8000 });
    await researchForemanBtn.click();
    await expect(page.locator('[data-testid="foreman-overlay-sheet"]')).toBeVisible();

    const researchCard = page.locator('[data-testid^="foreman-proposal-card-murmur:"]').first();
    await expect(researchCard).toBeVisible();
    await expect(researchCard).toContainText('Nebenbei-Prüfung');
    await assertNoHorizontalOverflow(page, 'Station 19 – Murmel-Freigabekarte sichtbar');

    await researchCard.locator('[data-testid^="foreman-accept-murmur:"]').click();
    await expect(page.locator('[data-testid="foreman-overlay-sheet"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="header-foreman-btn"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 19 – Abschluss');
  });

  test('Station 20 – Chat-Foto-Auto-Vision (ohne Vorab-Auswahl) & Offline-Audio-Puffer (390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    // 1. Zentrale Bereich 3 & Bereich 4: manueller Bild-Vision-Schalter wurde entfernt, Offline-Audio-Puffer bleibt
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Erinnerungen, Vorarbeiter & Smart Home")').click();
    await expect(page.locator('[data-testid="toggle-general-vision"]')).toHaveCount(0);

    await page.locator('button:has-text("KI & Stimme")').click();
    const audioBufferToggle = page.locator('[data-testid="toggle-offline-audio-buffer"]');
    await expect(audioBufferToggle).toBeVisible();
    await expect(audioBufferToggle).toContainText('An');
    expect((await audioBufferToggle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await audioBufferToggle.click();
    await expect(audioBufferToggle).toContainText('Aus');
    await assertNoHorizontalOverflow(page, 'Station 20 – Bereich 3 Toggle Aus');

    // Reload -> Persistenz verifizieren
    await page.waitForTimeout(250);
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("KI & Stimme")').click();
    await expect(page.locator('[data-testid="toggle-offline-audio-buffer"]')).toContainText('Aus');
    await page.locator('[data-testid="toggle-offline-audio-buffer"]').click();
    await expect(page.locator('[data-testid="toggle-offline-audio-buffer"]')).toContainText('An');
    await page.waitForTimeout(250);
    await page.locator('button:has-text("Zurück")').click();

    // 2. Belegscanner: kein Foto-&-Typenschild-Umschalter mehr vorhanden
    await page.goto('./?action=receipt');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h3:has-text("Beleg-Scan")')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[data-testid="vision-mode-switch"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="mode-tab-vision"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 20 – Beleg-Scan entschlackt');

    // 3. Chat-Begleiter Foto-Upload ohne Vorab-Auswahl & ohne Auto-Schreiben in SCANNED_RECEIPTS (DATEV-Schutz)
    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    const stage1Open = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
    await expect(stage1Open).toBeVisible();
    await stage1Open.locator('button[aria-label="Vergrößern zu Vollbild"]').click();

    const pngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    await page.locator('[data-testid="companion-file-input"]').setInputFiles({
      name: 'ooni-typenschild.png',
      mimeType: 'image/png',
      buffer: Buffer.from(pngBase64, 'base64')
    });
    const sendBtn = page.locator('button[aria-label="Senden"]');
    await expect(sendBtn).toBeEnabled({ timeout: 5000 });
    await sendBtn.click();

    const visionCard = page.locator('[data-testid="chat-vision-card"]').last();
    await expect(visionCard).toBeVisible({ timeout: 8000 });
    await expect(page.locator('[data-testid="btn-save-chat-vision-knowledge"]').last()).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 20 – Auto-Chat-Foto-Karte');

    // Belegscanner hat weiterhin 0 Belege (kein ungefragter Import)
    await page.goto('./?action=receipt');
    await page.waitForLoadState('domcontentloaded');
    await page.locator('[data-testid="receipt-tax-accordion"]').click();
    await expect(page.locator('text=Noch keine Belege erfasst')).toBeVisible();

    // 4. Offline-Audio-Puffer End-to-End über IDB-Seed
    await page.evaluate(async () => {
      const seededMemos = [
        {
          id: 'memo-seed-1',
          projectId: 'proj-foodtruck',
          createdAt: '26.11.2026, 14:10 Uhr',
          durationSec: 18,
          mimeType: 'audio/webm',
          noteText: 'Funkloch-Check: 2x Silikonspray für Ofen einpacken',
          status: 'queued'
        }
      ];
      localStorage.setItem('banditos_offline_audio_memos_v1', JSON.stringify(seededMemos));
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('keyval-store');
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains('keyval')) {
            req.result.createObjectStore('keyval');
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('keyval', 'readwrite');
          tx.objectStore('keyval').put(seededMemos, 'banditos_offline_audio_memos_v1');
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });
    });

    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    // VoiceModal öffnen -> OfflineAudioBufferBar zeigt Zähler & lässt sich aufklappen
    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    const stage1 = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
    await expect(stage1).toBeVisible();

    const bufferBar = stage1.locator('[data-testid="offline-audio-buffer-bar"]');
    await expect(bufferBar).toBeVisible();
    await expect(bufferBar.locator('[data-testid="offline-buffer-count"]')).toContainText('1 gepuffertes Memo');
    await assertNoHorizontalOverflow(page, 'Station 20 – Offline-Audio-Puffer sichtbar');

    await bufferBar.locator('[data-testid="offline-buffer-toggle"]').click();
    await expect(bufferBar.locator('[data-testid="offline-buffer-list"]')).toBeVisible();
    const memoCard = bufferBar.locator('[data-testid="offline-memo-memo-seed-1"]');
    await expect(memoCard).toContainText('Funkloch-Check: 2x Silikonspray');
    const deleteMemoBtn = memoCard.locator('[data-testid="btn-delete-offline-memo-memo-seed-1"]');
    await expect
      .poll(async () => (await deleteMemoBtn.boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(44);
    await assertNoHorizontalOverflow(page, 'Station 20 – Offline-Audio-Memo aufgeklappt');

    // Memo löschen -> Balken verschwindet im Online-Modus wieder komplett
    await deleteMemoBtn.click();
    await expect(stage1.locator('[data-testid="offline-audio-buffer-bar"]')).toHaveCount(0);

    // Begleiter schließen
    await stage1.locator('button[aria-label="Begleiter schließen"]').click();
    await expect(stage1).toBeHidden();
    await assertNoHorizontalOverflow(page, 'Station 20 – Abschluss');
  });

  test('Station 21 – Stetiger Begleiter v2 (Gemini-UI): 3 Zentrale-Schalter, geschlossene Schublade, Eingabe-Kapsel, Nachrichten-Werkzeuge & Chat-Export (390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    // 1. Zentrale Bereich 3 öffnen -> alle 3 Begleiter-Schalter prüfen (min-h >= 44px)
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("KI & Stimme")').click();
    await assertNoHorizontalOverflow(page, 'Station 21 – Bereich 3 geöffnet');

    const toolsToggle = page.locator('[data-testid="toggle-companion-tools"]');
    const chipsToggle = page.locator('[data-testid="toggle-companion-quick-chips"]');
    const expandedToggle = page.locator('[data-testid="toggle-companion-start-expanded"]');

    await expect(toolsToggle).toBeVisible();
    await expect(chipsToggle).toBeVisible();
    await expect(expandedToggle).toBeVisible();
    await expect(toolsToggle).toContainText('An');
    await expect(chipsToggle).toContainText('An');
    await expect(expandedToggle).toContainText('Aus');

    for (const toggle of [toolsToggle, chipsToggle, expandedToggle]) {
      expect((await toggle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    // toggle-companion-tools ausschalten -> Reload -> Persistenz prüfen
    await toolsToggle.click();
    await expect(toolsToggle).toContainText('Aus');
    await page.waitForTimeout(250);

    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("KI & Stimme")').click();
    await expect(page.locator('[data-testid="toggle-companion-tools"]')).toContainText('Aus');
    await page.locator('button:has-text("Zurück")').click();

    // 2. Begleiter öffnen (Stufe 2) & geschlossene Schublade prüfen (Export-/Werkzeug-Einträge verborgen)
    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    const stage1 = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
    await expect(stage1).toBeVisible();
    await stage1.locator('button[aria-label="Vergrößern zu Vollbild"]').click();

    const dialog = page.locator('div[role="dialog"][aria-label="KI-Sprachassistent Dialog"]');
    await expect(dialog).toBeVisible();

    const chatMenuBtn = dialog.locator('button[aria-label="Chat-Optionen"]');
    await expect(chatMenuBtn).toBeVisible();
    await chatMenuBtn.click();
    const chatMenu = dialog.locator('div[role="menu"][aria-label="Chat-Optionen Menü"]');
    await expect(chatMenu).toBeVisible();
    await expect(chatMenu.locator('button:has-text("Verlauf kopieren")')).toHaveCount(0);
    await expect(chatMenu.locator('button:has-text("Als Markdown (.md) exportieren")')).toHaveCount(0);
    await expect(chatMenu.locator('button:has-text("Als Text (.txt) exportieren")')).toHaveCount(0);
    await expect(chatMenu.locator('button:has-text("Verlauf als Projekt-Wissen sichern")')).toHaveCount(0);
    await expect(chatMenu.locator('[data-testid="companion-clear-only-btn"]')).toBeVisible();

    await dialog.locator('button[aria-label="Schließen"]').click();
    await expect(dialog).toBeHidden();

    // Schalter wieder einschalten
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("KI & Stimme")').click();
    await page.locator('[data-testid="toggle-companion-tools"]').click();
    await expect(page.locator('[data-testid="toggle-companion-tools"]')).toContainText('An');
    await page.waitForTimeout(250);
    await page.locator('button:has-text("Zurück")').click();

    // 3. Gemini-Eingabe-Kapsel, Nachrichten-Werkzeuge & Chat-Export testen
    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    await expect(stage1).toBeVisible();
    await stage1.locator('button[aria-label="Vergrößern zu Vollbild"]').click();
    await expect(dialog).toBeVisible();

    const textarea = dialog.locator('textarea');
    const photoAttachLabel = dialog.locator('label[aria-label="Foto oder Datei anhängen"]');
    const modePill = dialog.locator('button[aria-label="KI-Modus umschalten"]');
    const combinedBtn = dialog.locator('[data-testid="companion-combined-action-btn"]');

    await expect(textarea).toBeVisible();
    await expect(photoAttachLabel).toBeVisible();
    await expect(modePill).toBeVisible();
    await expect(combinedBtn).toHaveAttribute('aria-label', 'Mikrofon umschalten');
    await assertNoHorizontalOverflow(page, 'Station 21 – Gemini-Eingabe-Kapsel');

    // Nachricht eintippen -> kombinierter Button morpht zu aktivem Senden-Button
    const testPrompt = 'Welche Aufgaben sind im Projekt noch offen?';
    await textarea.fill(testPrompt);
    await expect(combinedBtn).toHaveAttribute('aria-label', 'Senden');
    await expect(combinedBtn).toBeEnabled();
    await combinedBtn.click();

    // Nutzer-Nachricht mit Kopieren, Bearbeiten & Nochmal senden (>= 44px)
    const userCopyBtn = dialog.locator('button:has-text("Kopieren")').first();
    const userEditBtn = dialog.locator('button:has-text("Bearbeiten")').first();
    const userResendBtn = dialog.locator('button:has-text("Nochmal senden")').first();
    await expect(userCopyBtn).toBeVisible({ timeout: 5000 });
    await expect(userEditBtn).toBeVisible();
    await expect(userResendBtn).toBeVisible();

    for (const btn of [userCopyBtn, userEditBtn, userResendBtn]) {
      expect((await btn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    // KI-Antwort mit Kopieren, Neu verarbeiten, Mit 🧠 Pro & Als Wissen
    const reprocessBtn = dialog.locator('button:has-text("Neu verarbeiten")').first();
    const proBtn = dialog.locator('button:has-text("Pro")').first();
    const saveInfoBtn = dialog.locator('button:has-text("Als Wissen")').first();
    await expect(reprocessBtn).toBeVisible({ timeout: 5000 });
    await expect(proBtn).toBeVisible();
    await expect(saveInfoBtn).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 21 – Nachrichten-Werkzeuge sichtbar');

    // Bearbeiten tippen -> Text landet zurück im Eingabefeld
    await userEditBtn.click();
    await expect(textarea).toHaveValue(testPrompt);
    await textarea.fill('');

    // Chat-Menü (⋮) öffnen & alle 4 Export-/Wissen-Optionen prüfen
    await chatMenuBtn.click();
    await expect(chatMenu).toBeVisible();
    const copyAllBtn = chatMenu.locator('button:has-text("Verlauf kopieren")');
    const exportMdBtn = chatMenu.locator('button:has-text("Als Markdown (.md) exportieren")');
    const exportTxtBtn = chatMenu.locator('button:has-text("Als Text (.txt) exportieren")');
    const saveChatKnowledgeBtn = chatMenu.locator('button:has-text("Verlauf als Projekt-Wissen sichern")');

    for (const btn of [copyAllBtn, exportMdBtn, exportTxtBtn, saveChatKnowledgeBtn]) {
      await expect(btn).toBeVisible();
      expect((await btn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    await assertNoHorizontalOverflow(page, 'Station 21 – Chat-Optionen Menü offen');

    // Verlauf als Projekt-Wissen sichern & ruhige Bestätigung prüfen
    await saveChatKnowledgeBtn.click();
    await expect(dialog.locator('[data-testid="companion-chat-action-notice"]')).toContainText(
      'Verlauf als Projekt-Wissen gesichert'
    );
    await assertNoHorizontalOverflow(page, 'Station 21 – Abschluss');

    await dialog.locator('button[aria-label="Schließen"]').click();
    await expect(dialog).toBeHidden();
  });

  test('Station 22 – Wacher Begleiter, Antriebs-Würfel & Energie-Tagesplaner: 3 Zentrale-Schalter, geschlossene Schublade, Akku-Filter & Schweinehund-Pool im 1-Fokus (390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    // 1. Zentrale Bereich 2 & Bereich 4 öffnen -> 3 neue Schalter prüfen
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();

    await page.locator('button:has-text("Fokus, Bedienung & Smartphone")').click();
    const driveDiceToggle = page.locator('[data-testid="toggle-drive-dice"]');
    await expect(driveDiceToggle).toBeVisible();
    await expect(driveDiceToggle).toContainText('An');
    expect((await driveDiceToggle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect(page.locator('[data-testid="toggle-energy-planner"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 22 – Bereich 2 Toggles');

    // Bereich 4 öffnen -> Schultertipp initial AUS & Ruhezeiten-Schublade geschlossen
    await page.locator('button:has-text("Erinnerungen, Vorarbeiter & Smart Home")').click();
    const shoulderTapToggle = page.locator('[data-testid="toggle-shoulder-tap"]');
    await expect(shoulderTapToggle).toBeVisible();
    await expect(shoulderTapToggle).toContainText('Aus');
    await expect(page.locator('[data-testid="shoulder-tap-settings-drawer"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="input-quiet-start"]')).toHaveCount(0);

    // Schultertipp einschalten -> Ruhezeiten (22:00-08:00) & Tonfall sichtbar
    await shoulderTapToggle.click();
    await expect(shoulderTapToggle).toContainText('An');
    await expect(page.locator('[data-testid="shoulder-tap-settings-drawer"]')).toBeVisible();
    const quietStartInput = page.locator('[data-testid="input-quiet-start"]');
    const quietEndInput = page.locator('[data-testid="input-quiet-end"]');
    await expect(quietStartInput).toHaveValue('22:00');
    await expect(quietEndInput).toHaveValue('08:00');

    const toneCalmBtn = page.locator('[data-testid="shoulder-tap-tone-calm"]');
    const toneDirectBtn = page.locator('[data-testid="shoulder-tap-tone-direct"]');
    await expect(toneCalmBtn).toBeVisible();
    await expect(toneDirectBtn).toBeVisible();
    expect((await toneCalmBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect((await toneDirectBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await toneDirectBtn.click();
    await assertNoHorizontalOverflow(page, 'Station 22 – Schultertipp Schublade offen');

    // Reload -> Persistenz prüfen -> wieder sauber auf AUS
    await page.waitForTimeout(250);
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Erinnerungen, Vorarbeiter & Smart Home")').click();
    await expect(page.locator('[data-testid="toggle-shoulder-tap"]')).toContainText('An');
    await expect(page.locator('[data-testid="shoulder-tap-settings-drawer"]')).toBeVisible();
    await page.locator('[data-testid="toggle-shoulder-tap"]').click();
    await expect(page.locator('[data-testid="toggle-shoulder-tap"]')).toContainText('Aus');
    await expect(page.locator('[data-testid="shoulder-tap-settings-drawer"]')).toHaveCount(0);

    // 2. Akku-Anzeige vollständig entfernt prüfen, danach zurück zur Aufgabenliste
    await page.locator('button:has-text("Zurück")').click();
    await expect(page.locator('[data-testid="energy-filter-bar"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 22 – Ohne Akku-Filter');

    // 3. Schweinehund-Pool End-to-End in TasksView (keine Akku-Buttons im Formular)
    const addBtn = page.locator('button[aria-label="Aufgabe hinzufügen"]');
    // Aufgabe 1: Schweinehund-Pool
    await addBtn.click();
    await expect(page.locator('[data-testid^="task-form-energy-"]')).toHaveCount(0);
    await page.locator('input[placeholder="Neue Aufgabe beschreiben..."]').fill('Belegordner vorsortieren');
    await page.locator('[data-testid="task-form-hurdle-toggle"]').click();
    await page.locator('form button[type="submit"]:has-text("Speichern")').click();

    // Aufgabe 2: normal
    await addBtn.click();
    await page.locator('input[placeholder="Neue Aufgabe beschreiben..."]').fill('Schwerlastrahmen ausrichten');
    await page.locator('form button[type="submit"]:has-text("Speichern")').click();

    const tasksSection = page.locator('section:has(h3:has-text("Tasks"))');
    await expect(tasksSection).toContainText('Belegordner vorsortieren');
    await expect(tasksSection).toContainText('Schwerlastrahmen ausrichten');
    await assertNoHorizontalOverflow(page, 'Station 22 – Neue Aufgaben angelegt');

    // 4. Antriebs-Würfel im 1-Fokus über das ⋮-Menü starten
    await page.locator('button[aria-label="Weitere Aufgaben-Aktionen"]').click();
    const diceMenuItem = page.locator('[data-testid="menu-drive-dice"]');
    await expect(diceMenuItem).toBeVisible();
    expect((await diceMenuItem.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await diceMenuItem.click();

    const focusOverlay = page.locator('div[role="dialog"][aria-label="1-Fokus-Modus"]');
    await expect(focusOverlay).toBeVisible();
    await expect(focusOverlay.locator('[data-testid="single-focus-hurdle-badge"]')).toBeVisible();
    await expect(focusOverlay.locator('h2')).toContainText('Belegordner vorsortieren');

    const rollBtn = focusOverlay.locator('[data-testid="btn-roll-another-task"]');
    await expect(rollBtn).toBeVisible();
    expect((await rollBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await assertNoHorizontalOverflow(page, 'Station 22 – Antriebs-Würfel 1-Fokus offen');

    // Andere Aufgabe würfeln -> Overlay bleibt offen, andere Aufgabe wird geladen
    await rollBtn.click();
    await expect(focusOverlay).toBeVisible();
    await expect(focusOverlay.locator('h2')).not.toContainText('Belegordner vorsortieren');
    await assertNoHorizontalOverflow(page, 'Station 22 – Nach Andere Aufgabe würfeln');

    await focusOverlay.locator('button[aria-label="Schließen"]').click();
    await expect(focusOverlay).toBeHidden();
    await assertNoHorizontalOverflow(page, 'Station 22 – Abschluss');
  });

  test('Station 23 – Gastro- & TSA-Automatik: Einkaufswagen-Brücke, 1-Klick-HACCP-Protokoll & geschlossene Smart-Home-Schnellschalter (390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    const openExtras = async () => {
      await page.locator('button[aria-label="Navigation öffnen"]').click();
      const extrasBtn = page.locator('button:has-text("Werkzeuge"), button:has-text("Extras")').first();
      if ((await extrasBtn.count()) === 0) {
        await page.locator('button:has-text("Pizza Bandit")').first().click();
        await page.locator('button[aria-label="Navigation öffnen"]').click();
      }
      await expect(extrasBtn).toBeVisible({ timeout: 5000 });
      await extrasBtn.click();
    };

    const openAutomationSection = async () => {
      await page.locator('button[aria-label="Navigation öffnen"]').click();
      await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
      await page.locator('button:has-text("Erinnerungen, Vorarbeiter & Smart Home")').click();
    };

    // 1. Toggle-Prüfung Bereich 4: gastroCartBridgeEnabled ausschalten -> Reload -> Persistenz -> ExtrasView ausgeblendet
    await openAutomationSection();
    const gastroToggle = page.locator('[data-testid="toggle-gastro-cart-bridge"]');
    await expect(gastroToggle).toBeVisible();
    await expect(gastroToggle).toContainText('An');
    expect((await gastroToggle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await gastroToggle.click();
    await expect(gastroToggle).toContainText('Aus');
    await page.waitForTimeout(250);

    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    await openAutomationSection();
    await expect(page.locator('[data-testid="toggle-gastro-cart-bridge"]')).toContainText('Aus');
    await page.locator('button:has-text("Zurück")').click();

    await openExtras();
    await expect(page.locator('[aria-label="POS Pizza-Slots"]')).toBeVisible({ timeout: 8000 });
    await expect(page.locator('[data-testid="pos-restock-bridge"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="dough-restock-bridge"]')).toHaveCount(0);
    // Bei smartHomeEnabled = false darf in ExtrasView kein Smart-Home-Panel sichtbar sein
    await expect(page.locator('[data-testid="smart-home-quick-panel"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 23 – Brücken & Smart Home ausgeblendet');

    // Gastro-Brücke wieder einschalten
    await openAutomationSection();
    await page.locator('[data-testid="toggle-gastro-cart-bridge"]').click();
    await expect(page.locator('[data-testid="toggle-gastro-cart-bridge"]')).toContainText('An');
    await page.waitForTimeout(250);
    await page.locator('button:has-text("Zurück")').click();

    // 2. Gastro-Einkaufswagen-Brücke End-to-End (POS-Clicker + Dubletten-Schutz im Teigrechner)
    await openExtras();
    await expect(page.locator('[data-testid="pos-restock-bridge"]')).toBeVisible();
    await expect(page.locator('[data-testid="dough-restock-bridge"]')).toBeVisible();

    const firstSlotPlus = page.locator('[data-testid^="pos-slot-"] button[aria-label$="plus"]').first();
    await firstSlotPlus.click();

    await page.locator('[data-testid="pos-restock-toggle"]').click();
    const posSubmitBtn = page.locator('[data-testid="pos-restock-submit"]');
    await expect(posSubmitBtn).toBeVisible();
    expect((await posSubmitBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await posSubmitBtn.click();
    await expect(page.locator('[data-testid="pos-restock-confirmation"]')).toContainText('auf Einkaufsliste gelegt');
    await assertNoHorizontalOverflow(page, 'Station 23 – POS Nachorderung ausgelöst');

    // Teigrechner-Abgleich ohne Dubletten prüfen (Mehl, Fior di Latte, Sugo bereits durch POS im Wagen)
    const doughSyncBtn = page.locator('[data-testid="dough-restock-sync-btn"]');
    expect((await doughSyncBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await doughSyncBtn.click();
    await expect(page.locator('[data-testid="dough-restock-status"]')).toContainText('bereits im Einkaufswagen');

    // Im Einkaufswagen verifizieren, dass neue Artikel angekommen sind
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();
    await page.locator('[data-testid="app-deck-card-cart"]').click();
    const floatingCart = page.locator('div[role="dialog"][aria-label="Schwebender Einkaufswagen"]');
    const cartSection = page.locator('section:has(h3:has-text("Einkaufswagen"))');
    await expect(cartSection).toContainText('Pizzakartons');
    await assertNoHorizontalOverflow(page, 'Station 23 – Einkaufswagen nach Gastro-Brücke');
    if (await floatingCart.isVisible()) {
      await floatingCart.locator('button[aria-label="Einkaufswagen schließen"]').click();
      await expect(floatingCart).toBeHidden();
    }

    // 3. 1-Klick-HACCP-Protokoll End-to-End
    await openExtras();
    const haccpPlugin = page.locator('[data-testid="haccp-protocol-plugin"]');
    await expect(haccpPlugin).toBeVisible();

    await page.locator('[data-testid="haccp-fridge-temp"]').fill('3.5');
    const checkAllBtn = page.locator('[data-testid="haccp-check-all"]');
    expect((await checkAllBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await checkAllBtn.click();

    const saveHaccpBtn = page.locator('[data-testid="haccp-save-btn"]');
    expect((await saveHaccpBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await saveHaccpBtn.click();
    await expect(page.locator('[data-testid="haccp-history-list"]')).toContainText('3,5 °C');
    await assertNoHorizontalOverflow(page, 'Station 23 – HACCP gesichert');

    await page.waitForTimeout(250);
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    await openExtras();
    await expect(page.locator('[data-testid="haccp-protocol-plugin"]')).toBeVisible();
    const exportCsvBtn = page.locator('[data-testid="haccp-export-csv"]');
    await expect(exportCsvBtn).toBeVisible();
    expect((await exportCsvBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await page.locator('[data-testid="haccp-history-toggle"]').click();
    await expect(page.locator('[data-testid="haccp-history-list"]')).toContainText('3,5 °C');
    await assertNoHorizontalOverflow(page, 'Station 23 – HACCP nach Reload persistent');

    // 4. Smart-Home-Schublade & Schnellschalter End-to-End
    await openAutomationSection();
    const smartHomeToggle = page.locator('[data-testid="toggle-smart-home"]');
    await expect(smartHomeToggle).toContainText('Aus');
    await smartHomeToggle.click();
    await expect(smartHomeToggle).toContainText('An');

    await page.locator('[data-testid="input-smart-switch-label"]').fill('TSA Test-Arbeitslicht');
    await page.locator('[data-testid="input-smart-switch-url"]').fill('http://127.0.0.1:9/relay/0?turn=toggle');
    await page.locator('[data-testid="btn-add-smart-switch"]').click();
    await assertNoHorizontalOverflow(page, 'Station 23 – Smart-Home-Schalter angelegt');
    await page.waitForTimeout(200);
    await page.locator('button:has-text("Zurück")').click();

    await openExtras();
    const quickPanel = page.locator('[data-testid="smart-home-quick-panel"]');
    await expect(quickPanel).toBeVisible();
    await expect(quickPanel).toContainText('TSA Test-Arbeitslicht');
    await assertNoHorizontalOverflow(page, 'Station 23 – Smart-Home-QuickPanel in ExtrasView');

    // Smart Home sauber wieder auf AUS stellen (Standard-Ruhezustand)
    await openAutomationSection();
    await page.locator('[data-testid="toggle-smart-home"]').click();
    await expect(page.locator('[data-testid="toggle-smart-home"]')).toContainText('Aus');
    await page.waitForTimeout(200);
    await page.locator('button:has-text("Zurück")').click();

    await openExtras();
    await expect(page.locator('[data-testid="smart-home-quick-panel"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 23 – Abschluss');
  });

  test('Station 24 – Komfort-Politur: 4 Zentrale-Schalter, Task-Edit-Metadaten, Einzelpunkt-Vorlesen, Änderungs-Chronologie & zugeklappte aiLogs-Einsicht (390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    const openZentrale = async () => {
      await page.locator('button[aria-label="Navigation öffnen"]').click();
      await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    };

    // 1. Alle 4 neuen Zentrale-Schalter prüfen + aiLogs-Schublade inkl. Reload-Persistenz
    await openZentrale();

    await page.locator('button:has-text("Fokus, Bedienung & Smartphone")').click();
    const taskMetaToggle = page.locator('[data-testid="toggle-task-extended-meta"]');
    await expect(taskMetaToggle).toBeVisible();
    await expect(taskMetaToggle).toContainText('An');
    expect((await taskMetaToggle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

    await page.locator('button:has-text("KI & Stimme")').click();
    const stepReadToggle = page.locator('[data-testid="toggle-knowledge-step-read"]');
    await expect(stepReadToggle).toBeVisible();
    await expect(stepReadToggle).toContainText('An');
    expect((await stepReadToggle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

    await page.locator('button:has-text("Daten, Backup & System")').click();
    const changeHistoryToggle = page.locator('[data-testid="toggle-change-history"]');
    const aiLogsToggle = page.locator('[data-testid="toggle-ai-logs-viewer"]');
    await expect(changeHistoryToggle).toBeVisible();
    await expect(aiLogsToggle).toBeVisible();
    await expect(changeHistoryToggle).toContainText('An');
    await expect(aiLogsToggle).toContainText('Aus');
    expect((await changeHistoryToggle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect((await aiLogsToggle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

    // Geschlossene Schublade: aiLogs-Karte im Aus-Zustand unsichtbar
    await expect(page.locator('[data-testid="ai-logs-viewer-card"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 24 – Zentrale Toggles initial');

    // aiLogs-Einsicht einschalten -> Reload -> Persistenz & Aufklappen prüfen -> wieder AUS
    await aiLogsToggle.click();
    await expect(aiLogsToggle).toContainText('An');
    await expect(page.locator('[data-testid="ai-logs-viewer-card"]')).toBeVisible();
    await page.waitForTimeout(250);

    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    await openZentrale();
    await page.locator('button:has-text("Daten, Backup & System")').click();
    await expect(page.locator('[data-testid="toggle-ai-logs-viewer"]')).toContainText('An');
    await expect(page.locator('[data-testid="ai-logs-viewer-card"]')).toBeVisible();
    const aiLogsAccordion = page.locator('[data-testid="toggle-ai-logs-accordion"]');
    expect((await aiLogsAccordion.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await aiLogsAccordion.click();
    await expect(page.locator('[data-testid="ai-logs-viewer-list"]')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 24 – aiLogs aufgeklappt');

    await page.locator('[data-testid="toggle-ai-logs-viewer"]').click();
    await expect(page.locator('[data-testid="toggle-ai-logs-viewer"]')).toContainText('Aus');
    await expect(page.locator('[data-testid="ai-logs-viewer-card"]')).toHaveCount(0);
    await page.waitForTimeout(200);
    await page.locator('button:has-text("Zurück")').click();

    // 2. Task-Edit (Priorität, Dauer, Tagesblock) + Chronologie End-to-End
    const targetCard = page.locator('#item-card-tsa-bg5-t1');
    await expect(targetCard).toBeVisible();
    await targetCard.getByText('Shelly Plus 2PM').click();
    await targetCard.locator('button:has-text("Bearbeiten")').click();

    const prioHochBtn = targetCard.locator('[data-testid="edit-task-priority-Hoch"]');
    const dur30Btn = targetCard.locator('[data-testid="edit-task-duration-30"]');
    const blockMorningBtn = targetCard.locator('[data-testid="edit-task-dayblock-morning"]');
    for (const btn of [prioHochBtn, dur30Btn, blockMorningBtn]) {
      await expect(btn).toBeVisible();
      expect((await btn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    await prioHochBtn.click();
    await dur30Btn.click();
    await blockMorningBtn.click();
    await assertNoHorizontalOverflow(page, 'Station 24 – Task-Edit-Metadaten offen');

    await targetCard.locator('[data-testid="save-edit-task-tsa-bg5-t1"]').click();
    await page.waitForTimeout(250);

    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    const reloadedCard = page.locator('#item-card-tsa-bg5-t1');
    await reloadedCard.getByText('Shelly Plus 2PM').click();

    const metaSummary = reloadedCard.locator('[data-testid="task-meta-summary-tsa-bg5-t1"]');
    await expect(metaSummary).toBeVisible();
    await expect(metaSummary).toContainText('Hoch');
    await expect(metaSummary).toContainText('30 min');
    await expect(metaSummary).toContainText('Morgens');

    const taskChangelogBtn = reloadedCard.locator('[data-testid="changelog-toggle-tsa-bg5-t1"]');
    await expect(taskChangelogBtn).toBeVisible();
    await expect(taskChangelogBtn).toContainText('Chronologie (1)');
    expect((await taskChangelogBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await taskChangelogBtn.click();
    const taskChangelogList = reloadedCard.locator('[data-testid="changelog-list-tsa-bg5-t1"]');
    await expect(taskChangelogList).toBeVisible();
    await expect(taskChangelogList).toContainText('Du');
    await expect(taskChangelogList).toContainText('Bearbeitet: Priorität / Dauer / Block');
    await assertNoHorizontalOverflow(page, 'Station 24 – Task-Chronologie aufgeklappt');

    // 3. Geschlossene Schublade bei taskExtendedMetaEnabled = Aus
    await openZentrale();
    await page.locator('button:has-text("Fokus, Bedienung & Smartphone")').click();
    await page.locator('[data-testid="toggle-task-extended-meta"]').click();
    await expect(page.locator('[data-testid="toggle-task-extended-meta"]')).toContainText('Aus');
    await page.waitForTimeout(200);
    await page.locator('button:has-text("Zurück")').click();

    await reloadedCard.getByText('Shelly Plus 2PM').click();
    await reloadedCard.locator('button:has-text("Bearbeiten")').click();
    await expect(reloadedCard.locator('[data-testid="edit-task-extended-meta"]')).toHaveCount(0);

    await openZentrale();
    await page.locator('button:has-text("Fokus, Bedienung & Smartphone")').click();
    await page.locator('[data-testid="toggle-task-extended-meta"]').click();
    await expect(page.locator('[data-testid="toggle-task-extended-meta"]')).toContainText('An');
    await page.waitForTimeout(200);
    await page.locator('button:has-text("Zurück")').click();

    // 4. Einzelpunkt-Vorlesen in KnowledgeView & Toggle-Schublade
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('button:has-text("Wissen")').first().click();

    const knowledgeCard = page.locator('#item-card-tsa-exp-event');
    await expect(knowledgeCard).toBeVisible();
    await knowledgeCard.getByText('Event-Aufbau Checkliste vor Ort').click();

    const stepReadButtons = knowledgeCard.locator('[data-testid^="knowledge-step-read-tsa-exp-event-"]');
    await expect(stepReadButtons).toHaveCount(4);
    expect((await stepReadButtons.first().boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await assertNoHorizontalOverflow(page, 'Station 24 – Knowledge Einzelpunkt-Vorlesen');

    // toggle-knowledge-step-read auf AUS -> Einzelpunkt-Buttons verschwinden
    await openZentrale();
    await page.locator('button:has-text("KI & Stimme")').click();
    await page.locator('[data-testid="toggle-knowledge-step-read"]').click();
    await expect(page.locator('[data-testid="toggle-knowledge-step-read"]')).toContainText('Aus');
    await page.waitForTimeout(200);
    await page.locator('button:has-text("Zurück")').click();

    await expect(knowledgeCard).toBeVisible();
    if ((await knowledgeCard.locator('button:has-text("Audio-Guide")').count()) === 0) {
      await knowledgeCard.getByText('Event-Aufbau Checkliste vor Ort').click();
    }
    await expect(knowledgeCard.locator('[data-testid^="knowledge-step-read-tsa-exp-event-"]')).toHaveCount(0);

    // Wieder einschalten
    await openZentrale();
    await page.locator('button:has-text("KI & Stimme")').click();
    await page.locator('[data-testid="toggle-knowledge-step-read"]').click();
    await expect(page.locator('[data-testid="toggle-knowledge-step-read"]')).toContainText('An');
    await page.waitForTimeout(200);
    await page.locator('button:has-text("Zurück")').click();
    await assertNoHorizontalOverflow(page, 'Station 24 – Abschluss');
  });

  test('Station 25 – Taktil-Politur & opt-in A+C-„Jetzt-Vorbühne“: Zentrale-Schalter (Default Aus), Reload-Persistenz, Fokus-Blättern, Klapp-Riegel & sauberes Ausblenden (390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    const openZentraleFocus = async () => {
      await page.locator('button[aria-label="Navigation öffnen"]').click();
      await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
      await page.locator('button:has-text("Fokus, Bedienung & Smartphone")').click();
    };

    // 1. Standardmäßig geschlossene Schublade prüfen: keine JETZT IM FOKUS Vorbühne sichtbar
    await expect(page.locator('[data-testid="tasks-now-stage"]')).toHaveCount(0);

    await openZentraleFocus();
    const nowStageToggle = page.locator('[data-testid="toggle-now-stage"]');
    await expect(nowStageToggle).toBeVisible();
    await expect(nowStageToggle).toHaveAttribute('aria-checked', 'false');
    await expect(nowStageToggle).toContainText('Aus');
    expect((await nowStageToggle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

    // Einschalten -> Reload -> Persistenz prüfen
    await nowStageToggle.click();
    await expect(nowStageToggle).toHaveAttribute('aria-checked', 'true');
    await expect(nowStageToggle).toContainText('An');
    await page.waitForTimeout(250);

    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    await openZentraleFocus();
    await expect(page.locator('[data-testid="toggle-now-stage"]')).toHaveAttribute('aria-checked', 'true');
    await page.locator('button:has-text("Zurück")').click();

    // 2. TasksView mit aktiver A+C-Jetzt-Vorbühne prüfen (ohne redundantes "Jetzt im Fokus"-Label)
    const nowStage = page.locator('[data-testid="tasks-now-stage"]');
    await expect(nowStage).toBeVisible();
    await expect(nowStage).not.toContainText(/Jetzt im Fokus/i);
    const counter = nowStage.locator('[data-testid="now-stage-counter"]');
    await expect(counter).toContainText('1 / ');

    const nextBtn = nowStage.locator('[data-testid="now-stage-next"]');
    const completeBtn = nowStage.locator('[data-testid="now-stage-complete"]');
    const toggleListBtn = nowStage.locator('[data-testid="now-stage-toggle-list"]');
    for (const btn of [nextBtn, completeBtn, toggleListBtn]) {
      await expect(btn).toBeVisible();
      expect((await btn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    // Vollständige Restliste startet eingeklappt
    await expect(toggleListBtn).toContainText('Alle weiteren Einträge entfalten');
    await expect(page.locator('#item-card-tsa-bg5-t1')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 25 – Jetzt-Vorbühne eingeklappt');

    // Weiter blättern -> Zähler wechselt auf 2 / N
    await nextBtn.click();
    await expect(counter).toContainText('2 / ');
    await assertNoHorizontalOverflow(page, 'Station 25 – Nach Weiter blättern');

    // Klapp-Riegel antippen -> Restliste klappt auf
    await toggleListBtn.click();
    await expect(toggleListBtn).toContainText('Liste wieder einklappen');
    await expect(page.locator('#item-card-tsa-bg5-t1')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 25 – Restliste entfaltet');

    // 3. Sauber wieder auf AUS zurückstellen -> Vorbühne verschwindet komplett
    await openZentraleFocus();
    await page.locator('[data-testid="toggle-now-stage"]').click();
    await expect(page.locator('[data-testid="toggle-now-stage"]')).toHaveAttribute('aria-checked', 'false');
    await page.waitForTimeout(200);
    await page.locator('button:has-text("Zurück")').click();

    await expect(page.locator('[data-testid="tasks-now-stage"]')).toHaveCount(0);
    await expect(page.locator('#item-card-tsa-bg5-t1')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 25 – Abschluss');
  });

  test('Station 26 – BYOK-/Open-Source-Basis: Neutraler Erststart (?starter=neutral), 3-Schritte-Assistent, Persistenz nach Reload & Zentrale Bereich 5 toggle-byok-starter (390px-Schutz)', async ({ page, browser }) => {
    // ── Teil A: Neutraler BYOK-Erststart (?starter=neutral) ──
    await page.goto('./?starter=neutral');
    await page.waitForLoadState('domcontentloaded');

    const modal = page.locator('[data-testid="byok-onboarding-modal"]');
    await expect(modal).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[data-testid="onboarding-step-indicator"]')).toContainText('Schritt 1 von 3');

    // ?starter=neutral wurde sauber aus der URL entfernt
    await expect.poll(() => page.url()).not.toContain('starter=neutral');

    const skipBtn = page.locator('[data-testid="onboarding-skip-btn"]');
    const neutralCard = page.locator('[data-testid="onboarding-profile-neutral"]');
    const keepCard = page.locator('[data-testid="onboarding-profile-keep"]');
    const nextBtn = page.locator('[data-testid="onboarding-next-btn"]');
    for (const btn of [skipBtn, neutralCard, keepCard, nextBtn]) {
      await expect(btn).toBeVisible();
      expect((await btn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    await assertNoHorizontalOverflow(page, 'Station 26 – BYOK Assistent Schritt 1');

    // Schritt 1 -> Neutrales Starter-Profil -> Weiter zu Schritt 2
    await neutralCard.click();
    await nextBtn.click();
    await expect(page.locator('[data-testid="onboarding-step-indicator"]')).toContainText('Schritt 2 von 3');
    await assertNoHorizontalOverflow(page, 'Station 26 – BYOK Assistent Schritt 2');

    // Schritt 2 -> Weiter ohne API-Key zu Schritt 3
    await page.locator('[data-testid="onboarding-next-btn"]').click();
    await expect(page.locator('[data-testid="onboarding-step-indicator"]')).toContainText('Schritt 3 von 3');

    const finishBtn = page.locator('[data-testid="onboarding-finish-btn"]');
    const posLeftBtn = page.locator('[data-testid="onboarding-pos-left"]');
    await expect(finishBtn).toBeVisible();
    expect((await finishBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect((await posLeftBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await assertNoHorizontalOverflow(page, 'Station 26 – BYOK Assistent Schritt 3');

    // Einrichtung abschließen -> Assistent schließt, neutrales Projekt "Arbeit" aktiv
    await finishBtn.click();
    await expect(modal).toBeHidden();

    const headerTitle = page.locator('h1');
    await expect(headerTitle).toBeVisible({ timeout: 10000 });
    await expect(headerTitle).toContainText('Arbeit');
    await expect(headerTitle).not.toContainText('Pizza Bandit');
    await assertNoHorizontalOverflow(page, 'Station 26 – Neutrales Profil Arbeit aktiv');

    // Reload -> Assistent darf NICHT erneut aufpoppen
    await page.waitForTimeout(250);
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toContainText('Arbeit', { timeout: 10000 });
    await expect(page.locator('[data-testid="byok-onboarding-modal"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 26 – Neutrales Profil nach Reload');

    // ── Teil B: Zentrale Bereich 5 (frischer Standard-Kontext) ──
    const stdContext = await browser.newContext({
      baseURL: 'http://localhost:4173/Nochmal-bitte-/',
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true
    });
    const stdPage = await stdContext.newPage();
    attachGlobalErrorWatchers(stdPage, capturedErrors);

    try {
      await stdPage.goto('./');
      await stdPage.waitForLoadState('domcontentloaded');
      await enterFirstProjectFromHome(stdPage);
      await expect(stdPage.locator('h1')).toContainText('Pizza Bandit', { timeout: 10000 });
      await expect(stdPage.locator('[data-testid="byok-onboarding-modal"]')).toHaveCount(0);

      // Zentrale Bereich 5 öffnen
      await stdPage.locator('button[aria-label="Navigation öffnen"]').click();
      await stdPage.getByRole('button', { name: 'Zentrale', exact: true }).click();
      await stdPage.locator('button:has-text("Daten, Backup & System")').click();

      const byokToggle = stdPage.locator('[data-testid="toggle-byok-starter"]');
      await expect(byokToggle).toBeVisible();
      await expect(byokToggle).toHaveAttribute('aria-checked', 'true');
      await expect(byokToggle).toContainText('An');
      expect((await byokToggle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

      const openOnboardingBtn = stdPage.locator('[data-testid="btn-open-byok-onboarding"]');
      await expect(openOnboardingBtn).toBeVisible();
      expect((await openOnboardingBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

      // Assistent manuell öffnen -> scrollWidth <= 390 -> Überspringen schließt ohne Datenänderung
      await openOnboardingBtn.click();
      const stdModal = stdPage.locator('[data-testid="byok-onboarding-modal"]');
      await expect(stdModal).toBeVisible();
      await assertNoHorizontalOverflow(stdPage, 'Station 26 – Manueller BYOK Assistent offen');

      await stdPage.locator('[data-testid="onboarding-skip-btn"]').click();
      await expect(stdModal).toBeHidden();

      // toggle-byok-starter auf AUS -> Button verschwindet (geschlossene Schublade)
      await byokToggle.click();
      await expect(byokToggle).toHaveAttribute('aria-checked', 'false');
      await expect(byokToggle).toContainText('Aus');
      await expect(stdPage.locator('[data-testid="btn-open-byok-onboarding"]')).toHaveCount(0);
      await assertNoHorizontalOverflow(stdPage, 'Station 26 – BYOK Schublade geschlossen');

      // Wieder auf AN -> Button wieder sichtbar
      await byokToggle.click();
      await expect(byokToggle).toHaveAttribute('aria-checked', 'true');
      await expect(byokToggle).toContainText('An');
      await expect(stdPage.locator('[data-testid="btn-open-byok-onboarding"]')).toBeVisible();

      // Zurück zur Hauptansicht -> bestehendes Projekt unverändert
      await stdPage.locator('button:has-text("Zurück")').click();
      await expect(stdPage.locator('h1')).toContainText('Pizza Bandit');
      await assertNoHorizontalOverflow(stdPage, 'Station 26 – Abschluss');
    } finally {
      await stdContext.close();
    }
  });

  test('Station 27 – Paket 1: Stufe-1-Sechseck rechts unten, 3-Stufen-Denktiefe, Zuhör-Lock, App-Werkstatt-Log & zugeklappte Zentrale-Schubladen (390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    // 1. Stufe 1 über HexThumbHub öffnen
    const hexThumbBtn = page.locator('button[aria-label="Daumen-Steuerung"]');
    await expect(hexThumbBtn).toBeVisible();
    await hexThumbBtn.click();

    const stage1 = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
    await expect(stage1).toBeVisible();

    // Nur 1 Sechseck sichtbar: HexThumbHub ausgeblendet, stage1-hex-action rechts unten sichtbar
    await expect(hexThumbBtn).toBeHidden();
    const stage1Hex = stage1.locator('[data-testid="stage1-hex-action"]');
    await expect(stage1Hex).toBeVisible();
    await expect(stage1Hex).toHaveAttribute('aria-label', 'Spracheingabe starten');

    // Tastatur-Button ist entfernt; ⤢ und ✕ sitzen oben über dem Sechseck
    await expect(stage1.locator('button[aria-label="Textfeld öffnen"]')).toHaveCount(0);
    const expandBtn = stage1.locator('button[aria-label="Vergrößern zu Vollbild"]');
    const closeBtn = stage1.locator('button[aria-label="Begleiter schließen"]');
    await expect(expandBtn).toBeVisible();
    await expect(closeBtn).toBeVisible();

    await expect.poll(async () => (await stage1Hex.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect.poll(async () => (await expandBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect.poll(async () => (await closeBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    const hexBox = await stage1Hex.boundingBox();
    const expandBox = await expandBtn.boundingBox();
    const closeBox = await closeBtn.boundingBox();
    expect(hexBox?.x ?? 0).toBeGreaterThan(200);
    expect((expandBox?.y ?? 999) < (hexBox?.y ?? 0)).toBe(true);
    expect((closeBox?.y ?? 999) < (hexBox?.y ?? 0)).toBe(true);
    await assertNoHorizontalOverflow(page, 'Station 27 – Stufe 1 Layout');

    // 2. Text eintippen -> Sechseck morpht sofort zum Absenden-Symbol (aria-label="Jetzt absenden")
    const stage1Input = stage1.locator('input[placeholder*="Befehl oder Notiz"]');
    await expect(stage1Input).toBeVisible();
    await stage1Input.fill('App-Bug: Test-Schalter flackert im Einsatz');
    await expect(stage1Hex).toHaveAttribute('aria-label', 'Jetzt absenden');

    // 3. Denktiefe-Dropdown (Standard -> Nachdenken -> Blitz -> Standard) & Zuhör-Schloss testen
    const depthBtn = stage1.locator('[data-testid="depth-toggle-btn"]');
    const lockBtn = stage1.locator('[data-testid="companion-listen-lock-btn"]');
    await expect(depthBtn).toBeVisible();
    await expect(lockBtn).toBeVisible();
    expect((await depthBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect((await lockBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

    await expect(depthBtn).toContainText('Standard');
    await depthBtn.click();
    await expect(stage1.locator('[data-testid="thinking-depth-dropdown"]')).toBeVisible();
    await stage1.locator('[data-testid="thinking-depth-option-deep"]').click();
    await expect(depthBtn).toContainText('Nachdenken');
    await depthBtn.click();
    await stage1.locator('[data-testid="thinking-depth-option-blitz"]').click();
    await expect(depthBtn).toContainText('Blitz');
    await depthBtn.click();
    await stage1.locator('[data-testid="thinking-depth-option-standard"]').click();
    await expect(depthBtn).toContainText('Standard');

    await expect(lockBtn).toHaveAttribute('aria-pressed', 'false');
    await lockBtn.click();
    await expect(lockBtn).toHaveAttribute('aria-pressed', 'true');
    await lockBtn.click();
    await expect(lockBtn).toHaveAttribute('aria-pressed', 'false');

    // 4. App-Bug per Sechseck absenden -> landet im App-Werkstatt-Log (ohne Task anzulegen)
    const tasksSection = page.locator('section:has(h3:has-text("Tasks"))');
    const taskCountBefore = await tasksSection.locator('div[id^="item-card-"]').count();
    await stage1Hex.click();
    await expect(stage1.locator('text=/Test-Schalter|App-Werkstatt|App-Feedback/i').first()).toBeVisible({
      timeout: 5000
    });
    await expect(tasksSection.locator('div[id^="item-card-"]')).toHaveCount(taskCountBefore);
    await assertNoHorizontalOverflow(page, 'Station 27 – App-Bug per Stufe 1 geloggt');

    // 5. Stufe 2 prüfen: dieselbe Denktiefe & Zuhör-Lock harmonisiert
    await expandBtn.click();
    const dialog = page.locator('div[role="dialog"][aria-label="KI-Sprachassistent Dialog"]');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-testid="depth-toggle-btn"]')).toContainText('Standard');
    await expect(dialog.locator('[data-testid="companion-listen-lock-btn"]')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 27 – Stufe 2 harmonisiert');
    await dialog.locator('button[aria-label="Schließen"]').click();
    await expect(dialog).toBeHidden();

    // 6. Zentrale Bereich 3: 3-Stufen-Denktiefe & zugeklappter Modell-Fallback
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("KI & Stimme")').click();

    const blitzBtn = page.locator('[data-testid="thinking-depth-blitz"]');
    const standardBtn = page.locator('[data-testid="thinking-depth-standard"]');
    const deepBtn = page.locator('[data-testid="thinking-depth-deep"]');
    for (const btn of [blitzBtn, standardBtn, deepBtn]) {
      await expect(btn).toBeVisible();
      expect((await btn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    const fallbackAccordion = page.locator('[data-testid="toggle-advanced-model-fallback"]');
    await expect(fallbackAccordion).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('[data-testid="advanced-model-fallback-panel"]')).toHaveCount(0);
    await fallbackAccordion.click();
    await expect(fallbackAccordion).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('[data-testid="advanced-model-fallback-panel"]')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 27 – Bereich 3 Denktiefe & Fallback');

    // 7. Zentrale Bereich 5: Zugeklapptes App-Werkstatt & Bug-Log
    await page.locator('button:has-text("Daten, Backup & System")').click();
    const feedbackAccordion = page.locator('[data-testid="app-feedback-accordion"]');
    await expect(feedbackAccordion).toBeVisible();
    await expect(feedbackAccordion).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('[data-testid="app-feedback-panel"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 27 – Bereich 5 App-Werkstatt zugeklappt');

    await feedbackAccordion.click();
    await expect(feedbackAccordion).toHaveAttribute('aria-expanded', 'true');
    const feedbackPanel = page.locator('[data-testid="app-feedback-panel"]');
    await expect(feedbackPanel).toBeVisible();
    await expect(feedbackPanel).toContainText('Test-Schalter flackert im Einsatz');

    // Manuellen Eintrag hinzufügen, Markdown-Export testen, als erledigt markieren & leeren
    await page.locator('[data-testid="input-app-feedback-title"]').fill('Abstand im Menü prüfen');
    await page.locator('[data-testid="btn-add-app-feedback"]').click();
    await expect(feedbackPanel).toContainText('Abstand im Menü prüfen');

    const copyMdBtn = page.locator('[data-testid="btn-copy-feedback-markdown"]');
    await expect(copyMdBtn).toBeVisible();
    expect((await copyMdBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await copyMdBtn.click();

    await feedbackPanel.locator('button[aria-label="Als erledigt markieren"]').first().click();
    await page.locator('[data-testid="btn-clear-done-feedback"]').click();
    await assertNoHorizontalOverflow(page, 'Station 27 – Bereich 5 App-Werkstatt aufgeklappt');

    await page.locator('button:has-text("Zurück")').click();
    await assertNoHorizontalOverflow(page, 'Station 27 – Abschluss');
  });

  test('Station 28 – Paket 2: Akku-Anzeige entfernt + Jetzt-Vorbühne aktiv, App-Deck, entschlackter Belegscanner & Projekt-Zahnrad (390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    // 1. In TasksView: Akku-Anzeige komplett weg, Jetzt-Vorbühne einschalten & prüfen
    await expect(page.locator('[data-testid="energy-filter-bar"]')).toHaveCount(0);
    await expect(page.locator('text=Akku:')).toHaveCount(0);

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Fokus, Bedienung & Smartphone")').click();
    await page.locator('[data-testid="toggle-now-stage"]').click();
    await expect(page.locator('[data-testid="toggle-now-stage"]')).toContainText('An');
    await page.locator('button:has-text("Zurück")').click();

    await expect(page.locator('[data-testid="tasks-now-stage"]')).toBeVisible();
    await expect(page.locator('[data-testid="energy-filter-bar"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 28 – TasksView mit Jetzt-Vorbühne ohne Akku');

    // 2. Seitenmenü -> Apps (drawer-apps-btn) -> App-Deck prüfen
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    const drawerAppsBtn = page.locator('[data-testid="drawer-apps-btn"]');
    await expect(drawerAppsBtn).toBeVisible();
    expect((await drawerAppsBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await drawerAppsBtn.click();

    const appDeck = page.locator('[data-testid="app-deck-view"]');
    await expect(appDeck).toBeVisible();
    await expect(page.locator('[data-testid="app-deck-card-cart"]')).toBeVisible();
    await expect(page.locator('[data-testid="app-deck-card-receipt"]')).toBeVisible();
    await expect(page.locator('[data-testid="app-deck-card-research"]')).toBeVisible();
    await expect(page.locator('[data-testid="app-deck-card-workshop"]')).toBeVisible();
    await expect(page.locator('[data-testid="app-deck-card-smarthome"]')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 28 – App-Deck Kacheln');

    // App-Werkstatt aus App-Deck öffnen & Zurück-Knopf prüfen
    await page.locator('[data-testid="app-deck-card-workshop"]').click();
    await expect(page.locator('[data-testid="app-deck-workshop-view"]')).toBeVisible();
    await expect(page.locator('[data-testid="btn-copy-feedback-markdown"]')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 28 – App-Werkstatt im App-Deck');
    await page.locator('[data-testid="app-deck-back-btn"]').click();

    // 3. Aus App-Deck den Belegscanner öffnen & Entschlackung prüfen
    await page.locator('[data-testid="app-deck-card-receipt"]').click();
    await expect(page.locator('h3:has-text("Beleg-Scan")')).toBeVisible();
    await expect(page.locator('[data-testid="vision-mode-switch"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="mode-tab-vision"]')).toHaveCount(0);
    await expect(page.locator('text=Foto & Typenschild')).toHaveCount(0);

    const receiptUploadBtn = page.locator('[data-testid="receipt-upload-btn"]');
    await expect(receiptUploadBtn).toBeVisible();
    expect((await receiptUploadBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

    const taxAccordion = page.locator('[data-testid="receipt-tax-accordion"]');
    await expect(taxAccordion).toBeVisible();
    await expect(taxAccordion).toHaveAttribute('aria-expanded', 'false');
    await taxAccordion.click();
    await expect(taxAccordion).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('[data-testid="tax-advisor-package-card"]')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 28 – Belegscanner entschlackt');

    // 4. Projekt wieder öffnen & Projekt-Zahnrad (project-settings-btn) + Sheet testen
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('button:has-text("Pizza Bandit")').first().click();

    const moreMenuBtn = page.locator('[data-testid="header-more-menu-btn"]');
    await expect(moreMenuBtn).toBeVisible();
    const moreBox = await moreMenuBtn.boundingBox();
    expect(moreBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(moreBox?.width ?? 0).toBeGreaterThanOrEqual(44);
    await moreMenuBtn.click();

    const projectGearBtn = page.locator('[data-testid="project-settings-btn"]');
    await expect(projectGearBtn).toBeVisible();
    const gearBox = await projectGearBtn.boundingBox();
    expect(gearBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await projectGearBtn.click();

    const sheet = page.locator('[data-testid="project-settings-sheet"]');
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('text=Akzentfarbe:')).toBeVisible();
    await expect(sheet.locator('text=Lebenszyklus')).toBeVisible();
    await expect(sheet.locator('text=Aktive Modul-Bereiche')).toBeVisible();
    await expect(sheet.locator('text=Projekt-Werkzeuge / Plugins:')).toBeVisible();
    await expect(sheet.locator('button:has-text("Archivieren")')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 28 – Projekt-Zahnrad Sheet offen');

    await page.locator('[data-testid="project-settings-close-btn"]').click();
    await expect(sheet).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 28 – Abschluss');
  });

  test('Station 29 – Paket 3: Einkaufsliste-Löschen & Erledigte entfernen, Bestandsverwaltung & Excel-CSV-Roundtrip, Betriebs-Modi, Ruhezeit & Begleiter-Regeln (390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    // ── 1. Einkaufsliste-Löschen & Sammel-Aktion "Erledigte entfernen" ──────────
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();
    await page.locator('[data-testid="app-deck-card-cart"]').click();

    const cartSection = page.locator('section:has(h3:has-text("Einkaufswagen"))');
    await expect(cartSection).toBeVisible();

    const addCartItem = async (title: string, qty = '2x') => {
      await cartSection.locator('button[aria-label="Artikel hinzufügen"]').click();
      await cartSection.locator('input[placeholder="Material / Artikel beschreiben..."]').fill(title);
      await cartSection.locator('input[placeholder*="Menge"]').fill(qty);
      await cartSection.locator('button[type="submit"]:has-text("Speichern")').click();
      await expect(cartSection.locator(`div[id^="item-card-"]:has-text("${title}")`)).toBeVisible();
    };

    // Einzel-Löschen prüfen
    await addCartItem('Test-Fehleintrag Sprache', '1x');
    const singleDeleteCard = cartSection.locator('div[id^="item-card-"]:has-text("Test-Fehleintrag Sprache")');
    const singleDeleteBtn = singleDeleteCard.locator('[data-testid="cart-delete-item-btn"]');
    await expect(singleDeleteBtn).toBeVisible();
    const delBox = await singleDeleteBtn.boundingBox();
    expect(delBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(delBox?.width ?? 0).toBeGreaterThanOrEqual(44);
    await singleDeleteBtn.click();
    await expect(cartSection.locator('div[id^="item-card-"]:has-text("Test-Fehleintrag Sprache")')).toHaveCount(0);
    await expect(page.locator('[data-testid="undo-toast-bar"]')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 29 – Einkauf Einzel-Löschen');

    // 2 Artikel anlegen, 1 abhaken -> Erledigte entfernen + 2-Schritt-Bestätigung prüfen
    await addCartItem('P3 Abgehakt Testartikel', '3 Stk.');
    await addCartItem('P3 Offener Testartikel', '1x');

    const boughtCard = cartSection.locator('div[id^="item-card-"]:has-text("P3 Abgehakt Testartikel")');
    await boughtCard.locator('button[aria-label="Als besorgt markieren"]').click();

    const cartMoreBtn = cartSection.locator('[data-testid="cart-more-menu-btn"]');
    await expect(cartMoreBtn).toBeVisible({ timeout: 5000 });
    expect((await cartMoreBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await cartMoreBtn.click();

    const clearBoughtBtn = cartSection.locator('[data-testid="cart-clear-bought-btn"]');
    await expect(clearBoughtBtn).toBeVisible({ timeout: 5000 });
    expect((await clearBoughtBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await clearBoughtBtn.click();

    const confirmBox = cartSection.locator('[data-testid="cart-clear-bought-confirm"]');
    await expect(confirmBox).toBeVisible();
    const confirmBtn = cartSection.locator('[data-testid="cart-clear-bought-confirm-btn"]');
    expect((await confirmBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await confirmBtn.click();

    await expect(cartSection.locator('div[id^="item-card-"]:has-text("P3 Abgehakt Testartikel")')).toHaveCount(0);
    await expect(cartSection.locator('div[id^="item-card-"]:has-text("P3 Offener Testartikel")')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 29 – Einkauf Erledigte entfernt');

    // Test-Artikel wieder sauber entfernen
    await cartSection
      .locator('div[id^="item-card-"]:has-text("P3 Offener Testartikel") [data-testid="cart-delete-item-btn"]')
      .click();
    await expect(cartSection.locator('div[id^="item-card-"]:has-text("P3 Offener Testartikel")')).toHaveCount(0);

    // ── 2. Bestandsverwaltung & Excel-CSV-Roundtrip ───────────────────────────
    await page.locator('[data-testid="app-deck-back-btn"]').click();
    const invTile = page.locator('[data-testid="appdeck-tile-inventory"]');
    await expect(invTile).toBeVisible();
    await invTile.click();

    const invView = page.locator('[data-testid="inventory-view"]');
    await expect(invView).toBeVisible();

    await page.locator('[data-testid="inventory-add-btn"]').click();
    await page.locator('[data-testid="inventory-form-name"]').fill('Mehl Tipo 00');
    await page.locator('[data-testid="inventory-form-qty"]').fill('10');
    await page.locator('[data-testid="inventory-form-unit"]').fill('kg');
    await page.locator('[data-testid="inventory-form-min"]').fill('4');
    await page.locator('[data-testid="inventory-form-save"]').click();

    const mehlCard = invView.locator('[data-testid="inventory-item-card"]:has-text("Mehl Tipo 00")');
    await expect(mehlCard).toBeVisible();
    await expect(mehlCard.locator('[data-testid="inventory-item-qty"]')).toContainText('10 kg');

    // +-Stepper testen
    const incBtn = mehlCard.locator('[data-testid="inventory-inc-btn"]');
    expect((await incBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await incBtn.click();
    await expect(mehlCard.locator('[data-testid="inventory-item-qty"]')).toContainText('11 kg');
    await assertNoHorizontalOverflow(page, 'Station 29 – Bestandsverwaltung Artikel & Stepper');

    // Excel-CSV-Export prüfen
    const exportBtn = page.locator('[data-testid="inventory-csv-export-btn"]');
    expect((await exportBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      exportBtn.click()
    ]);
    expect(download.suggestedFilename()).toBe('banditos-bestand.csv');

    // Excel-CSV-Import (deutsche Semikolon-CSV) testen
    const csvPayload =
      '\uFEFFArtikel;Menge;Einheit;Mindestbestand;Projekt;Kategorie;Notiz;ID\r\n' +
      'Mehl Tipo 00;15,5;kg;4;Pizza Bandit (Foodtruck);Rohstoffe;Sackware;\r\n' +
      'San Marzano Tomaten;2;Dose;5;Pizza Bandit (Foodtruck);Soße;Kühlung;\r\n';
    await page.locator('[data-testid="inventory-csv-import-input"]').setInputFiles({
      name: 'banditos-bestand-update.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csvPayload, 'utf8')
    });

    await expect(page.locator('[data-testid="inventory-csv-import-receipt"]')).toContainText(
      '1 aktualisiert, 1 neu angelegt'
    );
    await expect(
      invView.locator('[data-testid="inventory-item-card"]:has-text("Mehl Tipo 00") [data-testid="inventory-item-qty"]')
    ).toContainText('15,5 kg');
    const tomatenCard = invView.locator('[data-testid="inventory-item-card"]:has-text("San Marzano Tomaten")');
    await expect(tomatenCard).toBeVisible();
    await expect(tomatenCard.locator('[data-testid="inventory-low-stock-badge"]')).toContainText('Nachbestellen');
    const toCartBtn = tomatenCard.locator('[data-testid="inventory-to-cart-btn"]');
    await expect(toCartBtn).toBeVisible();
    expect((await toCartBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await toCartBtn.click();
    await assertNoHorizontalOverflow(page, 'Station 29 – Nach CSV-Import & Auf Einkauf');

    // ── 3. Betriebs-Modus, Ruhezeit-Timer, Quick-Chip & Begleiter-Regeln ──────
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    const modeSwitcher = page.locator('[data-testid="drawer-mode-switcher"]');
    await expect(modeSwitcher).toBeVisible();
    const feierabendDrawerBtn = page.locator('[data-testid="drawer-mode-feierabend"]');
    expect((await feierabendDrawerBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await feierabendDrawerBtn.click();

    const quiet10hBtn = page.locator('[data-testid="quiet-10h-btn"]');
    await expect(quiet10hBtn).toBeVisible();
    expect((await quiet10hBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await quiet10hBtn.click();
    await expect(page.locator('[data-testid="quiet-status-label"]')).toContainText('Ruhe bis');
    await assertNoHorizontalOverflow(page, 'Station 29 – Drawer Feierabend & Ruhezeit');

    // Reload -> Modus & Ruhezeit persistent
    await page.waitForTimeout(250);
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await expect(page.locator('[data-testid="drawer-mode-feierabend"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-testid="quiet-status-label"]')).toContainText('Ruhe bis');
    await page.locator('button[aria-label="Navigation schließen"]').click();

    // Feierabend läuft über Seitenleiste und Sprache – kein eigener Knopf mehr im Begleiter
    const hexThumbBtn = page.locator('button[aria-label="Daumen-Steuerung"]');
    await expect(hexThumbBtn).toBeVisible();
    await hexThumbBtn.click();
    await expect(page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]')).toBeVisible();
    await expect(page.locator('[data-testid="feierabend-quick-chip"]')).toHaveCount(0);
    await page.locator('button[aria-label="Begleiter schließen"]').click();

    // Zentrale Bereich 3: Betriebs-Modus & zugeklapptes Akkordeon "Giselas gemerkte Regeln"
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("KI & Stimme")').click();

    await expect(page.locator('[data-testid="zentrale-operating-mode-section"]')).toBeVisible();
    await expect(page.locator('[data-testid="zentrale-mode-feierabend"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-testid="zentrale-quiet-status"]')).toContainText('Ruhe bis');

    const rulesAccordion = page.locator('[data-testid="companion-rules-accordion"]');
    await expect(rulesAccordion).toBeVisible();
    await expect(rulesAccordion).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('[data-testid="companion-rules-panel"]')).toHaveCount(0);

    await rulesAccordion.click();
    await expect(rulesAccordion).toHaveAttribute('aria-expanded', 'true');
    const rulesPanel = page.locator('[data-testid="companion-rules-panel"]');
    await expect(rulesPanel).toBeVisible();

    await page.locator('[data-testid="input-companion-rule-text"]').fill('Ab 19 Uhr immer locker bleiben');
    const addRuleBtn = page.locator('[data-testid="btn-add-companion-rule"]');
    expect((await addRuleBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await addRuleBtn.click();
    await expect(rulesPanel).toContainText('Ab 19 Uhr immer locker bleiben');
    await assertNoHorizontalOverflow(page, 'Station 29 – Zentrale Bereich 3 Regeln offen');

    // Reload -> Regel bleibt persistent
    await page.waitForTimeout(250);
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("KI & Stimme")').click();
    await page.locator('[data-testid="companion-rules-accordion"]').click();
    await expect(page.locator('[data-testid="companion-rules-panel"]')).toContainText(
      'Ab 19 Uhr immer locker bleiben'
    );

    // Sauber aufräumen: Regel löschen, Ruhezeit beenden, Modus zurück auf Werkstatt
    await page.locator('[data-testid="companion-rule-delete-btn"]').first().click();
    await expect(page.locator('[data-testid="companion-rules-panel"]')).not.toContainText(
      'Ab 19 Uhr immer locker bleiben'
    );
    await page.locator('[data-testid="zentrale-quiet-reset-btn"]').click();
    await page.locator('[data-testid="zentrale-mode-workshop"]').click();
    await page.waitForTimeout(200);
    await page.locator('button:has-text("Zurück")').click();
    await assertNoHorizontalOverflow(page, 'Station 29 – Abschluss');
  });

  test('Station 30 – Paket 4.1: Wochenplan (Mo–So) im App-Deck, .ics-Kalender-Export, Reload-Persistenz & Zentrale Auto-Modus-Kopplung (390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    // 1. Im Seitenmenü das App-Deck öffnen -> Kachel Wochenplan antippen
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();

    const weeklyTile = page.locator('[data-testid="appdeck-tile-weekly-plan"]');
    await expect(weeklyTile).toBeVisible();
    await weeklyTile.click();

    const weeklyView = page.locator('[data-testid="weekly-plan-view"]');
    await expect(weeklyView).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 30 – Wochenplan leer');

    // 2. Test-Block anlegen: Donnerstag 14:00–18:00, Modus Feierabend, Ruhezeit an
    const addBtn = page.locator('[data-testid="weekly-plan-add-btn"]');
    expect((await addBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await addBtn.click();

    await page.locator('[data-testid="weekly-form-weekday"]').selectOption('thu');
    await page.locator('[data-testid="weekly-form-start"]').fill('14:00');
    await page.locator('[data-testid="weekly-form-end"]').fill('18:00');
    await page.locator('[data-testid="weekly-form-title"]').fill('Donnerstag Werkstatt-Block');
    await page.locator('[data-testid="weekly-form-mode"]').selectOption('feierabend');
    const quietToggle = page.locator('[data-testid="weekly-form-auto-quiet"]');
    expect((await quietToggle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await quietToggle.click();
    await expect(quietToggle).toHaveAttribute('aria-checked', 'true');

    const saveBtn = page.locator('[data-testid="weekly-form-save-btn"]');
    expect((await saveBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await saveBtn.click();

    const card = weeklyView.locator('[data-testid="weekly-plan-card"]:has-text("Donnerstag Werkstatt-Block")');
    await expect(card).toBeVisible();
    await expect(card).toContainText('14:00–18:00');
    await expect(card).toContainText('Feierabend');
    await expect(card).toContainText('Ruhezeit');
    await assertNoHorizontalOverflow(page, 'Station 30 – Wochenblock angelegt');

    // 3. Tag-Filter testen (Do / Mo / Alle)
    const thuFilter = page.locator('[data-testid="weekly-day-filter-thu"]');
    expect((await thuFilter.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await thuFilter.click();
    await expect(card).toBeVisible();

    await page.locator('[data-testid="weekly-day-filter-mon"]').click();
    await expect(card).toHaveCount(0);

    await page.locator('[data-testid="weekly-day-filter-ALL"]').click();
    await expect(card).toBeVisible();

    // 4. .ics-Kalenderexport prüfen
    const icsBtn = page.locator('[data-testid="weekly-plan-ics-btn"]');
    expect((await icsBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    const [icsDownload] = await Promise.all([
      page.waitForEvent('download'),
      icsBtn.click()
    ]);
    expect(icsDownload.suggestedFilename()).toBe('banditos-wochenplan.ics');
    await expect(page.locator('[data-testid="weekly-plan-ics-receipt"]')).toContainText('banditos-wochenplan.ics');

    // 5. Reload -> IDB-Persistenz des Wochenblocks prüfen
    await page.waitForTimeout(250);
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();
    await page.locator('[data-testid="appdeck-tile-weekly-plan"]').click();
    await expect(
      page.locator('[data-testid="weekly-plan-card"]:has-text("Donnerstag Werkstatt-Block")')
    ).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 30 – Wochenblock nach Reload');

    // Test-Block sauber wieder löschen
    await page
      .locator('[data-testid="weekly-plan-card"]:has-text("Donnerstag Werkstatt-Block") [data-testid="weekly-block-delete-btn"]')
      .click();
    await expect(
      page.locator('[data-testid="weekly-plan-card"]:has-text("Donnerstag Werkstatt-Block")')
    ).toHaveCount(0);

    // 6. Zentrale Bereich 3 -> toggle-weekly-plan-auto-mode prüfen + Reload-Persistenz
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("KI & Stimme")').click();

    const autoModeToggle = page.locator('[data-testid="toggle-weekly-plan-auto-mode"]');
    await expect(autoModeToggle).toBeVisible();
    await expect(autoModeToggle).toHaveAttribute('aria-checked', 'false');
    await autoModeToggle.click();
    await expect(autoModeToggle).toHaveAttribute('aria-checked', 'true');
    await assertNoHorizontalOverflow(page, 'Station 30 – Zentrale Auto-Modus aktiv');

    await page.waitForTimeout(250);
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("KI & Stimme")').click();
    const persistedToggle = page.locator('[data-testid="toggle-weekly-plan-auto-mode"]');
    await expect(persistedToggle).toHaveAttribute('aria-checked', 'true');

    // Clean reset auf Default false
    await persistedToggle.click();
    await expect(persistedToggle).toHaveAttribute('aria-checked', 'false');
    await page.locator('button:has-text("Zurück")').click();
    await assertNoHorizontalOverflow(page, 'Station 30 – Abschluss');
  });

  test('Station 31 – Paket 4.2: 2-Wege-Google-Kalender (Browser-OAuth2), Zentrale-Schublade, Wochenplan-Sync & Gisela-Termineintrag (390px-Schutz)', async ({ page }) => {
    const postedEvents: Array<{ id: string; summary?: string; extendedProperties?: any }> = [];
    const now = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
    const yyyy = tomorrow.getFullYear();
    const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
    const dd = String(tomorrow.getDate()).padStart(2, '0');
    const tomorrowStart = `${yyyy}-${mm}-${dd}T10:00:00Z`;
    const tomorrowEnd = `${yyyy}-${mm}-${dd}T11:00:00Z`;

    await page.addInitScript(() => {
      (window as any).google = {
        accounts: {
          oauth2: {
            initTokenClient: (config: { callback: (resp: any) => void }) => ({
              requestAccessToken: () => {
                config.callback({
                  access_token: 'mock-gcal-access-token',
                  expires_in: 3600
                });
              }
            }),
            revoke: (_token: string, done?: () => void) => {
              done?.();
            }
          }
        }
      };
    });

    await page.route('https://www.googleapis.com/calendar/v3/**', async (route) => {
      const req = route.request();
      const method = req.method();
      if (method === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            summary: 'werkstatt@example.com',
            items: [
              {
                id: 'gcal-ev-1',
                summary: 'TÜV Termin Werkstatt',
                location: 'Prüfstelle Nord',
                start: { dateTime: tomorrowStart },
                end: { dateTime: tomorrowEnd }
              },
              ...postedEvents
            ]
          })
        });
        return;
      }

      if (method === 'POST') {
        const body = req.postDataJSON() as Record<string, any>;
        const createdId = `gcal-posted-${postedEvents.length + 1}`;
        const created = { id: createdId, ...body };
        postedEvents.push(created);
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(created)
        });
        return;
      }

      if (method === 'PATCH') {
        const body = req.postDataJSON() as Record<string, any>;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ id: 'gcal-patched-1', ...body })
        });
        return;
      }

      await route.fulfill({ status: 204, body: '' });
    });

    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    // 1. Zentrale Bereich 4 -> toggle-google-calendar-sync ab Werk false (geschlossene Schublade)
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Erinnerungen, Vorarbeiter & Smart Home")').click();

    const gcalToggle = page.locator('[data-testid="toggle-google-calendar-sync"]');
    await expect(gcalToggle).toBeVisible();
    await expect(gcalToggle).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator('[data-testid="google-calendar-client-id-input"]')).toHaveCount(0);

    // 2. Aktivieren, Client-ID eintragen, Touch-Ziele & 390px prüfen
    await gcalToggle.click();
    await expect(gcalToggle).toHaveAttribute('aria-checked', 'true');

    const clientIdInput = page.locator('[data-testid="google-calendar-client-id-input"]');
    await expect(clientIdInput).toBeVisible();
    expect((await clientIdInput.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await clientIdInput.fill('123456789-test.apps.googleusercontent.com');

    const connectBtn = page.locator('[data-testid="google-calendar-connect-btn"]');
    const syncBtn = page.locator('[data-testid="google-calendar-sync-btn"]');
    const disconnectBtn = page.locator('[data-testid="google-calendar-disconnect-btn"]');
    for (const btn of [connectBtn, syncBtn, disconnectBtn]) {
      await expect(btn).toBeVisible();
      expect((await btn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    await assertNoHorizontalOverflow(page, 'Station 31 – Zentrale Google Kalender offen');

    // 3. Verbinden & Termine abrufen (gemocktes OAuth2 + Calendar v3)
    await connectBtn.click();
    await expect(page.locator('[data-testid="google-calendar-status-box"]')).toContainText('Verbunden');
    await expect(page.locator('[data-testid="google-calendar-status-box"]')).toContainText('1 Termine');
    await syncBtn.click();
    await expect(page.locator('[data-testid="google-calendar-status-box"]')).toContainText('1 Termine');

    await page.locator('button:has-text("Zurück")').click();

    // 4. Apps -> Wochenplan: Test-Block anlegen, Google-Kalender-Termine aufklappen & zurückschreiben
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();
    await page.locator('[data-testid="appdeck-tile-weekly-plan"]').click();
    await expect(page.locator('[data-testid="weekly-plan-view"]')).toBeVisible();

    await page.locator('[data-testid="weekly-plan-add-btn"]').click();
    await page.locator('[data-testid="weekly-form-weekday"]').selectOption('fri');
    await page.locator('[data-testid="weekly-form-start"]').fill('14:00');
    await page.locator('[data-testid="weekly-form-end"]').fill('16:00');
    await page.locator('[data-testid="weekly-form-title"]').fill('GCal Sync Block');
    await page.locator('[data-testid="weekly-form-save-btn"]').click();
    await expect(
      page.locator('[data-testid="weekly-plan-card"]:has-text("GCal Sync Block")')
    ).toBeVisible();

    const gcalAccordion = page.locator('[data-testid="weekly-plan-gcal-events-accordion"]');
    await expect(gcalAccordion).toBeVisible();
    await expect(gcalAccordion).toHaveAttribute('aria-expanded', 'false');
    expect((await gcalAccordion.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await gcalAccordion.click();
    await expect(gcalAccordion).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('[data-testid="weekly-plan-gcal-events-panel"]')).toContainText(
      'TÜV Termin Werkstatt'
    );
    await assertNoHorizontalOverflow(page, 'Station 31 – Wochenplan mit Google-Terminen');

    const pushGcalBtn = page.locator('[data-testid="weekly-plan-push-gcal-btn"]');
    await expect(pushGcalBtn).toBeVisible();
    expect((await pushGcalBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await pushGcalBtn.click();
    await expect(page.locator('[data-testid="weekly-plan-gcal-receipt"]')).toContainText(
      '0 aktualisiert, 1 neu eingetragen'
    );
    expect(postedEvents.some((ev) => String(ev.summary || '').includes('GCal Sync Block'))).toBe(
      true
    );

    // 5. Sprachbegleiter: Termin direkt per Sprache/Text in Google Kalender eintragen
    const hexBtn = page.locator('button[aria-label="Daumen-Steuerung"]');
    await expect(hexBtn).toBeVisible();
    await hexBtn.click();
    const stage1 = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
    await expect(stage1).toBeVisible();
    const stage1Input = stage1.locator('input[placeholder*="Befehl oder Notiz"]');
    await stage1Input.fill('Trag morgen 10 bis 11 Uhr Reifencheck in meinen Google Kalender ein');
    await stage1.locator('[data-testid="stage1-hex-action"]').click();

    await expect.poll(
      () => postedEvents.some((ev) => String(ev.summary || '').toLowerCase().includes('reifencheck')),
      { timeout: 5000 }
    ).toBe(true);
    await expect(stage1).toContainText(/Reifencheck|Google Kalender/i);
    await stage1.locator('button[aria-label="Begleiter schließen"]').click();

    // 6. Sauber aufräumen & Schublade wieder schließen
    await page
      .locator('[data-testid="weekly-plan-card"]:has-text("GCal Sync Block") [data-testid="weekly-block-delete-btn"]')
      .click();
    await expect(
      page.locator('[data-testid="weekly-plan-card"]:has-text("GCal Sync Block")')
    ).toHaveCount(0);

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Erinnerungen, Vorarbeiter & Smart Home")').click();
    await page.locator('[data-testid="google-calendar-disconnect-btn"]').click();
    await page.locator('[data-testid="toggle-google-calendar-sync"]').click();
    await expect(page.locator('[data-testid="toggle-google-calendar-sync"]')).toHaveAttribute(
      'aria-checked',
      'false'
    );
    await page.locator('button:has-text("Zurück")').click();
    await assertNoHorizontalOverflow(page, 'Station 31 – Abschluss');
  });

  test('Station 32 – Post-Paket-4.2 Hardening: Lazy-Loading-Navigation, Google-Kalender-Offline-Schutz & Auto-Feierabend-Einmaligkeit (390px-Schutz)', async ({ page }) => {
    let simulateOffline = false;

    await page.addInitScript(() => {
      (window as any).google = {
        accounts: {
          oauth2: {
            initTokenClient: (config: { callback: (resp: any) => void }) => ({
              requestAccessToken: () => {
                config.callback({
                  access_token: 'mock-gcal-offline-test-token',
                  expires_in: 3600
                });
              }
            }),
            revoke: (_token: string, done?: () => void) => {
              done?.();
            }
          }
        }
      };
    });

    await page.route('https://www.googleapis.com/calendar/v3/**', async (route) => {
      if (simulateOffline) {
        await route.abort('failed');
        return;
      }
      const method = route.request().method();
      if (method === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            summary: 'offline-guard@example.com',
            items: []
          })
        });
        return;
      }
      await route.fulfill({ status: 204, body: '' });
    });

    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    // ── 1. Lazy-Loading-Navigation: App-Deck -> Wochenplan & Bestand, Projekt-Zahnrad, Zentrale ──
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();
    await expect(page.locator('[data-testid="app-deck-view"]')).toBeVisible();

    await page.locator('[data-testid="appdeck-tile-weekly-plan"]').click();
    await expect(page.locator('[data-testid="weekly-plan-view"]')).toBeVisible({ timeout: 10000 });
    await assertNoHorizontalOverflow(page, 'Station 32 – Lazy Wochenplan');

    await page.locator('[data-testid="app-deck-back-btn"]').click();
    await page.locator('[data-testid="appdeck-tile-inventory"]').click();
    await expect(page.locator('[data-testid="inventory-view"]')).toBeVisible({ timeout: 10000 });
    await assertNoHorizontalOverflow(page, 'Station 32 – Lazy Bestand');

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('button:has-text("Pizza Bandit")').first().click();
    await openProjectSettingsFromHeader(page);
    await expect(page.locator('[data-testid="project-settings-sheet"]')).toBeVisible({ timeout: 10000 });
    await assertNoHorizontalOverflow(page, 'Station 32 – Lazy Projekt-Zahnrad');
    await page.locator('[data-testid="project-settings-close-btn"]').click();

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await expect(page.locator('button:has-text("Erinnerungen, Vorarbeiter & Smart Home")')).toBeVisible({
      timeout: 10000
    });
    await assertNoHorizontalOverflow(page, 'Station 32 – Lazy Zentrale');

    // ── 2. Google-Kalender Offline-Verhalten (kein Login-Reset bei Netzwerkfehler) ──
    await page.locator('button:has-text("Erinnerungen, Vorarbeiter & Smart Home")').click();
    const gcalToggle = page.locator('[data-testid="toggle-google-calendar-sync"]');
    if ((await gcalToggle.getAttribute('aria-checked')) !== 'true') {
      await gcalToggle.click();
    }
    await page
      .locator('[data-testid="google-calendar-client-id-input"]')
      .fill('987654321-hardening.apps.googleusercontent.com');
    await page.locator('[data-testid="google-calendar-connect-btn"]').click();
    await expect(page.locator('[data-testid="google-calendar-status-box"]')).toContainText('Verbunden');
    await page.locator('button:has-text("Zurück")').click();

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();
    await page.locator('[data-testid="appdeck-tile-weekly-plan"]').click();
    await expect(page.locator('[data-testid="weekly-plan-view"]')).toBeVisible();

    await page.locator('[data-testid="weekly-plan-add-btn"]').click();
    await page.locator('[data-testid="weekly-form-title"]').fill('Offline Test Block');
    await page.locator('[data-testid="weekly-form-save-btn"]').click();
    await expect(
      page.locator('[data-testid="weekly-plan-card"]:has-text("Offline Test Block")')
    ).toBeVisible();

    simulateOffline = true;
    await page.locator('[data-testid="weekly-plan-push-gcal-btn"]').click();
    const receipt = page.locator('[data-testid="weekly-plan-gcal-receipt"]');
    await expect(receipt).toBeVisible({ timeout: 5000 });
    await expect(receipt).toContainText(/Offline/i);
    await expect(receipt.locator('button:has-text("Verbinden")')).toHaveCount(0);
    await assertNoHorizontalOverflow(page, 'Station 32 – GCal Offline-Hinweis');

    await page
      .locator(
        '[data-testid="weekly-plan-card"]:has-text("Offline Test Block") [data-testid="weekly-block-delete-btn"]'
      )
      .click();
    await expect(
      page.locator('[data-testid="weekly-plan-card"]:has-text("Offline Test Block")')
    ).toHaveCount(0);

    // Prüfen, dass Verbindung in Zentrale weiterhin aktiv ist -> dann sauber trennen
    simulateOffline = false;
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Erinnerungen, Vorarbeiter & Smart Home")').click();
    await expect(page.locator('[data-testid="google-calendar-status-box"]')).toContainText('Verbunden');
    await page.locator('[data-testid="google-calendar-disconnect-btn"]').click();
    await page.locator('[data-testid="toggle-google-calendar-sync"]').click();

    // ── 3. Auto-Feierabend-Einmaligkeit (kein erneutes Überschreiben nach manuellem Werkstatt-Wechsel) ──
    await page.locator('button:has-text("KI & Stimme")').click();
    const feierabendInput = page.locator('[data-testid="input-feierabend-auto-time"]');
    await expect(feierabendInput).toBeVisible();
    await feierabendInput.fill('00:00');
    await page.locator('button:has-text("Zurück")').click();

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await expect(page.locator('[data-testid="drawer-mode-feierabend"]')).toHaveAttribute(
      'aria-pressed',
      'true',
      { timeout: 5000 }
    );
    await expect(page.locator('[data-testid="drawer-mode-workshop"]')).toHaveCount(0);

    // Feierabend gezielt abwählen -> kehrt in neutralen Standard-Alltag zurück, auch nach Reload
    await page.locator('[data-testid="drawer-mode-feierabend"]').click();
    await expect(page.locator('[data-testid="drawer-mode-feierabend"]')).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    await page.waitForTimeout(350);
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await expect(page.locator('[data-testid="drawer-mode-workshop"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="drawer-mode-feierabend"]')).toHaveAttribute(
      'aria-pressed',
      'false'
    );

    // Aufräumen
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("KI & Stimme")').click();
    const clearAutoBtn = page.locator('[data-testid="clear-feierabend-auto-time"]');
    if ((await clearAutoBtn.count()) > 0) {
      await clearAutoBtn.click();
    }
    await page.locator('button:has-text("Zurück")').click();
    await assertNoHorizontalOverflow(page, 'Station 32 – Abschluss');
  });

  test('Station 33 – Paket 1: Privat-Projektfarbe am Sechseck, Modul-Schalter ohne Einkauf, App-Werkstatt-Sammelliste, Tasks-Haken & Android-Zurück (390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    // 1. TasksView (Business-Startprojekt): genau ein Erledigt-Element pro Task + Jetzt-Vorbühne ohne doppelte Haken
    const taskCheckboxes = page.locator('section button[aria-label="Als erledigt markieren"]');
    await expect(taskCheckboxes.first()).toBeVisible();
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Fokus, Bedienung & Smartphone")').click();
    const nowToggle = page.locator('[data-testid="toggle-now-stage"]');
    if (!((await nowToggle.textContent())?.includes('An') ?? false)) {
      await nowToggle.click();
    }
    await page.locator('button:has-text("Zurück")').click();

    const nowCompleteBtn = page.locator('[data-testid="now-stage-complete"]');
    await expect(nowCompleteBtn).toBeVisible();
    await expect(nowCompleteBtn).not.toContainText('✓');
    expect(await nowCompleteBtn.locator('svg').count()).toBe(1);

    // 2. Privat-Projekt öffnen -> Sechseck-Außenring nutzt eigene Projektfarbe statt festem Privat-Violett
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('button:has-text("Smart Home")').first().click();

    const hexOuterPath = page
      .locator('button[aria-label="Daumen-Steuerung"] [data-testid="hex-outer-polygon"]')
      .first();
    await expect(hexOuterPath).toBeVisible();
    const initialStroke = (await hexOuterPath.getAttribute('stroke')) || '';
    expect(initialStroke.toUpperCase()).not.toBe('#8B7EC8');
    expect(initialStroke.toUpperCase()).toBe('#0891B2');

    // 3. Projekt-Einstellungen: Dauerbegleiter / Einzelprojekt ohne Klammerzusatz, kein Einkauf-Modul, reaktives Modul-Schalten
    await openProjectSettingsFromHeader(page);
    const sheet = page.locator('[data-testid="project-settings-sheet"]');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Dauerbegleiter', exact: true })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Einzelprojekt', exact: true })).toBeVisible();
    await expect(sheet.locator('text=Dauer-Begleiter')).toHaveCount(0);
    await expect(sheet.locator('text=(permanent)')).toHaveCount(0);
    await expect(sheet.locator('text=(project)')).toHaveCount(0);

    const moduleToggles = sheet.locator('[data-testid^="project-module-toggle-"]');
    await expect(moduleToggles).toHaveCount(3);
    await expect(sheet.locator('[data-testid="project-module-toggle-cart"]')).toHaveCount(0);

    // Wissen abschalten -> Wissen-Sektion verschwindet reaktiv von der Bühne; wieder anschalten stellt sie her
    const knowledgeHeading = page.locator('section h3:has-text("Wissen")');
    await expect(knowledgeHeading).toBeVisible();
    const knowledgeToggle = sheet.locator('[data-testid="project-module-toggle-knowledge"]');
    await expect(knowledgeToggle).toHaveAttribute('aria-pressed', 'true');
    await knowledgeToggle.click();
    await expect(knowledgeToggle).toHaveAttribute('aria-pressed', 'false');
    await page.locator('[data-testid="project-settings-close-btn"]').click();
    await expect(sheet).toHaveCount(0);
    await expect(knowledgeHeading).toHaveCount(0);

    await openProjectSettingsFromHeader(page);
    await expect(sheet).toBeVisible();
    await sheet.locator('[data-testid="project-module-toggle-knowledge"]').click();
    await expect(sheet.locator('[data-testid="project-module-toggle-knowledge"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-testid="project-settings-close-btn"]').click();
    await expect(sheet).toHaveCount(0);
    await expect(knowledgeHeading).toBeVisible();

    // 4. Android-Zurück beim offenen Seitenmenü (NavigationDrawer) & beim offenen Begleiter (VoiceModal)
    const appBaseUrl = page.url();
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    const drawerAppsBtn = page.locator('[data-testid="drawer-apps-btn"]');
    await expect(drawerAppsBtn).toBeInViewport();
    await page.goBack();
    await expect(drawerAppsBtn).not.toBeInViewport();
    expect(page.url()).toContain(appBaseUrl.split('?')[0]);

    await page.locator('button[aria-label="Daumen-Steuerung"]').click();
    const closeCompanionBtn = page.locator('button[aria-label="Begleiter schließen"]');
    await expect(closeCompanionBtn).toBeVisible();
    await page.goBack();
    await expect(closeCompanionBtn).toHaveCount(0);
    await expect(page.locator('h1')).toBeVisible();

    // 5. App-Werkstatt: verschlankte Sammelliste ohne lose Kategorie-Buttons + Android-Zurück aus App-Deck
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();
    await page.locator('[data-testid="app-deck-card-workshop"]').click();

    const feedbackPanel = page.locator('[data-testid="app-feedback-panel"]');
    await expect(feedbackPanel).toBeVisible();
    await expect(feedbackPanel.getByRole('button', { name: 'Bug', exact: true })).toHaveCount(0);
    await expect(feedbackPanel.getByRole('button', { name: 'Idee', exact: true })).toHaveCount(0);
    await expect(feedbackPanel.getByRole('button', { name: 'UX', exact: true })).toHaveCount(0);

    await page.locator('[data-testid="input-app-feedback-title"]').fill('Station 33 Sammellisten-Check');
    await page.locator('[data-testid="btn-add-app-feedback"]').click();
    const openList = page.locator('[data-testid="app-feedback-open-list"]');
    await expect(openList).toContainText('Station 33 Sammellisten-Check');

    const firstToggleBtn = openList.locator('button[aria-label="Als erledigt markieren"]').first();
    expect((await firstToggleBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await firstToggleBtn.click();

    const doneList = page.locator('[data-testid="app-feedback-done-list"]');
    await expect(doneList).toContainText('Station 33 Sammellisten-Check');
    await expect(doneList.locator('.line-through').first()).toContainText('Station 33 Sammellisten-Check');
    await page.locator('[data-testid="btn-clear-done-feedback"]').click();

    // Android-Zurück kehrt aus Unter-App ins App-Deck und zurück zur aktiven Bühne
    await page.goBack();
    await expect(page.locator('[data-testid="app-deck-view"]')).toBeVisible();
    await page.goBack();
    await expect(page.locator('h1')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 33 – Abschluss');
  });

  test('Station 34 – Paket 2: Neue 5-Farben-Design-Charta (Schiefer-Anthrazit, Neptune, Salbei-Toggles & Projekt-Farbkreis, 390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });

    // 1. Canvas/Surface Tokens (#14171D / #1C2028) & Neptune System-Menü vs. exklusives Begleiter-Petrol am Sechseck
    const themeDiagnostics = await page.evaluate(() => {
      const rootStyle = getComputedStyle(document.documentElement);
      const bodyBg = getComputedStyle(document.body).backgroundColor;
      const menuBtn = document.querySelector('[data-testid="home-zentrale-btn"]') as HTMLElement | null;
      const hexBtn = document.querySelector('button[aria-label="Daumen-Steuerung"]') as HTMLElement | null;
      const micIcon = hexBtn?.querySelector('svg.lucide-mic') as HTMLElement | null;
      return {
        nfCanvasVar: rootStyle.getPropertyValue('--nf-canvas').trim().toUpperCase(),
        nfNeptuneVar: rootStyle.getPropertyValue('--nf-neptune-base').trim().toUpperCase(),
        bodyBg,
        menuBg: menuBtn ? getComputedStyle(menuBtn).backgroundColor : '',
        micColor: micIcon ? getComputedStyle(micIcon).color : '',
        innerWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth
      };
    });

    expect(themeDiagnostics.nfCanvasVar).toBe('#14171D');
    expect(themeDiagnostics.nfNeptuneVar).toBe('#0F4C5C');
    expect(themeDiagnostics.bodyBg).toBe('rgb(20, 23, 29)');
    expect(themeDiagnostics.menuBg).toBe('rgb(15, 76, 92)');
    expect(themeDiagnostics.micColor).toBe('rgb(45, 212, 191)');
    expect(themeDiagnostics.scrollWidth).toBeLessThanOrEqual(390);
    await assertNoHorizontalOverflow(page, 'Station 34 – Bühne');
    await enterFirstProjectFromHome(page);

    // 2. Zentrale: Neptune-System-Header unabhängig von Projektfarbe, lesbare Kachel-Titel & einheitliches Salbei-Grün bei Schaltern
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    const zentraleNavBtn = page.getByRole('button', { name: 'Zentrale', exact: true });
    await expect(zentraleNavBtn).toBeVisible();
    expect(
      await zentraleNavBtn.evaluate((el) => getComputedStyle(el).backgroundColor)
    ).toBe('rgb(15, 76, 92)');
    await zentraleNavBtn.click();

    const backFromZentraleBtn = page.getByRole('button', { name: 'Zurück', exact: true });
    await expect(backFromZentraleBtn).toBeVisible();
    expect(
      await backFromZentraleBtn.evaluate((el) => getComputedStyle(el).backgroundColor)
    ).toBe('rgb(15, 76, 92)');

    const focusAccordionBtn = page.locator('button:has-text("Fokus, Bedienung & Smartphone")');
    const titleMetrics = await focusAccordionBtn.evaluate((el) => {
      const titleSpan = el.querySelector('span');
      const cs = getComputedStyle(titleSpan || el);
      return {
        fontSizePx: parseFloat(cs.fontSize || '0'),
        color: cs.color
      };
    });
    expect(titleMetrics.fontSizePx).toBeGreaterThanOrEqual(15);
    expect(titleMetrics.color).toBe('rgb(241, 245, 249)');

    await focusAccordionBtn.click();
    const organicSwitch = page.locator('[data-testid="toggle-organic-motion"]');
    const hapticsSwitch = page.locator('[data-testid="toggle-haptics-enabled"]');
    await expect(organicSwitch).toBeVisible();
    await expect(hapticsSwitch).toBeVisible();

    // Beide aktiven Schalter müssen einheitliches Salbei-Grün (#2E9E6B = rgb(46, 158, 107)) zeigen
    expect(
      await organicSwitch.evaluate((el) => getComputedStyle(el).backgroundColor)
    ).toBe('rgb(46, 158, 107)');
    expect(
      await hapticsSwitch.evaluate((el) => getComputedStyle(el).backgroundColor)
    ).toBe('rgb(46, 158, 107)');

    // Aus-Zustand zeigt neutrales Schiefer-Grau (#2C3340 = rgb(44, 51, 64)) und lässt sich sauber zurückschalten
    await organicSwitch.click();
    await expect(organicSwitch).toHaveCSS('background-color', 'rgb(44, 51, 64)');
    await organicSwitch.click();
    await expect(organicSwitch).toHaveCSS('background-color', 'rgb(46, 158, 107)');
    await assertNoHorizontalOverflow(page, 'Station 34 – Zentrale Fokus');

    // Auch Zentrale Bereich 1 bindet denselben visuellen ProjectColorPicker ein
    await page.locator('button:has-text("Projekte & Werkzeuge")').click();
    await page.locator('button:has-text("Bearbeiten")').first().click();
    await expect(page.locator('[data-testid="project-color-picker"]').first()).toBeVisible();
    await backFromZentraleBtn.click();

    // 3. Projekt-Zahnrad: Echter visueller Farbkreis, >= 12 Presets, Live-Update & IndexedDB-Persistenz
    await openProjectSettingsFromHeader(page);
    const sheet = page.locator('[data-testid="project-settings-sheet"]');
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('text=Akzentfarbe:')).toBeVisible();

    const wheelCanvas = sheet.locator('[data-testid="project-color-wheel"]');
    await expect(wheelCanvas).toBeVisible();
    await expect(sheet.locator('[data-testid="project-color-lightness"]')).toBeVisible();
    const presetButtons = sheet.locator('[data-testid^="project-color-preset-"]');
    expect(await presetButtons.count()).toBeGreaterThanOrEqual(12);

    // Interaktion mit dem Farbkreis ändert die Live-Vorschau
    const wheelBox = await wheelCanvas.boundingBox();
    expect(wheelBox).not.toBeNull();
    if (wheelBox) {
      await page.mouse.click(wheelBox.x + wheelBox.width * 0.78, wheelBox.y + wheelBox.height * 0.3);
    }
    const previewCard = sheet.locator('[data-testid="project-color-preview"]');
    await expect(previewCard).toBeVisible();
    await expect(previewCard).toContainText('Untergruppe');

    // Gezieltes Preset wählen (Kobalt-Blau #2563EB) & Live-Übernahme sowie Reload-Persistenz prüfen
    await sheet.locator('[data-testid="project-color-preset-#2563EB"]').click();
    await expect(previewCard).toContainText('#2563EB');
    await page.locator('[data-testid="project-settings-close-btn"]').click();
    await expect(sheet).toHaveCount(0);

    const hexOuterPath = page
      .locator('button[aria-label="Daumen-Steuerung"] [data-testid="hex-outer-polygon"]')
      .first();
    await expect(hexOuterPath).toHaveAttribute('stroke', /#2563eb/i);
    await expect(page.locator('h1')).toHaveCSS('color', 'rgb(94, 138, 232)');

    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);
    await expect(page.locator('h1')).toBeVisible({ timeout: 10000 });
    await expect(
      page.locator('button[aria-label="Daumen-Steuerung"] [data-testid="hex-outer-polygon"]').first()
    ).toHaveAttribute('stroke', /#2563eb/i);

    await assertNoHorizontalOverflow(page, 'Station 34 – Abschluss');
    expect(capturedErrors).toEqual([]);
  });

  test('Station 35 – Paket 3: Homescreen inkl. Kaltstart-Impuls, entschlackter Header & Vorarbeiter-Button, aufgeräumte Seitenleiste, Vorbühne & entdoppelter Einkaufswagen (390px-Schutz)', async ({ page }) => {
    // ── 1. Zentraler Homescreen beim Start inkl. 1× Kaltstart-Impuls & Android-Zurück ──
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');

    const homeView = page.locator('[data-testid="home-screen-view"]');
    await expect(homeView).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[data-testid="home-brand-emblem"]')).toBeVisible();
    await expect
      .poll(async () => page.evaluate(() => sessionStorage.getItem('nf_cold_start_pulse_done')))
      .toBe('1');

    // Arbeit- & Privat-Projekt-Kacheln + App-Kacheln + erreichbares Sechseck
    await expect(page.locator('[data-testid="home-section-work"]')).toBeVisible();
    await expect(page.locator('[data-testid="home-section-private"]')).toBeVisible();
    await expect(page.locator('[data-testid="home-apps-section"]')).toBeVisible();
    await expect(page.locator('[data-testid="home-app-tile-cart"]')).toBeVisible();
    await expect(page.locator('[data-testid="home-app-tile-weekly-plan"]')).toBeVisible();
    await expect(page.locator('[data-testid="home-app-tile-workshop"]')).toBeVisible();
    await expect(page.locator('button[aria-label="Daumen-Steuerung"]')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 35 – Homescreen Start');

    // Mini-App direkt vom Homescreen öffnen -> Android-Zurück führt zurück auf den Homescreen
    await page.locator('[data-testid="home-app-tile-weekly-plan"]').click();
    await expect(page.locator('[data-testid="weekly-plan-view"]')).toBeVisible({ timeout: 10000 });
    await page.goBack();
    await expect(homeView).toBeVisible({ timeout: 5000 });

    // Projekt-Kachel antippen -> Projekt-Bühne -> Android-Zurück führt sauber zurück auf den Homescreen
    await enterFirstProjectFromHome(page);
    await expect(homeView).toHaveCount(0);
    await expect(page.locator('h1')).toContainText('Pizza Bandit');
    await page.goBack();
    await expect(homeView).toBeVisible({ timeout: 5000 });

    // Wieder ins Projekt wechseln für Header- & Arbeitsbühnen-Prüfung
    await enterFirstProjectFromHome(page);
    await assertNoHorizontalOverflow(page, 'Station 35 – Projektbühne');

    // ── 2. Entschlackter Header (Logo links, Projektname mitte, max 2 Kontrollen rechts inkl. ⋮-Menü) ──
    const drawerLogoBtn = page.locator('[data-testid="header-drawer-logo-btn"]');
    await expect(drawerLogoBtn).toBeVisible();
    expect((await drawerLogoBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect(page.locator('header button[aria-label="Navigation öffnen"]')).toHaveCount(1);
    await expect(page.locator('header button[aria-label="Projekt-Einstellungen"]')).toHaveCount(0);

    const headerMoreBtn = page.locator('[data-testid="header-more-menu-btn"]');
    await expect(headerMoreBtn).toBeVisible();
    expect((await headerMoreBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await headerMoreBtn.click();

    const moreMenu = page.locator('[data-testid="header-more-menu"]');
    await expect(moreMenu).toBeVisible();
    for (const testId of [
      'project-settings-btn',
      'header-menu-drive-dice',
      'header-menu-reset-checklist',
      'header-menu-search',
      'header-menu-add-task'
    ]) {
      const item = moreMenu.locator(`[data-testid="${testId}"]`);
      await expect(item).toBeVisible();
      expect((await item.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    // Suche im ⋮-Menü einblenden, filtern & wieder schließen
    await moreMenu.locator('[data-testid="header-menu-search"]').click();
    const headerSearchBar = page.locator('[data-testid="header-search-bar"]');
    await expect(headerSearchBar).toBeVisible();
    await headerSearchBar.locator('input').fill('Pizza');
    await headerSearchBar.locator('button[aria-label="Suche leeren"]').click();
    await page.locator('[data-testid="header-more-menu-btn"]').click();
    await page.locator('[data-testid="header-menu-search"]').click();
    await expect(headerSearchBar).toHaveCount(0);

    // ── 3. Kompakter Petrol-Vorarbeiter-Button mit Signal-Rot-Badge + Overlay ──
    const foremanBtn = page.locator('[data-testid="header-foreman-btn"]');
    await expect(foremanBtn).toBeVisible({ timeout: 8000 });
    expect((await foremanBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect(page.locator('[data-testid="header-foreman-notif-dot"]')).toBeVisible();
    await expect(page.locator('[data-testid="header-foreman-notif-dot"]')).toHaveCSS(
      'background-color',
      'rgb(239, 68, 68)'
    );
    await expect(page.locator('[data-testid="foreman-overlay-sheet"]')).toHaveCount(0);

    await foremanBtn.click();
    const foremanSheet = page.locator('[data-testid="foreman-overlay-sheet"]');
    await expect(foremanSheet).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 35 – Vorarbeiter Overlay');

    // Android-Zurück schließt das Vorarbeiter-Overlay sauber
    await page.goBack();
    await expect(foremanSheet).toHaveCount(0);

    // Erneut öffnen & Vorschläge sauber abbauen -> Button + Overlay verschwinden
    await foremanBtn.click();
    await expect(foremanSheet).toBeVisible();
    // Nur das offene Fenster zählt, nicht das gerade ausblendende
    const dismissBtns = page.locator('[data-modal="open"] [data-testid^="foreman-dismiss-"]');
    while ((await dismissBtns.count()) > 0) {
      await dismissBtns.first().click();
    }
    await expect(foremanSheet).toHaveCount(0);
    await expect(foremanBtn).toHaveCount(0);

    // ── 4. Seitenleiste aufgeräumt & klare Reihenfolge (Projekte -> Apps -> Modi -> Zentrale) ──
    await page.locator('[data-testid="header-drawer-logo-btn"]').click();
    await expect(page.locator('text=BANDIT.OS Navigation')).toHaveCount(0);
    await expect(page.locator('text=Projekt und Arbeitsbereich wählen')).toHaveCount(0);

    const drawerHomeBtn = page.locator('[data-testid="drawer-home-btn"]');
    await expect(drawerHomeBtn).toBeVisible();
    expect((await drawerHomeBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

    const drawerAppsBtn = page.locator('[data-testid="drawer-apps-btn"]');
    const drawerModeSwitcher = page.locator('[data-testid="drawer-mode-switcher"]');
    const drawerZentraleBtn = page.getByRole('button', { name: 'Zentrale', exact: true });
    await expect(page.locator('[data-testid="drawer-mode-workshop"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="drawer-mode-drive"]')).toBeVisible();
    await expect(page.locator('[data-testid="drawer-mode-feierabend"]')).toBeVisible();

    const pizzaProjBox = await page.locator('button:has-text("Pizza Bandit")').first().boundingBox();
    const appsBox = await drawerAppsBtn.boundingBox();
    const modeBox = await drawerModeSwitcher.boundingBox();
    const zentraleBox = await drawerZentraleBtn.boundingBox();
    expect((pizzaProjBox?.y ?? 999) < (appsBox?.y ?? 0)).toBe(true);
    expect((appsBox?.y ?? 999) < (modeBox?.y ?? 0)).toBe(true);
    expect((modeBox?.y ?? 999) < (zentraleBox?.y ?? 0)).toBe(true);
    await assertNoHorizontalOverflow(page, 'Station 35 – Aufgeräumte Seitenleiste');

    // Antrieb ein- und wieder ausschalten -> Schnellstart-Würfel sichtbar
    await page.locator('[data-testid="drawer-mode-drive"]').click();
    await expect(page.locator('[data-testid="drawer-drive-dice-btn"]')).toBeVisible();
    await page.locator('[data-testid="drawer-mode-drive"]').click();
    await expect(page.locator('[data-testid="drawer-drive-dice-btn"]')).toHaveCount(0);

    // ── 5. Vorbühne (TasksNowStage): kein „Jetzt im Fokus“-Text, einzelner Salbei-Haken ──
    await drawerZentraleBtn.click();
    await page.locator('button:has-text("Fokus, Bedienung & Smartphone")').click();
    const nowToggle = page.locator('[data-testid="toggle-now-stage"]');
    if ((await nowToggle.getAttribute('aria-checked')) !== 'true') {
      await nowToggle.click();
    }
    await page.locator('button:has-text("Zurück")').click();

    const nowStage = page.locator('[data-testid="tasks-now-stage"]');
    await expect(nowStage).toBeVisible();
    await expect(nowStage).not.toContainText(/Jetzt im Fokus/i);
    const nowComplete = nowStage.locator('[data-testid="now-stage-complete"]');
    await expect(nowComplete).toBeVisible();
    await expect(nowComplete).toHaveCSS('background-color', 'rgb(46, 158, 107)');
    expect(((await nowComplete.textContent()) || '').trim()).toBe('');
    expect(await nowComplete.locator('svg').count()).toBe(1);
    await assertNoHorizontalOverflow(page, 'Station 35 – Vorbühne bereinigt');

    // Vorbühne sauber zurücksetzen
    await page.locator('[data-testid="header-drawer-logo-btn"]').click();
    await page.getByRole('button', { name: 'Zentrale', exact: true }).click();
    await page.locator('button:has-text("Fokus, Bedienung & Smartphone")').click();
    await page.locator('[data-testid="toggle-now-stage"]').click();
    await page.locator('button:has-text("Zurück")').click();

    // ── 6. Entdoppelter Einkaufswagen (1 Dropdown, kompaktes Filter-Icon & „Erledigte entfernen“ im ⋮-Menü) ──
    await page.locator('[data-testid="header-drawer-logo-btn"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();
    await page.locator('[data-testid="app-deck-card-cart"]').click();

    const cartSection = page.locator('section:has(h3:has-text("Einkaufswagen"))');
    await expect(cartSection).toBeVisible();
    await expect(cartSection.locator('button:has-text("Alle (")')).toHaveCount(0);

    const projectSelect = cartSection.locator('[data-testid="cart-project-select"]');
    await expect(projectSelect).toBeVisible();
    expect((await projectSelect.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

    const filterToggle = cartSection.locator('[data-testid="cart-filter-toggle-btn"]');
    await expect(filterToggle).toBeVisible();
    expect((await filterToggle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await filterToggle.click();
    await expect(cartSection.locator('[data-testid="cart-filter-drawer"]')).toBeVisible();
    await expect(cartSection.locator('[data-testid="cart-search-input"]')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 35 – Einkaufswagen Filter-Schublade');
    await filterToggle.click();

    await cartSection.locator('[data-testid="cart-more-menu-btn"]').click();
    const cartMoreMenu = cartSection.locator('[data-testid="cart-more-menu"]');
    await expect(cartMoreMenu).toBeVisible();
    await expect(cartMoreMenu.locator('[data-testid="cart-clear-bought-btn"]')).toBeVisible();
    await cartSection.locator('[data-testid="cart-more-menu-btn"]').click();

    await assertNoHorizontalOverflow(page, 'Station 35 – Abschluss');
    expect(capturedErrors).toEqual([]);
  });

  test('Station 36 – Paket 4: Begleiter Stufe 1/2 (Einzel-Transkript, Bestätigungskachel, kein Auto-Vollbild, Denktiefe-Dropdown, Stumm-Button, Kombi-Button + Schloss, Sechseck-Kontur, 2s-Halten & Chat-Verdichtung)', async ({
    page
  }) => {
    const capturedErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') capturedErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      capturedErrors.push(String(err));
    });

    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);

    // ── 1. Sechseck-Kontur ohne Rechteck-Box-Shadow prüfen ──
    const hexBtn = page.locator('button[aria-label="Daumen-Steuerung"]');
    await expect(hexBtn).toBeVisible();
    const hexSvg = hexBtn.locator('[data-testid="hex-thumb-svg"]');
    await expect(hexSvg).toBeVisible();
    await expect(hexBtn.locator('[data-testid="hex-outer-polygon"]')).toBeVisible();
    const hexStyles = await hexBtn.evaluate((el) => {
      const cs = window.getComputedStyle(el);
      return {
        borderRadius: cs.borderRadius,
        boxShadow: cs.boxShadow
      };
    });
    expect(hexStyles.borderRadius).toBe('0px');
    expect(hexStyles.boxShadow).toBe('none');
    await assertNoHorizontalOverflow(page, 'Station 36 – Sechseck SVG-Kontur');

    // ── 2. Stufe 1 öffnen & projektfreien Kopf, Stumm, Dropdown & Schloss prüfen ──
    await hexBtn.click();
    const stage1 = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
    await expect(stage1).toBeVisible();

    // Kein Projekt-Label im Begleiter-Kopf
    await expect(stage1).not.toContainText(/Pizza Bandit|Privat & Alltag|Baustelle Bäckerei/i);

    // Genau EINE Transkript-/Eingabezeile (keine doppelte Textleiste darüber)
    const stage1Input = stage1.locator('input[placeholder*="Befehl oder Notiz"]');
    await expect(stage1Input).toHaveCount(1);
    await expect(stage1Input).toBeVisible();

    // Stumm-Button vorhanden & schaltbar (>= 44px)
    const muteBtnStage1 = stage1.locator('[data-testid="companion-mute-toggle"]');
    await expect(muteBtnStage1).toBeVisible();
    expect((await muteBtnStage1.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    const initialPressed = await muteBtnStage1.getAttribute('aria-pressed');
    await muteBtnStage1.click();
    await expect(muteBtnStage1).toHaveAttribute(
      'aria-pressed',
      initialPressed === 'true' ? 'false' : 'true'
    );
    await muteBtnStage1.click();

    // Dauer-Schloss als reines Schloss-Icon ohne Text „Dauer“
    const lockBtn1 = stage1.locator('[data-testid="companion-listen-lock-btn"]');
    await expect(lockBtn1).toBeVisible();
    expect((await lockBtn1.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(((await lockBtn1.textContent()) || '').trim()).toBe('');
    await expect(stage1).not.toContainText(/Dauer-Ohr/i);

    // Denktiefe-Dropdown öffnet sauber & wählt Nachdenken / Blitz / Standard
    const depthBtn1 = stage1.locator('[data-testid="depth-toggle-btn"]');
    await depthBtn1.click();
    const dropdown1 = stage1.locator('[data-testid="thinking-depth-dropdown"]');
    await expect(dropdown1).toBeVisible();
    await dropdown1.locator('[data-testid="thinking-depth-option-deep"]').click();
    await expect(depthBtn1).toContainText('Nachdenken');
    await depthBtn1.click();
    await stage1.locator('[data-testid="thinking-depth-option-standard"]').click();
    await expect(depthBtn1).toContainText('Standard');
    await assertNoHorizontalOverflow(page, 'Station 36 – Stufe 1 Kontrollen');

    // ── 3. Kombinierter Button + lange Notiz absenden OHNE Auto-Vollbild + Bestätigungskachel ──
    const stage1Hex = stage1.locator('[data-testid="stage1-hex-action"]');
    await expect(stage1Hex).toHaveAttribute('aria-label', 'Spracheingabe starten');

    await stage1Input.fill(
      'Notiere Bauabnahme Checkliste: Zuerst alle Stromkreise am Hauptverteiler prüfen und beschriften. Außerdem Druckprobe an der Wasserleitung dokumentieren. Danach Abnahmeprotokoll im Projekt ablegen.'
    );
    await expect(stage1Hex).toHaveAttribute('aria-label', 'Jetzt absenden');
    await stage1Hex.click();

    // Bleibt ruhig auf Stufe 1 – KEIN automatisches Vollbild!
    const dialog = page.locator('div[role="dialog"][aria-label="KI-Sprachassistent Dialog"]');
    await expect(dialog).toBeHidden();
    await expect(stage1).toBeVisible();

    const receipt = page.locator('[data-testid="companion-action-tile"]');
    await expect(receipt).toBeVisible({ timeout: 5000 });
    await expect(receipt).toContainText('Aufgabe angelegt');
    await expect(receipt).toContainText('Druckprobe an der Wasserleitung');
    const openBtn = receipt.locator('[data-testid="companion-receipt-open-btn"]');
    await expect(openBtn).toBeVisible();
    expect((await openBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await assertNoHorizontalOverflow(page, 'Station 36 – Bestätigungskachel ohne Vollbild');

    // Direkt per „Öffnen“ zum angelegten Eintrag springen + Zeitstempel/Sinnabschnitte prüfen
    await openBtn.click();
    await expect(stage1).toBeHidden();
    const firstCard = page.locator('div[id^="item-card-"]').first();
    await expect(firstCard).toBeVisible({ timeout: 5000 });
    await firstCard.click();
    const detailsBox = firstCard.locator('[data-testid^="task-captured-details-"]');
    await expect(detailsBox).toBeVisible();
    await expect(detailsBox).toContainText(/Sprachnotiz/i);

    // ── 4. Bewusst auf Stufe 2 vergrößern & „Verdichten & neu“ prüfen ──
    await hexBtn.click();
    await expect(stage1).toBeVisible();
    await stage1.locator('button[aria-label="Vergrößern zu Vollbild"]').click();
    await expect(dialog).toBeVisible();

    // Kopf ohne Titel und Projektname, Stumm-Toggle, Dropdown & reines Schloss-Icon
    const stage2Header = dialog.locator('[data-testid="companion-stage2-header"]');
    await expect(stage2Header).not.toContainText('Begleiter');
    await expect(dialog.locator('[data-testid="companion-distill-reset-btn"]')).toHaveCount(0);
    await expect(stage2Header).not.toContainText(/Pizza Bandit|Privat & Alltag|Baustelle Bäckerei/i);
    await expect(dialog.locator('[data-testid="companion-mute-toggle"]')).toBeVisible();
    const lockBtn2 = dialog.locator('[data-testid="companion-listen-lock-btn"]');
    await expect(lockBtn2).toBeVisible();
    expect(((await lockBtn2.textContent()) || '').trim()).toBe('');

    const stage2Textarea = dialog.locator('textarea');
    const stage2ActionBtn = dialog.locator('[data-testid="companion-combined-action-btn"]');
    await expect(stage2ActionBtn).toHaveAttribute('aria-label', 'Mikrofon umschalten');
    await stage2Textarea.fill('Welche Sicherheitsprüfung steht als nächstes an?');
    await expect(stage2ActionBtn).toHaveAttribute('aria-label', 'Senden');
    await stage2ActionBtn.click();

    await expect(dialog.locator('button:has-text("Kopieren")').first()).toBeVisible({ timeout: 5000 });

    await dialog.locator('button[aria-label="Chat-Optionen"]').click();
    const distillBtn = dialog.locator('[data-testid="companion-distill-reset-btn"]');
    await expect(distillBtn).toBeVisible();
    expect((await distillBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect(distillBtn).toBeEnabled();
    await distillBtn.click();

    await expect(dialog.locator('[data-testid="companion-chat-action-notice"]')).toContainText(
      /verdichtet/i,
      { timeout: 5000 }
    );
    await expect(dialog.locator('text=Wie kann Gisela helfen?')).toBeVisible({ timeout: 5000 });
    await assertNoHorizontalOverflow(page, 'Station 36 – Chat-Verdichtung in Stufe 2');

    await dialog.locator('button[aria-label="Schließen"]').click();
    await expect(dialog).toBeHidden();

    // ── 5. Ca. 1,6–2s Gedrückthalten auf Sechseck öffnet sofort im Dauer-Aufnahmemodus ──
    await expect(hexBtn).toBeVisible();
    const hexBox = await hexBtn.boundingBox();
    expect(hexBox).not.toBeNull();
    if (hexBox) {
      await page.mouse.move(hexBox.x + hexBox.width / 2, hexBox.y + hexBox.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(1750);
      await page.mouse.up();
    }
    await expect(stage1).toBeVisible({ timeout: 4000 });
    await expect(stage1.locator('[data-testid="companion-listen-lock-btn"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await stage1.locator('button[aria-label="Begleiter schließen"]').click();
    await expect(stage1).toBeHidden();

    expect(capturedErrors).toEqual([]);
  });

  test('Station 37 – Audit-Ticket 1 Regression-Guard: Companion-Entwurf-Reset (A-03), FloatingCart->Zentrale (B-03), Farbkreis & Domain-Fokus (B-01/B-02)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);

    const initialProjectTitle = ((await page.locator('header h1').textContent()) || '').trim();
    expect(initialProjectTitle.length).toBeGreaterThan(0);

    // ── 1. A-03: Begleiter öffnen -> Entwurf tippen -> schließen -> erneut öffnen => Feld ist leer ──
    const hexBtn = page.locator('button[aria-label="Daumen-Steuerung"]');
    await expect(hexBtn).toBeVisible();
    await hexBtn.click();

    const stage1 = page.locator('div[role="region"][aria-label="KI-Begleiter Kompakt"]');
    await expect(stage1).toBeVisible();
    const stage1Input = stage1.locator('input[placeholder*="Befehl oder Notiz"]');
    await stage1Input.fill('Nicht abgesendeter Alt-Entwurf');
    await expect(stage1Input).toHaveValue('Nicht abgesendeter Alt-Entwurf');
    await stage1.locator('button[aria-label="Begleiter schließen"]').click();
    await expect(stage1).toBeHidden();

    await hexBtn.click();
    await expect(stage1).toBeVisible();
    await expect(stage1Input).toHaveValue('');
    await expect(stage1.locator('[data-testid="stage1-hex-action"]')).toHaveAttribute(
      'aria-label',
      'Spracheingabe starten'
    );
    await assertNoHorizontalOverflow(page, 'Station 37 – A-03 Begleiter Reset');
    await stage1.locator('button[aria-label="Begleiter schließen"]').click();
    await expect(stage1).toBeHidden();

    // ── 2. B-03: FloatingCartOverlay -> Einstellungen schließt Overlay & zeigt Zentrale frei ──
    const hexBox = await hexBtn.boundingBox();
    expect(hexBox).not.toBeNull();
    if (hexBox) {
      const cx = hexBox.x + hexBox.width / 2;
      const cy = hexBox.y + hexBox.height / 2;
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx, cy - 65, { steps: 6 });
      await page.mouse.up();
    }

    const fanRegion = page.locator('div[role="region"][aria-label="Daumen-Fächer"]');
    await expect(fanRegion).toBeVisible({ timeout: 4000 });
    await fanRegion.locator('button:has-text("Einkauf (Schwebend)")').click();

    const floatingCart = page.locator('div[role="dialog"][aria-label="Schwebender Einkaufswagen"]');
    await expect(floatingCart).toBeVisible();
    await floatingCart.locator('[data-testid="cart-more-menu-btn"]').click();
    await floatingCart.locator('[data-testid="cart-menu-settings-btn"]').click();

    await expect(floatingCart).toHaveCount(0);
    const backFromZentraleBtn = page.locator('button:has-text("Zurück")').first();
    await expect(backFromZentraleBtn).toBeVisible({ timeout: 5000 });
    await expect(page.locator('button:has-text("Projekte & Werkzeuge")')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Station 37 – B-03 Zentrale ohne Cart-Overlay');
    await backFromZentraleBtn.click();
    await expect(page.locator('header h1')).toBeVisible();

    // ── 3. B-02 + B-01: ProjectColorPicker sofort wirksam & Domain-Wechsel hält Projekt im Fokus ──
    await openProjectSettingsFromHeader(page);
    const sheet = page.locator('[data-testid="project-settings-sheet"]');
    await expect(sheet).toBeVisible();

    await sheet.locator('[data-testid="project-color-preset-#10B981"]').click();
    await expect(sheet.locator('[data-testid="project-color-preview"]')).toContainText('#10B981');

    await sheet.locator('button:has-text("Privat (Persönlich)")').click();
    await page.locator('[data-testid="project-settings-close-btn"]').click();
    await expect(sheet).toHaveCount(0);

    await expect(page.locator('header h1')).toHaveText(initialProjectTitle);
    await expect(page.locator('[data-testid="hex-outer-polygon"]')).toHaveAttribute(
      'stroke',
      /#10b981/i
    );
    await assertNoHorizontalOverflow(page, 'Station 37 – B-01/B-02 Domain & Farbe');

    // Reload-Persistenz prüfen (verschobenes Projekt nun unter Privat mit neuer Farbe)
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    const movedTile = page
      .locator('[data-testid="home-section-private"] [data-testid^="home-project-card-"]')
      .filter({ hasText: initialProjectTitle })
      .first();
    await expect(movedTile).toBeVisible({ timeout: 10000 });
    await movedTile.click();

    await expect(page.locator('header h1')).toHaveText(initialProjectTitle);
    await expect(page.locator('[data-testid="hex-outer-polygon"]')).toHaveAttribute(
      'stroke',
      /#10b981/i
    );

    expect(capturedErrors).toEqual([]);
  });

  test('Station 38 – Audit-Ticket 2 Regression-Guard: animate-fadeIn CSS, Plugin-Touch-Ziele (>=44px), Salbei/Neptun/Schiefer-Tokens (390px-Schutz)', async ({ page }) => {
    await page.goto('./');
    await page.waitForLoadState('domcontentloaded');
    await enterFirstProjectFromHome(page);

    // ── 1. Extras / Plugins prüfen: >= 44px Touch-Ziele & Salbei/Schiefer statt Alt-Hex/Petrol ──
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    const extrasBtn = page.locator('button:has-text("Werkzeuge"), button:has-text("Extras")').first();
    await expect(extrasBtn).toBeVisible({ timeout: 5000 });
    await extrasBtn.click();

    await expect(page.locator('[aria-label="POS Pizza-Slots"]')).toBeVisible({ timeout: 8000 });
    const posEventInput = page.locator('input[placeholder*="Event-Bezeichnung"]');
    const posCheckoutBtn = page.locator('button:has-text("1-Klick Event-Abschluss")');
    const doughTransferBtn = page.locator('button:has-text("Mengen direkt in den Einkaufswagen")');
    const haccpCard = page.locator('[data-testid="haccp-protocol-plugin"]');
    const haccpSurfaceCheck = page.locator('[data-testid="haccp-check-surfaces"]');

    for (const loc of [posEventInput, posCheckoutBtn, doughTransferBtn, haccpSurfaceCheck]) {
      await expect(loc).toBeVisible();
      expect((await loc.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    // Schiefer-Anthrazit (#1C2028) auf Plugin-Karte & Salbei-Grün (#2E9E6B) auf HACCP-Checkbox
    await expect(haccpCard).toHaveCSS('background-color', 'rgb(28, 32, 40)');

    await haccpSurfaceCheck.click();
    await expect(haccpSurfaceCheck).toHaveCSS('background-color', /46,\s*158,\s*107/);
    await expect(haccpSurfaceCheck.locator('span').first()).toHaveCSS(
      'background-color',
      'rgb(46, 158, 107)'
    );

    await assertNoHorizontalOverflow(page, 'Station 38 – Plugins & Design-Tokens');

    // ── 2. Echte CSS-Animation animate-fadeIn in WeeklyPlanView + Neptune im Beleg-Scan ──
    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();
    await page.locator('[data-testid="appdeck-tile-weekly-plan"]').click();

    const weeklyView = page.locator('[data-testid="weekly-plan-view"]');
    await expect(weeklyView).toBeVisible({ timeout: 5000 });
    await expect(weeklyView).toHaveCSS('animation-name', 'fadeIn');

    await page.locator('button[aria-label="Navigation öffnen"]').click();
    await page.locator('[data-testid="drawer-apps-btn"]').click();
    await page.locator('[data-testid="app-deck-card-receipt"]').click();
    const uploadBtn = page.locator('[data-testid="receipt-upload-btn"]');
    await expect(uploadBtn).toBeVisible({ timeout: 5000 });
    // Neptune Highlight #3B8B9E = rgb(59, 139, 158), kein Begleiter-Petrol rgb(20, 184, 166)
    await expect(uploadBtn).toHaveCSS('color', 'rgb(59, 139, 158)');

    await assertNoHorizontalOverflow(page, 'Station 38 – fadeIn & Beleg-Scan Neptune');
    expect(capturedErrors).toEqual([]);
  });
});
