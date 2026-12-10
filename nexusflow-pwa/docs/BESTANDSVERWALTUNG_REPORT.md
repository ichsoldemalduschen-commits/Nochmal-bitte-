# BANDIT.OS – Status & Logik der Bestandsverwaltung

## Abschnitt 1: Vorlese-Überblick (Zum Nebenbei-Anhören)

Bei Mengen, Einkäufen und Event-Verbrauch bringt Bandit OS heute schon ein paar praktische Rechenhelfer mit, hat aber noch keine echte Lager- oder Bestandsverwaltung. Du kannst bereits Einkaufslisten mit Mengen und Preisen führen, verkaufte Pizzen im Live-Zähler antippen und im Teigrechner aus der erwarteten Besucherzahl sofort den Bedarf an Mehl, Wasser, Tomatensauce, Mozzarella und Euroboxen berechnen lassen. Eine kleine Verbindungslogik prüft dabei, ob berechnete Zutaten schon offen im Einkaufswagen liegen, damit nichts doppelt eingekauft wird.

Was allerdings komplett fehlt, ist das Gegenstück dazu, nämlich wie viel Ware gerade wirklich im Kühlhaus, im Foodtruck oder in der Backstube vorrätig ist. Die App weiß heute nach einem Pizza-Event nicht, wie viele Säcke Mehl noch da sind, sie bucht beim Verkaufen keine Zutaten vom Lager ab und sie bucht abgehakte Kassenbons nicht auf einen Bestand auf. Selbst die Silo-Füllstände der Backstube stehen bisher nur als fester Merktext in einer Wissensnotiz. Immerhin beherrscht die App an drei Stellen bereits sauberen deutschen Excel-Export mit Semikolon und Komma-Zahlen. Genau darauf lassen sich eine schnelle Bestandsaufnahme per Sprache und ein sauberer Hin-und-Zurück-Abgleich mit Excel direkt aufbauen.

---

## Abschnitt 2: Ist-Zustand & echte Code-Logik

### 1. Bestehende Datenmodelle & Storage-Keys (`src/types.ts`, `src/services/storage.ts`, `src/data/pizzaBanditTsaSeed.ts`)

| Bereich | Typ / Interface (`src/types.ts`) | Storage-Key / Speicherort (`storage.ts`) | Was tatsächlich gespeichert wird |
| :--- | :--- | :--- | :--- |
| **Einkaufswagen** | `CartItem` (`Z. 167–180`) | `projects[].cart[]` in `nexusflow_pwa_v1_state` (`IDB_STATE_KEY`) | `id`, `title`, `quantity` (Freitext z. B. `'10 Stück'`), `price`, `completed`, `boughtAt`, `procurementCheck`, `customMeta`. **Keine** Ist-Menge im Lager, **keine** Einheitenzahl, **kein** Mindestbestand. |
| **Pizza-Katalog** | `PizzaCatalogItem` (`Z. 282–289`) | `banditos_pizza_catalog_v1` (`PIZZA_CATALOG_KEY`) | `id`, `title`, `price`, `portionScope`, `doughWeightGrams`, `unitCost` (5 Standard-Pizzen in `DEFAULT_PIZZA_CATALOG`, Z. 1588–1629). Keine Stücklisten-Zutaten je Sorte hinterlegt. |
| **POS-Zähler-Slots** | `PosPizzaSlot` (`Z. 292–301`) | `banditos_pos_slots_v1` (`POS_SLOTS_KEY`) | 3 aktive Sorten-Slots; `savePosSlots` (Z. 1668–1672) setzt `count: 0` explizit beim Speichern zurück, damit bei Neustart sauber bei 0 gezählt wird. |
| **Event-Abrechnungen** | `EventSalesLog` (`Z. 265–277`) | `eventSalesLogs[]` in `AppStateSnapshot` (`nexusflow_pwa_v1_state`) | `timestamp`, `eventName`, `projectId`, `totalPizzas`, `grossRevenue`, `cogsTotal`, `grossProfit`, `firetruckTipFund`, `items: PosSoldVariety[]`. Reine Finanz-/Verkaufshistorie. |
| **Teigrechner-Vorgaben** | `DoughCalcDefaults` (`Z. 304–308`) | `banditos_dough_calc_defaults_v1` (`DOUGH_CALC_DEFAULTS_KEY`) | Standardwerte: `defaultBallWeightGrams: 265`, `defaultHydrationPercent: 68`, `defaultBallsPerBox: 12` (Z. 1674–1678). |
| **Projekt-Metadaten** | `CustomMeta` in `Project` (`Z. 203`) | `projects[].customMeta` in `nexusflow_pwa_v1_state` | `posTapClicker.tsx` schreibt `letztesEventUmsatz` & `feuerwehrautoFondsGesamt`; `eventQuantityCalc.tsx` schreibt `geplanteTeigballen` & `benoetigteEuroboxen`; Seed (`pizzaBanditTsaSeed.ts`) hält statisch z. B. `boxKapazitaet: '12 Pizzaballen-Boxen'`. |
| **Gescannte Belege** | `ScannedReceipt` & `ScannedReceiptItem` (`Z. 353–375`) | `banditos_scanned_receipts_v1` (`STORAGE_KEYS.SCANNED_RECEIPTS`) | Händler, Datum, Brutto/Netto/MwSt, Kategorie und Artikelzeilen (`title`, `quantity`, `price`). |
| **Statische Bestandsnotiz (Seed)** | `KnowledgeItem` (`kind: 'info'`) | `proj-baeckerei` -> `knowledge` (`pizzaBanditTsaSeed.ts`) | Nur unstrukturierter Statik-Text: `'Silo 1 (Weizen T550): 1.450 kg | Silo 2 (Roggen T1150): 820 kg'`. Wird nirgends gerechnet oder aktualisiert. |

