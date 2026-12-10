# BANDIT.OS Funktionsumfang – Status Ist & Ausmist-Vorlage

## Abschnitt 1: Vorlese-Überblick (Zum Nebenbei-Anhören)

Bandit OS ist aktuell als persönliche Schaltzentrale für Arbeit und Privatleben aufgebaut. Alle Daten liegen lokal im Browser auf dem Gerät und können bei Bedarf über eine eigene Cloud-Adresse zwischen Smartphone und Computer abgeglichen werden. Auf der sichtbaren Startbühne wählst du über das Seitenmenü oder den runden Sechskant unten ein Projekt aus dem Arbeitsbereich oder dem Privatbereich. Aktuell sind fünf feste Startprojekte angelegt, nämlich der Pizza-Foodtruck, die Backstube, Smart Home, Gewohnheiten sowie Finanzen und Alltag, ergänzt durch eine Gesamt-Übersicht über alle Bereiche.

Innerhalb eines Projekts gibt es vier Hauptreiter auf der Bühne. Der erste Reiter enthält die Aufgabenliste mit Prioritäten, Zeitschätzungen, Tagesblöcken, Unterpunkten und einer Änderungs-Chronologie. Darüber lässt sich optional eine schmale Jetzt-Vorbühne einschalten, und im Vollbild hilft der Ein-Fokus-Modus inklusive schuldfreiem Antriebs-Würfel gegen Aufschieberitis. Der zweite Reiter ist der Einkaufswagen mit integriertem Beschaffungs-Check, der sich wahlweise auch als schwebendes Fenster öffnen lässt. Der dritte Reiter sammelt Wissen, Schritt-für-Schritt-Abläufe mit einzelnem Vorlesemodus und allgemeine Projektinfos. Im vierten Reiter liegen projektspezifische Extras und Werkzeuge.

Zu diesen Werkzeugen gehören auf der Gastronomie-Seite ein Live-Verkaufszähler für Pizza-Events samt Feuerwehrauto-Trinkgeldfonds, ein Besucher- und Teigballen-Rechner für Mehl, Wasser, Sugo, Käse und Euroboxen sowie ein Ein-Klick-Hygiene-Protokoll mit Temperaturwerten und Tabellen-Nachweis. Außerdem stecken zwei spezialisierte Kamera- und Prüfmodule in der App: erstens der Belegscanner für Kassenbons und Rechnungen mit eingebautem Vorarbeiter für Mehrwertsteuer- und Duplikatprüfung sowie Buchhaltungs-Export und einer zusätzlichen Foto-Analyse für Typenschilder, Skizzen und Baustellenfotos; zweitens die Tiefenrecherche für deutsche Normen und Vorschriften, flankiert von einem stillen Mitdenker für Widersprüche und einem Hintergrund-Autopiloten. Smart-Home-Schalter lassen sich bei Aktivierung direkt im Extras-Reiter bedienen.

Das Herzstück im Alltag ist der schwebende Sprachbegleiter mit der Stimme Gisela. Ein Antippen auf den Sechskant startet die Spracheingabe mit automatischer Pausen-Erkennung für kurze Kommandos, Sammel-Listen oder echte Rückfragen. Für Funklöcher gibt es einen Offline-Audio-Puffer, der Sprachnotizen zwischenspeichert, bis wieder Netz da ist.

Genau an der Fülle der Extras merkt man aber heute deutlich, dass die App an zwei Stellen sichtbar zu voll geworden ist. Erstens in der Aufgabenansicht selbst: Zwischen Suchfeld, Filter-Leiste für die Akku-Energie, Antriebs-Würfel, Jetzt-Vorbühne, erweiterten Feldern, Unterpunkten und farbigen Schildern verliert die Bühne manchmal ihre ruhige Klarheit. Zweitens in der Zentrale: Dort stapeln sich über dreißig Schalter, Projekt-Formulare, Modell-Einstellungen, Erinnerungs-Regeln, Smart-Home-Adressen, Backups, Vorlagen, Chronologien und Diagnose-Knöpfe untereinander. Dabei stehen globale App-Einstellungen direkt neben Dingen, die eigentlich nur zu einem einzigen Projekt gehören, und neben Experimenten, die man im Alltag kaum berührt. Diese Bestandsaufnahme schafft genau die Grundlage, um zwischen Hauptbühne, App-Deck, Projekt-Zahnrad und Streich-Kandidaten sauber auszumisten.

---

## Abschnitt 2: Komplette Funktions- & Ausmist-Tabelle

