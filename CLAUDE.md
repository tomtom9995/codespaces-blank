# Arbeitsregeln für Claude

Projekt: mobiler Restaurant-Simulator als Web-App (TypeScript + Vite + Three.js). Spezifikation und Fortschritt: siehe `PLAN.md`.

## Ablauf
- **Ein Schritt pro Session** (Tabelle „Session-Schritte“ in `PLAN.md`): angefangene Schritte `[~]` zuerst fortsetzen, oft committen und pushen, am Ende PR öffnen bzw. aktualisieren und stoppen.
- Vor jedem Commit: `npm run check` (Typecheck + Tests) und `npm run build` müssen grün sein.
- `PLAN.md`-Checkboxen pflegen.
- PR-Beschreibung endet mit dem Abschnitt **„So testest du am Handy“**: 3–5 konkrete Prüfschritte.

## Architektur (verbindlich)
- `src/sim/`: reine Spiellogik. Keine Imports aus `three`, `src/render`, `src/ui`, `src/input`, kein DOM/`window`/`localStorage`. Fester Tick (10/s), deterministisch über Seed-RNG (`src/sim/rng.ts`), Zustand JSON-serialisierbar (keine Klassen/Maps im State). Wird von `tests/architecture.test.ts` geprüft.
- `src/render/`: Three.js, liest nur den Sim-Zustand.
- `src/ui/`: HTML/CSS-Overlay, spricht über Commands/Events mit der Sim.
- `src/input/`: Gesten (DOM-freie Logik in `gestures.ts`, DOM-Bindung in `touch.ts`).
- Keine weiteren Frameworks (kein React, keine Game-Engine). Externe Assets nur CC0 und nur über die Pipeline: Rohdateien nach `assets/models/`, dann `npm run assets` (schreibt `public/models/` + Manifest). Fehlende Modelle → prozedurale Grundform.

## Sim-Module (`src/sim/`)
- `state.ts` Zustand/Typen, `sim.ts` Tick, `world.ts` Bauen/Sitzplätze, `pathfinding.ts` A*, `movement.ts` Laufen
- `guests.ts` Gästegruppen, `staff.ts` Personal + Jobs, `tasks.ts` Aufgaben-Queue, `economy.ts` Tageszyklus, `menu.ts` Speisekarte, `sales.ts` Bestseller & Ladenhüter
- `content.ts` Standorte, Küchen/Rezepte, Gästetypen, Werbung, Zutaten, Looks, Namen
- `calendar.ts` Wochentage, Jahreszeiten, Wetter, Öffnungszeiten, Andrangskurve · `zones.ts` Grundstück (Raum/Terrasse/Biergarten), Wände, Grundrisse · `expansion.ts` Ausbau-Käufe · `business.ts` Nebengeschäft + Keller-Club
- `reservations.ts` Reservierungsbuch · `story.ts` Ruf, Image, Effekte, Ereignisse/Handlungsstränge (`autoDecide` für Tests)
- `marketing.ts` Werbekanäle, Aktionen, Gästemix, Andrang
- `feedback.ts` Ambiente, Kennzahlen, Gästestimmen · `advisor.ts` Restaurant-Check (Bedürfnis-Leisten) · `goals.ts` Ziele
- Inhalte als Daten: `src/content/*.json` mit Schema in `src/content/index.ts` (`SCHEMAS`), geprüft von `tests/content.test.ts`; Spielertexte dort als `{ de, en }`, Anzeige über `loc()`
- `commands.ts` einzige Schreib-Schnittstelle für die UI, `scenarios.ts` Neues Spiel + Demo, `config.ts` Balancing-Konstanten
- Spielstand-Format ändert sich → `SAVE_VERSION` in `state.ts` erhöhen und in `migrate()` hochrüsten, damit Spieler ihren Stand behalten.
- Gäste in der Schlange stehen außerhalb des Rasters (`glide` statt `path`); `isOutside()` vor Pfadsuche prüfen.
- Zum Debuggen im Browser: `__game.skip(n)` spult n Ticks vor, `__game.sim` ist der Zustand.

## Tests
- Vitest, Tests liegen in `tests/`.
- Balancing-Test (ab M4): 7 Spieltage headless mit festem Seed – Standard-Setup macht Gewinn, ohne Kellner gehen Gäste verloren.