---

### 2. Echter Datenfluss heute zwischen Pizzazähler, Teigrechner, Einkaufswagen & Bestand

```text
  [1] Besucher- & Teigballen-Kalkulator (eventQuantityCalc.tsx)
      Formel: targetBalls = ceil(visitors * conversion * (1 + safetyBuffer))
              flourKg = totalDoughG / (1 + hydration + 0.03) / 1000
              sugoKg  = targetBalls * 85g | fiorDiLatteKg = targetBalls * 95g
         ├── Button „In Einkaufswagen übertragen“ -> schiebt blind 3 CartItems in Project.cart
         └── Button „Fehlende Zutaten abgleichen“ -> computeDoughRestockItems(...)
                                                       │
                                                       ▼
  [2] Live-Verkaufs-Clicker / POS (posTapClicker.tsx)  │
      Zählt verkaufte Pizzen (Slots)                  │
         ├── Button „Event-Abschluss buchen“           │
         │      -> schreibt EventSalesLog + Projekt-Meta (KEIN Rohstoff-Abzug!)
         │      -> setzt Zähler-Slots auf 0 zurück     │
         └── Schublade „Verbrauch nachordern“          │
                -> computePosRestockItems(totalPizzas, openCartTitles)
                   (160g Mehl, 95g Fior di Latte, 85g Sugo, 1 Karton je Pizza)
                                                       │
                                                       ▼
  [3] Gastro-Brücke (src/services/gastroInventoryBridge.ts)
      Prüft über normalizeCartComparisonText + tokensMatch (isTitleInOpenCart),
      ob der Zutatentitel bereits als offener Artikel in Project.cart steht!
         └── Ergebnis: Nachorder-Vorschläge -> onAddCartItems(...) -> Project.cart

  [4] Einkaufswagen (CartView.tsx + FloatingCartOverlay.tsx)
      Zeigt offene Artikel + ProcurementCheckPanel + „Kürzlich besorgt“ (`completed: true`).
      Abhaken verschiebt den Artikel nur in „Kürzlich besorgt“ — KEIN Lager-Zugang!

  [5] Belegscanner (ReceiptScanView.tsx)
      Extrahiert Positionen -> kann neue CartItems anlegen oder bestehende abgleichen — KEIN Lager-Zugang!
```

### 3. Vorhandene deutsche Excel-CSV-Exporte im Repo

Die App generiert an **drei Stellen** bereits echte deutsche Excel-CSVs mit `UTF-8-BOM` (`\uFEFF`), Semikolon-Trenner (`;`), Zeilenumbruch `\r\n` und Komma als Dezimaltrennzeichen:
1. **`src/services/exportBridge.ts` (`exportEventSalesToCsv` / `exportSalesLogsCsv`, Z. 4–38 & 107):** Exportiert `EventSalesLog[]` (Aufruf in `SystemAndBackupSection.tsx`, Z. 308–316).
2. **`src/services/receiptForeman.ts` (`exportReceiptsToGermanCsv`, Z. 510–544):** Exportiert `ScannedReceipt[]` gefiltert nach Monat/Projekt inkl. sauberen Escapings (`escapeCsvField`, `formatEuroDe`, Aufruf in `ReceiptScanView.tsx`, Z. 475–487).
3. **`src/plugins/haccpProtocol.tsx` (`buildHaccpCsv`, Z. 61–89):** Exportiert `HaccpLogEntry[]` mit `escapeCsvCell` und `formatGermanTemp`.