| Funktion | Kurzbeschreibung (1 Satz) | Aktueller Ort im UI | Schalter in Zentrale? | Vorschlag (Bühne / App-Deck / Projekt-Zahnrad / Streich-Kandidat) |
| :--- | :--- | :--- | :--- | :--- |
| **Projekt-Kopfleiste (`FrontHeader`)** | Zeigt aktives Projekt, Domain-Badge, Menü-Button und Tab-Überschrift kompakt an. | `FrontWorkspace` oben (`FrontHeader.tsx`) | Nein | **Bühne** |
| **Seitenmenü & Schnellleiste (`NavigationDrawer`)** | Listet Arbeit/Privat-Projekte, Gesamt-Übersicht, neues Projekt, Zentrale sowie 3er-Schnellleiste (Einkauf, Beleg-Scan, Deep Research). | Slide-Over links über Menü-Icon (`NavigationDrawer.tsx`) | Teilweise (Gesamt-Übersicht je Projekt in Bereich 1) | **App-Deck** |
| **Gesamt-Übersicht (Projekt-Übergreifend)** | Zeigt alle offenen Aufgaben, Einkäufe oder Wissenseinträge über aktivierte Projekte gebündelt an. | `NavigationDrawer` oben (Schalter „Gesamt-Übersicht“) | Ja (`ProjectsSection` pro Projekt) | **App-Deck** |
| **Aufgabenliste (`TasksView`)** | Verwaltet offene/erledigte Aufgaben mit Suche, Fokus-Anker, Unterpunkten, Tagesblock und 4s-Rückgängig-Toast. | `FrontWorkspace` Tab `tasks` (`TasksView.tsx`) | Teilweise (`taskExtendedMetaEnabled`, `adhdFocusAnchor`, `changeHistoryEnabled`) | **Bühne** |
| **„Jetzt-Vorbühne“ (`TasksNowStage`)** | Zeigt optional eine einzelne Fokus-Aufgabe zum Blättern über der eingeklappten Restliste an. | `TasksView` oben (`TasksNowStage.tsx`, Default: Aus) | Ja (`toggle-now-stage`, Bereich 2) | **Bühne** (als klarer Modus) |
| **1-Fokus-Modus (`SingleFocusOverlay`)** | Blendet im Vollbild genau eine Aufgabe samt +25 %-Zeitpuffer-Anzeige und Erledigt-Knopf ein. | `TasksView` ⋮-Menü / Task-Card / `HexThumbHub` Werkzeuge | Ja (`adhdSingleTaskMode` + `adhdTimeBufferAndHaptics`, Bereich 2) | **Bühne** |
| **Antriebs-Würfel („Schweinehund-Pool“)** | Markiert Hürden-Aufgaben und würfelt im `SingleFocusOverlay` schuldfrei zur nächsten Aufgabe weiter. | `TasksView` (`Hürde`) + `SingleFocusOverlay` Würfel-Button | Ja (`toggle-drive-dice`, Bereich 2) | **Streich-Kandidat** (oder fest ins `1-Fokus`-Overlay ohne Zentrale-Schalter) |
| **Energie-Tagesplaner (`Akku-Filter`)** | Taggt Aufgaben mit `low`/`medium`/`high` und blendet eine Filterleiste über der Aufgabenliste ein. | `TasksView` (`energy-filter-bar`, Badges & Formular) | Ja (`toggle-energy-planner`, Bereich 2) | **Streich-Kandidat** (Entrümpelung laut Paket-Plan) |
| **Erweiterte Task-Felder** | Bietet beim Anlegen/Bearbeiten Chips für Priorität, geschätzte Minuten und Tagesblock. | `TasksView` Neu- & Edit-Formular | Ja (`toggle-task-extended-meta`, Bereich 2) | **Bühne** (schlank im Edit-Drawer halten) |
| **Sechskant-Daumenmodul (`HexThumbHub`)** | Schwebender Einhand-Sechskant unten (Halten = Sofort-Sprechen, Wischen/Tippen = Fächer mit Projekten, Tabs, Werkzeuge, Texteingabe). | `App.tsx` unten rechts/mitte/links (`HexThumbHub.tsx`) | Ja (`Sechskant-Daumenmodul`, Position Links/Mitte/Rechts, Bereich 2) | **Bühne** |
| **Klassische Fußleiste (Fallback)** | Alternativer unterer Aktionsbalken mit Direkt-Eingabe und Voice-Button bei abgeschaltetem Sechskant. | `App.tsx` unten (`!thumbHubEnabled`) | Ja (indirekt über Deaktivierung von `thumbHubEnabled`) | **Streich-Kandidat** (wenn HexThumbHub Standard bleibt) oder reiner Not-Fallback |
| **Sprach- & Textbegleiter „Gisela“ (`VoiceModal`)** | Zweistufiger KI-Assistent (Stufe 1: kompaktes Sprech-/Schnell-Sheet; Stufe 2: voller Chatverlauf mit Upload & Aktionskarten). | Modal über `HexThumbHub` / Fußleiste (`VoiceModal.tsx`, `CompanionStageOne.tsx`, `CompanionChatSheet.tsx`) | Ja (`Bereich 3: KI & Stimme „Gisela“`) | **Bühne** |
| **3-Modi-Erkennung & Durchgehendes Gespräch** | Klassifiziert Sprache automatisch in Quick/Dialog/Sammel (2,8s/3,8s/5,5s Stille-Timer) und hört nach TTS optional weiter zu. | `useVoiceSession.ts` + `voiceModeClassifier.ts` | Ja (`autoModeDetection`, `continuousListening`, Bereich 3) | **Global (Zentrale)** / im Begleiter belassen |
| **Sprachausgabe (Azure „Gisela“ TTS + WebSpeech)** | Liest KI-Antworten und Wissensschritte über Microsoft Azure (`de-DE-GiselaNeural`) oder Browser-TTS vor. | `azureSpeech.ts`, aktiv in `VoiceModal` & `StepByStepAudioGuide` | Ja (`ttsEnabled`, `voiceProvider`, Azure Key/Region, Bereich 3) | **Global (Zentrale)** |
| **Offline-Audio-Puffer (Funkloch-Memo)** | Nimmt im Funkloch Audio lokal per `MediaRecorder` in IndexedDB auf und verarbeitet Memos später nach. | `OfflineAudioBufferBar.tsx` in `CompanionStageOne` & `CompanionComposer` | Ja (`offlineAudioBufferEnabled`, Bereich 3) | **Bühne** (im Companion integriert) |
| **Einkaufswagen (`FloatingCartOverlay` & `CartView`)** | Verwaltet offene/gekaufte Artikel projektübergreifend mit Projekt-Filterchips, Gesamtpreis und „Kürzlich besorgt“. | Schwebendes Overlay über Fächer/Drawer oder Vollbild-Tab `cart` | Teilweise (`cartOpenMode` Floating vs Tab, Bereich 2) | **Bühne** |
| **Beschaffungs-Check (`ProcurementCheckPanel`)** | Zeigt pro Einkaufsartikel passende Einkaufshinweise, Norm-/Check-Hinweise oder Links an. | Aufklappbar direkt an Artikeln in `CartView.tsx` | Nein | **Projekt-Zahnrad** / **Streich-Kandidat** (nur bei Gastro/Technik relevant) |
| **Gastro-Einkaufswagen-Brücke (`gastroInventoryBridge`)** | Berechnet fehlende Pizzazutaten aus POS-Klicks oder Teigrechner gegen offene Einkaufslisten-Einträge. | Buttons in `posTapClicker.tsx` & `eventQuantityCalc.tsx` | Ja (`gastroCartBridgeEnabled`, Bereich 4) | **Projekt-Zahnrad** (Foodtruck) |
| **Wissen & Abläufe (`KnowledgeView` & `StepByStepAudioGuide`)** | Speichert Infos und Schritt-für-Schritt-Anleitungen (`explanation`) inkl. Gesamtvorlesen und Einzelpunkt-Audio-Guide. | `FrontWorkspace` Tab `knowledge` (`KnowledgeView.tsx`) | Ja (`knowledgeStepReadAloudEnabled`, Bereich 3) | **Bühne** (Einzelpunkt-Audio fest aktiv lassen) |
| **Beleg- & Rechnungs-Scanner (`ReceiptScanView` Modus `receipt`)** | Extrahiert Händler, Datum, Summe, Netto/MwSt und Positionen aus Kassenbon-Fotos oder PDFs und überträgt in den Einkauf. | `NavigationDrawer` Schnellleiste („Beleg-Scan“) & `DeepResearchAndAuditModal` | Indirekt (`receiptForemanEnabled`, Bereich 4) | **App-Deck** |
| **Beleg-Vorarbeiter & Inbox (`receiptForeman` / `ForemanInboxCard`)** | Prüft gescannte Belege auf Duplikate, Netto/MwSt-Plausibilität und parkt Folge-Vorschläge in der Inbox. | `ReceiptScanView` + `ForemanInboxCard` in `FrontWorkspace` | Ja (`receiptForemanEnabled`, Bereich 4) | **App-Deck** (fest im Scanner verankern) |
| **Buchhaltungs-CSV-Export (Belege)** | Exportiert gescannte Belege nach Monat/Projekt gefiltert als deutsche Excel-CSV (`UTF-8-BOM`, `;`). | `ReceiptScanView.tsx` (`exportReceiptsToGermanCsv`) | Nein | **App-Deck** (Scanner) |
| **Allgemeine Bild-Vision (`visionCapture`)** | Analysiert Fotos in 3 Kategorien (`nameplate` Typenschild, `sketch` Skizze, `site_photo` Baustelle) samt Offline-Fallback. | `ReceiptScanView.tsx` Tab „Foto-Vision“ | Ja (`generalVisionEnabled`, Bereich 4) | **App-Deck** (zusammen mit Scanner / Begleiter) |
| **Deep Research (`DeepResearchView` & Modal)** | Erstellt per Gemini + Google-Search-Grounding Prüfprotokolle und Dossiers zu deutschen Normen (LMHV, DVGW, DGUV etc.). | `NavigationDrawer` Schnellleiste („Deep Research“), `HexThumbHub` (`Wächter ⚖️`) | Ja (`legalWatchEnabled` pro Projekt in Bereich 1) | **App-Deck** / **Projekt-Zahnrad** |
| **Vorschriften-Wächter (`AutoAuditSettings`)** | Überwacht neue Aufgaben/Wissen auf kritische Norm-Schlüsselwörter und pflegt die Auto-Watchlist. | `FrontWorkspace` Hintergrund-Check + Zentrale Bereich 4 | Ja (`toggle-audit-settings`, Bereich 4; Projekt-Flag Bereich 1) | **Projekt-Zahnrad** / **Streich-Kandidat** |
| **Stiller Mitdenker (`silentThinker`)** | Vergleicht neue Eingaben im Hintergrund auf logische Widersprüche (z. B. Maße, Zeiten, Doppelkäufe) und meldet Warnkarten. | `ForemanInboxCard` in `FrontWorkspace.tsx` | Ja (`silentThinkerEnabled`, Bereich 4) | **Global (Zentrale)** / leiser Hintergrund-Helfer |
| **„Nebenbei-Murmel“-Autopilot (`murmurAutopilot`)** | Parkt komplexe Such-/Prüf-Ideen aus Deep Research / Kontext als Review-Vorschläge in der Vorarbeiter-Inbox. | `ForemanInboxCard` in `FrontWorkspace` + `DeepResearchView` | Ja (`murmurAutopilotEnabled`, Bereich 4) | **Streich-Kandidat** (überschneidet sich mit Deep Research & Stillem Mitdenker) |
| **Plugin: Live-Verkaufs-Clicker (`pos-tap-clicker`)** | Zählt Pizzen je Sorte, berechnet Umsatz/Wareneinsatz/Gewinn/Feuerwehrauto-Trinkgeld und schließt Events als `EventSalesLog` ab. | `FrontWorkspace` Tab `extras` (`ExtrasView` -> `PosTapClickerPlugin`) | Ja (Projekt-Plugin-Zuweisung in Bereich 1) | **Projekt-Zahnrad** (Business/Foodtruck) |
| **Plugin: Besucher- & Teigballen-Kalkulator (`event-quantity-calc`)** | Rechnet Besucherzahlen in Teigballen, Mehl, Wasser, Sugo, Fior di Latte & Euroboxen um inkl. Einkaufs-Übertrag. | `FrontWorkspace` Tab `extras` (`ExtrasView` -> `EventQuantityCalcPlugin`) | Ja (Projekt-Plugin-Zuweisung in Bereich 1) | **Projekt-Zahnrad** (Business/Foodtruck) |
| **Plugin: 1-Klick-HACCP-Protokoll (`haccp-protocol`)** | Dokumentiert Kühlungs-, Saladette- & Warmwasser-Temperaturen sowie 4 Hygiene-Checks pro Projekt mit CSV-Export. | `FrontWorkspace` Tab `extras` (`ExtrasView` -> `HaccpProtocolPlugin`) | Ja (Projekt-Plugin-Zuweisung in Bereich 1) | **Projekt-Zahnrad** (Business/Foodtruck) |
| **Smart Home Quick-Panel & HA-Anbindung** | Sendet Webhooks an Home Assistant (Licht, Ofen, Kompressor etc.), optional mit HA-Dashboard-Embed & TSA-Vorlagen. | `ExtrasView` (`SmartHomeQuickPanel.tsx`) + Zentrale Bereich 4 | Ja (`smartHomeEnabled`, URLs, Schalter-CRUD, Bereich 4) | **Projekt-Zahnrad** (nur Projekt Smart Home) |
| **ADHS-Basis-Helfer (4 Unter-Schalter)** | Steuert `adhdMasterEnabled`, Wo-war-ich-Anker, 1-Fokus-Blende, KI 2-Minuten-Einstieg und +25 %-Zeitblindheits-Puffer. | `TasksView` (Anker), `SingleFocusOverlay` (+25 %), `aiRouter` (2-Min-Starter) | Ja (Bereich 2 oben) | **Global (Zentrale)** (verschlankt ohne Doppelung) |
| **Darstellungs-Dichte, Organische Animation & Ambient Light** | Passt Touch/Textgröße (`compact`/`standard`/`large`), Puls-Ringe und GPU-Hintergrundschimmer (`off`/`static`/`shimmer`) an. | App-weit (`index.css`, `VoiceModal`, Hintergrund) | Ja (Bereich 2 Optik) | **Global (Zentrale)** (`organicMotion`/`ambientLightMode` ggf. **Streich-Kandidat**) |
| **Reality-Check & Selbst-Check inkl. Verlauf** | Zwei Reflexions-Modals (3 Fokus-Fragen bzw. Energie-/Stimmungs-Check) mit Verlaufshistorie. | **Nur** über Buttons in Zentrale Bereich 2 erreichbar (`FocusAndSmartphoneSection.tsx:514-570`) | Ja (`toggle-reality-check`, Buttons & Verlauf, Bereich 2) | **Streich-Kandidat** (da auf der Bühne gar nicht verlinkt) oder App-Deck |
| **Tagesplaner & `.ics` Kalender-Export** | Ordnet Aufgaben per Auto-Strukturierung oder Dropdown in 4 Tagesblöcke und exportiert `.ics`-Kalenderdatei. | Dropdowns in `TasksView` Edit + Liste/Buttons in Zentrale Bereich 2 | Ja (kompletter Block in Bereich 2) | **App-Deck** / **Streich-Kandidat** (Aufgabenliste in Zentrale dupliziert `TasksView`) |
| **Proaktive Erinnerungen, Push & 4-Stufen-Schultertipp** | Prüft Fälligkeiten alle 30s (`REMINDER_POLL_INTERVAL_MS`), zeigt Top-Banner/Push und eskaliert mit Ruhezeiten & Tonwahl. | `activeReminder` Banner in `App.tsx` + `useReminderEngine.ts` | Ja (`remindersEnabled`, Push, `shoulderTapEnabled` + Drawer, Bereich 4) | **Global (Zentrale)** |
| **Flip-7-Cover-Display (`Flip7CoverView`)** | Schmale Kompaktansicht mit den Top-3 offenen Aufgaben und Direkt-Start für Gisela (via `?mode=cover` oder Auto-Erkennung). | Eigenständige Ansicht in `App.tsx` + Button in Bereich 2 | Ja (`flipCoverAutoDetect` + Öffnen-Button, Bereich 2) | **Global (Zentrale)** (Auto-Modus behalten) |
| **Smartphone-PWA-Helfer (Wake Lock, Share Target, Shortcuts)** | Hält Display im Werkstatt-Einsatz wach (`useWakeLock`), empfängt OS-Geteiltes (`?share_*`) und Homescreen-Actions (`?action=`). | Unsichtbar im Hintergrund / `useVoiceSession` Share-Intake | Ja (3 Schalter in Bereich 2 unten) | **Global (Zentrale)** |
| **Daten-Backup v2, Projekt-JSON & POS-CSV-Export** | Sichert und lädt den kompletten App-Zustand (`FullBackupV2`), einzelne Projekte (JSON) oder POS-Abrechnungen (CSV). | Zentrale Bereich 5 (`SystemAndBackupSection.tsx`) | Ja (Buttons in Bereich 5) | **Global (Zentrale)** (POS-CSV ins POS-Plugin / Projekt-Zahnrad) |
| **Echtzeit-Cloud-Sync (`CloudSyncPanel`)** | Synchronisiert kompletten Snapshot manuell (Hochladen/Runterladen) oder automatisch (5s Debounce) mit eigenem Relay-Endpunkt. | Zentrale Bereich 5 (`CloudSyncPanel.tsx`) | Ja (Endpunkt, Sync-ID, Token, 5s Auto-Sync, Bereich 5) | **Global (Zentrale)** |
| **Vorlagen-Tresor (`Blueprints`)** | Speichert Projekte als wiederverwendbare Vorlagen und wendet sie auf Zielprojekte an. | Zentrale Bereich 5 (`SystemAndBackupSection.tsx:393-476`) | Ja (in Bereich 5) | **Projekt-Zahnrad** / **Streich-Kandidat** |
| **Änderungs-Chronologie & KI-Protokoll (`aiLogs`)** | Zeigt Änderungshistorie an Tasks/Wissen und protokolliert alle KI-Routings in einer zugeklappten Diagnose-Liste. | Aufklappbar an Cards (`ChangeLogAccordion`) & Bereich 5 (`ai-logs-viewer-card`) | Ja (`changeHistoryEnabled`, `aiLogsViewerEnabled`, Bereich 5) | **Global (Zentrale)** (Diagnose) |
| **BYOK-Assistent & Neutral-Profil (`FOCUS.OS`)** | Ermöglicht BYOK-Erststart-Assistenten (`ByokOnboardingModal`) sowie Export/Wechsel auf ein neutrales Profil ohne BANDIT-Daten. | `?starter=neutral` + Drawer in Zentrale Bereich 5 | Ja (`toggle-byok-starter`, Bereich 5) | **Global (Zentrale)** (nur noch falls Open-Source-Weitergabe aktiv) |
| **Self-Check / Qualitäts-Prüflauf** | Interne App-Stabilitätsprüfung mit Build-/Layout-/Test-Verlauf (ohne sichtbaren Front-Eingriff). | Kein Front-UI; Aufruf per Script (`scripts/self-check.mjs`) | Nein | Bleibt reines Entwickler-Werkzeug außerhalb UI |

