# Grundsanierung BANDIT.OS: Übergabe und 3-Pakete-Plan

Stand: 11.12.2026. Veröffentlicht ist Commit `2aedbce` (`main` und GitHub). Paket 1 liegt als Commit darüber nur lokal auf `sanierung`.
Zeilennummern gelten für `2aedbce` und können durch Paket 1 leicht verschoben sein. Vor dem Ändern kurz per Suche bestätigen.

**Status:** Paket 1 fertig, nicht gepusht. Paket 2 und 3 offen. Start von Paket 2 und jeder Push brauchen das Ja des Nutzers.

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

## Paket 2: Begleiter und einheitliche Oberfläche
Commit: `fix: Begleiter entschlacken, leere Zustände und Meldungen vereinheitlichen`

Aus der App-Werkstatt (11.12., offen oder nur teilweise umgesetzt):
1. **Bestätigungskachel.** In Stufe 1 fährt eine Kachel von oben ein, zeigt vollständig, was gemacht wurde, bietet Rückgängig/Öffnen und verschwindet nach ca. 6 s. Sie ERSETZT die Quittungsleiste (`CompanionStageOne.tsx`, `companion-stage1-receipt`), kommt nicht zusätzlich.
2. **Stufe 1 kompakter.** Symbole oben rechts und die Knöpfe „Rückgängig“/„Öffnen“ optisch kleiner, Text nicht mehr abgeschnitten. Tippfläche bleibt mindestens 44 px.
3. **Stufe 2 Kopf.** Wort „Begleiter“ und die Leiste „Verdichten & neu“ entfernen, Funktion ins Drei-Punkte-Menü (`CompanionChatSheet.tsx`, `companion-distill-reset-btn`).
4. **Stufe 2 Senden-Knopf** als Sechseck wie in Stufe 1 (`CompanionComposer.tsx`, `companion-combined-action-btn`, heute rund). Es darf weiterhin nur ein Sechseck sichtbar sein.
5. **Feierabend-Knopf** aus Stufe 1 und 2 entfernen (`feierabend-quick-chip`), samt Schalter in `AiAndVoiceSection.tsx:772` und Feld `feierabendQuickChipEnabled` (types, storage, App, VoiceModal, useVoiceSession). Alte Backups mit dem Feld müssen weiter ladbar sein. Feierabend bleibt in der Seitenleiste und per Sprache.
6. **Zuhören erkennbar** auch bei Tageslicht: eigenes Symbol (z. B. Schallwellen) statt gleichem Mikrofon, überall dieselbe Farbe. Heute ist das Schloss grün; Stufe 2 zeigt im Ruhezustand ein durchgestrichenes Mikrofon, Stufe 1 ein normales.
7. **KI-Regeln** (`aiRouter.ts`, Prompt um 2060–2125, Felder um 726): Maße nie in den Titel, sondern gegliedert in die Details („Windfang-Verdeckung“ statt „Maße Windfang-Verdeckung (Tiefe 66,5 cm)“). Bei unvollständigen Maßen nennen, was erfasst ist und was für den Zuschnitt fehlt.
8. **Tempo.** Kurze, eindeutige Befehle automatisch über „Blitz“ (`resolveEffectiveThinkingDepth`, `aiRouter.ts:318`). Fotos und Tiefenanalysen bleiben „Tief“, eine ausdrückliche Wahl des Nutzers hat Vorrang.

Aus der Prüfung:

9. **Leere Zustände** für Tasks, Wissen und Werkzeuge (`showExtrasSection`, `FrontWorkspace.tsx:545`): je ein ruhiger Satz, Stil wie bei Bestand/Wochenplan.
10. **Meldungen** (`App.tsx:6019`, `notify` bei 805): verdecken den Projektnamen, schneiden Text ab, zeigen auch bei Fehlern ein Häkchen.
11. **Darstellung.** Zähler im Einkaufskopf liegt unter der Lupe (`CartView.tsx`, um 280); doppeltes Plus (`+ Regel hinzufügen`, `+ Neues Projekt`, `+ Neue Aufgabe`, `+ Bestand`, `+ Block` neben Plus-Symbol); Kachel „Bestandsverwaltun-g“ bricht um (`MiniAppGrid.tsx:145`); Zentrale-Bereich 4 gequetscht durch langen Statustext (`ZentralePrimitives.tsx:60`); „1 Eintrag/Einträge“ (`aiRouter.ts:1963`); technisches „/ cart“ (`CompanionMessageItem.tsx:205`).

