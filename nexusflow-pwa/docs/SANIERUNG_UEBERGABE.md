# Grundsanierung BANDIT.OS: Übergabe und 3-Pakete-Plan

Stand: 11.12.2026. Veröffentlicht ist Commit `2aedbce` (`main` und GitHub). Paket 1, 2 und 3 liegen als drei Commits darüber nur lokal auf `sanierung`.
Zeilennummern gelten für `2aedbce` und sind durch die Pakete verschoben. Vor dem Ändern kurz per Suche bestätigen.

**Status:** Alle drei Pakete fertig, nicht gepusht. Der Push braucht das Ja des Nutzers.

## Arbeitsregeln
- Antworten auf Deutsch, kurz, ohne Fachjargon.
- Branch `sanierung`. Je Paket genau 1 Commit, vorher muss `npm run verify` bestehen. **Kein Push ohne ausdrückliche Freigabe.** Ein Push auf `main` veröffentlicht die App sofort.
- Reihenfolge 1 → 2 → 3. Nach jedem Paket kurz berichten.

## Feste Produktregeln
- Projekte (z. B. Anhänger und Bäckerei) strikt getrennt speichern und filtern.
- Erledigte Aufgaben bleiben undurchgestrichen. (In der App-Werkstatt ist Durchstreichen gewollt.)
- KI-geänderte Einträge haben einen roten Punkt.
- Mobiler Header minimalistisch: nur aktiver Projektname und maximal Logo.
- Einhändiges, sprachgeführtes externes Gedächtnis, Mobile-first 390 × 844 px.
- „Ruhe vor Funktionsflut“: keine neuen Features, geschlossene Schublade/Toggle-Regeln erhalten, genau EIN interaktives Sechseck sichtbar.
- Farb-Charta (überwacht durch `scripts/self-check.mjs`):
  1. Schiefer-Anthrazit `#14171D` / `#1C2028` / `#252A34`: Bühne
  2. Neptune `#0F4C5C` / `#163A44` / `#3B8B9E`: System und Zentrale
  3. Begleiter-Petrol `#14B8A6` / `#2DD4BF`: ausschließlich KI, Begleiter, Sechseck-Kern
  4. Projektfarbe: nur Header-Projektname, 3-px-Streifen, Sechseck-Außenring, sanfter Schimmer
  5. Salbei `#2E9E6B` An/Aus, Signal-Rot `#EF4444` Warnung/Neuigkeit/KI-Punkt, Honig-Gold `#E5A93C` Hinweise
- NICHT Teil des Auftrags: Paket 5 (Achtsamkeit/Antrieb), echte Projektdaten, Capacitor-APK, großes Refactoring von `App.tsx`.

## Paket 1: Regeln und Klein-Bugs (fertig)
Commit: `fix: Projekt-Einkauf trennen, roter KI-Punkt, Altcode entfernen`

1. **Einkauf getrennt.** `CartView` hat `initialProjectFilter`. Projektansicht: aktives Projekt, zieht beim Wechsel mit, „Alle“ bleibt wählbar. App-Deck: alle.
   Schwebender Einkauf (`scopedProjectId`): aus einem Projekt geöffnet nur dieses Projekt, auch im geparkten Zähler; von Startseite oder App-Deck aus alle.
2. **KI-Punkt rot** über einen gemeinsamen Baustein `AiTouchedDot.tsx` in Tasks, Wissen, Einkauf (Liste und Detail) und Cover. Das Cover war entgegen der früheren Notiz ebenfalls gold (`THEME.aiRedDot`, entfernt). Flächen und Text sind neutral, der Punkt blinkt nicht mehr.
3. **Mengen ohne KI-Schlüssel** in `src/services/offlineQuantity.ts`: „Kaufe 2x Backpapier“ wird „Backpapier“, „2x“. Auch Packungen („3 Rollen“, „50 kg“) und Zahlwörter; Maße wie „10 mm Schrauben“ bleiben im Titel.
   Grenze: Mehrere Artikel in einem Satz („2x Hefe und 3 Dosen Tomaten“) werden ohne KI nicht getrennt, nur die erste Menge wird erkannt.
4. **Toter Code** entfernt: drei Exporte und alle 18 Treffer. `npx tsc --noEmit --incremental false --noUnusedLocals --noUnusedParameters` meldet nichts mehr.
   Die zwei Einkaufs-Normalisierer (`gastroInventoryBridge.ts`, `silentThinker.ts`) arbeiten absichtlich verschieden: nicht zusammenlegen.