---

## Abschnitt 3: Inventur der Zentrale (`src/core/backoffice/`)

Die Zentrale (`BackofficeWorkspace.tsx`) besteht aktuell aus **5 aufklappbaren Akkordeon-Bereichen** plus einer Fußzeile (`ZentraleFooter`). Nachfolgend jedes enthaltene Element mit seiner Ziel-Klassifikation:

### Bereich 1: Projekte & Werkzeuge (`ProjectsSection.tsx`)
| Element / Schalter / Formular | Aktuelle Steuerung | Bewertung |
| :--- | :--- | :--- |
| Button `+ Neues Projekt` + Formular (`Name`, `Kurzbeschreibung`, `Business/Privat`) | Legt neues Projekt an | **Global (bleibt in Zentrale)** (oder direkt ins App-Deck/Drawer, dort gibt es bereits „Neues Projekt anlegen“!) |
| Projekt-Karte je Projekt: Logo hochladen (`Bild ändern` / `Standard-Logo`) | Pro `proj.id` | **Projektspezifisch (Kandidat für Projekt-Zahnrad)** |
| Projekt-Karte: `Projekt-Name` & `Akzentfarbe` (Hex + 5 Farb-Presets) | Pro `proj.id` | **Projektspezifisch (Kandidat für Projekt-Zahnrad)** |
| Projekt-Karte: `Lebenszyklus` (`Dauer-Begleiter` vs. `Austausch-Projekt`) | Pro `proj.id` (`lifecycle`) | **Projektspezifisch (Kandidat für Projekt-Zahnrad)** |
| Projekt-Karte: `Bereich` (`Business` vs. `Privat`) | Pro `proj.id` (`domain`) | **Projektspezifisch (Kandidat für Projekt-Zahnrad)** |
| Projekt-Karte: `Aktive Modul-Bereiche` (`Tasks`, `Einkauf`, `Wissen`, `Extras`) | Pro `proj.id` (`enabledTabs`) | **Projektspezifisch (Kandidat für Projekt-Zahnrad)** |
| Projekt-Karte: Schalter `Gesamt-Übersicht` (`overviewEnabled`) | Pro `proj.id` | **Projektspezifisch (Kandidat für Projekt-Zahnrad)** |
| Projekt-Karte: Schalter `Vorschriften-Wächter (⚖️) im Fächer anzeigen` (`legalWatchEnabled`) | Pro `proj.id` | **Projektspezifisch (Kandidat für Projekt-Zahnrad)** |
| Projekt-Karte: `Einzelnes Projekt als JSON sichern` + `Archivieren/Reaktivieren` | Pro `proj.id` | **Projektspezifisch (Kandidat für Projekt-Zahnrad)** |
| Bereich `Plugins pro Projekt` (je Plugin in `PLUGIN_REGISTRY`: Projekt-Chips zum An-/Ausschalten) | Verknüpft POS, Teigrechner, HACCP pro Projekt | **Projektspezifisch (Kandidat für Projekt-Zahnrad)** |
| Button `Projekt-Stammdaten aktualisieren` (mit 2-Stufen-Bestätigung) | Werksreset aller Seed-Projekte | **Global (bleibt in Zentrale)** (Sicherheits-/Reset-Funktion) |