---

### 4. Ehrliche Lückenanalyse: Was heute komplett fehlt (und warum `gastroInventoryBridge` noch kein Lager ist)

Trotz des Namens `gastroInventoryBridge.ts` existiert heute **noch keine Bestandsverwaltung**:
- **Kein Bestands-Datenmodell:** Es gibt kein `InventoryItem` / `StockEntry`-Interface, keinen Storage-Key für Lagerbestände in `STORAGE_KEYS` und kein Feld auf `Project` oder `AppStateSnapshot`.
- **Keine Ist-Mengen & Lagerorte:** `isTitleInOpenCart` prüft ausschließlich gegen offene Einkaufswagen-Einträge (`!cartItem.completed`) — es weiß nicht, ob noch 25 kg Tipo 00 im Trailer oder 1.450 kg im Backstuben-Silo liegen.
- **Keine Mengeneinheiten-Normalisierung:** `CartItem.quantity` ist ein unstrukturierter String (`'10 Stück'`, `'2 Paar'`, `'1x'`), mit dem weder Mengen subtrahiert noch Mindestbestände verglichen werden können.
- **Kein Verbrauch-Abzug bei POS-Abschluss:** `handleCheckoutEvent` (`posTapClicker.tsx:156-183`) bucht nur Euro-Beträge in `EventSalesLog` und `customMeta`; verkaufte Pizzen reduzieren keinen Bestand.
- **Kein Wareneingang:** Weder das Abhaken eines Artikels in `CartView` noch das Bestätigen eines Belegs in `ReceiptScanView` erhöht einen Bestand.
- **Kein CSV-Import:** Im gesamten Repo gibt es weder einen CSV-Parser noch einen Datei-Import für Tabellen (der einzige Datei-Import im Backoffice akzeptiert `.json` in `SystemAndBackupSection.tsx`).

---

## Abschnitt 3: Anknüpfungspunkte für Sprache ↔ Excel-CSV-Roundtrip

Um später eine leichte, alltagstaugliche Bestandsverwaltung ohne Überladung zu bauen, lassen sich die drei Bausteine exakt an bestehende Strukturen andocken:

### a) Schnelles Einsammeln von Beständen per Sprache
- **Datenmodell (`src/types.ts` & `src/services/storage.ts`):**
  - Ein schlankes `InventoryItem` definieren: z. B. `id`, `projectId`, `name`, `category`, `location` (Lagerort wie Foodtruck, Kühlung, Backstube, Silo 1), `currentQty` (Zahl), `unit` (`kg`, `l`, `Stk.`, `Box`, `Sack`), `minQty` (Mindestbestand), `unitPrice` (optional), `supplier` (optional) und `updatedAt`.
  - Ablage als `inventory?: InventoryItem[]` in `AppStateSnapshot` (`nexusflow_pwa_v1_state`) oder als eigener `STORAGE_KEYS`-Eintrag mit Aufnahme in `FullBackupV2`. Bei Ablage im `AppStateSnapshot` wandert der Bestand ohne Zusatzaufwand direkt über den bestehenden `CloudSyncPanel` zwischen Galaxy Z Flip 7 und PC mit!
- **Sprach-Router (`src/services/aiRouter.ts` & `src/App.tsx`):**
  - `voiceModeClassifier.ts` besitzt bereits den **Sammel-Modus** (`SILENCE_COLLECT_MS = 5500` ms Pausenzeit) – ideal für einen Gang durch Lager/Kühlung ("Noch 18 Sack Tipo 00 im Hänger, 6 Pack Fior di Latte, Sugo fast leer nur noch 3 Dosen...").
  - `AiActionType` und `AI_ROUTER_RESPONSE_SCHEMA` um Bestandsaktionen ergänzen (z. B. `SET_STOCK_ITEM`, `ADJUST_STOCK_DELTA`).
  - `buildWorkspaceContextSummary` (`aiRouter.ts:487-532`) um eine kompakte Übersicht bestehender Bestandsartikel (`id`, `name`, `currentQty`, `unit`, `location`) erweitern; bestehende Normalisierungslogik wie `normalizeCartComparisonText` (`gastroInventoryBridge.ts:38`) lässt sich für den Abgleich zwischen gesprochenem Artikelnamen und Bestandseintrag direkt wiederverwenden.
  - Nach `applyAiPlanToAppState` optional Abgleich gegen `minQty`: fällt `currentQty < minQty`, kann mit einem Tipp (oder per Bestätigung) ein Nachbestellvorschlag in `Project.cart` landen.