## Paket 2: Begleiter und einheitliche Oberfläche (fertig)
Commit: `fix: Begleiter entschlacken, leere Zustände und Meldungen vereinheitlichen`

1. **Bestätigungskachel** `CompanionActionTile.tsx` (testid `companion-action-tile`) sitzt unter dem Projektkopf, zeigt alle Aktionen ungekürzt, bietet Rückgängig (bei mehreren „Alles rückgängig“) und Öffnen, verschwindet nach 6 s (`COMPANION_TILE_MS`). Berühren startet die Zeit neu. Eine Rückfrage („Jetzt leeren“) bleibt bis zur Antwort. Die alte Quittungsleiste ist weg, die untere Rückgängig-Leiste erscheint bei geöffnetem Begleiter nicht zusätzlich. Nur frisch Erledigtes löst sie aus, nie der alte Verlauf.
2. **Stufe 1 kompakter:** Symbole 32 px in 44-px-Tippfläche, Antworttext ungekürzt (scrollt ab ca. einem Viertel der Höhe).
3. **Stufe 2 Kopf:** nur noch der Zustand („Bereit“, „Hört zu“). „Verdichten & neu beginnen“ steckt im Drei-Punkte-Menü.
4. **Ein Sechseck für beide Stufen:** `CompanionHexButton.tsx`.
5. **Feierabend-Knopf** samt Schalter und Feld entfernt. Alte Backups mit dem Feld laden weiter.
6. **Zuhören:** Sechseck und Schloss vollflächig `#2DD4BF`, Schallwellen statt Mikrofon. Gleiches Symbol im Vorlese-Assistenten. Im Ruhezustand überall das normale Mikrofon.
7. **KI-Regeln zu Maßen** im Prompt und in den Feldbeschreibungen. Zusätzlich holt `measureTitle.ts` Maße in Klammern aus dem Titel (nur Aufgaben und Wissen, beim Einkauf bleibt die Größe).
8. **Tempo:** `shortCommand.ts` erkennt kurze Anlege-Befehle (2–10 Wörter) und schickt sie über Blitz. Löschen, Ändern, Fragen, Termine, Maße und Anhänge bleiben bei der bisherigen Einstufung. „Standard“ gilt als Automatik; „Blitz“, „Nachdenken“ oder ein fest gewähltes Modell haben Vorrang.
9. **Leere Zustände** über `EmptyHint.tsx` in Aufgaben, Wissen, Werkzeuge.
10. **Meldungen** sitzen unter dem Projektkopf, brechen um, lassen Tipps durch. `noticeTone.ts` erkennt Fehler und Hinweise am Text: goldenes Info-Zeichen statt Häkchen, 5,5 s statt 3,2 s.
11. **Darstellung:** alle genannten Stellen behoben. Einzahl/Mehrzahl über `germanCount.ts`.

Tests: `tests/begleiter.spec.ts` (neu), Station 3, 10, 11, 14, 29 und 36 angepasst. Die KI-Antworten sind dort simuliert: Wie gut Gemini die Maß-Regeln befolgt, ist nur mit echtem Schlüssel prüfbar.

## Paket 3: App-Gefühl (fertig)
Commit: `feat: ruhige Übergänge, Scroll-Position und Safe-Area`

1. **Ansichten beginnen oben** über `useViewScroll.ts`. Beim Zurückgehen steht die alte Stelle wieder da, auch nach der Zentrale. Tiefe: Startseite 0, Projekt 1, App-Deck 2, einzelne App 3, Zentrale 4. Nur der Weg zu einer kleineren Tiefe stellt wieder her. Wechsel zwischen Bereichen eines Projekts beginnt oben.
2. **Eine Bewegung für alle Fenster:** 240 ms ein, 180 ms aus. `ModalPresence.tsx` zeigt beim Schließen noch das letzte Bild, gesperrt für Tipps. Der Zustand der App ist sofort umgestellt, die Zurück-Taste ist unverändert. Neue Fenster: Hülle `ModalPresence`, Hintergrund `bandit-overlay bandit-safe`, Karte `bandit-panel`.
3. **Listen weich** über `useSoftList.ts` (als `ref` an das Element, dessen direkte Kinder die Einträge sind): Aufgaben, Einkauf, Wissen, Lager, Wochenplan, Zentrale-Bereiche. Beobachtet Änderungen selbst, die Listen brauchen sonst nichts.
   Dabei behoben: Beim Abhaken sprang ein Eintrag in Aufgaben und Einkauf erst ganz nach oben und dann zu den erledigten.