### Bereich 2: Fokus, Bedienung & Smartphone (`FocusAndSmartphoneSection.tsx`)
| Element / Schalter / Formular | Aktuelle Steuerung | Bewertung |
| :--- | :--- | :--- |
| `ADHS-Unterstützung insgesamt` (`adhdMasterEnabled`) + 4 Unter-Schalter (`Wo war ich gerade?`-Anker, `1-Fokus-Blende`, `KI 2-Minuten-Einstieg`, `Zeitblindheits-Puffer +25 %`) | Globale `prefs` | **Global (bleibt in Zentrale)** |
| `Antriebs-Würfel („Schweinehund-Pool“)` (`driveDiceEnabled`) | Globale `prefs` | **Entbehrlich / Streich-Kandidat** (Entweder fest im 1-Fokus verankern oder streichen) |
| `Energie-gekoppelter Tagesplaner (Akku-Filter)` (`energyPlannerEnabled`) | Globale `prefs` | **Entbehrlich / Streich-Kandidat** (Explizit für Ausbau/Bereinigung vorgemerkt) |
| `Erweiterte Task-Felder (Priorität, Dauer & Tagesblock)` (`taskExtendedMetaEnabled`) | Globale `prefs` | **Global (bleibt in Zentrale)** |
| `„Jetzt-Vorbühne“ (A+C-Modus über Aufgabenliste)` (`nowStageEnabled`) | Globale `prefs` | **Global (bleibt in Zentrale)** |
| `Darstellungs-Dichte` (`Kompakt` / `Standard` / `Groß (Baustelle)`) | Globale `prefs.uiDensity` | **Global (bleibt in Zentrale)** |
| `Organische Begleiter-Animation` (`organicMotion`) & `Organische Hintergrundbeleuchtung` (`ambientLightMode`: `Aus`/`Statisch`/`Schimmern`) | Optik-Schalter | **Entbehrlich / Streich-Kandidat** (Sinnvolle Standardwerte festlegen statt 2 Extra-Menüs) |
| `Sechskant-Daumenmodul` (`thumbHubEnabled`) + `Parkplatz` (`Links`/`Mitte`/`Rechts`) | Globale Navigation | **Global (bleibt in Zentrale)** |
| `Haptik / Vibration` (`hapticsEnabled`) | Globales Feedback | **Global (bleibt in Zentrale)** |
| `Einkaufswagen-Startmodus` (`Schwebend (Overlay)` vs `Vollbild-Tab`) | Globale `prefs.cartOpenMode` | **Global (bleibt in Zentrale)** |
| `Tagesplaner & Kalender-Export` (Button `Tag automatisch strukturieren`, `.ics Export`, scrollbare Liste aller offenen Tasks mit Tagesblock-Dropdown) | Vermischt Task-Liste mit Settings | **Entbehrlich / Streich-Kandidat** (Zuweisung gehört auf die Bühne, höchstens `.ics`-Button behalten) |
| `Frontdisplay-Kompaktansicht öffnen` + `Flip-7 Auto-Erkennung` (`flipCoverAutoDetect`) | Geräte-Modus | **Global (bleibt in Zentrale)** |
| `Werkstatt-Wachbleib-Modus` (`wakeLockEnabled`), `Geteilte Inhalte annehmen` (`shareTargetEnabled`), `Homescreen-Schnellstarts` (`appShortcutsEnabled`) | PWA-/Geräte-Funktionen | **Global (bleibt in Zentrale)** |
| `Reality-Check aktivieren` (`realityCheckEnabled`) + Buttons `Reality-Check` & `Selbst-Check` + Akkordeon `Selbst-Check-Verlauf` | Reflexions-Werkzeuge nur hier erreichbar | **Entbehrlich / Streich-Kandidat** (Auf der Bühne unauffindbar und bläht Zentrale auf) |

