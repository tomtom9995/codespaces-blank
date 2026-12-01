# Restaurant-Simulator – Plan

Mobiler Restaurant-Simulator (Aufbau-Sim im Stil von „Restaurant Empire“, 2003) als Web-App, getestet am Handy per Link (GitHub Pages).

## Stack
- TypeScript (strict) + Vite, Three.js für 3D, UI als HTML/CSS-Overlay, Vitest
- Deployment: GitHub Actions → GitHub Pages bei Push auf `main`, Vite `base: './'`
- Keine weiteren Frameworks (kein React, keine Game-Engine)

## Architektur
- `src/sim/`: reine Spiellogik, **keine** Imports aus `three` oder DOM. Fester Tick (10/s), deterministisch mit Seed-RNG, Zustand komplett serialisierbar.
- `src/render/`: Three.js liest nur den Sim-Zustand, interpoliert Bewegungen zwischen Ticks.
- `src/ui/`: HTML-Overlay, spricht über Commands/Events mit der Sim.
- `src/input/`: Touch – 1 Finger schieben, Pinch-Zoom, Tippen = auswählen.
- `src/app/`: Verdrahtung (URL-Parameter, Szenarien, Loop).

## Spiel (MVP)
- Raster ca. 12×16 (Hochformat). Objekte: Tisch (2er/4er), Stuhl, Herd, Theke, Pflanze – mit Kosten, platzieren/verkaufen.
- Gäste: kommen → warten auf Tisch → setzen sich → bestellen → warten → essen → zahlen → gehen. Läuft die Geduld ab, gehen sie verärgert.
- Personal: Kellner (Bestellung, Servieren, Kassieren, Abräumen), Koch (am Herd). Aufgaben-Queue, freies Personal nimmt die nächste Aufgabe. A*-Wegfindung.
- Speisekarte: 4 Gerichte mit Preis, Wareneinsatz, Kochzeit. Zu hohe Preise senken die Zufriedenheit.
- Wirtschaft: Kasse, Wareneinsatz, Löhne + Miete pro Tag. Ein Tag ≈ 4 Min bei 1×, danach Tagesbericht (Umsatz, Kosten, Gewinn, bediente/verlorene Gäste, Bewertung 0–5 ★). Bewertung steuert den Gästeandrang. 3 Tage im Minus = Game Over.
- Tempo: Pause/1×/2×/4×. Autosave in localStorage nach jedem Tag.

## Optik
- Isometrische Orthografie-Kamera, Low-Poly-Diorama, prozedurale Meshes aus Grundformen (keine externen Assets), warme Pastellpalette, Flat Shading, weiche Schatten.
- Figuren: Kapsel + Kopf mit Laufwippen, Status-Icons über den Köpfen, „+12 €“ steigt beim Bezahlen auf.
- InstancedMesh für den Boden, devicePixelRatio max. 2, Ziel 60 fps auf einem Mittelklasse-Handy.

## Mobile-Pflichten
- viewport-fit=cover, Safe-Area-Insets, 100dvh, kein Pull-to-Refresh/Doppeltipp-Zoom
- Touch-Ziele ≥ 44 px; Bauen mit Vorschau (grün/rot) + ✓/✕-Buttons
- Bei Tab-Wechsel pausieren, Delta-Zeit begrenzen
- Unten rechts klein: Commit-Kurz-SHA + Build-Zeit
- `?debug=1` → FPS, eruda-Konsole, Sim-Infos; `?scenario=demo` → fertiges Restaurant mit Gästen
- Web-App-Manifest (standalone, Hochformat), aber **kein** Service Worker
- Texte Deutsch, Beträge via `Intl.NumberFormat('de-DE')`

## Meilensteine (jeder endet deploybar und am Handy testbar)

### M0 Gerüst
- [x] Vite + TypeScript (strict) + Three.js, Vitest
- [x] Isometrisches Bodenraster 12×16 (InstancedMesh) mit Diorama-Sockel und Rückwänden
- [x] Pan (1 Finger) / Pinch-Zoom / Tippen markiert eine Fliese (+ Mausrad am Desktop)
- [x] Fester Sim-Tick 10/s mit Seed-RNG, serialisierbarer Zustand, Delta-Clamp, Pause bei Tab-Wechsel
- [x] Build-Info (Kurz-SHA + Build-Zeit) unten rechts
- [x] `?debug=1`: FPS, Sim-Infos, eruda (lazy geladen)
- [x] Mobile: viewport-fit=cover, Safe-Areas, 100dvh, kein Pull-to-Refresh/Doppeltipp-Zoom, Manifest
- [x] CI: Typecheck, Tests, Build; Pages-Deploy bei Push auf `main`
- [x] `npm run shot`: Screenshot im iPhone-Viewport
- [x] Architekturtest: `src/sim` importiert weder `three` noch DOM
- Hinweis: `?scenario=demo` zeigt in M0 nur den leeren Raum; Inhalt folgt ab M2/M3.

### M1 Sim-Kern
- [ ] Raster mit Belegung, Objektkatalog (Tisch 2er/4er, Stuhl, Herd, Theke, Pflanze) mit Kosten
- [ ] Platzieren/Verkaufen als Commands (headless)
- [ ] A*-Wegfindung auf dem Raster
- [ ] Gäste: Spawn am Eingang, warten auf Tisch, setzen sich, gehen wieder
- [ ] Headless-Tests (deterministisch mit festem Seed)

### M2 Bauen & Darstellung
- [ ] Sim-Zustand sichtbar (Objekte, Gäste) mit Interpolation
- [ ] Baumodus mit Katalog, Vorschau grün/rot, ✓/✕-Buttons
- [ ] Kosten abziehen, Verkaufen
- [ ] `?scenario=demo` liefert ein eingerichtetes Restaurant

### M3 Service-Loop
- [ ] Bestellen, Kochen, Servieren, Essen, Bezahlen
- [ ] Personal (Kellner, Koch) mit Aufgaben-Queue
- [ ] Geduld, verärgerte Gäste
- [ ] HUD (Kasse, Uhrzeit, Tempo-Buttons), Status-Icons, „+12 €“

### M4 Wirtschaft
- [ ] Tageszyklus, Löhne/Miete, Wareneinsatz
- [ ] Speisekarte mit Preisen, Preis-Zufriedenheit
- [ ] Personal-Panel (einstellen/entlassen)
- [ ] Bewertung 0–5 ★ steuert Gästeandrang, Tagesbericht
- [ ] Savegame (localStorage) nach jedem Tag, Game Over nach 3 Tagen im Minus
- [ ] Balancing-Test: 7 Tage headless

### M5 Feinschliff
- [ ] Licht/Farben, Animationen (Laufwippen)
- [ ] Sounds (WebAudio)
- [ ] Tutorial-Hinweise
- [ ] Performance (60 fps Mittelklasse-Handy)