4. **Bildschirmränder:** `viewport-fit=cover`, Abstand oben und unten in App, Fenstern, Seitenleiste und Cover. `overscroll-behavior-y: contain` gegen versehentliches Neuladen.
5. **Laden:** Inter und JetBrains Mono liegen in der App (`@fontsource-variable`, auch im Offline-Speicher), kein Abruf bei Google. „Ansicht wird geladen…“ erscheint erst nach 350 ms (`LateLoadingHint.tsx`).

Der Schalter „Organische Animationen“ und `prefers-reduced-motion` schalten alles Neue ab (`isMotionReduced` in `services/motion.ts`, dort stehen auch die Zeiten).

Tests: `tests/app-gefuehl.spec.ts` (neu), vier ältere Tests warten jetzt das Ausblenden ab. Der Testrechner zeichnet nur etwa 8 Bilder pro Sekunde, deshalb halten die Tests Bewegungen an festen Zeitpunkten an. Wie flüssig es wirkt, zeigt nur ein echtes Handy.

## Nicht geprüft
Zentrale-Bereich 4 im aufgeklappten Zustand und ein echtes Handy (dort vor allem: Flüssigkeit der Bewegungen, Abstand zu Kamera-Aussparung und Gestenleiste, Ziehen nach unten). Touch-Ziele der übrigen Hauptansichten: alle ≥ 44 px.

## App-Werkstatt: Rest
- Vom 11.12. fertig: Sammelliste mit Abhaken, Kategorie-Knöpfe entfernt, Wochenblock-Löschung.
- 34 Einträge vom 10.12. sind nicht Teil dieses Plans und nicht einzeln geprüft. Viele wurden laut Git-Verlauf am selben Abend bearbeitet (`94a4b57`, `3015388`, `606e3db`, `4629779`):
  Wochenblock-Löschung (2), Foto-Auswertung ohne Vorauswahl, schnellere Sprachantwort, Companion-Farbkonzept, Vorarbeiter-Button, Homescreen, Android-Zurücktaste, Doppelspalte im mittleren Begleiter, Klammer-Zusätze beim Projekttyp, Modul-Auswahl, Sechseck-Schimmer, doppelte Erledigt-Haken, Stufe 2 halten, Chat-Verdichtung, UI/UX-Gesamtüberarbeitung, Projekt-Label im Begleiter, doppelte Textleiste, Denktiefe-Dropdown, Stufe 1/2 vereinheitlichen, Feierabend in Seitenleiste, Mikro/Senden-Knopf, Schloss-Icon, Gedankensprung-Sammler, Icons kleiner/Schrift größer, gegliederte Sprachnotizen, Zeitstempel bei Mitschnitten, Projekt-Farbsystem, Kacheln in der Zentrale, Farbkonzept, Feierabend-Platzierung.
- Geparkte Ideen: schwebendes Sechseck auf Android, Gemini-Modellvergleich „Argon/Neon“, Datenbank-Anbieter.

## Technische Hinweise
- Arbeitsordner `nexusflow-pwa`, Git-Wurzel ist der Ordner darüber. `gh` ist nicht installiert.
- `npm run verify` hängt unter Windows, weil Playwright seinen eigenen Webserver nicht beendet. Deshalb: `npm run build`, dann `npx vite preview --port 4173 --strictPort` im Hintergrund, dann `npx playwright test`. Dazu `npm run self-check`, `npx tsc --noEmit`, `node scripts/self-check.mjs --dist`. Danach den Node-Prozess auf 4173 wirklich beenden. Während der Tests `dist/` nicht neu bauen.
- Zuletzt (nach Paket 3) 65/65 Tests bestanden, ca. 7 Minuten. Station 13 fiel einmal aus (Schalter umlegen und sofort neu laden), danach 24-mal fehlerfrei.
- Kein `npm audit fix`: es tauscht die 3 mittleren Build-Funde gegen einen schwereren.
- `self-check` wacht u. a. über Farben, Schrift ≥ 12 px, Einstellungen mit Schalter in der Zentrale, Voll-Backup und Entry-Chunk ≤ 450 KB (zuletzt 415 KB).