### Bereich 3: KI & Stimme „Gisela“ (`AiAndVoiceSection.tsx`)
| Element / Schalter / Formular | Aktuelle Steuerung | Bewertung |
| :--- | :--- | :--- |
| Eingabefeld `Gemini API-Key`, Dropdown `Intelligenz-Modus wählen` (`SMART_PRO` / `ALWAYS_PRO` / `ALWAYS_FLASH` / Einzelmodell), `Start-Modus` (`Sprech (Flash)` / `Research (Pro)`), Button `Verbindung testen & Modelle laden` | Kern-Konfiguration KI-Router | **Global (bleibt in Zentrale)** |
| Auswahl `Persönlicher KI-Antwortstil` (`Kommando-Kurz` / `Fach-Partner` / `Fokus-Coach`) | Steuert `prefs.aiTone` (künftig um Feierabend/Regeln erweiterbar) | **Global (bleibt in Zentrale)** |
| `Eigene 1-Tipp-Schnellbefehle im KI-Fenster` (Input + Liste zum Löschen) | Verwaltet `prefs.quickCommands` | **Global (bleibt in Zentrale)** |
| Block `Stimme „Gisela"`: Toggle `Sprachausgabe` (`ttsEnabled`), Wahl `Browser-Stimme` vs `Gisela (Azure Neural)`, `Azure Speech API-Key`, `Azure Region`, Button `Gisela-Stimme testen` | Kern-Konfiguration TTS | **Global (bleibt in Zentrale)** |
| `Durchgehendes Gespräch (Auto-Re-Listen)` (`continuousListening`) | Voice-Session-Verhalten | **Global (bleibt in Zentrale)** |
| `Automatische Gesprächsmodus-Erkennung` (`autoModeDetection`) | Steuert `voiceModeClassifier` | **Global (bleibt in Zentrale)** |
| `Offline-Audio-Puffer (Funkloch-Memo)` (`offlineAudioBufferEnabled`) | Voice-Fallback | **Global (bleibt in Zentrale)** |
| `Einzelpunkt-Vorlesen bei Wissen & Abläufen` (`knowledgeStepReadAloudEnabled`) | UI-Detail in `KnowledgeView` | **Entbehrlich / Streich-Kandidat** (Standardmäßig aktiv lassen, Schalter überflüssig) |
| `Nachrichten-Werkzeuge (Kopieren, Neu verarbeiten & Export)` (`companionMessageToolsEnabled`) | UI-Detail in Chat-Bubbles | **Entbehrlich / Streich-Kandidat** (Standardmäßig aktiv lassen, Schalter überflüssig) |
| `Quick-Command-Chips im leeren Chat` (`companionQuickChipsEnabled`) | UI-Detail im `VoiceModal` | **Entbehrlich / Streich-Kandidat** (Standardmäßig aktiv lassen, Schalter überflüssig) |
| `Direkt im vollen Kontext-Chat (Stufe 2) starten` (`companionStartExpanded`) | Start-Verhalten `VoiceModal` | **Global (bleibt in Zentrale)** (oder **Entbehrlich / Streich-Kandidat**) |

### Bereich 4: Erinnerungen, Vorarbeiter & Smart Home (`AutomationSection.tsx`)
| Element / Schalter / Formular | Aktuelle Steuerung | Bewertung |
| :--- | :--- | :--- |
| `Proaktive Erinnerungen (Banner & Desktop)` (`remindersEnabled`) & `System-Benachrichtigungen (Push)` (`reminderSystemPushEnabled`) + Button `Push Freigeben` | Benachrichtigungs-System | **Global (bleibt in Zentrale)** |
| `4-Stufen-„Festnagel-Schultertipp“` (`shoulderTapEnabled`) + Schublade (`Ruhezeit von/bis`, Ton `Sanft`/`Klar`/`Hart`) | Eskalation bei überfälligen Aufgaben | **Global (bleibt in Zentrale)** |
| `Vorschriften-Wächter & Auto-Watchlist` (`AUDIT_SETTINGS`) | Globale Auto-Normprüfung | **Projektspezifisch (Kandidat für Projekt-Zahnrad)** (oder Global bei Business-Projekten) |
| `Beleg- & Rechnungs-Vorarbeiter` (`receiptForemanEnabled`) | Plausibilitätsprüfung beim Scan | **Global (bleibt in Zentrale)** (bzw. direkt im Scanner) |
| `Stiller Mitdenker (Widerspruchs-Wächter)` (`silentThinkerEnabled`) | Hintergrund-Prüfung auf Widersprüche | **Global (bleibt in Zentrale)** |
| `„Nebenbei-Murmel“-Autopilot` (`murmurAutopilotEnabled`) | Hintergrund-Vorschläge aus Research/Kontext | **Entbehrlich / Streich-Kandidat** (Redundant zu Stillem Mitdenker & Deep Research) |
| `Allgemeine Bild-Vision (Typenschilder, Skizzen & Fotos)` (`generalVisionEnabled`) | Schaltet Vision-Tab in `ReceiptScanView` frei | **Entbehrlich / Streich-Kandidat** (Ohne Schalter direkt im App-Deck/Scanner nutzbar) |
| `Gastro-Einkaufswagen-Brücke (POS & Teigrechner)` (`gastroCartBridgeEnabled`) | Blendet Nachorder-Buttons in Gastro-Plugins ein | **Projektspezifisch (Kandidat für Projekt-Zahnrad)** (gehört ans Foodtruck-Projekt / Plugin) |
| `Smart Home / Home Assistant` (`smartHomeEnabled`) + `HA Webhook-URL`, `HA Embed-URL`, `TSA-Vorlagen einfügen`, Schalterliste + Formular zum Anlegen neuer Schalter | Steuert `ExtrasView` Smart-Home-Panel | **Projektspezifisch (Kandidat für Projekt-Zahnrad)** (gehört ausschließlich in das Smart-Home-Projekt bzw. ein Smart-Home-Plugin) |