## Screenshots
- `npm run build && npm run shot` → `screenshots/demo.png` (iPhone-Viewport 390×844, Touch, `?scenario=demo`).
- Optionen: `npm run shot -- --query "scenario=demo&debug=1" --name debug --scale 1`
- Nutzt `playwright-core` mit dem vorinstallierten Chrome (`$CHROME_PATH`), WebGL über `--use-angle=swiftshader --enable-unsafe-swiftshader`. Bricht bei Seitenfehlern ab.
- Screenshots selbst ansehen und Fehler beheben. `screenshots/` ist nicht eingecheckt.
- **Layout-Check:** `npm run build && npm run layout` (läuft auch im CI). Er öffnet alle Menüs auf iPhone hoch, iPad quer und im Mac-Fenster und meldet Bedienelemente, die aus dem Bild ragen, abgeschnittenen Text, verdeckte Knöpfe und Touch-Ziele unter 44 px (`--strict` macht Letzteres zum Fehler, `--only iphone` prüft nur eine Größe). Bericht und Bilder liegen in `screenshots/layout/`. Neue Menüs bzw. Reiter in `SCENES` in `scripts/layout.mjs` eintragen. `--lang en` prüft die englische Oberfläche (im CI fürs iPhone). `--text large` prüft die große Schrift (Optionen › Schrift, ebenfalls im CI).
- **Platzier-Check:** `npm run build && npm run place` (läuft im CI). Er prüft auf iPhone, iPad quer und Mac mit Maus, dass ein 4er-Set samt Drehen nach höchstens 3 Gesten steht (Set wählen, ↻, auf den Boden tippen).

## Textregel (UI)
- **Deutsch und fertig:** keine englischen Wörter, kein TODO, keine Platzhalter, keine Hinweise auf KI oder Claude.
- **Klar statt vage:** sagen, was ist und was passiert („Kostet 600 €“), nicht „sollte“, „eventuell“, „wahrscheinlich“.
- **Kurz:** Knöpfe höchstens 32 Zeichen, eine Zeile am Handy. Erklärungen gehören in eine Zeile darunter, nicht in den Knopf.
- **Du-Form, aktiv, Zahlen über `formatMoney`**, typografische Anführungszeichen („…“), keine doppelten Leerzeichen.
- **Geprüft:** `tests/texts.test.ts` scannt die Texte im Code. Der Layout-Check meldet sichtbares „undefined“, „NaN“, „[object Object]“.

## Sprachen (i18n)
- Texte über `t('Deutscher Text {x}', { x })` aus `src/i18n` (gettext-Stil: der deutsche Text ist der Schlüssel). Englisch in `src/i18n/en.ts`; `tests/i18n.test.ts` verlangt für jedes `t('…')` eine Übersetzung mit denselben Platzhaltern und meldet deutschen Text außerhalb von `t()`.
- Keine Sätze aus Teilen zusammensetzen (Endungen, „steigt“/„sinkt“ einsetzen): lieber zwei ganze Sätze. Werte nur als Platzhalter, kein `${…}` in `t()`.
- Zahlen über `num()`/`euro()` bzw. `formatMoney`, nie `toFixed().replace('.', ',')` oder `'de-DE'` fest.
- Logik vergleicht keine Texte (Fehler als Codes, Text erst für die Anzeige).
- Sprache: `?lang=en`, Optionen › Sprache, sonst Browsersprache.

## Konventionen
- Code und Kommentare Englisch, UI-Texte Deutsch.
- Beträge über `formatMoney` (`Intl.NumberFormat('de-DE')`).
- Mobile: Touch-Ziele ≥ 44 px, Safe-Area-Insets beachten, kein Service Worker.
- URL-Parameter: `?debug=1`, `?scenario=demo`, `?seed=<n>`, `?quality=low|medium|high`, `?webgl=1` (WebGL2 erzwingen), `?lang=de|en`, `?text=large`, `?menu=1` (Startbildschirm auch in der Demo).
- Screenshots je Qualitätsstufe: `npm run shot -- --query "scenario=demo&quality=low" --name q-low`.