Betroffene Tests in `tests/mobile-guard.spec.ts`: Station 29 (3264, Feierabend-Chip) und Station 36 (um 4382, Verdichten-Knopf).

## Paket 3: App-Gefühl
Commit: `feat: ruhige Übergänge, Scroll-Position und Safe-Area`

Nach gefühlter Wirkung:
1. **Ansichten beginnen oben.** Die Scroll-Position wird nirgends zurückgesetzt (Startseite bei 696 px → Projekt öffnet bei 696 px, bestätigt). Beim Zurückgehen die alte Stelle wiederherstellen.
2. **Eine Bewegung für alle Fenster**, ein und aus (ca. 240/180 ms). Gemessen ohne Einblendung: Begleiter Stufe 2, Projekt-Einstellungen, „Neues Projekt“. Nur die Seitenleiste schließt animiert. Zurück-Taste (`App.tsx`, ab 1456) muss weiter funktionieren.
3. **Listen weich:** Aufklappen, Abhaken, Löschen ohne Höhensprung.
4. **Bildschirmränder:** In `index.html` fehlt `viewport-fit=cover`, dadurch wirken die vorhandenen `safe-area`-Abstände nicht. Auch oben Abstand geben. `overscroll-behavior` gegen versehentliches Neuladen.
5. **Laden:** Schriften kommen von Google und sind offline nicht abgesichert → mitliefern. „Ansicht wird geladen…“ (`App.tsx:178`) nur nach kurzer Verzögerung.

Schalter „organische Animationen“ (`html[data-organic-motion="off"]`) und `prefers-reduced-motion` gelten auch für alles Neue.

## Nicht geprüft
Zentrale-Bereich 4 im aufgeklappten Zustand und ein echtes Handy. Touch-Ziele der übrigen Hauptansichten: alle ≥ 44 px.

## App-Werkstatt: Rest
- Vom 11.12. fertig: Sammelliste mit Abhaken, Kategorie-Knöpfe entfernt, Wochenblock-Löschung.
- 34 Einträge vom 10.12. sind nicht Teil dieses Plans und nicht einzeln geprüft. Viele wurden laut Git-Verlauf am selben Abend bearbeitet (`94a4b57`, `3015388`, `606e3db`, `4629779`):
  Wochenblock-Löschung (2), Foto-Auswertung ohne Vorauswahl, schnellere Sprachantwort, Companion-Farbkonzept, Vorarbeiter-Button, Homescreen, Android-Zurücktaste, Doppelspalte im mittleren Begleiter, Klammer-Zusätze beim Projekttyp, Modul-Auswahl, Sechseck-Schimmer, doppelte Erledigt-Haken, Stufe 2 halten, Chat-Verdichtung, UI/UX-Gesamtüberarbeitung, Projekt-Label im Begleiter, doppelte Textleiste, Denktiefe-Dropdown, Stufe 1/2 vereinheitlichen, Feierabend in Seitenleiste, Mikro/Senden-Knopf, Schloss-Icon, Gedankensprung-Sammler, Icons kleiner/Schrift größer, gegliederte Sprachnotizen, Zeitstempel bei Mitschnitten, Projekt-Farbsystem, Kacheln in der Zentrale, Farbkonzept, Feierabend-Platzierung.
- Geparkte Ideen: schwebendes Sechseck auf Android, Gemini-Modellvergleich „Argon/Neon“, Datenbank-Anbieter.

## Technische Hinweise
- Arbeitsordner `nexusflow-pwa`, Git-Wurzel ist der Ordner darüber. `gh` ist nicht installiert.
- `npm run verify` hängt unter Windows, weil Playwright seinen eigenen Webserver nicht beendet. Deshalb: `npm run build`, dann `npx vite preview --port 4173 --strictPort` im Hintergrund, dann `npx playwright test`. Dazu `npm run self-check`, `npx tsc --noEmit`, `node scripts/self-check.mjs --dist`. Danach den Node-Prozess auf 4173 wirklich beenden. Während der Tests `dist/` nicht neu bauen.
- Zuletzt (nach Paket 1) 53/53 Tests bestanden, ca. 7 Minuten. Station 13 fiel einmal aus (Schalter umlegen und sofort neu laden), danach 24-mal fehlerfrei.
- Kein `npm audit fix`: es tauscht die 3 mittleren Build-Funde gegen einen schwereren.
- `self-check` wacht u. a. über Farben, Schrift ≥ 12 px, Einstellungen mit Schalter in der Zentrale, Voll-Backup und Entry-Chunk ≤ 450 KB (zuletzt 410 KB).