### Bereich 5: Daten, Backup & System (`SystemAndBackupSection.tsx`, `CloudSyncPanel.tsx`, `ZentraleFooter`)
| Element / Schalter / Formular | Aktuelle Steuerung | Bewertung |
| :--- | :--- | :--- |
| `Backup speichern` (`FullBackupV2`), `Backup laden` (JSON-Restore), `Quittungs-Karte` | Vollständige lokale Datensicherung | **Global (bleibt in Zentrale)** |
| `Projekt importieren` (Einzel-Projekt-JSON) | Import eines Projekt-Exports | **Global (bleibt in Zentrale)** (oder im Drawer bei „Neues Projekt“) |
| `POS-Abrechnungen als CSV exportieren` (`exportSalesLogsCsv`) | Bedingter Button sobald `eventSalesLogs.length > 0` | **Projektspezifisch (Kandidat für Projekt-Zahnrad)** (besser direkt beim POS-Plugin oder künftigem Bestands-/Finanz-Export) |
| `Echtzeit-Cloud-Sync` (`CloudSyncPanel`: Endpunkt-URL, Sync-ID, Token, Hochladen, Runterladen, `Auto-Sync 5s Debounce`) | Geräte-Abgleich Flip 7 ↔ PC | **Global (bleibt in Zentrale)** |
| `Vorlagen-Tresor (Blueprints)` (Projekt als Vorlage speichern, anwenden, löschen) | Projekt-Vorlagenverwaltung | **Projektspezifisch (Kandidat für Projekt-Zahnrad)** oder **Entbehrlich / Streich-Kandidat** |
| `Änderungs-Chronologie in Einträgen anzeigen` (`changeHistoryEnabled`) | Blendet `ChangeLogAccordion` ein/aus | **Entbehrlich / Streich-Kandidat** (Chronologie klein lassen oder immer aktiv) |
| `KI-Protokoll (aiLogs) in der Zentrale einsehbar` (`aiLogsViewerEnabled`) + Schublade + `Protokoll leeren` | Diagnose-Log der Sprachaktionen | **Global (bleibt in Zentrale)** (System-Diagnose; hier später auch Feedback-Log verorten) |
| `BYOK-Starter & Erststart-Assistent anzeigen` (`byokStarterToolsEnabled`) + Schublade (`Onboarding starten`, `Neutralen Starter exportieren`, `Auf neutrales Basis-Profil wechseln`) | Open-Source-Demo-/Reset-Werkzeuge | **Global (bleibt in Zentrale)** (bei Eigenbedarf aber **Entbehrlich / Streich-Kandidat**) |
| `ZentraleFooter` (Build-Stempel `Build:`, Online/Offline, `Neu laden`) | App-Status & Cache-Reload | **Global (bleibt in Zentrale)** |

---

## Abschnitt 4: Technische Vorprüfung für die kommenden Update-Pakete (Paket 1–3)

### a) Sprach-Aktionen (`src/types.ts`, `src/services/aiRouter.ts` & `src/App.tsx`)

1. **Aktuell unterstützte Aktionstypen:**
   - Sowohl `AiActionType` in `src/types.ts` (Zeilen 211–217) als auch `AI_ROUTER_RESPONSE_SCHEMA` in `src/services/aiRouter.ts` (Zeilen 432–439) kennen ausschließlich diese **6 Aktionstypen**:
     - `ADD_TASK`
     - `ADD_CART_ITEM`
     - `ADD_KNOWLEDGE`
     - `UPDATE_EXPLANATION`
     - `ADD_INFO`
     - `CHECK_OFF_TASK`
2. **Konkrete Schwachstelle in `applyAiPlanToAppState` (`src/App.tsx`, Zeilen 1813–2051):**
   - `applyAiPlanToAppState` erzeugt bei **jeder** Aktion eine neue ID (`const itemId = 'ai-' + Date.now() + '-' + idx`) und hängt über `.unshift(...)` einen neuen Eintrag an.
   - Selbst `CHECK_OFF_TASK` landet in Zeilen 1978–1995 im allgemeinen `else`-Zweig und legt eine **brandneue, bereits abgehakte Aufgabe** (`completed: act.actionType === 'CHECK_OFF_TASK'`) an, statt eine bestehende offene Aufgabe zu suchen und abzuhaken!
   - Auch `UPDATE_EXPLANATION` (Zeilen 1920–1948) legt ein neues `KnowledgeItem` an, statt einen vorhandenen Ablauf zu überschreiben/ergänzen.
   - `handleUndoAiAction` (`src/App.tsx`, Zeilen 2130–2165) kann Aktionen ausschließlich per `.filter((it) => it.id !== act.targetItemId)` löschen – eine Wiederherstellung gelöschter oder geänderter Einträge existiert noch nicht.
3. **Was konkret für gezieltes Löschen, Verwalten und App-Feedback per Sprache fehlt:**
   - **Fehlende IDs im KI-Kontext:** `buildWorkspaceContextSummary` (`src/services/aiRouter.ts`, Zeilen 487–532) übergibt dem Modell nur gekürzte Titel (max. 80 Zeichen; aktives Projekt bis 10 Tasks, 8 Cart-Items, 5 Knowledge-Titel; übrige Projekte bis 3 offene Titel), aber **keine Item-IDs** (`id`). Damit kann Gemini keinen konkreten bestehenden Eintrag eindeutig referenzieren.
   - **Fehlende Action-Typen & Schema-Felder:** In `AiActionType` (`types.ts`), `AI_ROUTER_RESPONSE_SCHEMA` und `applyAiPlanToAppState` fehlen echte Mutations-Aktionen wie z. B. `DELETE_CART_ITEM`, `CHECK_OFF_CART_ITEM`, `UPDATE_CART_ITEM`, `DELETE_TASK`, `UPDATE_TASK` (plus Reparatur von `CHECK_OFF_TASK`) sowie ein optionales Feld `targetItemId` (mit Titel-Fallback-Matching bei Sprach-Ungenauigkeit) und `previousItemSnapshot` für sicheres 4-Sekunden-/Voice-Undo.
   - **Separates App-Feedback-Log:** Bislang gibt es weder ein `AppFeedbackEntry`-Interface in `src/types.ts` noch ein Array im `AppStateSnapshot` oder einen Storage-Key in `STORAGE_KEYS` (`src/services/storage.ts`). Damit gesprochenes Feedback zur App selbst ("Merk dir für App-Update: Scanner hängt..." oder "Bug im Einkaufswagen...") nicht in Projekt-Tasks oder `aiLogs` landet, braucht es einen neuen Aktionstyp (z. B. `ADD_APP_FEEDBACK`), einen eigenen Persistenz-Slot und eine schlanke Anzeige/Export-Möglichkeit.

---

### b) Latenz- & Modus-Stellen (`runtimeConfig.ts`, `aiRouter.ts`, `voiceModeClassifier.ts`, `useVoiceSession.ts`, `azureSpeech.ts`)

