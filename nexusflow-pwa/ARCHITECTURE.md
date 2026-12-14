# NexusFlow PWA – Architektur-Leitplanken

> Verbindliche Designregeln für alle künftigen Änderungen an der Codebasis.
> Abweichungen erfordern eine bewusste Entscheidung und einen Kommentar im Commit.

---

## 1  Touch & Typografie

- **Touch-Ziele:** Alle interaktiven Flächen (Buttons, Links, Icons) mindestens `min-h-[44px] min-w-[44px]`.
  - Kompakte Icon-Buttons in engen Layouts: `w-11 h-11` (44 px) als Minimum.
  - Niemals `w-7 h-7` (28 px) oder kleiner für tappbare Elemente.
- **Kartentitel:** `text-base` (16 px / 1 rem) als Mindestgröße für Überschriften, kein `truncate` / `text-overflow: ellipsis` (Titel brechen sauber mehrzeilig um).
- **Zwei klare Schrift-Ebenen:**
  - Weiche Leseschrift (`Inter`, Fallback System-Sans) für alle Titel und Fließtexte.
  - Beide Schriften liegen in der App (`@fontsource-variable`, `index.css`), es gibt keinen Abruf bei Google.
  - Präzise Mono-Schrift (`JetBrains Mono`, Fallback `ui-monospace`) für Mengen (`10 Stk`), Maße (`60x40x7 cm`), Preise (`119,00 €`) und Zeitangaben (`font-mono`).
- **Fließtext / Labels:** Mindestens `text-xs` (12 px). `text-[10px]` oder `text-[11px]` nur für dekorative, nicht klickbare Hilfstexte.

---

## 2  5-Farben-Design-Charta & Kartenarchitektur

Verbindliche Tokens in `src/config/designTokens.ts` und CSS-Custom-Properties in `src/index.css` (`--nf-*`):

| Ebene / Rolle | Farbe / Token | Einsatzregel |
|---|---|---|
| 1. Bühne & Tiefe (Schiefer-Anthrazit) | Canvas `#14171D` · Surface `#1C2028` · Elevated `#252A34` · Rahmen `rgba(255,255,255,0.07)` | Ruhiger Grundton ohne tiefschwarze Kontrasthärte |
| 2. System-Struktur (Montana BLACK **Neptune**) | Basis `#0F4C5C` · Aktive Fläche `#163A44` · Kontur/Branding `#3B8B9E` | Einstellungen, System-Buttons, Hamburger-Menü, aktive System-Kacheln & `BANDIT.OS`-Branding |
| 3. Begleiter = KI (exklusives Begleiter-Petrol) | `#14B8A6` / Highlight `#2DD4BF` | **Strikt reserviert** für Gisela: Sechseck-Kern, Mikrofon, Schimmer, Vorschläge und der Punkt an allem, was sie geändert hat |
| 4. Projektfarbe (individuell + Farbkreis) | Frei wählbar über `ProjectColorPicker` (Presets: Neptune-Blau `#3D84A8`, Terrakotta `#D96B43`, Rauch-Violett `#8B7EC8`, Oliv `#6E9C59`, Kalk-Sand `#B89F72` u. v. m.) | **Ausschließlich** Projektname im Header (`readableText`), 3-px-Kartenstreifen links, Sechseck-Außenring & sanfter Ambient-Glow – niemals in Einstellungen/Systemflächen |
| 5. Semantik | **Salbei-Grün** `#2E9E6B` (`#34D399` hell) vs. **Schiefer-Grau** `#2C3340` · **Signal-Rot** `#EF4444` · **Honig-Gold** `#E5A93C` | Einheitliche An/Aus-Schalter in Salbei/Schiefer; Signal-Rot nur für echte Warnungen & destruktives Löschen (**keine** Task-Überfälligkeits-Schuld-Badges); Honig-Gold für Alltags-Hinweise |

Atmosphäre & Listenaufbau:
- **Weg mit „Kasten-in-Kasten“:** Einheitliche `rounded-2xl`-Karten sitzen direkt mit ruhigem Abstand auf dem `#14171D`-Canvas; Text steht klar vor dezenteren Icons (`w-4 h-4` / `w-[18px] h-[18px]`), Aufgabentitel (`text-base`/`17px` `#F1F5F9`) & Beschreibungen (`text-sm` `#CBD5E1`).
- **Ambient-Glow & 3-Stufen-Hintergrundbeleuchtung (`ambientLightMode`):**
  - `'off'`: Ruhiger `#14171D`-Canvas ohne zusätzliche Lichtelemente.
  - `'static'`: Dezenter, großflächiger Grundschimmer (~8–10 % Deckkraft) in aktiver Projektfarbe ohne Bewegung.
  - `'shimmer'` (Standard): Drei weichgezeichnete GPU-Farbflächen (blur, Deckkraft 6–10 %) in Projektfarbe, die sich in einem langsamen 18–22s-Zyklus hinter den Karten bewegen (`pointer-events-none`, `@media (prefers-reduced-motion: reduce)`-konform).
- **Dunkler Fade-Out:** Weicher Verlauf (`transparent → #14171D`) am unteren Bildschirmrand vor der Aktionsleiste.

---

## 3  ADHS-Regeln & Karten-Bedienung

- **Tasks-Kopfzeile beruhigt:**
  - Rechts neben „Tasks“ stehen genau zwei kompakte Buttons: `+` (Aufgabe anlegen, einziger direkter 1-Tipp-Button) und `⋮` (Mehr-Aktionen).
  - Das `⋮`-Menü (`min-h-[44px] min-w-[44px]`, ruhiges Dropdown mit `rounded-2xl bg-[#191C22] border border-white/10 shadow-xl`) bündelt Checkliste zurücksetzen und Aufgaben-Einstellungen (Deep-Link in Zentrale Bereich `focus`).
  - Doppelter Einstellungsbutton am Listenende entfällt.
- **Einheitliche Zwei-Zonen-Karten ohne „•••“:**
  - **Linke Abhak-Zone (mind. 44×44 px, `e.stopPropagation()`):** Tippen hakt NUR ab und dämpft die Schrift (`text-[#94A3B8]`, niemals durchgestrichen, siehe SPEC.md) – klappt die Karte niemals auf.
  - **Rest der Karte (Titel & Fläche):** Tippen klappt die Karte In-Place auf. Oben Kontext-Infos (Beschreibung, Baugruppe, Preis/Händler, Link, Zeit), darunter die kompakte Aktionsleiste (Bearbeiten, Verschieben, Kopieren, Löschen).
- **Sanftes Abhaken & 4-Sekunden-Rückgängig-Leiste:**
  - Beim Abhaken leuchtet der Status ca. 400–500 ms weich auf, bevor der erledigte Eintrag sanft umsortiert wird.
  - Nach jedem Abhaken oder Löschen erscheint für 4 Sekunden direkt über der unteren Leiste eine ruhige „Rückgängig“-Leiste (`min-h-[44px]`).
- **Roter KI-Punkt, ruhige Fläche:** Von der KI geänderte Einträge tragen überall (Tasks, Wissen, Einkauf, Cover) denselben kleinen roten Punkt `#EF4444` (`AiTouchedDot.tsx`) bis zur Bestätigung. Nur der Punkt ist rot, nie eine Fläche oder der Text. Sonstige Hinweise und Schultertipps bleiben warmes Honig-Gold `#E5A93C`, ohne Alarm- oder Vorwurfs-Rot.
- **Klare Hinweise bei fehlender Konfiguration:** Keine „toten“, stummen Buttons. Bei fehlendem Gemini-Key, inaktivem Sync oder fehlenden Funktionen erscheint ein zentraler, unaufdringlicher Honig-Gold-Toast (`#E5A93C`) mit direktem Sprung-Link in den passenden Zentrale-Bereich (`projects`, `focus`, `ai` oder `system`).
- **Progressive Disclosure:** Formulare, Einstellungen und Extras sind standardmäßig eingeklappt und öffnen erst auf Nutzerinteraktion.
- **Fokus-Anker:** Der „Wo war ich gerade?"-Anker (`adhdFocusAnchor`) bleibt immer sichtbar ganz oben, solange aktiviert.

---

## 4  Storage & Modularität

### Storage-Hierarchie & Schema v2 (`schemaVersion: 2`)
1. **IndexedDB (`idb-keyval`, Key `nexusflow_pwa_v1_state`):** Primärer Speicher für den gesamten `AppStateSnapshot` (Projekte, Tasks, Cart, `knowledge`, `aiLogs`, `userApiKey`, `schemaVersion: 2`).
2. **Idempotente Migration (`migrateAppState` / `migrateProject` in `src/services/storage.ts`):** Läuft an allen 3 Eingängen (IDB-Start, Voll-Backup-Import, Projekt-JSON-Import). Normalisiert Domänen strikt auf `'business' | 'private'`, Prioritäten auf `'Hoch' | 'Mittel' | 'Niedrig'`, überführt Alt-Arrays (`explanations`/`infos`) verlustfrei in `project.knowledge` (Single Source of Truth) und extrahiert `[Gruppe]`-Titelpräfixe sauber in `task.assemblyGroup`.
3. **LocalStorage (Key `nexusflow_pwa_v1_fallback`):** Nur als Fallback bei IDB-Fehler.
4. **LocalStorage / IDB (spezifische Keys):** Transiente UI-Zustände & Zusatz-Stores (Foto-Pins, Prefs, Chat-Historie, Belege, Dossiers, POS-Slots, Pizza-Katalog).

> **Regel:** Neue persistente Nutzerdaten gehören in `AppStateSnapshot` (→ IDB), nicht in neue `localStorage`-Keys.

### Zentrale Konfigurations-Tokens (`src/config/`)
- **`src/config/designTokens.ts` (`DESIGN_TOKENS`):** Single Source of Truth für Design-DNA (`canvas: '#111317'`, `surface: '#191C22'`, `accentHoney: '#E5A93C'`, Projekt-Presets, `minTouchPx: 44`, `minFontPx: 12`).
- **`src/config/runtimeConfig.ts`:** Zentrale Timing- & Schwellenwert-Konstanten für Sprach-KI (`VOICE_START_DEBOUNCE_MS`, `TTS_ECHO_COOLDOWN_MS`, `TTS_PLAYBACK_WATCHDOG_MIN_MS`, `STT_ABORT_RETRY_DELAY_MS`, `STT_MAX_CONSECUTIVE_ABORTS`, `API_TIMEOUT_FLASH_MS`, `API_TIMEOUT_PRO_MS`) sowie UI-Timer (`CHECK_GLOW_MS`, `UNDO_TOAST_MS`, `REMINDER_POLL_INTERVAL_MS`).

### Modularität & Modal-Konsolidierung
- **Plugins:** Neue isolierte Werkzeuge ausschließlich in `src/plugins/` anlegen und über `src/plugins/registry.ts` registrieren.
- **Kern-Code:** Keine projektspezifischen IDs, Namen oder Farben direkt im Kern-Code hardcoden. Farb-Tokens stammen aus `designTokens.ts` über `brandConfig.ts`.
- **Feature-Flags:** Neue optionale Funktionen über `Project.enabledPlugins[]` oder `Project.customMeta` steuerbar machen.
- **Modal-Wrapper (`DeepResearchAndAuditModal.tsx`):** Schlanker Wrapper über `DeepResearchView.tsx`, `ReceiptScanView.tsx` und Cloud/Push ohne duplizierte IDB-Logik.

---

## 5  Drawer & Gesten

- **Edge-Swipe-Erkennung:** Der Touch-Start muss innerhalb von `≤ 30 px` vom linken Viewport-Rand liegen (gemessen an `clientX`, nicht an einem inneren Element-Offset).
- **Progressives Mitführen:** `onTouchMove` aktualisiert eine `drawerTranslateX`-State-Variable mit `transform: translateX()`, damit das Menü flüssig am Finger mitfährt.
- **Öffnungs-Schwelle:** deltaX > 50 px bei deltaY < 60 px → Drawer öffnet mit Feder-Animation.
- **Schließ-Schwelle:** deltaX < −50 px bei deltaY < 60 px → Drawer schließt.

---

## 6  PWA / Manifest

- **Icons:** Separate Einträge für `purpose: 'any'` und `purpose: 'maskable'` – nie kombiniert als `'any maskable'`.
- **`index.html`:** Enthält immer `<link rel="icon">` und `<link rel="apple-touch-icon">` für iOS-Home-Screen-Unterstützung.
- **`?mode=cover`:** Resize-Handler aktualisiert Cover-Mode bidirektional, es sei denn, `?mode=cover` ist explizit als URL-Parameter gesetzt.

---

## 7  Versionierung & Commits

- Commit-Format: `<type>: <kurze Beschreibung>` (z.B. `fix:`, `feat:`, `refactor:`, `docs:`)
- Vor jedem Merge: `npm run build` muss fehlerfrei durchlaufen.
- Keine Commits mit `console.error`-Lücken in Produktionspfaden.

---

## 8  Mobile-Overflow-Regel (390 px)

Auf **390 px Viewportbreite** darf kein Element horizontal aus Karten oder dem Viewport ragen.

- Alle Flex-Children: `min-w-0` setzen, damit `text-overflow` / `truncate` greift.
- Button-Leisten: `flex-wrap` statt erzwungener Einzeiligkeit.
- Keine fixe `min-width` auf Karten-Inhalten, die breiter als der Container werden kann.
- Testlauf: DevTools → 390 × 844 (iPhone 14) → kein horizontaler Scrollbalken auf `<body>`.

---

## 9  git diff Schutzregel

Vor jedem Commit **muss** per `git diff --stat` geprüft werden, dass keine bestehenden UI-Bereiche oder Features außerhalb des aktuellen Auftrags gelöscht wurden.