### b) Deutscher Excel-CSV-Export (`UTF-8-BOM`, `;`-Trenner, Komma-Dezimal)
- **Gemeinsamen CSV-Helfer extrahieren (`src/services/exportBridge.ts`):**
  - Die aktuell auf drei Dateien verteilten Hilfsfunktionen (`receiptForeman.ts:510`, `exportBridge.ts:4`, `haccpProtocol.tsx:68`) teilen identische Anforderungen (`'\uFEFF'` BOM vorangestellt, `;` als Feldtrenner, RFC-4180-Anführungszeichen bei `;` / `"` / Zeilenumbruch, `\r\n` Zeilenenden, Dezimalkomma statt Punkt).
  - Ein zentraler Helper `buildGermanCsv(headers, rows)` + `downloadCsvFile(filename, content)` vermeidet Code-Duplikation.
- **Sauberes Roundtrip-Spaltenschema für den Export:**
  - Feste maschinen- und menschenlesbare Spaltenköpfe festlegen, z. B.:
    `ID;Projekt;Artikel;Kategorie;Lagerort;Ist_Menge;Einheit;Mindestbestand;Nachbestell_Bedarf;EP_Netto_EUR;Lieferant;Stand`
  - **Wichtig für Excel-Roundtrip:** Eine stabile `ID`-Spalte ganz links (analog zu `exportReceiptsToGermanCsv` in `receiptForeman.ts:539`) erlaubt beim Re-Import eine zweifelsfreie Zuordnung, selbst wenn Artikelname, Kategorie oder Menge in Excel umbenannt wurden; Zeilen ohne `ID` (vom Nutzer neu in Excel darunter getippt) werden automatisch als neue Artikel erkannt.
  - **UI-Andockpunkt:** Direkt im Bestands-Bereich/Plugin sowie gebündelt in der Zentrale (Bereich 5 neben `POS-Abrechnungen als CSV exportieren` in `SystemAndBackupSection.tsx:308–316`).

### c) Späterer CSV-Re-Import nach manueller Excel-Nachbearbeitung
- **Parser & Encoding-Robustheit (`src/services/exportBridge.ts` oder `src/services/inventoryCsv.ts`):**
  - Beim Einlesen von Dateien aus deutschem Excel muss ein kleiner Client-CSV-Parser (ohne fette Fremdbibliothek, ca. 60–90 Zeilen) drei reale Excel-Eigenheiten abfangen:
    1. Optionalen `UTF-8-BOM` (`\uFEFF`) am Dateianfang entfernen; falls Umlaute beim Lesen mit UTF-8 `TextDecoder` durch Excel „CSV (Trennzeichen-getrennt)“ als `Windows-1252` kaputt wirken (`\uFFFD`), sauber auf `windows-1252` / `iso-8859-1` zurückfallen.
    2. Trennzeichen aus Kopfzeile erkennen (`;` Standard, Fallback `,` oder Tab) und gequotete Zellen (`"..."` inkl. `""`-Escape) korrekt parsen.
    3. Deutsche Dezimalzahlen (`"12,5"` oder `"1.450,0"`) sicher in JavaScript-`number` parsen.
- **Abgleichs- & Vorschau-Workflow vor dem Überschreiben (`handleBackupUpload`-Muster aus `SystemAndBackupSection.tsx:166–201`):**
  - Keine blinde Überschreibung beim Dateiwahl-Dialog, sondern Vorschau-Karte (Dry-Run): z. B. `"14 Artikel aktualisiert · 2 neu angelegt · 1 ungültige Zahlenzeile übersprungen"`.
  - Matching-Reihenfolge: (1) exakte `ID`, (2) Fallback über normalisierten Namen + Lagerort (`normalizeCartComparisonText`), (3) sonst Neuanlage.
  - Optionales Feld direkt nach Re-Import: Ein-Klick-Knopf `"Alle Artikel unter Mindestbestand auf Einkaufsliste setzen"`, der nahtlos an die bestehende Dubletten-Prüfung `isTitleInOpenCart` (`gastroInventoryBridge.ts:70`) andockt.