| Stellschraube | Exakter Ort im Code | Aktueller Ist-Wert / Verhalten |
| :--- | :--- | :--- |
| **Kontextgröße (Workspace)** | `src/services/aiRouter.ts`, `buildWorkspaceContextSummary` (Z. 487–532) | Aktives Projekt: max. 10 offene Tasks, 8 offene Einkaufs-Items, 5 Wissenstitel; andere Projekte: je max. 3 offene Tasks/Cart-Items; je auf 80 Zeichen gekürzt. |
| **Kontextgröße (Chat-Historie)** | `src/services/aiRouter.ts`, `routeVoiceCommand` (Z. 857–868) | `chatHistory.slice(-6)`, jeder Turn auf maximal 400 Zeichen gekürzt. |
| **Modellwahl-Logik** | `src/services/aiRouter.ts`, `resolveEffectiveAiMode` (Z. 185–209) & `buildModelCandidateList` (Z. 211–235) | Bei `SMART_PRO` (Default) startet Sprache in `activeAiMode` (`'flash'`), schaltet aber automatisch auf `'research'` (Pro) bei Foto-Anhang ODER `DEEP_ANALYSIS_REGEX`. Kandidatenlisten: `['gemini-2.5-pro', 'gemini-2.5-flash']` bzw. umgekehrt. |
| **`thinkingBudget` (Gemini 2.5)** | `src/services/aiRouter.ts`, `withFlashThinkingDisabled` (Z. 239–262) | Setzt `thinkingConfig: { thinkingBudget: 0 }` **nur**, wenn `effectiveMode === 'flash' && modelName.includes('2.5-flash')`. Bei `'research'`, Foto-Anhang im Chat, Scanner und Deep Research wird kein `thinkingBudget` begrenzt -> volle Denkzeit auf Server-Seite. |
| **Silence-Timer (Sprachende)** | `src/config/runtimeConfig.ts` (Z. 13–15), `src/services/voiceModeClassifier.ts` (`classifyLiveSpeechIntent`, Z. 67–140), Polling in `src/core/companion/useVoiceSession.ts` (Z. 1001–1020) | `SILENCE_QUICK_MS = 2800` ms, `SILENCE_DIALOG_MS = 3800` ms, `SILENCE_COLLECT_MS = 5500` ms (alle 150 ms geprüft). **Unstimmigkeit:** Das UI-Label in `AiAndVoiceSection.tsx:459` nennt fälschlich „2,0s / 3,5s / 5,5s“. |
| **Android-/Mikro-Schutz-Timer** | `src/config/runtimeConfig.ts` (Z. 4–8) & `useVoiceSession.ts` (Z. 160–161) | `VOICE_START_DEBOUNCE_MS = 280` ms, `TTS_ECHO_COOLDOWN_MS = 300` ms, `STT_ABORT_RETRY_DELAY_MS = 350` ms (`STT_MAX_CONSECUTIVE_ABORTS = 3`), `BARGE_IN_COOLDOWN_MS = 180` ms, `ANDROID_ONEND_GRACE_MS = 1200` ms. |
| **API-Timeouts & „Denkt nach“-Hinweis** | `src/config/runtimeConfig.ts` (Z. 9–11) & `useVoiceSession.ts` (Z. 992–994, 1195–1200) | `API_TIMEOUT_FLASH_MS = 28000` (28s), `API_TIMEOUT_EXTENDED_MS = 35000` (35s bei >30 Wörtern / `collect` / `dialog`), `API_TIMEOUT_PRO_MS = 45000` (45s bei `research` oder Foto). Ab `5000` ms erscheint `showSlowThinkingNotice`. |
| **TTS-Start & Watchdog** | `src/core/companion/useVoiceSession.ts` -> `src/services/azureSpeech.ts` (`speakText`, `AZURE_TTS_TIMEOUT_MS = 4500`, Z. 21 & 43) | **Rein sequentiell:** TTS startet erst, nachdem die komplette JSON-Antwort von Gemini vorliegt (`speakAssistantReply`). Kein Satz-Streaming. Azure Fetch Timeout liegt bei 4500 ms bevor WebSpeech einspringt; Playback-Watchdog nutzt `Math.max(TTS_PLAYBACK_WATCHDOG_MIN_MS, Math.min(45000, text.length * 140))` mit `TTS_PLAYBACK_WATCHDOG_MIN_MS = 12000`. |

---

### c) Foto-Upload & Vision API (`CompanionComposer.tsx`, `useVoiceSession.ts`, `aiRouter.ts`, `ReceiptScanView.tsx`, `deepResearchAndScanner.ts`, `visionCapture.ts`)

1. **Ablauf Stelle 1 – Foto/Datei im Sprach- & Chat-Begleiter:**
   - `CompanionComposer.tsx` (Z. 157): verstecktes `<input type="file" />` (ohne `accept`- oder `capture`-Einschränkung).
   - `useVoiceSession.ts` (`handleFileUpload`, Z. 1366–1384): ruft `compressImageFile(file)` auf (`src/services/aiRouter.ts`, Z. 35–86: max. Kantenlänge `maxDim = 1400`, JPEG Qualität `0.82`).
   - `useVoiceSession.ts` (`triggerProcess`, Z. 1178–1200) -> `aiRouter.ts` (`routeVoiceCommand`, Z. 882–914): erkennt `hasPhoto`, stuft Modus im Default `SMART_PRO` hart auf `'research'` (`gemini-2.5-pro`) hoch (`aiRouter.ts:199`) und setzt Timeout auf `API_TIMEOUT_PRO_MS` (45s).

2. **Ablauf Stelle 2a – Beleg- & PDF-Scanner (`ReceiptScanView.tsx` Modus `receipt`):**
   - `ReceiptScanView.tsx` (`handleFileUpload`, Z. 304–363): `<input accept="image/*,application/pdf" />` ruft `scanReceiptImageWithGemini(file, userApiKey)` in `src/services/deepResearchAndScanner.ts` (Z. 301–376) auf.
   - Nach `compressImageFile(file)` werden die Base64-Daten direkt an eine eigene Modell-Schleife gesendet.

3. **Ablauf Stelle 2b – Allgemeine Bild-Vision (`ReceiptScanView.tsx` Modus `vision`):**
   - `ReceiptScanView.tsx` (`handleVisionFileUpload`, Z. 526–562): `<input accept="image/*" capture="environment" />` ruft `analyzeGeneralImageWithGemini(...)` in `src/services/visionCapture.ts` (Z. 138–292) auf.
   - Komprimiert Bild (`1400px` + `480px` Thumbnail), prüft API-Key und `navigator.onLine`, sendet fest an `gemini-2.5-flash` und liefert bei Fehler ein Offline-Fallback-Objekt (`buildFallbackCapture`).

4. **Konkrete Schwachstellen & Ursachen für Verbindungs-/API-Fehler:**
   - **Veraltete / nicht existierende Gemini-3.x-Modellnamen im Belegscanner & Deep Research:** `src/services/deepResearchAndScanner.ts` nutzt fest `['gemini-3.8-flash', 'gemini-3.8-pro', 'gemini-3.5-flash']` in `scanReceiptImageWithGemini` (Z. 321) sowie `'gemini-3.8-pro'`, `'gemini-3.8-flash'`, `'gemini-3.5-pro'`, `'gemini-3.5-flash'` in `runDeepResearchWithGemini` (Z. 135–140). Im Kontrast zu `aiRouter.ts` (`gemini-2.5-*`) schlagen diese Namen an der v1beta-API mit HTTP 404 fehl -> Endmeldung `"Kein passendes Vision-Modell verfügbar."`.
   - **Zwangs-Upgrade auf langsames Pro-Modell bei Chat-Fotos:** `resolveEffectiveAiMode` (`aiRouter.ts:199`) zwingt jedes Bild im Begleiter-Chat auf `gemini-2.5-pro` ohne `thinkingBudget`-Deckelung – bei Mobilfunk-Upload + Pro-Denkzeit droht direkt der `API_TIMEOUT_PRO_MS` (45s) Client-Abbruch.
   - **Fehlende Timeouts, Online-Checks & Modell-Fallbacks in Scanner/Vision:** Weder `scanReceiptImageWithGemini` (`deepResearchAndScanner.ts`) noch `analyzeGeneralImageWithGemini` (`visionCapture.ts`) besitzen einen `AbortController`-Timeout auf `fetch`. `scanReceiptImageWithGemini` hat zudem weder `navigator.onLine`-Prüfung noch einen Retry bei 429/503 oder Live-Modellermittlung; `analyzeGeneralImageWithGemini` hängt fest an einem einzigen Modell-String (`gemini-2.5-flash`) ohne Fallback.
   - **Unkomprimierte PDFs, HEIC & leere MIME-Types:** `compressImageFile` (`aiRouter.ts:40`) bricht ohne Komprimierung ab, sobald `!file.type.startsWith('image/')`. Große PDFs oder Smartphone-Fotos ohne `image/*` MIME-Type werden unkomprimiert als riesige Base64-Strings geladen. Im Chat ignoriert `aiRouter.ts:882` außerdem Nicht-Bilder komplett (`startsWith('data:image/')`), obwohl `useVoiceSession.ts:1376` PDFs als Attachment zulässt.
   - **Base64-/JSON-Risiken:** Bei 1400 px / JPEG 0.82 bleibt ein JSON-Request-Body oft 300 KB bis über 1 MB groß (unterwegs fehleranfälliger als 1024 px / 0.72), und `scanReceiptImageWithGemini` parst `JSON.parse(rawJson)` (`deepResearchAndScanner.ts:367`) ohne Markdown-Codefence-Bereinigung.
   - **Fehlende Modal-Callbacks:** Wenn `ReceiptScanView` über `DeepResearchAndAuditModal.tsx` (Z. 147–158) statt über den NavigationDrawer geöffnet wird, fehlen optionale Callbacks wie `onAddKnowledge`, `onAddTask`, `onAddCartItems` oder `onUpdateReceipt`.