- Große negative Zeilendifferenzen ohne Gegenstück (z. B. Rename/Move) sind ein Warnsignal.
- Stichproben im Diff: Bestehende Sektionen (Azure, Gisela, Backoffice-Tabs, v4.0-Funktionen) müssen vollständig erhalten bleiben.
- Erst nach bestandener Prüfung darf committed werden.

---

## 10  Modulare Ordnerstruktur `src/core/front/`

Die ehemalige Mono-Datei `FrontWorkspace.tsx` (> 2 500 Zeilen) ist in eigenständige Module zerlegt:

| Modul | Verantwortung |
|---|---|
| `FrontWorkspace.tsx` (Shell) | Shared State (Prefs, Drawer, Theme), Touch-Handler, Layout-Orchestrierung |
| `front/NavigationDrawer.tsx` | Linker Swipe-Drawer mit Projekt-/Domain-Navigation & 3er-Schnellleiste |
| `front/FrontHeader.tsx` | Projekt-Kopfzeile, Suche, Logo-Upload |
| `front/TasksView.tsx` | Task-Liste, Kopfzeile (+ & ⋮-Menü), Sortierung, ADHS-Features |
| `front/CartView.tsx` | Einkauf: Wocheneinkauf und je Projekt eine Liste |
| `front/KnowledgeView.tsx` | Wissens-Sektion (Erklärungen, Infos, Attachments) |
| `front/ExtrasView.tsx` | Plugin-Rendering |
| `front/ReceiptScanView.tsx` | Beleg-Scan-Kartenansicht (Kamera/Upload, Erkennung, Abgleich mit Einkaufswagen) |
| `front/DeepResearchView.tsx` | Deep-Research-Kartenansicht (Recherche-Start, Dossier-Karten, Quellen, To-do-Übernahme) |
| `front/HexThumbHub.tsx` | Das Sechseck mit seinen Gesten (tippen, halten, hochwischen) |
| `front/ThumbWheel.tsx` | Daumenrad: fünf Ziele im Bogen um das Sechseck |
| `front/SchubsView.tsx` | „Schubs mich“: Vorschlag, Zehn-Minuten-Timer, Ergebnis |
| `front/index.ts` | Barrel-Reexport aller Module |

> **Regel:** Neue Front-Features gehören in das passende Modul oder ein neues Modul unter `src/core/front/`, nicht zurück in die Shell.

---

## 11  Einstellungen

**Feste Namen für den Nutzer:** Gisela (neutral: „Begleiter“), Einstellungen, Werkzeuge (projektübergreifend), Extras (Reiter im Projekt), Aufgaben, Vorschläge, Fehler & Ideen. Ältere Abschnitte und interne Bezeichner verwenden dafür noch Zentrale, App-Deck, Tasks, Vorarbeiter und App-Werkstatt; in sichtbaren Texten kommen diese Wörter nicht mehr vor. Sprachbefehle verstehen beides.

Die Shell ist `BackofficeWorkspace.tsx` mit fünf zugeklappten Bereichen unter `src/core/backoffice/`. Offen liegt nur, was im Alltag gebraucht wird; alles andere steckt je Bereich in `ZentraleAdvanced` („Für Fortgeschrittene“, `data-testid="advanced-<id>"`).

| Bereich | `ZentraleSectionId` | Sichtbar | Für Fortgeschrittene |
|---|---|---|---|
| Projekte (`ProjectsSection.tsx`) | `projects` | Liste, neues Projekt, archivierte zurückholen; Antippen öffnet `ProjectSettingsSheet` im Projekt (einzige Stelle für Projekteinstellungen) | Alle Projekte durch Beispieldaten ersetzen (mit Sicherheitskopie) |
| Werkzeuge & Erinnerungen (`AutomationSection.tsx`) | `automation` | Erinnerungen, Sonntagsrunde und Tagesabschluss, Push-Freigabe, Google Kalender, Smart Home | System-Push, Schultertipp, Vorschriften, Beleg-Prüfung, Mitdenker, Murmel-Autopilot, Gastro-Brücke |
| Gisela (`AiAndVoiceSection.tsx`) | `ai` | Schlüssel, Denktiefe, Ton, Stimme, Betriebs-Modus, Regeln | Gesprächsverhalten, Chat-Fenster |
| Darstellung & Bedienung (`FocusAndSmartphoneSection.tsx`) | `focus` | Größe, Hintergrund, Sechseck, Vibration, Kacheln auf der Startseite, Hauptschalter Fokus-Hilfe | Einzelne Fokus-Helfer, Cover-Display, Teilen, Schnellstarts |
| Sicherung & Daten (`SystemAndBackupSection.tsx`) | `system` | Sichern, zurückholen, übertragen | Cloud, Vorlagen, Chronologie, KI-Protokoll, Starter-Werkzeuge |

**Verbindliche Toggle-Regel (`ZentraleToggleRow`):** Jede neue Einstellung erhält einen einheitlichen Ein-/Ausschalter (`min-h-[44px]`, `ZentraleToggleRow`), bleibt abwärtskompatibel in IndexedDB (`BanditUserPreferences` in `storage.ts`, ohne lose `localStorage`-Keys) und blendet optionale Detail-Felder im Aus-Zustand nach dem Prinzip der geschlossenen Schublade aus.

**Fußzeile (immer sichtbar):** Build-Stempel in `font-mono` + „Neu laden"-Button.

**Deep-Link via `initialSection`:** Honig-Gold-Toasts und View-Settings-Buttons springen direkt zum passenden Bereich (`TasksView` → `focus`, `CartView` → `projects`, `KnowledgeView`/API-Key → `ai`, Erinnerungen → `automation`, Cloud-Sync → `system`).

---

## 12  Automatisches Schutznetz & Pflicht-Gate (`npm run verify`)

Für jede künftige Änderung gilt ein verbindliches E2E-Qualitätsgate auf mobilem Viewport (**390×844 px**):

- **Befehl:** `npm run verify` im Verzeichnis `nexusflow-pwa` (führt `node scripts/self-check.mjs && tsc && vite build && npm run build:vorschau && node scripts/self-check.mjs --dist && playwright test` aus).
- **Pflicht vor jedem Git-Push:**
  1. `node scripts/self-check.mjs` (Pre-Build) und `npm run build` sowie `--dist`-Chunk-Check müssen fehlerfrei durchlaufen.
  2. Playwright Mobile-Guard (`tests/mobile-guard.spec.ts`) muss alle **26 Stationen** (inkl. Stetiger Begleiter v2 in Station 21, Schultertipp & Energie in Station 22, Gastro-Brücke, 1-Klick-HACCP & Smart-Home-Schnellschalter in Station 23, Komfort-Politur in Station 24, Taktil-Politur & opt-in A+C-Jetzt-Vorbühne in Station 25 sowie BYOK-Erststart-Assistent & neutrales Starter-Profil in Station 26) zu 100 % grün durchlaufen.
  3. Strikte Wächter: 0 ungefangene `pageerror`-Exceptions, 0 unberechtigte `console.error`-Meldungen, 0 horizontale Viewport-Überläufe (`document.documentElement.scrollWidth <= window.innerWidth + 1`).

---

## 13  Block D – Lebendiger Sechseck-Begleiter (3-Stufen-Morph) & Schnellauswahl-Menü

- **`front/HexThumbHub.tsx`:** Lebendiger KI-Begleiter im unteren Daumenbogen:
  - **Stufe 0 – Präsenter Sechseck-Anker (~72×72 px):** SVG-Hexagon mit doppelter Kontur (Projektfarben-Außenrand + feiner weißer Innenrand, dunkler Kern `#14171D`, Tiefenschatten und sanft atmendem äußerem Projektfarben-Lichtsaum via GPU-Animation `.hex-companion-breathing`, respektiert `prefers-reduced-motion`).
  - **Feature-Flag `thumbHubEnabled`:** Steuert Umschaltung zwischen `HexThumbHub` (Standard: `true`) und der klassischen unteren Leiste als Fallback.
  - **Parkplatz `thumbHubPosition`:** `'left' | 'center' | 'right'` (Standard: `'center'`), sicherer Abstand zur Android-Wischleiste (`pb-[max(1rem,env(safe-area-inset-bottom))]`), `touch-action: none`.
  - **Gesten-Trennung (0 ms Latenz für die KI):**
    1. **1× kurzer Tipp:** Sofortiges Aufwachen ohne Wartezeit in **Stufe 1** (Start der Sprachaufnahme/Zuhören-Sitzung, 1–2 konzentrische Sechseck-Lichtringe in Projektfarbe `.hex-pulse-ring-anim`).
    2. **Hochwischen (ab 30 px):** öffnet das Daumenrad, siehe Abschnitt „Schubs mich und Daumenrad“.
    3. **1,6 s gedrückt halten:** startet Stufe 1 direkt mit Dauer-Aufnahme.
- **`core/VoiceModal.tsx` – 3-Stufen-Morphing:**
  - **Stufe 1 – Kompakter, wacher Begleiter:** Schwebt als abgerundete Karte (~170–190 px, `rounded-[26px] bg-[#191C22]/94 backdrop-blur-md`, Projektfarben-Rand) am unteren Bildschirmrand OHNE Vollbild-Backdrop-Blur (Bühne dahinter sichtbar und scrollbar).
    - Zieh-Griff: Hochziehen -> Stufe 2, Runterziehen -> Stufe 0.
    - Mini-Sechseck (44×44 px): Status-Visualisierung (Zuhören: Wellen/Pulsieren, Denken: Honig-Gold `#E5A93C` Spinner, Sprechen: rhythmisches Leuchten `.hex-speak-anim`).
    - Statusbereich: letzte Antwort ungekürzt. Was angelegt wurde, zeigt die Bestätigungskachel am oberen Rand (`companion/CompanionActionTile.tsx`, 6 s, Rückgängig/Öffnen).
    - 3 Kontrollen (44×44 px): ⌨ (Textzeile ein-/ausklappen), ⊞ (Schnellauswahl öffnen), ⤢ (Vergrößern zu Stufe 2).
    - Smart Auto-Expand: Bei `needsClarification: true` oder Antworten > 120 Zeichen automatisches Expandieren zu Stufe 2.
  - **Stufe 2 – Volles Gespräch & Protokoll:** Vollbild-Backdrop (`bg-[#0B0D11]/78 backdrop-blur-md`), 100 % Erhalt der realen KI- & Sprach-Engine (Web-Speech-API, 5s-Timer, Send-Lock, persistenter Chat, Bestätigungskarten mit Rückgängig, Modus-Schalter ⚡/🧠, Foto-Anhang, Azure Gisela).
    - Kopfzeile mit ⤡ (Verkleinern zu Stufe 1) und ✕ (Schließen zu Stufe 0).
- **Einkauf:** eigene Ansicht, siehe Abschnitt „Einkauf“. Das schwebende Fenster gibt es nicht mehr.
- **1-Fokus und Wächter-Schalter:** entfallen. Die Recherche steht unter „Werkzeuge“.




---

## 14  Werkzeug-Einstellungen & IndexedDB-Pizza-Katalog (Paket 3)

### ⚙ Progressive-Disclosure-Einstellungen in `src/plugins/`

Beide Werkzeuge besitzen oben rechts einen ruhigen `⚙`-Button (`min-h-[44px] min-w-[44px]`), der **standardmäßig zugeklappt** ist:

| Werkzeug | Datei | Einstellungs-Inhalt |
|---|---|---|
| Live-Verkaufs-Clicker (POS) | `posTapClicker.tsx` | Tab „Aktive Slots": Katalog-Dropdown, lokale Überschreibung pro Slot; Tab „Pizza-Katalog": CRUD der Stammdaten |
| Teigballen-Kalkulator | `eventQuantityCalc.tsx` | Standard-Teigballen-Gewicht (g), Hydration (%), Ballen/Eurobox → persistent in IDB |

### IndexedDB-Pizza-Katalog & POS-Slots

| IDB-Schlüssel | Typ | Beschreibung |
|---|---|---|
| `banditos_pizza_catalog_v1` | `PizzaCatalogItem[]` | Stammdaten-Katalog (5 Beispiel-Pizzen als Default) |
| `banditos_pos_slots_v1` | `PosPizzaSlot[]` | 3 aktive Standard-Slots (erweiterbar), **Zählerstände werden nicht persistiert** |
| `banditos_dough_calc_defaults_v1` | `DoughCalcDefaults` | Vorgaben für Teigrechner |

### Lokale Slot-Überschreibung (isLocallyOverridden)

- Auswahl einer Sorte im Katalog-Dropdown → `isLocallyOverridden = false`, Werte werden aus Stammdaten übernommen.
- Direkte Eingabe von Titel/Preis/Umfang im Slot → `isLocallyOverridden = true`, **Stammdaten in IDB bleiben 100 % unverändert.**
- „In Katalog speichern": schreibt erst nach bewusstem Klick in die Stammdatenbank zurück.
- „Zurücksetzen": holt Originalwerte aus dem verknüpften Katalog-Eintrag.
- Löschen eines Katalog-Eintrags: betroffene Slots behalten ihre aktuellen Werte, `catalogId` wird auf `null` gesetzt.

> **Regel:** Neue `PosPizzaSlot`-Daten gehören in `banditos_pos_slots_v1` (IDB), keine losen `localStorage`-Keys.


---

## 15  Organischer, mittiger Sechseck-Begleiter & 100-%-Voll-Backup (v2)

### Organischer, mittiger Sechseck-Begleiter (Stufe 0 → Stufe 1 → Stufe 2)