---

### d) Akku-Anzeige / Energie-Filter (vollständige Rückbau-Liste)

Exakte Fundstellen für rückstandsfreies Entfernen im Paket 1–3:

- **Typen (`src/types.ts`):**
  - Z. 14: `export type EnergyLevel = 'low' | 'medium' | 'high';`
  - Z. 26: `BanditUserPreferences.energyPlannerEnabled?: boolean;`
  - Z. 135: `TaskItem.energyLevel?: EnergyLevel;`
- **Storage & Migration (`src/services/storage.ts`):**
  - Z. 35: Import `EnergyLevel`
  - Z. 308–312 & Z. 336: `energyLevel` Übernahme in `migrateProjectInternal` (Hinweis: bei Bestandsdaten ggf. beim Laden einfach ignorieren/bereinigen, um alte JSONs/Backups nicht zu brechen)
  - Z. 942: `DEFAULT_USER_PREFS.energyPlannerEnabled: true`
  - Z. 1021–1024: `normalizeUserPrefs` Migration für `energyPlannerEnabled`
- **Engine-Logik (`src/services/adhsDriveEngine.ts`):**
  - Z. 1: Import `EnergyLevel`
  - Z. 123, 128–133: Parameter `activeEnergy: EnergyLevel | 'all' = 'all'` in `rollHurdleTask` (und Aufruf in `TasksView.tsx:597`)
  - Z. 157–163: Funktion `filterTasksByEnergy`
- **Zentrale UI (`src/core/backoffice/FocusAndSmartphoneSection.tsx`):**
  - Z. 145–155: `<ZentraleToggleRow title="Energie-gekoppelter Tagesplaner (Akku-Filter)" testId="toggle-energy-planner" ... />`
- **Front-UI & Prop-Weitergabe (`src/core/front/TasksView.tsx`, `src/core/FrontWorkspace.tsx`, `src/App.tsx`):**
  - `src/App.tsx`: Z. 14 (`EnergyLevel`), Z. 894–895 (`changes.push('Akku')` im Änderungs-Log), Z. 2408 & Z. 2423 (`extra?.energyLevel` beim Task-Anlegen).
  - `src/core/FrontWorkspace.tsx`: Z. 14 (`EnergyLevel`), Z. 105 (`onAddTask` Signatur).
  - `src/core/front/TasksView.tsx`: Z. 22, 35, 83 (`EnergyLevel`, `filterTasksByEnergy`, Prop), Z. 136 (`newTaskEnergy`), Z. 147 (`editTaskEnergy`), Z. 152 (`energyFilter`), Z. 185 (`energyPlannerEnabled`), Z. 196 (`effectiveEnergyFilter`), Z. 204–210, Z. 306, Z. 597, Z. 662, Z. 702–726 (`task-form-energy-*`, `Akku:`), Z. 808–840 (`energy-filter-bar`, `energy-filter-*`), Z. 862–879 (`energy-filter-empty`), Z. 998–1003 (`Akku: Niedrig`/`Akku: Hoch` Badges), Z. 1161–1187 (`edit-task-energy-*`), Z. 1252, Z. 1328.
- **Playwright E2E Tests (`tests/mobile-guard.spec.ts`):**
  - Station 22 (`Z. 2202–2317`): prüft `toggle-energy-planner`, `energy-filter-bar`, `energy-filter-low` / `energy-filter-all` und `task-form-energy-low` / `high` (Test-Station beim Rückbau sauber anpassen).
- *Abgrenzung:* In `src/plugins/mindfulChecks.tsx` existiert im `SelfCheckModal` die Textbezeichnung `'Energie- & Körpergefühl'` – dies ist kein Task-Akku-Filter, sollte bei einem Rückbau des Selbst-Checks oder Akku-Filters getrennt betrachtet werden.

---

### e) System-Prompts (`src/config/brandConfig.ts` & `src/services/aiRouter.ts`)

1. **Stimmen-Persona vs. System-Prompt-Trennung (aktueller Ist-Stand):**
   - Der Name „Gisela“ steckt aktuell **nur** in der UI (`AiAndVoiceSection.tsx`, `CompanionStageOne.tsx`, `CompanionChatSheet.tsx`) sowie als Azure-Stimmname `de-DE-GiselaNeural` (`src/services/azureSpeech.ts`, Z. 322). Im eigentlichen Gemini-System-Prompt kommt „Gisela“ bisher noch gar nicht vor – dort stellt sich das Modell neutral als `"der autonome System-Agent von ${brandMeta.appName}"` vor (`src/services/aiRouter.ts`, Z. 838).
2. **Stelle 1 – Projektkontext & Mehrdeutigkeits-Schutz (`src/config/brandConfig.ts`, Z. 199–210):**
   - `BRAND_CONFIG.systemPromptProjectContext` beschreibt fest die 5 Startprojekte (`proj-foodtruck`, `proj-baeckerei`, `proj-smarthome`, `proj-gewohnheiten`, `proj-alltag`) und enthält die Regel, bei mehrdeutigen Materialien (`"Silikon kaufen"`, `"Schrauben"`) rückzufragen statt blind zuzuordnen.
   - Im Neutral-Starter (`prefs.starterProfile === 'neutral'`) ersetzt `aiRouter.ts` (Z. 822–836) diesen Block dynamisch durch die neutralisierte `PROJEKT-ZUORDNUNG`.
3. **Stelle 2 – Charakter, Tonfall, ADHS & Gesprächsregeln (`src/services/aiRouter.ts`, Z. 810–852):**
   - `toneInstruction` (Z. 810–815): wählt zwischen `'short'` (`"Antworte extrem knapp im Kommando-Stil (1-2 Sätze)."`), `'coach'` (strukturierend/motivierend) und Standard `'partner'` (`"Antworte als sachlicher, erfahrener technischer Projekt-Partner."`).
   - `adhdInstruction` (Z. 817–820): fügt bei aktivem `adhdMasterEnabled && adhdTwoMinuteStarter` die 2-Minuten-Einstieg-Regel für `ADD_TASK` ein.
   - `dynamicSystemPrompt` (Z. 838–852): kombiniert Agent-Rolle, Emoji-Verbot, Tonfall, ADHS-Block, Projektkontext, allgemeine Ausführungsregeln und die unsichtbaren 3 Modi (`quick`, `collect`, `dialog`) und wird als `systemInstruction` (`Z. 901–903`) übergeben.
   - **Offline-Gegenstück (`aiRouter.ts`, Z. 573–753):** `buildLocalFallbackPlan` erzeugt lokale Regel-Antworten ohne API; dort existiert aktuell kein veränderlicher Charakter.
4. **Anker für Paket 1–3 (Feierabend-Modus & selbst-anpassbare Begleiter-Regeln):**
   - Genau zwischen `toneInstruction` (`Z. 810–815`) und `REGELN:` (`Z. 844–852`) in `routeVoiceCommand` sowie als neues Feld in `BanditUserPreferences` (z. B. `afterHoursMode` / `eveningMode` nach Uhrzeit oder Schalter + `customCompanionRules: string[]` bzw. Sprachaktion „Merk dir als Regel für dich: ...“) lässt sich der Charakter von Gisela zentral steuern, ohne den Struktur-JSON-Output zu gefährden.