- **Fester Daumen-Anker mittig unten:** Das lebendige Sechseck (~64–72 px) verbleibt beim Aufwachen in Stufe 1 als fester Daumen-Anker unten mittig (`bottom-[max(1rem,env(safe-area-inset-bottom))]`, kein Wegspringen nach oben links).
- **Ruhiges Öffnen erst beim Loslassen (pointerup):** Bei `pointerdown` erfolgt ein sanftes, kontrolliertes Eindrücken (`scale(0.94)`) mit subtilem Lichtaufbau. Erst beim Loslassen eines kurzen Tipps (ohne Wisch oder 320-ms-Halten) feuern konzentrische Lichtringe und das Kontextfeld entfaltet sich per GPU-Animation (`transform`, `opacity`, `cubic-bezier(0.22, 1, 0.36, 1)`, ~340 ms, respektiert `prefers-reduced-motion`) organisch nach oben heraus.
- **Kontextfeld direkt über Sechseck:** Das kompakte Sprach-/Kontextfeld (letzte Antwort und Eingabezeile) liegt direkt über dem Sechseck (`bottom-[calc(max(1rem,env(safe-area-inset-bottom))+82px)]`). Die Listen dahinter bleiben vollständig sichtbar und scrollbar (Semi-Integration ohne Fullscreen-Blur).
- **1-Tipp-Schließen:** Ein erneuter Tipp auf das mittige Sechseck beendet sofort das Zuhören, stoppt Gisela und schließt Stufe 1 sanft zurück in Stufe 0.
- **Begleiter-Status:** Zuhören (Projektfarben-Puls), Denken (Honig-Gold #E5A93C) und Sprechen/Gisela (weiches Atmen #14B8A6).
- **Vollwertige Stufe 2:** Umschalten per `⤢` oder Hochziehen auf volles Gesprächs-Modal (Web Speech API, Silence-Timer, Foto-Anhang, Azure TTS „Gisela“) und Rückkehr per `⤡`.

### 100-%-Voll-Backup (backupVersion: 2) & 1-Klick-Projekt-Import

- **Vollständiger JSON-Export (Zentrale Bereich 4):** Exportiert abwärtskompatibel alle lokalen IndexedDB-Daten:
  1. `AppStateSnapshot`: Projekte (inkl. `enabledTabs`, `lifecycle`, `domain`, `archived`), alle Tasks, Einkäufe, Wissens-Einträge.
  2. Alle Zusatz-Stores aus `storage.ts`: Nutzer-Präferenzen (`ambientLightMode`, `thumbHubEnabled`, `thumbHubPosition`), Vorlagen-Blueprints, Foto-Pins, persistenter KI-Chat, Beleg-Scans (`scannedReceipts`) und Deep-Research-Dossiers (`savedDossiers`).
  3. Paket-3-Werkzeugdaten: `pizzaCatalog`, `posSlots` (inkl. lokaler Event-Überschreibungen) und `doughCalcDefaults`.
- **Dateiname:** `bandit-os-vollbackup-YYYY-MM-DD.json`.
- **Verlustfreier Import:** Stellt alle Stores in IndexedDB und den aktuellen App-State wieder her (abwärtskompatibel für v1-Backups). Quittungskarte direkt in Bereich 4 zeigt gesicherte/wiederhergestellte Elemente an.
- **1-Klick-Projekt-JSON-Import:** Hängt Tasks, Einkäufe und Wissens-Einträge an das Zielprojekt an, ohne Bestehendes zu löschen, und füllt fehlende optionale Felder mit robusten Defaults.

---

## 16  Phase 3 – Sammel-Tasks, Proaktive Erinnerungen & Unsichtbare 3-Modi-Sprach-KI

- **Aufklappbare Sammel-Tasks (`TaskItem.subTasks`):** Aufgaben können beliebig viele Einzelschritte (`SubTaskItem[]`) bündeln. Zugeklappt zeigt die Karte den Fortschrittszähler in `font-mono` (`0/N`) und rotiert automatisch auf den ersten offenen Schritt; bei Erledigung des letzten offenen Sub-Tasks wird der Haupt-Task inkl. 4-Sekunden-Rückgängig-Leiste abgeschlossen (`TasksView.tsx`, `Station 11`).
- **Proaktive Erinnerungen (`src/hooks/useReminderEngine.ts`):** Polling bei Start, `visibilitychange` und `REMINDER_POLL_INTERVAL_MS` (`30000 ms`) auf fällige `reminderAt`-Zeiten (ISO & `"HH:mm"`) ohne Doppelfeuer (`lastReminderFiredAt`). Löst ruhiges Honig-Gold-In-App-Banner (`#E5A93C` mit `Erledigt ✓`, `+30 Min`, `OK`), ServiceWorker-/Web-Notifications sowie `DTSTART`/`DTEND`-Werte im `.ics`-Export aus (`Station 12`).
- **Unsichtbare 3-Modi-Erkennung (`src/services/voiceModeClassifier.ts` & `aiRouter.ts`):** Klassifiziert laufende Spracheingaben im Hintergrund nach `quick` (`2800 ms`), `dialog` (`3800 ms`) oder `collect` (`5500 ms`), ersetzt hektisch springende Countdown-Sekunden in `VoiceModal.tsx` durch eine ruhige Fortschrittslinie und steuert automatisches Nachhören über `detectedMode`, `expectFollowUp` und `autoModeDetection` (Default `true`, umschaltbar in Zentrale Bereich 3; `Station 13`).

---

## 17  Sprach-KI Rundum-Sanierung (Audio-Unlock, Gemini-Tempo, Android-STT & Station 14)

- **Synchroner Mobile-Audio-Unlock & Playback-Watchdog (`src/services/azureSpeech.ts`, `HexThumbHub.tsx`, `VoiceModal.tsx`):**
  - Ein einzelnes, wiederverwendbares `HTMLAudioElement` (`sharedAudioElement`) wird via `unlockAudioPlayback()` synchron im direkten User-Tap (Sechseck, „Sofort sprechen“, Mikrofon-Toggle, Senden-Buttons, `testGiselaVoice()`) entsperrt und weckt bei Bedarf `window.speechSynthesis` still auf, sodass asynchrone Antworten nach Gemini + Azure auf Android Chrome / iOS Safari nicht an `NotAllowedError` scheitern.
  - `onEngineUsed?.('azure-gisela')` feuert erst nach erfolgreichem `await audio.play()`.
  - Ein dynamischer Sicherheits-Watchdog (`TTS_PLAYBACK_WATCHDOG_MIN_MS = 12000`, `Math.max(12000, Math.min(45000, text.length * 140))`) schützt sowohl `HTMLAudioElement` als auch `speakBrowserSynthesis` gegen verschluckte `onend`/`onerror`-Events und verhindert `'SPEAKING'`/`micLockedRef`-Deadlocks.
- **Gemini-2.5-Flash-First-Routing & Prompt-Diät (`src/services/aiRouter.ts`, `runtimeConfig.ts`):**
  - Veraltete `gemini-1.5-*`-Modelle sind aus allen Fallback-Listen entfernt (`defaultsFlashFirst: ['gemini-2.5-flash', 'gemini-2.5-pro']`, `defaultsProFirst: ['gemini-2.5-pro', 'gemini-2.5-flash']`).
  - Im `SMART_PRO`-Modus mit ⚡ `Sprech` bleiben Befehle und normale Fragen (`?`) auf `gemini-2.5-flash` mit `thinkingConfig: { thinkingBudget: 0 }` (inkl. sicherem Retry ohne `thinkingConfig` bei HTTP 400); Pro-Eskalation erfolgt gezielt nur bei 🧠 `Research`, `ALWAYS_PRO`, Foto-Anhang oder Tiefenanalyse-Schlüsselwörtern.
  - `fetchAvailableGeminiModels()` läuft ausschließlich bei `404` (nicht bei `400`/`401`/`403`/`429`/`AbortError`/Netzwerkfehler).
  - `buildWorkspaceContextSummary` begrenzt das aktive Projekt auf 10 offene Tasks, 8 Einkäufe und 5 Wissens-Titel (≤ 80 Zeichen) und übrige aktive Projekte auf max. 3 offene Anker-Titel.
  - Timeouts sind getrennt (`API_TIMEOUT_FLASH_MS = 12000`, `API_TIMEOUT_PRO_MS = 25000`).
- **Android-Chrome-STT-Härtung & Satzende-Schutz (`VoiceModal.tsx`, `voiceModeClassifier.ts`, `storage.ts`):**
  - `rec.onend` mit bereits erkanntem Text hält die Sitzung mit `1200 ms` Nachlauf bzw. Sammel-Fortsetzung offen; `accumulatedPrefixRef` bewahrt bisheriges Transkript über Auto-Restarts inkl. Überlappungs- und 1-/2-/3-Wort-Phrasen-Deduplizierung.
  - Offene Satzenden (z. B. *„Notiere mal Aufgabe für“*) blockieren `quick` zuverlässig; `importFullBackupV2` synchronisiert `aiVoiceSettings` konsistent in alle Einzel-Keys (`Station 14`).

---

## 18  Welle 4 / Ticket 4.0 – Smartphone-Verfügbarkeit Stufe A

- **PWA App-Shortcuts & Android Share-Target (`vite.config.ts`):**
  - Manifest-`shortcuts` bietet 3 relative Direktstarts (`./?action=voice`, `./?action=receipt`, `./?action=cart`) mit `pwa-192x192.png`.
  - Statisches `share_target` (`method: 'GET'`, `action: './'`, `params: { title: 'share_title', text: 'share_text', url: 'share_url' }`) ohne Umbau auf `injectManifest`.
- **URL-Action- & Share-Intake (`App.tsx`, `VoiceModal.tsx`):**
  - Einmalige Auswertung nach abgeschlossener Initial-Hydration: `?action=voice|receipt|cart` (nur bei `appShortcutsEnabled !== false`) und `?share_title`/`?share_text`/`?share_url` (nur bei `shareTargetEnabled !== false`, Öffnung von `VoiceModal` mit `initialPrefillText` und Honig-Gold-Hinweis `#E5A93C` ohne Auto-Send/Auto-Mic).
  - Bereinigung der verarbeiteten Query-Parameter per `window.history.replaceState` unter Erhalt von `?mode=cover`.
- **Werkstatt-Wachbleib-Modus (`src/hooks/useWakeLock.ts`, `VoiceModal.tsx`):**
  - Isolierter, fehlerresistenter `useWakeLock(open && wakeLockEnabled && voicePhase !== 'IDLE')`-Hook mit automatischer Freigabe und `visibilitychange`-Re-Acquire (ruhiges `Display wach`-Label bei aktivem Lock).
- **Zentrale v2 Bereich 2 & Station 17 (`FocusAndSmartphoneSection.tsx`, `storage.ts`, `tests/mobile-guard.spec.ts`):**
  - 3 direkt schaltbare, in IndexedDB & Voll-Backup v2 persistierte `ZentraleToggleRow`-Schalter (`wakeLockEnabled`, `shareTargetEnabled`, `appShortcutsEnabled`) sowie E2E-Absicherung in **Station 17**.

---

## 19  Welle 4 / Ticket 4.1 – Beleg- & Rechnungs-Vorarbeiter

- **Reines Vorarbeiter-Modul (`src/services/receiptForeman.ts`):**
  - `checkReceiptPlausibilityAndDuplicates`: Dubletten-Erkennung (normalisierter Händler, Datum ±1 Tag, Brutto ±0,02 €), Plausibilitäts-Hinweise und Netto/MwSt-Berechnung (`19 %` Standard, `7 %` für Lebensmittel).
  - `findCartMatchesForReceipt`: Robuster Abgleich gegen offene Einkaufswagen-Artikel aller aktiven Projekte (bevorzugt zugeordnetes Projekt, Wortstamm-/Teilstring-Überlappung ≥ 4 Zeichen, dedupliziert je `cartItemId`).
  - `buildTaxAdvisorMonthlySummary`, `exportReceiptsToGermanCsv` (UTF-8-BOM `\uFEFF`, `;`-Trenner, deutsches Dezimalkomma) und `formatTaxAdvisorSummaryText`.
- **Beleg-Vorarbeiter-UI & Zentrale Bereich 4 (`ReceiptScanView.tsx`, `AutomationSection.tsx`, `types.ts`, `storage.ts`):**
  - Persistenter Schalter `receiptForemanEnabled` (Default `true`) in Zentrale Bereich 4; im Aus-Zustand bleiben alle 3 Vorarbeiter-Karten nach dem Prinzip der geschlossenen Schublade ausgeblendet.
  - Abwärtskompatibles `ScannedReceipt`-Datenmodell inkl. Projekt-, Kategorie-, MwSt-Zuordnung und PDF-Upload (`accept="image/*,application/pdf"`).
  - E2E-Absicherung auf 390×844 px in **Station 18** (`tests/mobile-guard.spec.ts`).

---

## 20  Welle 4 / Ticket 4.2 – Stiller Mitdenker & „Nebenbei-Murmel“-Autopilot

- **Reines Analyse-Modul (`src/services/silentThinker.ts`):**
  - `analyzeProjectConsistency(project, dismissedIds)` erkennt maximal 3 priorisierte Hinweise für das aktive Projekt: doppelte offene Einkaufsartikel (`dedupe-cart`), Maß-/Technik-Widersprüche zwischen offenen Tasks & Wissen (`cm`, `mm`, `m`, `kg`, `V`, `W`, `kW`, `A`, `L` bei gemeinsamem Kern-Schlagwort ≥ 5 Zeichen) sowie offene Einkaufsartikel zu bereits erledigten Aufgaben (`mark-cart-bought`).
  - `buildProposalFromResearchResult` überführt Deep-Research-Ergebnisse in strukturierte `ForemanProposal`-Einträge (`murmur-research`).
- **Ruhiger Vorarbeiter-Posteingang & Hintergrund-Recherche (`ForemanInboxCard.tsx`, `DeepResearchView.tsx`):**
  - Standardmäßig zugeklappte Kopfzeile (`min-h-[44px]`, `#191C22`, 3-px-Honig-Gold-Streifen `#E5A93C`); bei 0 offenen Vorschlägen oder deaktivierten Schaltern bleibt die Bühne zu 100 % leer.
  - Ruhige Ja / Später (4 h Snooze) / Nein (permanente Stummschaltung über `DISMISSED_THINKER_IDS`) Freigabekarten inkl. 4-Sekunden-Rückgängig-Leiste.
  - Zwei persistente Zentrale-Schalter in Bereich 4 (`silentThinkerEnabled`, `murmurAutopilotEnabled`, inkl. IDB-Stores `FOREMAN_PROPOSALS` / `DISMISSED_THINKER_IDS` & Voll-Backup v2) sowie E2E-Absicherung in **Station 19**.

---

## 21  Welle 4 / Ticket 4.3 – Allgemeine Bild-Vision & Funkloch-Aufnahme

- **Allgemeine Bild-Vision (`src/services/visionCapture.ts`, `ReceiptScanView.tsx`):**
  - Geschlossene Schublade über `generalVisionEnabled` (Zentrale Bereich 4, Default `true`): blendet bei Bedarf den ruhigen 2-Wege-Umschalter (`Beleg & Rechnung` ↔ `Foto & Typenschild`) ein.
  - Kategorien `Typenschild`, `Skizze` und `Baustellen-Foto`, clientseitige Thumbnail-Komprimierung (`<= 480 px`), `gemini-2.5-flash` Multimodal-Schema mit sofort nutzbarem Offline-Fallback, 1-Tipp-Übernahme (`Als Wissen sichern`, `Als Aufgabe anlegen`, `Auf Einkaufsliste`) und aufklappbare Projekt-Foto-Galerie (`VISION_CAPTURES`, max. 40 Einträge, strikt getrennt von `SCANNED_RECEIPTS` & Steuerberater-CSV).
- **Funkloch-Aufnahme (`src/services/offlineAudioQueue.ts`, `useVoiceSession.ts`):** Ohne Netz startet das Sechseck statt der Spracherkennung eine Aufnahme (höchstens 60 s / 1,5 MB, kein eigener Schalter). Sie liegt in `OFFLINE_AUDIO_MEMOS` und damit im Eingang, siehe Abschnitt „Eingang“.

### Eingang: Gedanken gehen nie verloren

Regel: **erst speichern, dann einsortieren.** Jeder Gedanke liegt als `InboxItem` in `AppStateSnapshot.inbox` (also auch im Backup), bevor eine Anfrage an die KI losgeht.

| Baustein | Aufgabe |
|---|---|
| `services/inbox.ts` | Reine Regeln: `decideThoughtOutcome` (`done`, `dropped`, `waiting`, `unclear`), was nachträglich erlaubt ist, Rückfrage und Antwort zusammenführen |
| `hooks/useInbox.ts` | Festhalten und abschließen; holt `waiting`-Einträge und Aufnahmen im Hintergrund nach (Start, wieder Netz, App sichtbar, neuer Schlüssel; nach Fehlern 30 s bis 30 min Pause) |
| `front/InboxSheet.tsx` | Ansicht „Eingang“: selbst einsortieren, mit dem Begleiter klären, löschen. Auf der Startseite nur sichtbar, wenn etwas drin liegt |
| `services/reminderText.ts` | „Erinnere mich morgen um 9 an …“ ohne KI und ohne Netz; `null`, wenn der Zeitpunkt nicht eindeutig ist |
| `services/calendarLink.ts` | Ausgefüllter Google-Kalendereintrag zum Antippen, wenn die Verbindung (gilt etwa 1 Stunde) abgelaufen oder ausgeschaltet ist |

- Im Hintergrund wird nie gelöscht und nichts umgeschaltet (`LATE_ACTIONS`), es springt kein Projekt auf, und jedes Einsortieren lässt sich zurücknehmen.
- „morgen“ in einem nachgeholten Gedanken bezieht sich auf den Tag, an dem er kam (`capturedAt`).
- Auf der Startseite ist kein Projekt offen: Ohne Hinweis gehört ein Gedanke zu Privat, nicht zum zuletzt besuchten Projekt.
- Wer tippt, bekommt keine Stimme und kein offenes Mikrofon. Nach einem Fehler geht das Mikrofon nie von selbst an.
- Erinnerungen kommen nur sicher, solange die App offen ist (kein Push-Server).
- Vor der ersten Umstellung wird der alte Stand einmalig unter `banditos_state_before_umbau_v1` aufgehoben.
- Tests: `tests/eingang.spec.ts`.

### Woche, Heute und Projekte

Regel: **Die Grundwoche ist ein lockeres Korsett.** Sie wird in der App eingetragen, nie im Code. Änderungen gelten nur für einen Tag und werden nie kommentiert.

| Baustein | Aufgabe |
|---|---|
| `services/weekSchedule.ts` | Reine Logik: Was gilt an welchem Tag (`runsOnDate`, Zwei-Wochen-Rhythmus), Ausnahmen (`WeekChange`, `applyDayChange`), Tagesablauf, Auswahl der Aufgaben, Anstupser |
| `front/TodayPanel.tsx` | Startseite: was gerade läuft oder als Nächstes kommt, drei passende Aufgaben, Rest des Tages, abends ein Blick auf morgen |
| `front/WeeklyPlanView.tsx` | Ansicht „Woche“ mit „Nächste Tage“ (`NextDaysView.tsx`) und „Grundwoche“; Formular in `WeekBlockForm.tsx` |
| `front/ProjectsView.tsx`, `ProjectTiles.tsx` | Eigene Projektliste; im Projekt zuerst die Aufgaben nach Themen, darüber Kacheln für Einkauf, Wissen und Extras |
| `hooks/useNudges.ts`, `front/NudgeBanner.tsx` | Alles, womit sich die App von sich aus meldet: höchstens `MAX_NUDGES_PER_DAY` am Tag, jeder Anlass einmal, Ruhezeit beachtet. „Vor dem Bus“ (`urgent`) zählt nicht mit und geht vor |

- Die Grundwoche liegt in `WEEKLY_PLAN_BLOCKS`, die Ausnahmen in `AppStateSnapshot.weekChanges` (beides im Backup).
- Nach Google und in die `.ics` geht nur die Grundwoche. Private Einträge heißen dort neutral „Termin“.
- Anstupser kommen nur, solange die App offen ist (kein Push-Server).
- `TaskItem.assemblyGroup` heißt in der Oberfläche „Thema“. `TaskItem.dayBlock` bleibt gespeichert, hat aber keine Oberfläche mehr.
- Entfernt: projektübergreifende „Gesamt“-Ansicht samt `overviewEnabled`, Tagesplaner in den Einstellungen.
- Welche Kacheln die Startseite zeigt, steht in `prefs.hiddenTools` (Einstellungen → Darstellung & Bedienung).
- Tests: `tests/woche.spec.ts`.

### Sonntagsrunde und Tagesabschluss

Regel: **Beides ist ein Angebot.** Was liegen bleibt, bleibt liegen, ohne Kommentar. Es gibt keine Zähler für Liegengebliebenes.

| Baustein | Aufgabe |
|---|---|
| `services/rounds.ts` | Reine Logik: wann eine Runde dran ist (nie mitten in einem Termin, nie nach 22 Uhr), Aufgabenauswahl für die Woche, Vormerken |
| `front/rounds/WeekRoundView.tsx` | Schritte: Eingang, Themen, Tage, Aufgaben. Leere Schritte fallen weg, jeder lässt sich überspringen |
| `front/rounds/DayCloseView.tsx` | Geschafft, heute noch offen (mit „Morgen“), Blick auf morgen, Gedanke für den Eingang, Feierabend |
| `services/themeSorter.ts`, `front/rounds/ThemeSorter.tsx` | Die KI schlägt Themen vor, es gilt erst nach „Übernehmen“. Ohne KI zählt nur Wortgleichheit |
| `hooks/useRounds.ts` | Der Feierabend-Modus endet am nächsten Morgen ab 5 Uhr von selbst |

- `TaskItem.plannedWeek` (Montag der Woche) und `plannedDay` stellen eine Aufgabe unter „Heute“ nach vorn. Veraltete Werte wirken einfach nicht mehr.
- `TaskItem.completedAt` wird beim Abhaken gesetzt und füllt „Geschafft“.
- Stand der Runden: `AppStateSnapshot.rounds`. Schalter: `prefs.roundsEnabled`, Uhrzeit: `prefs.weekRoundTime`.
- Der Abschluss richtet sich nach dem Ende der Arbeit aus der Woche, sonst nach `prefs.feierabendAutoTime`.
- Tests: `tests/runde.spec.ts`.

### Einkauf

Regel: **Ein Tipp macht blass, „Einkauf fertig“ räumt weg.** Beides lässt sich zurücknehmen.

| Baustein | Aufgabe |
|---|---|
| `services/shopping.ts` | Reine Logik: Listen bilden, Startliste wählen, Artikel verschieben, „2x Milch, Brot“ zerlegen |
| `front/CartView.tsx` | Eine Liste zur Zeit. Unter „Einkauf“ mit Auswahl, im Projekt (`fixedProjectId`) nur dessen Liste |

- Der Artikel bleibt in `Project.cart`. `CartItem.list = 'week'` setzt ihn auf den Wocheneinkauf, er liegt dann beim privaten Projekt (`getWeekHost`). `CartItem.later` heißt „Irgendwann“ und zählt nirgends mit. Alte Artikel ohne beide Felder stehen beim Projekt unter „Jetzt kaufen“.
- KI: `ADD_CART_ITEM` mit `shoppingList` und `shoppingWhen`. Mit `targetItemId` wird ein vorhandener Artikel umsortiert statt doppelt angelegt.
- Bestand, Teigrechner und Kasse legen weiter auf die Liste des Projekts, Stand „jetzt“.
- Tests: `tests/einkauf.spec.ts`.

---

### Schubs mich und Daumenrad

Ersetzt 1-Fokus, Antriebs-Würfel, Antriebs-Modus und das alte Schnellauswahl-Menü.

- **Auswahl (`services/schubs.ts`, rein):** `pickSchubs` nimmt genau eine Sache. Aufgaben zählen mehr, wenn sie überfällig, als Schweinehund markiert, für heute vorgemerkt, angefangen oder alt sind oder zum Tagesthema passen. Der Grund nennt immer etwas, das stimmt. Dazu kommt Kleinkram ohne Eintrag (`HOME_IDEAS`: Haushalt, Mails, Belege, Post), aber erst nach der Arbeit. Im Arbeitsblock nur Aufgaben des Projekts.
- **Ablauf (`SchubsView.tsx`):** „Los, zehn Minuten“ oder „Was anderes“, Timer, „Wie lief’s?“. Der Timer steht als Endzeit in `AppStateSnapshot.schubs.run` und läuft weiter, wenn die App zu ist. „Geschafft“ hakt die Aufgabe ab (mit Rückgängig), alles andere lässt sie liegen. Ergebnisse stehen in `schubs.log` (höchstens 60) und gehen an Gisela.
- **Von selbst (`getDueSchubsNudges`):** höchstens einmal am Tag zu wechselnder Uhrzeit zwischen `schubsFrom` und `schubsUntil`, nach der Arbeit frühestens eine halbe Stunde später. Nie in einem Block, kurz davor, an freien Tagen, im Feierabend oder ohne Grundwoche. Läuft über `useNudges` und teilt sich die Tagesobergrenze.
- **Stimme:** „Schubs mich“ und „motivier mich“ öffnen die Ansicht auch ohne Netz. Solange ein Schubs läuft, gelten kurze Antworten wie „geschafft“ als Ergebnis.
- **Daumenrad (`ThumbWheel.tsx`):** Heute, Einkauf, Projekte, Foto, Schubs mich. Ziehen und loslassen oder antippen. Alle Ziele gibt es auch auf dem normalen Weg. Meldungen am unteren Rand blenden sich so lange aus. Ein kurzer Hinweis kommt höchstens dreimal und nie wieder, sobald das Rad einmal offen war.
- **Alte Daten:** `companionMode: 'drive'` wird `workshop`, Regeln mit Bereich `drive` gelten immer, Wochenblöcke behalten alles außer dem Modus. Wer den Würfel abgeschaltet hatte (`driveDiceEnabled: false`), bekommt keinen Schubs von selbst.

## 22  Stetiger Begleiter v2 (Ticket C1) – Modul-Schnitt `src/core/companion/`

Die ehemalige Mono-Komponente `VoiceModal.tsx` (> 2 200 Zeilen) ist verlustfrei und zu 100 % verhaltensgleich in eine schlanke Orchestrator-Hülle (`VoiceModal.tsx`, rückwärtskompatibel zu `App.tsx`) und fünf fokussierte Bausteine unter `src/core/companion/` zerlegt:

| Modul | Verantwortung |
|---|---|
| `VoiceModal.tsx` (Shell) | Schlanker Orchestrator (~110 Zeilen): bindet `useVoiceSession(props)` ein und delegiert an Stufe 1 bzw. Stufe 2 |
| `companion/useVoiceSession.ts` | Isolierte 5-Zustands-Sprach-Engine (`IDLE \| LISTENING \| PROCESSING \| SPEAKING \| COOLDOWN`), STT-Hardening (`accumulatedPrefixRef`, Android-`onend`-Nachlauf), synchroner Audio-Unlock, TTS-Ausgabe, dynamische Timeouts, Sichern jedes Gedankens im Eingang, `useWakeLock` & IDB-Chat-Persistenz |
| `companion/CompanionStageOne.tsx` | Kompakte Stufe-1-Darstellung über dem Sechseck (Mini-Hex, Status, Live-Transkript/Eingabe, `Display wach`, Share-Intake-Banner, `MemoRecordingHint`, `CalendarLinkButtons`, Fortschrittslinie, 3 Kontrollen) |
| `companion/CompanionChatSheet.tsx` | Vollbild-Stufe-2-Ansicht (Kopfzeile mit Modus-/Stumm-/Stage-Steuerung, Quick-Command-Chips, Nachrichtenliste inkl. 5s-Wartehinweis und `CompanionComposer`) |
| `companion/CompanionMessageItem.tsx` | Einzelne Chat-Nachricht (Nutzer-/KI-Blase, Aktions-Quittungen mit Projekt-Wechsel & `Rückgängig`, `Nochmal versuchen` und `Eingang ansehen`, solange der Gedanke noch im Eingang liegt, *„Als Projekt-Info sichern“*) |
| `companion/CompanionComposer.tsx` | Untere Eingabeleiste für Stufe 2 (`MemoRecordingHint`, Denkpause-Fortschrittslinie, Datei-/Foto-Upload, Textfeld mit Auto-Send-Pause, Sechseck für Mikrofon/Senden) |
| `companion/CompanionActionTile.tsx` | Bestätigungskachel für Stufe 1: zeigt alle ausgeführten Aktionen ungekürzt, verschwindet nach 6 s, offene Rückfragen bleiben stehen |
| `companion/CompanionHexButton.tsx` | Das eine Sechseck in Stufe 1 und 2 (Mikrofon, Zuhören, Senden, Stopp) |
| `components/ModalPresence.tsx` | Gemeinsame Hülle aller Fenster: blendet beim Schließen weich aus (240 ms ein, 180 ms aus, Werte in `services/motion.ts`) |
| `companion/index.ts` | Barrel-Reexport aller Companion-Module und Hook-Typen |

### Stetiger Begleiter v2 (Ticket C2) – Gemini-UI, Re-Run & Export

- **Reines Export-Helfermodul (`src/core/companion/companionExport.ts`):** Formatiert Verläufe ohne UI-Abhängigkeiten als deutsches Markdown (`formatChatAsMarkdown`), ruhigen Klartext (`formatChatAsPlainText`), stößt `.md`/`.txt`-Downloads an (`triggerTextDownload`) und kopiert absturzsicher in die Zwischenablage (`copyTextToClipboard`).
- **Gemini-UI-Neuaufbau (`CompanionStageOne.tsx`, `CompanionChatSheet.tsx`, `CompanionMessageItem.tsx`, `CompanionComposer.tsx`):**
  - **Stufe 1:** Schwebender Streifen ohne Vollbild-Backdrop mit Zieh-Griff, 1-Zeilen-Status, ruhigem Fokus-Feld, 2-px-Fortschrittslinie und kollisionsfreier Daumen-Steuerung (Mini-Sechseck, `⌨`, `⊞`, `⤢`, `✕`).
  - **Stufe 2:** Einzeiliger Kopf (Projektfarbpunkt, Name, Phasen-Indikator, Stumm/Ton, `⤡`, `⋮` `Chat-Optionen`, `✕`), Quick-Command-Chips nur bei leerem Chat, ruhige Eingabe-Kapsel unten (`<textarea>`, `+` Foto, `⚡ Sprech` ↔ `🧠 Research`-Pill, Mikrofon, Senden) sowie `Vorlesen`, `Kopieren`, `Bearbeiten`, `Nochmal senden`, `Neu verarbeiten`, `Mit 🧠 Pro` (einzelner Pro-Reprocess über `overrideAiMode` ohne globale Änderung) und `Als Wissen`.
- **Zentrale Bereich 3 & Station 21:** Drei persistente `ZentraleToggleRow`-Schalter (`companionMessageToolsEnabled`, `companionQuickChipsEnabled`, `companionStartExpanded`) inkl. IDB-Normalisierung & Voll-Backup v2 sowie E2E-Absicherung auf 390×844 px in **Station 21** (`tests/mobile-guard.spec.ts`).

---

## 23  Welle 5 / Ticket 5.1 – „Wacher Begleiter“

- **Reines Antriebs- & Schultertipp-Modul (`src/services/adhsDriveEngine.ts`):**
  - `isWithinQuietHours(now, startHHMM, endHHMM)` prüft Ruhezeiten zuverlässig auch über Mitternacht (z. B. `22:00`–`08:00`) und als Tagesfenster (`13:00`–`15:00`).
  - `computeShoulderTapStage(reminderAt, now)` ermittelt die 4 schuldfreien Eskalationsstufen (`0` nicht fällig, `1` 0–14 Min., `2` 15–44 Min., `3` 45–89 Min., `4` ≥ 90 Min.) und `getShoulderTapCopy` liefert die passende Ansprache (`calm` ↔ `direct`).
- **4-Stufen-„Festnagel-Schultertipp“ (`useReminderEngine.ts`, `App.tsx`, `AutomationSection.tsx`):**
  - Opt-in über `shoulderTapEnabled` (Default `false`, geschlossene Schublade in Zentrale Bereich 4 inkl. `Ruhezeit von/bis` und Tonfall-Wahl). Innerhalb der Ruhezeit bleiben System-Push & Eskalation stumm; außerhalb löst jede neue Stufe (`lastShoulderTapStage`) einmalig mit ruhigem Mono-Tag `Stufe X/4` in `#E5A93C` aus und wird bei `Erledigt ✓`, `+30 Min` oder `OK` sauber zurückgesetzt bzw. abgeschlossen.
- **Schweinehund (`isHurdleTask`):** Markierung an Aufgaben, „Schubs mich“ nimmt sie öfter dran.

---

## 24  Welle 5 / Ticket 5.2 – Gastro- & TSA-Automatik

- **Gastro-Lager- & Zutaten-Abgleich (`src/services/gastroInventoryBridge.ts`, `posTapClicker.tsx`, `eventQuantityCalc.tsx`):**
  - `computePosRestockItems` und `computeDoughRestockItems` berechnen Verbrauchs- bzw. fehlende Zutatenpositionen gegen offene Einkaufsartikel ohne Dubletten (`alreadyInCart`).
  - Steuerbar über den persistenten Zentrale-Schalter `gastroCartBridgeEnabled` in Bereich 4 (`AutomationSection.tsx`, Default `true`).
- **1-Klick-HACCP-Protokoll (`src/plugins/haccpProtocol.tsx`, `src/plugins/registry.ts`):**
  - Isoliertes Plugin (`haccp-protocol`, Default aktiv für `proj-foodtruck` via idempotenter Erst-Migration) mit Kühl-/Saladette-Sollwert-Hinweis in Honig-Gold (`#E5A93C`), 4 Hygiene-Checks, `Alle Standard-Checks ✓`, IDB-Store `HACCP_LOGS` (`banditos_haccp_logs_v1` inkl. Voll-Backup v2) sowie CSV-Export (UTF-8-BOM, `;`, deutsches Komma) und Nachweis-Kopie.
- **Live-Shelly- & Home-Assistant-Schnellschalter (`src/core/front/SmartHomeQuickPanel.tsx`, `src/services/smartHomeBridge.ts`, `ExtrasView.tsx`, `AutomationSection.tsx`):**
  - Geschlossene Schublade strikt an `smartHomeEnabled` (Default `false`) gekoppelt; IDB-Store `SMART_HOME_SWITCHES` (`banditos_smart_home_switches_v1` inkl. Voll-Backup v2), Verwaltung inkl. `TSA-Vorlagen einfügen` in Bereich 4 und `fetch` mit 4s-Timeout / `no-cors`-Fallback ohne ungefangene Konsolenfehler (`Station 23`).

---

## 25  Welle 6 / Ticket 6.1 – Komfort-Politur (Task-Edit-Metadaten, Einzelpunkt-Vorlesen, Chronologie & `aiLogs`-Einsicht)

- **Erweiterte Task-Edit-Metadaten (`TasksView.tsx`, `FocusAndSmartphoneSection.tsx`, `App.tsx`):**
  - Bearbeiten- und (optional eingeklapptes) Neu-Anlegen-Formular ergänzen Priorität (`Hoch` / `Mittel` / `Niedrig`), geschätzte Dauer (`5`/`15`/`30`/`60 min` + freies Minutenfeld) sowie `dayBlock` (`Ohne`, `Morgens`, `Mittags`, `Nachmittags`, `Abends`).
  - Steuerbar über `taskExtendedMetaEnabled` (Bereich 2, Default `true`).
- **Einzelpunkt-Vorlesen bei Wissen & Abläufen (`src/services/knowledgeBlocks.ts`, `KnowledgeView.tsx`, `AiAndVoiceSection.tsx`):**
  - Zerlegt mehrteilige Einträge (≥ 2 Punkte/Schritte/Absätze) in ruhige Karten mit eigenem `Vorlesen`/`Stopp`-Knopf (`min-h-[44px]`) über die bestehende Gisela-/Browser-TTS-Brücke; `StepByStepAudioGuide` bleibt unverändert.
  - Steuerbar über `knowledgeStepReadAloudEnabled` (Bereich 3, Default `true`).
- **Änderungs-Chronologie & zugeklappte `aiLogs`-Einsicht (`ChangeLogAccordion.tsx`, `SystemAndBackupSection.tsx`, `types.ts`, `storage.ts`):**
  - `TaskItem` und `KnowledgeItem` speichern `updatedAt` und max. 10 `ChangeLogEntry`-Einträge (`Du` / `KI` + `JetBrains Mono`-Zeitstempel), angezeigt in einer standardmäßig zugeklappten `Chronologie (N)`-Zeile (steuerbar über `changeHistoryEnabled`, Bereich 5, Default `true`).
  - Opt-in-Einsicht in `AppStateSnapshot.aiLogs` über `aiLogsViewerEnabled` (Bereich 5, Default `false` – geschlossene Schublade) mit zugeklappter Protokoll-Liste und `Protokoll leeren`-Bestätigung (`Station 24`).

### Welle 6 / Ticket 6.1b – Taktil-Politur, 4-Balken-Stimmwelle & opt-in A+C-„Jetzt-Vorbühne“

- **Taktiles Press-In & samtige Übergänge (`src/index.css`, `App.tsx`):**
  - `--ease-bandit-smooth: cubic-bezier(0.22, 1, 0.36, 1)`, `.bandit-pressable` (`scale(0.96)` in `100ms` bei `:active`), `.bandit-reveal` (`260ms` Einblendung) sowie dezentes Button-Press-In ohne Eingriff in `HexThumbHub` oder positionierte Overlays; vollständige Deaktivierung bei `prefers-reduced-motion: reduce` und `data-organic-motion="off"`.
- **Ruhige 4-Balken-Stimmwelle (`src/core/companion/VoiceWaveformBars.tsx`, `CompanionStageOne.tsx`, `CompanionChatSheet.tsx`):**
  - Reine Präsentations-Komponente mit 4 abgerundeten Balken im ruhigen 1,15–1,45s-Rhythmus (`.bandit-voice-wave-bar`, `aria-hidden="true"`), ausschließlich im aktiven Zuhör-Zustand sichtbar.
- **Opt-in A+C-„Jetzt-Vorbühne“ (`src/core/front/TasksNowStage.tsx`, `TasksView.tsx`, `FocusAndSmartphoneSection.tsx`):**
  - Geschlossene Schublade über `nowStageEnabled` (Bereich 2, Default `false`); aktiviert eine einzelne Fokus-Karte (`JETZT IM FOKUS`, `1 / N`, `Zurück` / `Weiter` / `1-Fokus` / `Erledigt ✓`) über dem Klapp-Riegel `Alle weiteren Einträge entfalten (N)` (`Station 25`).

### Welle 6 / Ticket 6.2 – BYOK-/Open-Source-Basis & 3-Schritte-Erststart-Assistent

- **Neutrale Starter-Basis (`src/services/neutralStarterSeed.ts`, `src/config/brandConfig.ts`, `README_BYOK.md`):**
  - `isNeutralStarterRequested()` prüft `VITE_STARTER_PROFILE === 'neutral'` oder `?starter=neutral`; `createNeutralStarterProjects()` / `createNeutralStarterSnapshot()` liefern 2 personenfreie Projekte (`Arbeit` & `Privat`), flankiert von `NEUTRAL_BRAND_META` (`FOCUS.OS`). Im normalen Standard-Start bleiben alle bestehenden Projekte & Daten zu 100 % unberührt.
- **Ruhiger 3-Schritte-Erststart-Assistent (`src/core/front/ByokOnboardingModal.tsx`, `App.tsx`):**
  - Schritt 1 (Profil & Ruhe mit Datenverlust-Schutz), Schritt 2 (Gemini API-Key & eingeklappter Azure-Bereich, offline ohne Key nutzbar), Schritt 3 (Sechseck-Parkplatz & Begleiter-Start), jederzeit überspringbar (`Überspringen`) und per `window.history.replaceState` unter Erhalt von `?mode=cover` bereinigt.
- **Zentrale Bereich 5 & Station 26 (`SystemAndBackupSection.tsx`, `storage.ts`, `tests/mobile-guard.spec.ts`):**
  - Persistenter Schalter `byokStarterToolsEnabled` (Default `true`, IDB & Voll-Backup v2) für den manuellen Assistenten-Aufruf, den neutralen Export (`downloadNeutralStarterBackupJson()` → `focus-os-neutral-starter.json`) und den 2-Stufen-gesicherten Profil-Wechsel (`Station 26`).

---

## 25b  Paket 1 – KI-Tempo, 3 Denktiefen, Stufe-1-Sechseck rechts unten, Sprach-Verwaltung & App-Werkstatt-Log

- **3-Stufen-Denktiefe (`ThinkingDepth = 'blitz' | 'standard' | 'deep'` in `types.ts`, `storage.ts`, `aiRouter.ts`, `AiAndVoiceSection.tsx`):**
  - Einheitliche Single Source of Truth in `BanditUserPreferences.defaultThinkingDepth` (Default `'standard'`, inkl. IDB & Voll-Backup v2) mit sofortiger Ref+State-Synchronisation im Begleiter (`useVoiceSession.ts`), ohne Stör-Überschreibungen durch alte `activeAiMode`/`preferredModelMode`-Reste.
  - **`⚡ Blitz`:** `gemini-2.5-flash` (Fallback `gemini-2.5-flash-lite`) mit `thinkingBudget: 0`, radikal verschlanktem Workspace-Kontext (nur Projekt-IDs, Namen, Domain, aktives Projekt & kompakte IDs) und max. 3 Chat-Turns.
  - **`💬 Standard`:** `gemini-2.5-flash` (`thinkingBudget: 512`) mit moderatem Kontext inkl. Item-IDs und ausgewogenem Timeout.
  - **`🧠 Tief`:** `gemini-2.5-pro` (sauberer Flash-Fallback bei echtem API-/Quota-Fehler 429/5xx) mit vollem Kontext.
  - Zentrale Bereich 3 nutzt primär die 3-Stufen-Denktiefe; die alte Modellwahl steckt zugeklappt unter *„Erweitert: Modell-Fallback“*.
  - Text-Antworten und Aktions-Quittungen erscheinen im Begleiter sofort nach Gemini-Antwort, während Azure-Gisela parallel non-blocking startet.
- **2,0-s-Auto-Send & Zuhör-Lock (`runtimeConfig.ts`, `voiceModeClassifier.ts`, `useVoiceSession.ts`):**
  - `SILENCE_QUICK_MS = 2000` (2,0 s), `SILENCE_DIALOG_MS = 3500`, `SILENCE_COLLECT_MS = 5500`.
  - Zuschaltbarer `listenLockEnabled` („Dauer-Ohr“) pausiert den Auto-Send-Silence-Timer, startet bei Android-`onend` sauber unter Erhalt von `accumulatedPrefixRef` nach und setzt sich nach Absenden oder Deaktivieren zurück.
- **Stufe-1-Redesign & genau ein Sechseck (`CompanionStageOne.tsx`, `CompanionComposer.tsx`, `HexThumbHub.tsx`):**
  - Sobald `VoiceModal` (Stufe 1 oder 2) offen ist, blendet sich der schwebende `HexThumbHub` aus, sodass stets genau ein Sechseck sichtbar ist (`stage1-hex-action` rechts unten in Stufe 1).
  - Tastatur-Button entfernt (direkt ansprechbares Textfeld), `⊞`, `⤢` und `✕` oben in der Kopfzeile, unten links `depth-toggle-btn` und `listen-lock-btn`. Das Sechseck rechts unten zeigt je nach Zustand Mikrofon (IDLE), Absenden (`aria-label="Jetzt absenden"`, LISTENING oder Text vorhanden), Stopp (SPEAKING / Barge-In) oder Lade-Indikator (PROCESSING). Stufe 2 (`CompanionComposer.tsx`) nutzt dieselbe 3-Stufen-Denktiefe und denselben Zuhör-Lock.
- **Sprach-/Text-Vollzugriff & App-Werkstatt-Log (`aiRouter.ts`, `App.tsx`, `storage.ts`, `SystemAndBackupSection.tsx`):**
  - Neue Aktionen `DELETE_CART_ITEM`, `CLEAR_BOUGHT_CART_ITEMS` (Sammel-Löschung mit vorheriger Bestätigung), `DELETE_TASK` (Einzellöschung mit 4s-Rückgängig / Rückfrage bei Mehrdeutigkeit), `CHECK_OFF_TASK` (repariertes Abhaken bestehender Aufgaben), `MOVE_TASK`, `UPDATE_TASK` und `LOG_APP_FEEDBACK`.
  - Separater IndexedDB-Key `STORAGE_KEYS.APP_FEEDBACK_LOG` (`AppFeedbackEntry` mit Screen, aktivem Projekt & `__BUILD_COMMIT__`, vollständig in `downloadFullBackupV2` / `importFullBackupV2` eingebunden) sowie zugeklappter Bereich *„App-Werkstatt & Bug-Log“* in Zentrale Bereich 5 inkl. Markdown-Export (`Report als Markdown kopieren`) & `Erledigte leeren` (`Station 27`).

---

## 25c  Paket 2 – Entschlackung, App-Deck, Projekt-Zahnrad, Belegscanner & Auto-Chat-Foto-Vision

- **Akku-Anzeige rückstandsfrei entfernt (`TasksView.tsx`, `FocusAndSmartphoneSection.tsx`, `adhsDriveEngine.ts`, `types.ts`, `storage.ts`):**
  - Akku-/Energie-Filterleiste, Akku-Chips in Aufgabenformularen und `toggle-energy-planner` aus dem UI entfernt (`TaskItem.energyLevel?` bleibt rein optional abwärtskompatibel für Alt-Backups). `TasksNowStage` und die Schweinehund-Markierung bleiben aktiv.
- **Projektübergreifendes App-Deck (`AppDeckView.tsx`, `AppFeedbackWorkshopPanel.tsx`, `NavigationDrawer.tsx`, `FrontWorkspace.tsx`, `App.tsx`):**
  - Alte 3er-Schnellleiste durch genau einen ruhigen Eintrag **`Apps`** (`drawer-apps-btn`) ersetzt; App-Deck zeigt 2-spaltige Karten (`Einkaufswagen`, `Beleg- & Rechnungsscanner`, `Deep Research`, `App-Werkstatt` synchron zu Zentrale Bereich 5, `Vorarbeiter-Posteingang`, sowie `Smart Home` strikt nach geschlossener Schublade nur bei Aktivierung).
  - Lokaler Schnellpfad in `App.tsx` für Sprach-/Textbefehle wie *„Öffne Einkauf“*, *„Öffne Belegscanner“* und *„Öffne Apps“*.
- **Projekt-Zahnrad & geteilte Einstellungen (`ProjectSettingsSheet.tsx`, `FrontHeader.tsx`, `ProjectsSection.tsx`):**
  - Zahnrad (`project-settings-btn`) im geöffneten Projektkopf öffnet `ProjectSettingsSheet` über gemeinsame `ProjectSettingsFields` ohne Logik-Duplikat zu Zentrale Bereich 1 (`COLOR_PRESETS`, Logo, Lebenszyklus, Domain, `enabledTabs`, `overviewEnabled`, `enabledPlugins`, JSON-Export & Archiv).
- **Entschlackter Belegscanner, Vision-API-Hardening & Auto-Chat-Foto-Vision (`ReceiptScanView.tsx`, `deepResearchAndScanner.ts`, `visionCapture.ts`, `aiRouter.ts`, `useVoiceSession.ts`, `CompanionMessageItem.tsx`):**
  - 2-Wege-Umschalter und manuelle Kategorie-Chips aus `ReceiptScanView.tsx` entfernt; prominentes Upload-Feld oben, letzter Scan direkt darunter, Steuerberater-CSV-Paket & Beleg-Historie zugeklappt unter `receipt-tax-accordion`.
  - Gemini-Vision & Deep-Research einheitlich auf `gemini-2.5-flash` / `gemini-2.5-pro` mit `>= 45 s` AbortController-Timeout, Online-Prüfung, bereinigtem JSON-Parser (`parseGeminiJsonResponse`) und erweiterter Canvas-Komprimierung (`<= 1400 px`, Payloadsicherung) umgestellt.
  - Chat-Begleiter klassifiziert Foto-Uploads automatisch (`receipt` | `nameplate` | `sketch` | `site_photo` | `general`) via `analyzeChatPhotoAutoWithGemini` mit strukturierten Daten und 1-Tipp-Buttons; **DATEV-Schutzregel**: erkannte Belege werden erst nach Klick auf *„Als Beleg in Belegscanner speichern“* in `SCANNED_RECEIPTS` abgelegt (`Station 28`).

---

## 25d  Paket 3 – Einkaufsliste-Löschen, Bestandsverwaltung (Sprache ↔ Excel-CSV), Betriebs-Modi, Ruhezeit & Begleiter-Regeln

- **Einkaufsliste-Löschen & Sammel-Aufräumen (`CartView.tsx`, `FrontWorkspace.tsx`, `App.tsx`), inzwischen neu gebaut, siehe Abschnitt „Einkauf“:**
  - Ruhiger Einzel-Löschen-Button (`cart-delete-item-btn`, `min-h-[44px] min-w-[44px]`) direkt an jeder Einkaufsposition in `CartView` & `FloatingCartOverlay` inkl. 4-Sekunden-Rückgängig-Leiste (`z-[47]`).
  - Bedingte Sammel-Aktion **`Erledigte entfernen (N)`** (`cart-clear-bought-btn`) mit inline 2-Schritt-Bestätigung (*„N erledigte Artikel endgültig entfernen?“*) und atomarer 4s-Wiederherstellung.
- **Bestandsverwaltung mit Sprache ↔ Excel-CSV-Roundtrip (`types.ts`, `storage.ts`, `src/services/inventoryManager.ts`, `src/core/front/InventoryView.tsx`, `AppDeckView.tsx`, `aiRouter.ts`):**
  - Neues `InventoryItem`-Datenmodell in IndexedDB (`STORAGE_KEYS.INVENTORY_ITEMS`, lückenlos in `downloadFullBackupV2` & `importFullBackupV2`).
  - Reines Modul `inventoryManager.ts` für deutschen Excel-CSV-Export (`UTF-8-BOM`, `;`, Dezimalkomma, Spalten `Artikel;Menge;Einheit;Mindestbestand;Projekt;Kategorie;Notiz;ID`), verlustfreien Re-Import/Merge (`parseInventoryCsvImport` inkl. `windows-1252`-Fallback) sowie `upsertInventoryByName` (`set` / `delta`, Clamp `>= 0`).
  - Neue App-Deck-Kachel `Bestandsverwaltung` (`appdeck-tile-inventory`) mit `InventoryView` (Projekt-Filter, Suche, `-`/`+`-Stepper, Honig-Gold-Badge `Nachbestellen` + 1-Tipp `Auf Einkauf`, CSV-Export/-Import) sowie Sprach-Aktionen `UPSERT_INVENTORY_ITEM` & `DELETE_INVENTORY_ITEM`.
- **Betriebs-Modi, Ruhezeit-Timer & selbst-anpassbare Begleiter-Regeln (`NavigationDrawer.tsx`, `useReminderEngine.ts`, `brandConfig.ts`, `aiRouter.ts`, `CompanionStageOne.tsx`, `CompanionChatSheet.tsx`, `AiAndVoiceSection.tsx`):**
  - „Schubs mich“ und „Feierabend“ (`drawer-mode-switcher`) im Seitenmenü inkl. Ruhezeit-Auswahl (`10 Std. Ruhe`, `Bis morgen 07:00`, `Ruhe beenden`, Mono-Anzeige in `#E5A93C`) bei aktivem Feierabend.
  - `useReminderEngine.ts` unterdrückt während `Date.now() < Date.parse(quietUntilIso)` konsequent alle Erinnerungen, Push-Meldungen und Schultertipp-Eskalationen und setzt abgelaufene Ruhezeiten sauber zurück.
  - Lockerer, warmherziger Feierabend-Charakterwechsel mit A/B/C-Tagesabschluss (über Seitenleiste, Sprache und optionale `feierabendAutoTime`) sowie persistente `STORAGE_KEYS.COMPANION_RULES` (inkl. Voll-Backup v2, Prompt-Injektion `PERSÖNLICHE BEGLEITER-REGELN DES NUTZERS`, Sprach-Aktionen `SET_COMPANION_MODE` / `SAVE_COMPANION_RULE` / `DELETE_COMPANION_RULE` und zugeklapptem Akkordeon `companion-rules-accordion` in Zentrale Bereich 3; `Station 29`).

- **25e. Paket 4.1 – Offline-Wochenplan (Mo–So), Auto-Modus/Ruhezeit & `.ics`-Serienexport:**
  - **Datenmodell & IDB-Persistenz (`types.ts`, `storage.ts`):** `WeekdayId` (`mon`–`sun`), `WeeklyPlanBlock` in `STORAGE_KEYS.WEEKLY_PLAN_BLOCKS` (`loadWeeklyPlanBlocks()` / `saveWeeklyPlanBlocks()`), lückenlos in `downloadFullBackupV2` und `importFullBackupV2`, sowie abwärtskompatibles `BanditUserPreferences.weeklyPlanAutoModeEnabled` (Default: `false`).
  - **Reines Logikmodul (`services/weeklyPlanManager.ts`):** Wochentags-Mapping (`Mo`–`So`), Über-Mitternacht-fähige Erkennung `getActiveWeeklyBlock()`, Tagesfilterung, kompakte Kontext-Zusammenfassung sowie RFC-5545-`.ics`-Generator (`exportWeeklyPlanToIcs` / `downloadWeeklyPlanIcs` mit `RRULE:FREQ=WEEKLY;BYDAY=...`).
  - **App-Deck & Seitenmenü (`WeeklyPlanView.tsx`, `AppDeckView.tsx`, `NavigationDrawer.tsx`, `AiAndVoiceSection.tsx`, `App.tsx`):** Neue App-Deck-Kachel (`appdeck-tile-weekly-plan`), Tag-Filter (`Mo`–`So` / `Alle`), progressives Block-Formular mit optionaler Projekt-, Modus- und Ruhezeit-Kopplung; optionaler Schalter `toggle-weekly-plan-auto-mode` in Zentrale Bereich 3 (respektiert manuelle Nutzerwechsel innerhalb desselben Blocks über `lastAppliedBlockKeyRef`); dezenter 1-Zeiler im Drawer (`drawer-active-weekly-block`) sowie Sprachaktionen `UPSERT_WEEKLY_BLOCK` / `DELETE_WEEKLY_BLOCK` und Navigation *„Öffne Wochenplan“* (`Station 30`).

- **25f. Paket 4.2 – 2-Wege-Google-Kalender-Anbindung (Browser-OAuth2 ohne Server):**
  - **Datenmodell & Cache (`types.ts`, `storage.ts`):** `GoogleCalendarEventItem`, `GoogleCalendarCacheState` in `STORAGE_KEYS.GOOGLE_CALENDAR_CACHE` (`loadGoogleCalendarCache()` / `saveGoogleCalendarCache()`, lückenlos in `downloadFullBackupV2` und `importFullBackupV2`) sowie abwärtskompatible `BanditUserPreferences` (`googleCalendarSyncEnabled` Default `false`, `googleCalendarClientId`, `googleCalendarId` Default `'primary'`).
  - **Schlankes OAuth2- & Calendar-v3-Modul (`services/googleCalendarBridge.ts`):** Lädt `accounts.google.com/gsi/client` erst bei Bedarf per Script-Tag (ohne `gapi`-npm-Ballast, Bundle bleibt weit unter 900 KB), hält Token + Ablaufzeit in `sessionStorage` + Memory (`https://www.googleapis.com/auth/calendar.events`), liest Termine für heute..+14 Tage (`fetchUpcomingGoogleEvents`), legt Termine an/aktualisiert sie dublettenfrei über `banditBlockId` (`createOrUpdateGoogleCalendarEvent`, `syncWeeklyPlanToGoogleCalendar`) und formatiert die nächsten 7 Tage kompakt (`formatGoogleEventsCompactSummary`).
  - **Zentrale, Wochenplan & Gisela (`AutomationSection.tsx`, `WeeklyPlanView.tsx`, `aiRouter.ts`, `App.tsx`):** Geschlossene Schublade in Zentrale Bereich 4 (`toggle-google-calendar-sync`, Client-ID, Kalender-ID, 3-Schritte-Origin-Hilfe mit Kopierbutton, Verbinden/Sync/Trennen); `In Google Kalender schreiben` und zugeklapptes Termine-Akkordeon im Wochenplan; Kontext-Injektion in `aiRouter.ts` (nur `standard`/`deep`) und Sprach-Aktion `CREATE_GOOGLE_CALENDAR_EVENT` (`Station 31`).

- **25g. Post-Paket-4.2 Hardening, Lazy-Loading & Altlasten-Bereinigung:**
  - **Code-Splitting (`App.tsx`, `FrontWorkspace.tsx`, `AppDeckView.tsx`, `front/index.ts`):** `BackofficeWorkspace`, `DeepResearchAndAuditModal`, `SchubsView`, `Flip7CoverView`, `ReceiptScanView`, `DeepResearchView`, `InventoryView`, `WeeklyPlanView` und `ProjectSettingsSheet` laden erst bei Bedarf via `React.lazy` + `<Suspense>` (mit `#111317`-Fallback ohne Layout-Sprung); der Entry-Chunk `index-*.js` bleibt strikt **`<= 450 KB`**.
  - **Timer-, Modus- & Matching-Hardening (`aiRouter.ts`, `App.tsx`, `useReminderEngine.ts`, `WeeklyPlanView.tsx`, `azureSpeech.ts`, `storage.ts`):** Kompakte `id: Titel`-Liste (max. 36 Zeichen / 12 Einträge) für `blitz` + Open-Item-Priorität in `findBestItemMatch`; persistierter Tages-Marker `banditos_auto_feierabend_date` verhindert Re-Trigger von `feierabendAutoTime`; `applyActiveWeeklyBlock` respektiert längere manuelle `quietUntilIso` (`Math.max`); `useReminderEngine` bereinigt abgelaufenes `quietUntilIso` auch bei deaktivierten Erinnerungen, leert die Queue bei `isWithinQuietHours` unabhängig von `shoulderTapEnabled` und verhindert Doppel-Scans direkt nach `onMarkFired`; reaktivierter `preferredModelMode`-Fallback (`ALWAYS_PRO`/`ALWAYS_FLASH`/`SMART_PRO`), Google-Kalender-Offline-Differenzierung ohne Login-Reset, bereinigte Cache-Instanzen nach `PATCH`, 60s-Token-Expiry-Sync, `photoPins`-Restore & Dossier-/Beleg-Normalisierung beim Backup-v2-Import sowie Audio-Watchdog/Fehler-Cleanup in `testGiselaVoice` (`Station 32`).
  - **Altlasten & BYOK:** Verwaiste `visionCapture.ts`-/IDB-Vision-Reste, ungenutzte Exports und doppelter `formatIcsLocalDateTime`-Code über `exportBridge.ts` bereinigt; neutraler CSV-Dateiname `event-abrechnungen-*.csv`.

- **25h. UI/UX-Runde 2 – Paket 1 (Akut-Fixes, Privat-Projektfarbe, Modul-Schalter, App-Werkstatt & Android-Zurück):**
  - **`DELETE_WEEKLY_BLOCK`- & Gemini-4-Hardening (`aiRouter.ts`, `weeklyPlanManager.ts`, `App.tsx`):** `WOCHENPLAN`-Kontext im System-Prompt übergibt zu jedem Block eindeutig `[id: ...]`; `DELETE_WEEKLY_BLOCK` besitzt einen strengeren Trigger-Schutz gegen allgemeine Gespräche über das Wort „Löschen“ oder App-Bugs; `deleteWeeklyBlock()` matcht primär über `blockId`/`id` sowie fehlertolerant über normalisierten Wochentag, Zeitfenster und Titel-/Notiz-Tokens; fehlgeschlagene Treffer überschreiben bestehendes `spokenFeedback` der KI nicht mehr. `fetchAvailableGeminiModels()` und `buildModelCandidateList()` unterstützen `gemini-4-*`-Direktmodelle ohne ungetestete Hardcode-Defaults.
  - **Privat-Farb-Auflösung & Modul-Verdrahtung (`brandConfig.ts`, `App.tsx`, `FrontWorkspace.tsx`, `HexThumbHub.tsx`, `NavigationDrawer.tsx`, `ProjectSettingsSheet.tsx`, `ProjectsSection.tsx`):** Gemeinsame `resolveProjectThemeColors()`-Auflösung nutzt projektübergreifend (`business` & `private`) die eigene gespeicherte Projektfarbe für Sechseck-Außenring, Glow, Kopfzeile und Seitenmenü (Domain-Violett nur noch als Fallback ohne Projektfarbe). In den Projekt-Einstellungen fallen die Klammer-Zusätze (`Dauerbegleiter` / `Einzelprojekt`) sowie der redundante projektbezogene `Einkauf`-Schalter weg; `Tasks`, `Wissen` und `Extras` steuern die sichtbaren Bereiche inklusive automatischem Tab-Fallback und IDB-Persistenz reaktiv (`Station 33`).
  - **App-Werkstatt, Erledigt-Haken & Android-Zurücktaste (`AppFeedbackWorkshopPanel.tsx`, `TasksNowStage.tsx`, `hooks/useAndroidBackHandler.ts`):** App-Werkstatt auf eine zentrale Sammelliste ohne lose Kategorie-Buttons verschlankt (offene Einträge oben, erledigte durchgestrichen und abgetrennt mit `min-h-[44px]`-Abhak-Button); redundante Doppel-Haken in `TasksNowStage` bereinigt; `useAndroidBackHandler` schließt Overlays, Seitenmenü, Begleiter, Projekt-Einstellungen, Zentrale und App-Deck per `pushState`/`popstate` sauber schichtweise vor App-Austritt (unter Wahrung bestehender URL-Parameter).

- **25i. UI/UX-Runde 2 – Paket 2 (Neue 5-Farben-Design-Charta, Neptune-System-Audit, Salbei-Schalter, Visueller Projekt-Farbkreis & Typografie):**
  - **Design-Charta & Tokens (`designTokens.ts`, `types.ts`, `index.css`, `scripts/self-check.mjs`):** Einführung der ruhigen Schiefer-Anthrazit-Bühne (`#14171D` / `#1C2028` / `#252A34`), Montana BLACK Neptune (`#0F4C5C` / `#163A44` / `#3B8B9E`) als Systemfarbe, exklusives Begleiter-Petrol (`#14B8A6` / `#2DD4BF`) ausschließlich für KI/Mikrofon/Vorarbeiter, Salbei-Grün (`#2E9E6B`) vs. Schiefer-Grau (`#2C3340`) für alle An/Aus-Schalter sowie gezieltes Signal-Rot (`#EF4444`) für Notifications, Warnungen und Löschen (unter Beibehaltung des Überfälligkeits-Schuld-Verbots in `self-check.mjs`).
  - **Petrol-Audit, Entkopplung & Schalter-Einheitlichkeit (`ZentralePrimitives.tsx`, `BackofficeWorkspace.tsx`, `ProjectsSection.tsx`, `FocusAndSmartphoneSection.tsx`, `AiAndVoiceSection.tsx`, `AutomationSection.tsx`, `SystemAndBackupSection.tsx`, `CloudSyncPanel.tsx`, `NavigationDrawer.tsx`, `FrontHeader.tsx`, `AppDeckView.tsx`, `HexThumbHub.tsx`, `RaccoonAvatar.tsx`, `TasksView.tsx`, `KnowledgeView.tsx`, `InventoryView.tsx`, `WeeklyPlanView.tsx`, `ByokOnboardingModal.tsx`):** Entfernen von Begleiter-Petrol aus Nicht-KI-Buttons/Icons/Logo-Rahmen zugunsten von Neptune, Entkopplung der Zentrale & App-Deck von Projektfarben, einheitliche Salbei-Grün/Schiefer-Grau-Schalter ohne Gelb/Petrol-Mischmasch sowie `rounded-2xl`-Kacheleinheitlichkeit.
  - **Visueller Projekt-Farbkreis & Typografie-Schärfung (`ProjectColorPicker.tsx`, `brandConfig.ts`, `ProjectSettingsSheet.tsx`, `TasksNowStage.tsx`, `TasksView.tsx`, `AppDeckView.tsx`):** Touch-fähige HSL-Farbscheibe mit Helligkeitsregler, 14 Schnellauswahl-Farben und Live-Vorschau inkl. automatisch abgeleiteten Untergruppen-/Kontrasttönen (`deriveProjectColorVariants`) in `ProjectSettingsSheet` und Zentrale Bereich 1; größere Aufgaben-/Kachel-Überschriften vor kompakteren Icons (`Station 34`).
- **25j. UI/UX-Runde 2 – Paket 3 (Zentraler Homescreen, Kaltstart-Impuls, Header-Entschlackung, Vorarbeiter-Overlay, Seitenleisten-Ordnung, Vorbühne & Entdoppelter Einkaufswagen):**
  - **Homescreen & Kaltstart-Impuls (`HomeScreenView.tsx`, `MiniAppGrid.tsx`, `AppDeckView.tsx`, `App.tsx`, `index.css`):** Zentraler Homescreen als Start-Base mit `BRAND_CONFIG.appName`-Kopf in Neptune, großzügigen Arbeit-/Privat-Projektkacheln und geteilten Mini-App-Kacheln (`MiniAppGrid`, konsistent mit `AppDeckView.tsx`) bei weiterhin erreichbarem `HexThumbHub`; einmaliger nicht-blockierender Kaltstart-Impuls (`.nf-cold-start-emblem`, ~390 ms, per `sessionStorage` gegen Wiederholung geschützt, respektiert `prefers-reduced-motion`, `organicMotion === false`, `?mode=cover` und Shortcut-/Share-URLs); Android-Zurück kehrt sauber aus Overlays/Mini-Apps/Projektbühne zum Homescreen zurück.
  - **Schlanker Header & Kompakter Vorarbeiter-Button (`FrontHeader.tsx`, `FrontWorkspace.tsx`, `ForemanInboxCard.tsx`):** Projekt-Header auf linksseitiges Logo (öffnet Seitenleiste), kontraststarken Projektnamen sowie maximal zwei Kontrollen rechts reduziert: kompakter Begleiter-Petrol-Vorarbeiter-Button mit Signal-Rot-Badge (öffnet `ForemanInboxCard` ruhig als Overlay statt permanenter Bühnenleiste) und zentrales `⋮`-Menü (`Projekt-Einstellungen`, `Checkliste zurücksetzen`, `Suchen / Filtern`, `+ Neue Aufgabe`).
  - **Seitenleiste, Vorbühne & Einkaufswagen (`NavigationDrawer.tsx`, `TasksNowStage.tsx`, `CartView.tsx`, `FloatingCartOverlay.tsx`):** Seitenleiste ohne Überbeschriftungen mit klarem Homescreen-Sprung und fixer Reihenfolge (`Projekte` → `Apps` → `Schubs mich` / `Feierabend` inkl. Ruhezeit-Timer ohne `Werkstatt`-Knopf → `Zentrale`); Vorbühne ohne „Jetzt im Fokus“-Etikett mit großem Aufgabentitel, gegliederter Beschreibung und reinem Salbei-Haken-Button; Einkaufswagen auf genau eine Dropdown-Wahl + kompaktes Filter-/Such-Icon sowie `Erledigte entfernen` im `⋮`-Menü mit einheitlichen `rounded-2xl`-Radien verschlankt (`Station 35`).
- **25k. UI/UX-Runde 2 – Paket 4 (Finale: Begleiter Stufe 1/2 Vereinheitlichung, Echtes Sechseck-Atmen & 2-s-Halten, Strukturierte Sprachnotizen + Zeitstempel & Chat-Verdichtung):**
  - **Begleiter Stufe 1/2 (`CompanionStageOne.tsx`, `CompanionChatSheet.tsx`, `CompanionComposer.tsx`, `CompanionDepthDropdown.tsx`, `VoiceModal.tsx`, `useVoiceSession.ts`):** Projekt-Label aus beiden Köpfen entfernt; doppelte Transkript-Leiste in Stufe 1 durch eine einzige auto-scrollende Eingabe-/Transkriptzeile ersetzt; kein ungewolltes Auto-Vollbild beim Absenden aus Stufe 1; Bestätigungskachel von oben (`companion-action-tile`) mit **`Rückgängig`** und **`Öffnen`**; einheitlicher Stumm-Button (`companion-mute-toggle`), platzsparendes Denktiefe-Dropdown (`Blitz` / `Standard` / `Nachdenken`), reines Schloss-Icon (`companion-listen-lock-btn`) ohne sperrige „Dauer“-Beschriftung, feine `#2DD4BF`-Rand-Abbaulinie sowie in beiden Stufen dasselbe Sechseck für Mikrofon/Senden (`CompanionHexButton.tsx`; beim Zuhören vollflächig `#2DD4BF` mit Schallwellen).
  - **Sechseck-Kontur, Organisches Atmen & 2-s-Halten (`HexThumbHub.tsx`, `index.css`, `App.tsx`):** Quadratische `rounded-2xl`-Schimmer/Box-Shadows entfernt; Kontur, Klick-/Wellenpulse (`nf-hex-wave-ring`, `nf-hex-breathe`) und Begleiter-Petrol-Leuchten liegen strikt auf der exakten SVG-Hexagon-Geometrie (Außenring = Projektfarbe, Inneres/Mikro = Begleiter-Petrol); 1,6–2 s Gedrückthalten startet direkt den Dauer-Aufnahmemodus (`initialListenLock`), während Wisch-nach-oben und `⊞` den Schnell-Fächer öffnen.
  - **KI-Flows, Zeitstempel & Chat-Verdichtung (`types.ts`, `storage.ts`, `aiRouter.ts`, `TasksView.tsx`, `KnowledgeView.tsx`, `App.tsx`):** Schlanker `blitz`-Kontext, sofortige Gedankensprung-Erfassung und gegliederte Sinnabschnitte bei längeren Sprachnotizen; abwärtskompatible Felder `capturedAt` + `captureContext` (inkl. Full-Backup v2) sowie ausführliche mehrzeilige Anzeige auf aufgeklappten Tasks- und Wissenskarten; intelligente Funktion **`Verdichten & neu beginnen`** im Drei-Punkte-Menü (`distillCompanionChat`, inklusive Offline-Fallback) sichert längere Chats strukturiert ins Projekt-Wissen statt blind zu löschen (`Station 36`). UI/UX-Runde 2 (Pakete 1–4) vollständig abgeschlossen.

- **25l. Audit-Aufräum-Ticket 1 & Automatische Live-Übergabe (`npm run handoff`):**
  - **Kritische Bugs (`A-01` bis `A-04`):** Zuverlässiges Nicht-gefunden-Feedback bei `DELETE_WEEKLY_BLOCK` (ohne normale Chat-Antworten zu verschlucken); `distillAndResetChat` / `saveChatAsProjectKnowledge` leeren/bestätigen erst nach echtem Speichererfolg (`boolean | Promise<boolean>`); `useVoiceSession` setzt `transcript` und `attachment` beim Schließen zurück; `importFullBackupV2` aktualisiert `aiVoiceSettingsRef`, validiert `selectedProjectId`, synct `aiChat`/`blueprints` über das Event `'bandit:backup-restored'`, und `downloadFullBackupV2` exportiert beim Neutral-Profil ohne eigenen Katalog ein leeres `[]`.
  - **Logik, Navigation & Design-Konsistenz (`B-01` bis `B-09`):** `activeDomain`-Sync beim Ändern der Projekt-Domain; Vorrang von `project.accentColor` vor Legacy-`customAccentColor` in `resolveProjectThemeColors()` inkl. Angleichung der Front-/Hook-Direktleser; `FloatingCartOverlay.onOpenSettings` schließt sich vor Öffnen der Zentrale; `handleJumpToAction` und `HexThumbHub` (`cartOpenMode === 'tab'`) nutzen App-Deck/`appDeckOrigin` statt versteckter Projekt-Tabs; Unmount-Timer-Cleanup & Hold-Sperre bei aktivem Begleiter sowie `voiceLatchOnOpen`-Reset; Post-Settle-Resync in `useAndroidBackHandler` & `audioGuideOpen`-Reset über `openBackoffice()`; Domain-Auswahl und vollständige Pflichtfelder im „Neues Projekt“-Modal; lückenlose `capturedAt`/`captureContext`-Felder, `targetProjectName`-Update bei `handleMoveAiAction` und Guard-Toast vor Tab-Toggle; Vorrang von explizitem `'standard'` in `resolveEffectiveThinkingDepth()` sowie Neptune (`#163A44`/`#3B8B9E`) statt `purple-*` bei „Nachdenken/Tief“ (`Station 37`).
  - **Auto-Handoff (`scripts/generate-handoff.mjs` → `docs/HANDOFF_LIVE.md`):** Über `"handoff": "node scripts/generate-handoff.mjs"` in `package.json` erzeugt ein rein lesendes Node-ESM-Skript automatisch eine kompakte 1-Seiten-Standortbestimmung mit Git-Stand, Modul-Anzahlen, Bundle-Chunks, `STORAGE_KEYS`, `BanditUserPreferences`-Zähler, KI-Router-Inventar und Playwright-Stationszahl.

- **25m. Audit-Aufräum-Ticket 2 – Design-Charta-Restpolishing, Dead-Code-Hygiene, BYOK-Neutralisierung & 4 neue Wächter (`C-01` bis `C-03`):**
  - **Design-Charta-Restpolishing (`B-10` bis `B-12`):** Vollständige Ablösung verbliebener Alt-Canvas-/Karten-Hexcodes (`#111317`, `#191C22`, `#181A1B`, `#0E1011`, `#22262F`/`#222630`, `#2E3440`/`#2F3542`, `#0B0D11`) durch Schiefer-Anthrazit (`#14171D`/`#1C2028`/`#252A34`/`#2C3340`) über `ReceiptScanView`, `DeepResearchView`, Begleiter, Zentrale, `Flip7CoverView`, `OfflineAudioBufferBar`, `App.tsx` und alle 5 Plugins (`src/plugins/*.tsx`); Verdrängung von Begleiter-Petrol (`#14B8A6`/`teal-*`/`emerald-*`/`amber-*`) auf Nicht-KI-UI durch Neptune (`#0F4C5C`/`#3B8B9E`), Salbei-Grün (`#2E9E6B`/`#34D399`) und Honig-Gold (`#E5A93C`), ergänzt um `resolveProjectThemeColors()` in `ReceiptScanView` & `DeepResearchView`; durchgehende `min-h-[44px]`-Touch-Ziele, `rounded-2xl`-Kartenradien und echtes `@keyframes fadeIn` in `tailwind.config.js` (inkl. `prefers-reduced-motion` / `data-organic-motion="off"` in `src/index.css`) (`Station 38`).
  - **Altlasten & Dead Code (`C-01` bis `C-02`):** Verwaiste `VISION_CAPTURES` / `VisionCaptureItem` / `generalVisionEnabled`-Reste aus `types.ts`, `storage.ts` und `ReceiptScanView.tsx` entfernt (unter Erhalt der aktiven Chat-Foto-Auto-Vision in `visionCapture.ts` und voller Backup-v2-Abwärtskompatibilität); doppeltes `getTtsEnabled`/`setTtsEnabled` in `aiRouter.ts` auf Single Source in `storage.ts` konsolidiert; toten `nexusflow_gemini_api_key`-Check, ungenutzte `useVoiceSession`-Props/Handler (`companionMode`, `onAskQuestion`, `showStage1TextInput`, `handleToggleStage1TextInput`, `handleCycleThinkingDepth`, `handleToggleAiMode`), ungenutztes `tone` in `ZentralePrimitives.tsx` sowie ungenutztes `normalizeProject` entfernt.
  - **BYOK-Neutralisierung & 4 neue `self-check.mjs`-Dauer-Guards (`C-03`):** Profilfähiger `exportPrefix` (`'banditos'`/`'focusos'`) und `companionName` (`'Gisela'`/`'Begleiter'`) über `BRAND_CONFIG` / `getActiveBrandMeta()` / `getActiveExportPrefix()` für alle CSV-/ICS-/Chat-Exporte und Begleiter-Texte, neutrales `index.html`, `VITE_STARTER_PROFILE=neutral`-Guard im PWA-Manifest (`vite.config.ts`) sowie Ersatz hardcoded Gastro-Strings (`"Salami Piccante"`, `backwaren`-Regex); 4 neue Wächter in `scripts/self-check.mjs`: erweiterter case-insensitiver BYOK-Scan (`4-BYOK-Ext`), `BanditUserPreferences`-Boolean-UI-Parität (`4c-PrefsParity`), Alt-Canvas-Hex-Verbot (`6b-OldHex`) und Begleiter-Petrol-Exklusivität (`6c-Petrol`).

---

## 26  Verpflichtendes Selbst-Check-Protokoll vor jedem Commit

Vor jedem Commit und Push laufen in `nexusflow-pwa` automatisch über `npm run verify` (`scripts/self-check.mjs`) **die folgenden harten Prüfregeln**, ergänzt um die manuelle Diff-Sichtprüfung:

| # | Regel | Modus | Zweck |
|---|---|---|---|
| 1 | Kein doppeltes `BanditUserPreferences`-Interface + Prefs-Schema-Sync | Pre-Build | Single Source of Truth in `src/types.ts`; jedes Feld in `DEFAULT_USER_PREFS` und `normalizeUserPrefs` gepflegt |
| 2 | Voll-Backup-v2-Vollständigkeit | Pre-Build | Jeder Key in `STORAGE_KEYS` (außer Snapshot-Hauptkey `STATE` und flüchtigem `FIRED_REMINDERS`) muss in `downloadFullBackupV2` **und** `importFullBackupV2` abgedeckt sein |
| 3 | Keine hardcoded Projekt-IDs | Pre-Build | `'proj-foodtruck'` / `'proj-baeckerei'` ausschließlich in `brandConfig.ts`, `pizzaBanditTsaSeed.ts`, `neutralStarterSeed.ts` und der Migrations-Funktion von `storage.ts` |
| 4 | Erweiterter case-insensitiver BYOK- & Akku-Wächter | Pre-Build | Verhindert `pizza-bandit`, `BANDIT.OS`, `Brotopie`, `Wakenitz`, `Bäckerei`/`baeckerei`, `banditos`, `gisela` außerhalb der dokumentierten Allowlist (inkl. `index.html` & `vite.config.ts`) sowie Akku-Regressions-Treffer |
| 4b/c | Prefs-Schema-Sync & Boolean-UI-Parität | Pre-Build | Alle `BanditUserPreferences`-Felder in `DEFAULT_USER_PREFS`/`normalizeUserPrefs`; jeder Boolean-Schalter hat sichtbaren Toggle unter `src/core/backoffice/` (oder Allowlist `onboardingCompleted`) |
| 5 | Design-DNA-Wächter (Fonts < 12 px) | Pre-Build | Verbietet `text-[8px]` bis `text-[11px]` in `src/` |
| 6 | Signal-Rot-Wächter | Pre-Build | Erlaubt `#EF4444`/`red-*` bei Notification/Warnung/Löschen und verbietet Überfälligkeits-/Schuld-Alarm-Badges |
| 6b | Alt-Canvas/Surface-Hex-Wächter | Pre-Build | Verbietet alte Dark-Hexcodes `#111317`, `#191C22`, `#181A1B`, `#0E1011` außerhalb SVG-Artwork-Allowlist |
| 6c | Begleiter-Petrol-Wächter | Pre-Build | Schützt `#14B8A6`, `#2DD4BF`, `#0D9488`, `#0A9396` exklusiv für erlaubte KI-/Begleiter-/Vorarbeiter-Module |
| 7 | Repo-Hygiene | Pre-Build | Verhindert versehentliche Commit-, Merge- oder Output-Hilfsdateien (`commit*.txt`, `merge*.txt`, `output.txt`) |
| 8 | Lazy-Loading & `ObjectURL`-Hygiene | Pre-Build | Prüft `React.lazy` für `BackofficeWorkspace` und Paarigkeit von `URL.createObjectURL(` / `URL.revokeObjectURL(` |
| 9 | Chunk-Größen-Wächter (`--dist`) | Post-Build | Garantiert Entry-Chunk `index-*.js` **<= 450 KB** und alle `.js`-Chunks < **900 KB** (Schutz vor der 1-MiB-Grenze unter Windows-`esbuild`) |

**Manuelle Diff-Pflichtprüfung vor Commit (`git diff`):**
1. **Prinzip der geschlossenen Schublade:** Jede deaktivierte Option blendet zugehörige Detail-UI vollständig aus und stoppt Hintergrund-Timer/-Effekte.
2. **Bühnen-Kollisions-Check (390 × 844 px):** Keine Z-Index-Überdeckungen oder vertikalen Quetschungen zwischen Vorbühne, Begleiter, Fächer, und Erinnerungs-Banner.
