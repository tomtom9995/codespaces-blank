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
- [x] Raster mit Belegung, Objektkatalog (Tisch 2er/4er, Stuhl, Herd, Theke, Pflanze) mit Kosten und Drehung
- [x] Platzieren/Verkaufen als Commands (headless), 50 % Rückerstattung, Eingang + Wartefeld bleiben frei, belegte Tische/Stühle unverkäuflich
- [x] Sitzplätze: Stühle orthogonal neben einem Tisch, bis zu dessen Kapazität
- [x] A*-Wegfindung auf dem Raster (4er-Nachbarschaft, deterministisch)
- [x] Gäste in Gruppen (1–4): kommen durch die Tür → warten auf Tisch → gehen zu ihren Stühlen → sitzen (Platzhalter-Verweildauer bis M3) → gehen; Geduld läuft ab → gehen verärgert; volle Warteschlange → abgewiesen
- [x] Demo-Restaurant (`createDemoState`), mit `?scenario=demo` läuft die Sim (Zahlen unter `?debug=1`)
- [x] Headless-Tests: Lebenszyklus, Determinismus, Speichern/Laden mitten im Lauf, Performance

### M2 Bauen & Darstellung
- [x] Sim-Zustand sichtbar: prozedurale Low-Poly-Möbel, Gäste (Kapsel + Kopf, Laufwippen, Sitzpose), Interpolation zwischen Ticks
- [x] Baumodus mit Katalog, Vorschau grün/rot, Drehen, ✓/✕-Buttons, Stühle drehen sich automatisch zum Tisch
- [x] Kosten abziehen, Objekt antippen → Karte mit „Verkaufen“, Fehlermeldungen als Toast
- [x] `?scenario=demo` liefert ein eingerichtetes Restaurant
- [x] Eingang mit Fußmatte und Türrahmen

### M3 Service-Loop
- [x] Bestellen (Kellner am Tisch), Kochen (Koch am freien Herd, Wareneinsatz), Ablage an der Theke, Servieren, Essen, Kassieren, Abräumen
- [x] Personal (Kellner, Koch) mit Aufgaben-Queue: Priorität Servieren > Kassieren > Bestellung > Abräumen, sonst älteste zuerst; unerreichbare Aufgaben bleiben liegen
- [x] Geduld pro Wartephase (Tisch, Bestellung, Essen, Rechnung) → verärgerte Gäste gehen ohne zu zahlen
- [x] HUD: Kasse, Tag + Uhrzeit, Bewertung, Tempo ⏸/1×/2×/4×; Status-Icons über den Köpfen (pulsieren, wenn die Geduld knapp wird), „+12 €“ steigt beim Bezahlen auf

### M4 Wirtschaft
- [x] Tageszyklus (≈ 4 Min bei 1×, 11–23 Uhr, Einlass bis 80 %), Löhne/Miete am Tagesende, Wareneinsatz beim Kochen
- [x] Speisekarte mit 4 Gerichten, Preise per −/+, Preis-Zufriedenheit (zu teuer → unzufrieden, seltener bestellt)
- [x] Personal-Panel (einstellen/entlassen, max. 6 je Rolle)
- [x] Zufriedenheit aus Wartezeit, Preisen und Pflanzen → Bewertung 0–5 ★ (geglättet) → Gästeandrang 0,4×–1,4×
- [x] Tagesbericht (Umsatz, Kosten, Gewinn, bediente/verlorene Gäste, Bewertung), Spiel pausiert bis „Nächster Tag“
- [x] Savegame in localStorage nach jedem Tag und beim Verlassen (nicht im Demo), Game Over nach 3 Verlusttagen in Folge, „Neues Spiel“ im Menü
- [x] Neues Spiel mit Startküche, 4 Tischen, 1 Kellner, 1 Koch
- [x] Balancing-Test: 7 Tage headless mit festen Seeds – Standard-Setup macht Gewinn, neues Spiel überlebt, ohne Kellner gehen alle Gäste verloren

### M5 Feinschliff
- [x] Licht/Farben nachjustiert, Teller mit Essen auf den Tischen, Geschirr auf schmutzigen Tischen
- [x] Animationen: Laufwippen, Sitzpose, leichtes Wippen beim Essen/Arbeiten, pulsierende Status-Icons, aufsteigende Beträge
- [x] Sounds per WebAudio-Synth (Tür, Kasse, verärgert, Bauen, Verkaufen, Klick, Tagesende), Ton an/aus im Menü
- [x] Tutorial-Hinweise (nacheinander, abhängig vom Spielstand, „Tipps wieder anzeigen“ im Menü)
- [x] Performance: geteilte Geometrien/Materialien, InstancedMesh für Boden und Teller, DPR ≤ 2, Pause bei verstecktem Tab

## Ausbau „Tiefe“ (M6–M10)

Vorbild sind die Systeme klassischer Restaurant-Aufbausims wie *Restaurant Empire* (2003):
- Rezepte mit Zutatenqualität, Kochzeit und Schwierigkeit
- Personal mit Können, Gehalt und Stimmung
- Pflichtrolle Empfang
- Deko und Ambiente
- Werbebudget
- Auswahl auf der Speisekarte
- Abwägung zwischen Qualität und Kosten

Übernommen werden nur Mechaniken. Namen, Figuren, Story, Rezeptliste und Optik sind eigene Inhalte.

### M6 Onboarding
- [x] Neues Spiel startet mit einem Assistenten: Restaurantname, **Standort** (Miete, Laufkundschaft, Gästemix), **Küche** (bestimmt den Rezeptpool), **Look** (Farbwelt für Boden, Wände, Möbel)
- [x] Look wirkt im Rendering, Standort und Küche wirken in der Sim

### M7 Rezepte & Speisekarte
- [x] Rezeptpool je Küche mit Gängen (Vorspeise, Hauptgang, Dessert, Getränk), Schwierigkeit, Kochzeit, Einsatz
- [x] Karte mit bis zu 8 Gerichten, Rezepte dazulernen (kostet), **Zutatenqualität** Einfach/Standard/Premium
- [x] Gäste bestellen mehrere Gänge; die Essensqualität ergibt sich aus Zutaten, Koch-Können und Schwierigkeit

### M8 Personal-Tiefe
- [x] Bewerbermarkt (täglich neu) mit Namen, Können 1–5 und Gehaltsforderung
- [x] Stimmung (Auslastung, Gehalt), Gehaltserhöhung, Kündigung bei schlechter Stimmung
- [x] Erfahrung → Können steigt; Können und Stimmung wirken auf Tempo und Qualität
- [x] Neue Rolle **Empfang**: begrüßt, macht geduldiger

### M9 Ambiente, Werbung, Gästetypen
- [x] Deko-Objekte (Lampe, Bücherregal, Aquarium, Brunnen) mit Ambiente-Wert
- [x] Werbebudget (Keine/Flyer/Zeitung/Radio) mit Tageskosten und mehr Andrang
- [x] Gästetypen Sparfuchs/Normal/Feinschmecker mit eigenen Ansprüchen an Preis, Qualität und Ambiente; der Standort bestimmt den Mix

### M10 Restaurant-Check („Was fehlt?“)
- [x] Bedürfnis-Leisten wie in Simulationen: Plätze, Service, Küche, Essen, Preise, Auswahl, Ambiente, Personal, Sauberkeit
- [x] Die dringendste Baustelle steht als Hinweis im HUD, dazu eine konkrete Empfehlung
- [x] Gästestimmen (Lob/Beschwerden) und Top-Beschwerden im Tagesbericht
- [x] Ziele/Erfolge als Orientierung (11 Ziele, Toast beim Erreichen)

### M11 Marketing & Warteschlange
- [x] Eigenes 📣 Marketing-Panel: 5 kombinierbare Werbekanäle (Flyer, Social Media, Zeitung, Radio, Gourmet-Magazin) mit Andrang, Kosten und Zielgruppe; abnehmender Grenznutzen
- [x] Aktionen: Mittagsmenü (11–14 Uhr), Happy Hour (17–19 Uhr), Stammkundenkarte – Rabatt gegen Andrang/Zufriedenheit
- [x] „Wirkung“: aktueller Gästemix vs. Standort, Andrangsfaktor, Werbekosten
- [x] Sichtbare Warteschlange auf dem Gehweg vor der Tür (Gruppen rücken auf, Ungeduldige gehen die Straße runter), Schild über der Schlange, 🚶-Chip im HUD (Farbe = Geduld, antippen springt zur Tür), „🚫 Voll“ bei voller Schlange
- [x] Spielstand v4 → v5 wird migriert (kein Neustart nötig)

### M12 Bauen 2.0
- [x] Tippen platziert sofort (kein ✓ mehr), Halten & Ziehen zielt mit Vorschau, Loslassen platziert
- [x] Tisch-Sets (2er/4er inkl. Stühle, automatisch ausgerichtet), Kategorien Tische/Küche/Deko/Draußen
- [x] Rückgängig (volle Erstattung), Möbel halten & ziehen = verschieben, Karte mit Drehen/Verschieben/Verkaufen

### M13 Betrieb & Kalender
- [x] Kalender: Wochentage (Fr/Sa voll), Jahreszeiten à 14 Tage, Start im Herbst oder Winter (gewürfelt), tägliches Wetter mit Temperatur
- [x] Öffnungszeiten 7–2 Uhr (ab morgen gültig), Andrangskurve über den Tag (Mittag/Abend), Löhne skalieren mit der Länge
- [x] Trinkgeld-Regelung (Kellner / Topf / Haus) mit Wirkung auf Stimmung bzw. Kasse; Kartenzahlung (Gebühr vs. zufriedenere Gäste)

### M14 Ausbau
- [x] Größeres Grundstück: Terrasse vor der Tür (2 Stufen, Wochen-Genehmigung, nur bei Wetter, Winterpause), Biergarten rechts (2 Stufen, Seitentür), Heizpilz, Sonnenschirm
- [x] Wände mit Türen (Wegfindung), Gäste mit Vorliebe für draußen
- [x] Nebengeschäft (Kiosk / Café to go / Imbiss, 3 Stufen) und Keller-Club (Keller ausbauen → Club, Nächte, Eintritt, 3 Stufen) mit Abendabrechnung
- [x] Grundriss je Standort (L-Form, Säulenhalle, Gewölbe mit Kamin, Salon), Fenster
- [x] 🏢 Betrieb-Panel (Zeiten, Kasse, Ausbau), Wetter + Wochentag im HUD, Optionen über ⚙︎
- [x] Leerlauf: Köche warten am Herd, Kellner an der Theke statt im Eingang
- [x] Spielstand v5 → v6 migriert (bestehende Räume bleiben offen)

### M16 Realistischer Service
- [x] Gäste setzen sich nicht mehr selbst: Oberkellner (Empfang) holt sie an der Tür ab und führt sie zum Tisch; ohne Empfang übernimmt ein Kellner (Aufgabe „Platzieren“)
- [x] Reservierungen: tägliches Reservierungsbuch, Tisch 30 Min. vorher freigehalten (Schild „📅 19:30“), Vorrang an der Tür, ~10 % No-Shows geben den Tisch wieder frei
- [x] Kellner tragen nach dem Abräumen das Geschirr zur Theke; Leerlauf an der Station
- [x] Spielstand v6 → v7

### M17 Story & Entscheidungen
- [x] Stadt-Ruf (0–100, steuert den Andrang, folgt langsam der Bewertung) und Image (Imbiss ↔ Feinschmecker, verschiebt den Gästemix)
- [x] Entscheidungs-Ereignisse im Nachrichten-Stil, pausieren den Tag bis zur Wahl; Optionen mit Kosten/Folgen
- [x] Handlungsstränge: UNESCO-Bewerbung (Unterstützen → Gutachter-Besuch → Entscheidung, Sieg = dauerhaft Touristen), Burger-Kette → anonyme Anzeige → Gesundheitsamt-Kontrolle (Hygiene-Wert), Billig-Lieferant → Gammelfleisch-Skandal
- [x] Einzelereignisse: Mieterhöhung, Kritiker (Urteil am Abend nach Zufriedenheit), Influencerin, Baustelle, Bank-Krise (Entlassen / Kredit / Billigzutaten), Stadtfest, Hitzewelle
- [x] Zeitlich begrenzte Effekte (Andrang, Gästemix, Einsatz, Qualität, Miete, Zufriedenheit, Tageskosten)
- [x] Check → „Stadt“: Ruf, Image, laufende Effekte, Chronik; „Buch“: Reservierungen
- [x] Spielstand v7 → v8

### M15 Grafik
- [x] Perspektivische Kamera statt Iso-Ortho, mit zwei Fingern drehbar; Wände zur Kamera klappen automatisch weg (Puppenhaus-Ansicht)
- [x] Prozedurale Texturen: Dielen/Fliesen je Look, Holzdeck, Rasen, Kies, Pflaster, Asphalt
- [x] Tag-Nacht-Licht nach Spielzeit (Sonnenlauf, Himmelsverlauf, Nebel), leuchtende Fenster/Lampen/Kamin/Lichterketten mit Bloom
- [x] Neutral-Tonemapping + Umgebungslicht, feinere Schatten; Grafik-Option „Schön/Schnell“
- [x] Umgebung: Straße, Bäume, Laternen, Nachbarhäuser, Markise über der Tür, Pflanzkübel an der Terrasse
- [x] Figuren mit Beinen/Armen und Laufbewegung

## Stand & Übergabe

**Erledigt:** M0–M17 (Branch `claude/restaurant-sim-setup-66gvl4`, offener PR #5). 124 Tests grün, Spielstand v8 mit Migrationen ab v4.

**Arbeitsweise für die nächsten Sessions:**
- Pro Session **ein Schritt** aus „Session-Schritte“ (V1a, V1b, …): Ablauf siehe dort.
- `src/sim` bleibt bei allen V- und G-Paketen unangetastet: reine Grafik, Render-Schicht und UI.
- Vor jedem Commit `npm run check` und `npm run build` laufen lassen.
- Für den Vorher-/Nachher-Vergleich `npm run shot` mit `?scenario=demo` und gleicher Kamera nutzen. Die Screenshots kommen nebeneinander in die PR-Beschreibung.
- Kamera für reproduzierbare Screenshots per `__game.game.view.rig` setzen (`distance`, `focus(x, z)`, `rotate(a)`).

**Reihenfolge:** siehe Tabelle „Session-Schritte“. Danach optional „Offene Spielwünsche“ und „Ideen für später“.

**Relevante Dateien (Render-Schicht):**

| Datei | Inhalt |
|---|---|
| `src/render/renderer.ts` | Renderer, Composer, Bloom, Qualität |
| `src/render/daylight.ts` | Sonne, Himmel, Lampen-Glow |
| `src/render/lot.ts` | Boden, Wände (Cut-away), Außenbereich, Kulisse |
| `src/render/meshes.ts` | prozedurale Möbel, `glowMat` / `updateGlow` |
| `src/render/people.ts` | Figuren |
| `src/render/textures.ts` | Canvas-Texturen |
| `src/render/cameraRig.ts` | Perspektiv-Kamera |
| `src/render/floating.ts` | „+X €“-Texte |

## Session-Schritte (je Schritt ≈ eine Session)

Die Pakete V, G und S sind in Schritte geteilt, die jeweils in ein Session-Limit passen sollen. Jeder Schritt endet lauffähig und getestet. Die Detail-Anforderungen stehen in den Paket-Abschnitten weiter unten bzw. im Anhang.

**Ablauf pro Session (gilt auch für geplante Aufgaben):**
1. Auf dem Arbeits-Branch `claude/next-steps` arbeiten. Gibt es ihn noch nicht, wird er von `claude/restaurant-sim-setup-66gvl4` abgezweigt, bzw. von `main`, sobald PR #5 gemergt ist.
2. In der Liste unten den ersten Schritt mit `[~]` (angefangen) fortsetzen, sonst den ersten mit `[ ]` beginnen und sofort auf `[~]` setzen.
3. **Oft committen und pushen**, mindestens nach jedem Teilpunkt. Bricht die Session ab, ist der Stand gesichert.
4. Unter „Fortschritts-Notizen“ kurz festhalten, was erledigt ist und was offen bleibt.
5. Wenn `npm run check` und `npm run build` grün sind und Screenshots geprüft wurden: Schritt auf `[x]` setzen, pushen. Dann einen PR von `claude/next-steps` gegen den Basis-Branch öffnen bzw. den offenen PR aktualisieren und in seiner Beschreibung den Abschnitt „So testest du am Handy“ ergänzen. Danach stoppen.
6. Pro Session höchstens einen Schritt fertigstellen.

| Schritt | Inhalt | Paket |
|---|---|---|
| [x] V1a | Sonne mit klaren PCFSoft-Schatten, enges Shadow-Frustum, weniger Hemisphere-/Umgebungslicht, warmes Sonnenlicht, kühlere Schatten | V1 |
| [x] V1b | Fake-AO (Kontaktschatten-Decals, Wandecken), Stehlampen mit PointLight (Hoch), Start-Zoom ~80 % Breite, flacherer Winkel beim Reinzoomen, „+X €“ größer mit Kontur und Pop | V1 |
| [x] V2a | Kulisse: Gehweg, Straße mit prozedural fahrenden Autos, Bäume/Hecken, 2–3 Fassaden, Laternen, Rand-Fade, Himmelsfarbe | V2 |
| [x] V2b | Passanten (einige biegen als Gäste ab, rein visuell), Rasen bzw. Terrasse mit Sonnenschirmen oder Beeten | V2 |
| [x] V3a | Tischgedeck (Teller, Gläser, Besteck), Essen beim Servieren, Töpfe/Pfannen, Dampf-Partikel | V3 |
| [x] V3b | schlankere Säulen, Fliesen-Variation, Sockelleiste/Holzpaneel, größere Fenster mit Lichteinfall, Gesichter, Sitz- und Esspose | V3 |
| [x] G1a | `WebGPURenderer` (`three/webgpu`) mit WebGL2-Fallback, Bloom auf TSL-PostProcessing umstellen, Debug-Overlay mit Backend/Draw Calls/Dreiecken/FPS | G1 |
| [x] G1b | Qualitätsstufen Niedrig/Mittel/Hoch: Auto-Wahl per FPS-Messung, manuell, localStorage | G1 |
| [x] G1c | GLB-Registry Objekttyp → Modell unter `public/models/`, Fallback auf Grundformen, CC0-Quellen in der PR-Beschreibung | G1 |
| [x] G1d | `npm run assets` (gltf-transform: Meshopt, KTX2/WebP), Loader konfiguriert | G1 |
| [x] G2a | HDRI-Umgebungslicht ≤ 1k, Sonnenstand nach Spielzeit, warme Innenlampen und Fensterlicht am Abend | G2 |
| [x] G2b | weiche Schatten und Kontaktschatten unter Möbeln und Figuren (auf V1b aufbauend) | G2 |
| [x] G3a | GTAO + Bloom + FXAA/SMAA, Debug-Schalter je Effekt | G3 |
| [x] G3b | Tilt-Shift nach Zoom, warme Farbkorrektur, Vignette, Zuordnung zu Hoch/Mittel | G3 |
| [x] G4a | animierte GLB-Figuren (Gehen/Stehen/Sitzen/Essen) mit `AnimationMixer`, nur sichtbare animieren | G4 |
| [x] G4b | Partikel: Dampf, Münzen beim Bezahlen; Passanten auf die neuen Figuren umstellen | G4 |
| [x] G5a | Zoom Übersicht → Nahaufnahme mit Winkelkurve, sanftes Nachgleiten, Tippen auf Gast = Kamera folgt | G5 |
| [x] G5b | Performance-Budget messen und einhalten (Mittel ≥ 45 fps, < 200 Draw Calls, < 15 MB), `?bench=1` | G5 |
| [x] S1a | Personal-Detailkarte (Infos, Stimmung mit Grund, aktuelle Aufgabe, Aktionen, Kamera folgt) | S1 |
| [x] S1b | optional: Schichtplan, Pausen, Krankmeldungen, Porträt | S1 |
| [x] S2a | Story: Fußball-EM, Hochzeits-Großbuchung, Streik | S2 |
| [x] S2b | Story: Erbschaft/Investor, Lebensmittelpreise, Food-Truck-Festival | S2 |
| [x] S2c | Stammgäste mit Namen und Mini-Quests, Image-Kopplung an Zutaten und Preise | S2 |
| [x] S3a | prozedurale Musik (Tageszeit, Andrang, Club, Stinger), Lautstärke Musik/Effekte | S3 |
| [x] S4a | Vorlesen per Web Speech API (Story, Gäste, Oberkellner), abschaltbar, Untertitel bleiben | S4 |
| [ ] S4b | optional: natürliche KI-Stimmen (vorher Kosten, Key und Proxy mit dem Nutzer klären) | S4 |

**Reihenfolge:** V1a → V1b → V2a → V2b → V3a → V3b → G1a … G5b. S-Schritte dürfen eingeschoben werden, wenn der Nutzer das wünscht. S1a und S2a passen gut zwischen V und G.

### Fortschritts-Notizen
_(Jede Session ergänzt hier 1–3 Zeilen: Datum, Schritt, Stand, offene Punkte.)_

- 2026-12-02 · **V1a erledigt:**
  - Wärmere, stärkere Sonne und schwächeres, kühles Hemisphere- und IBL-Fülllicht (`environmentIntensity` 0,12).
  - Shadow-Frustum eng um Raum, Terrasse und Garten (±12).
  - Vergleich per `node scripts/compare-shot.mjs <name> [ticks]` (feste Kamera, Demo, Seed 7).
  - Offen für V2: Licht und Himmel berücksichtigen das Wetter noch nicht (Regen = trotzdem Sonne).
- 2026-12-02 · **V1b erledigt:**
  - Kontaktschatten-Decals (`src/render/contact.ts`) unter allen Möbeln, Figuren und Säulen, AO-Streifen an den Wänden.
  - Stehlampen mit PointLight, nur in Qualität „Schön“, max. 8, Helligkeit folgt der Tageszeit.
  - Start-Kamera passt den Raum auf 80 % der Breite ein (`fitRoom`), nah 36° / Übersicht 56° Neigung.
  - „+X €“ mit 84-px-Schrift, dunkler Kontur und Pop.
  - Hinweis: Die Rasen- bzw. Kiesfläche rechts wirkt noch leer – das ist Thema in V2b.
- 2026-12-02 · **V2a erledigt:**
  - Fahrende Autos in beiden Richtungen (`src/render/traffic.ts`, Scheinwerfer leuchten abends).
  - Drei Ladenfassaden mit Markisen, Fensterläden und Balkon; Hecken, Bänke, Fahrradständer und Bäume am Gehweg.
  - Großer Boden; Nebel beginnt hinter dem Restaurant, abhängig vom Kamera-Abstand.
  - Wetter wirkt aufs Licht: Wolken, Regen und Schnee dimmen die Sonne und färben den Himmel grau.
  - Idee für später: Regen-/Schnee-Partikel.
- 2026-12-02 · **V2b erledigt:**
  - Passanten auf dem Gehweg (`src/render/passersby.ts`, nutzt `PeopleLayer`). Bei `groupArrived` verschwindet der nächste Passant und taucht später am Rand wieder auf.
  - Unvermieteter Hof mit Büschen und Kisten; Blumenbeete außen am Biergartenzaun.
- 2026-12-02 · **V3a erledigt:**
  - Gedeckte Tische: Teller, Glas und Besteck an jedem Sitzplatz, gecacht nach Möbel-Stand (`plates.ts`). Beim Essen liegt Essen auf dem Teller, schmutzige Tische zeigen Geschirr.
  - Herd mit Topf samt Deckel, Pfanne und Dunstabzug.
  - Dampf-Partikel, solange ein Koch kocht (`src/render/steam.ts`).
- 2026-12-02 · **V3b erledigt:**
  - Schlankere Säulen.
  - Dielen mit Ästen und mehr Farbvariation, Fliesen mit gelegentlich abweichenden Platten.
  - Holzpaneel mit Abschlussleiste innen an allen Wänden, größere Fenster.
  - Lichtflecken der Fenster auf dem Boden, abhängig von Tageszeit und Sonne.
  - Figuren mit Augen und Mund, Sitzpose mit Armen am Tisch, Esspose (Gabel zum Mund).
  - **V1–V3 komplett.** Nächster Schritt laut Tabelle: G1a (WebGPU).
- 2026-12-02 · **G1a erledigt:**
  - `WebGPURenderer` (`three/webgpu`) mit automatischem WebGL2-Fallback. Mit `?webgl=1` lässt sich WebGL2 erzwingen.
  - Vite-Alias `three` → `three/webgpu`, damit nur eine three-Instanz geladen wird.
  - Bloom über die TSL-`PostProcessing`-Pipeline (`BloomNode`), PMREM aus `three/webgpu`, `createView` ist jetzt async.
  - Debug-Overlay zeigt Backend, FPS, Draw Calls und Dreiecke.
  - Gemessen headless (WebGL2-Fallback, SwiftShader): Demo mit 359 Draw Calls und ca. 29k Dreiecken – über dem Budget von 200, Thema für G5 (Instancing und Zusammenfassen statischer Kulisse).
  - JS-Bundle 949 kB (279 kB gzip).
  - WebGPU selbst ist nur am Handy bzw. in Chrome mit WebGPU prüfbar.
- 2026-12-02 · **G1b erledigt:** Qualitätsstufen in `QUALITY_SETTINGS` (`renderer.ts`):

  | Stufe | Auflösung | Schatten | Glow | Lampen-Licht |
  |---|---|---|---|---|
  | Niedrig | DPR 1 | aus | aus | aus |
  | Mittel | DPR 1,5 | 1024 | aus | aus |
  | Hoch | DPR 2 | 2048 | an | an |

  - Auto-Modus (`src/app/quality.ts`): misst nach dem Start 3 s die FPS und stuft bei < 30 fps herunter; das Ergebnis wird gemerkt.
  - Wahl im Menü ⚙︎: Auto, Hoch, Mittel, Niedrig. `?quality=…` überschreibt sie nur für diesen Besuch.
  - Draw Calls im Demo: Niedrig 87, Mittel 104, Hoch 344 (Bloom-Passes) → Bloom-Kosten in G5 prüfen.
- 2026-12-02 · **G1c erledigt:**
  - `src/render/models.ts`: `MODEL_REGISTRY` (Objekttyp → GLB), Loader mit Meshopt-Decoder.
  - Geladen wird nur, was in `public/models/manifest.json` steht → keine 404-Fehler, sonst bleibt die Grundform.
  - Modelle werden aufs Feld zentriert und skaliert (`fit: 'footprint'`, `rotationY` zum Ausrichten), Kontaktschatten und Lampenlicht bleiben erhalten.
  - `node scripts/make-sample-models.mjs` erzeugt ein Beispielmodell (`decor/plant.glb`) aus Grundformen, um die Pipeline zu prüfen.

  **Erwartete Modelle (Zielpfade unter `public/models/`):**

  | Zielpfad | Passende CC0-Quelle (Vorschlag) |
  |---|---|
  | `furniture/table2.glb`, `furniture/table4.glb`, `furniture/chair.glb` | Kenney „Furniture Kit“ (kenney.nl, CC0): `table`, `tableCloth`, `chair` |
  | `kitchen/stove.glb`, `kitchen/counter.glb` | Kenney „Furniture Kit“: `kitchenStove`, `kitchenCabinet` bzw. `kitchenBar` |
  | `decor/plant.glb`, `decor/lamp.glb`, `decor/shelf.glb` | Kenney „Furniture Kit“: `pottedPlant`, `lampRoundFloor`, `bookcaseOpen` |
  | `decor/aquarium.glb`, `decor/fountain.glb` | Quaternius „Ultimate Furniture“ / „Medieval Village“ (CC0) |
  | `outdoor/parasol.glb`, `outdoor/heater.glb` | Kenney „Holiday Kit“ / „City Kit (Commercial)“ (CC0) |
  | Figuren für G4: `people/*.glb` | Quaternius „Ultimate Animated Character Pack“ (CC0, mit Animationen) |
  | HDRI für G2: `public/hdri/*.hdr` (≤ 1k) | Poly Haven (CC0), z. B. ein Innenraum- oder Abend-HDRI in 1k |

  Ablauf: Datei hochladen → `npm run assets` (G1d) → komprimiert und trägt sie ins Manifest ein.
- 2026-12-02 · **G1d erledigt:**
  - **Rohmodelle gehören nach `assets/models/<zielpfad>`** (nicht direkt nach `public/models`).
  - `npm run assets` (`scripts/assets.mjs`):
    - dedup, prune, weld
    - Texturen auf max. 1024 px als WebP (sharp)
    - Meshopt-Kompression
    - schreibt nach `public/models/` und erzeugt `manifest.json` neu
    - Beispiel: Pflanze 95 kB → 36 kB
  - Der Loader kann Meshopt, WebP und KTX2/Basis. Der Transcoder liegt in `public/basis/` (580 kB) und wird nur geladen, wenn ein Modell KTX2 nutzt.
  - KTX2 *erzeugen* braucht das Tool `toktx` und ist optional.
  - `npm run models:sample` erzeugt die Beispielpflanze neu.
  - **G1 komplett.**
- 2026-12-02 · **G2a erledigt:**
  - Bildbasiertes Licht aus zwei CC0-HDRIs von Poly Haven in 1k: `public/hdri/day_1k.hdr`, `sunset_1k.hdr`, Nachweis in `CREDITS.md`.
  - `src/render/environment.ts` wählt nach Uhrzeit Tag- oder Sonnenuntergangs-HDRI. Die Intensität folgt Sonne und Nacht.
  - Hintergrund bleibt der stilisierte Verlauf. Stufe Niedrig lädt keine HDRI, Fallback bleibt die prozedurale RoomEnvironment.
  - Sonnenstand, warme Innenlampen und Fensterlicht stammen schon aus V1/V3.
  - Download: je ca. 1,4 MB, die Sonnenuntergangs-HDRI erst ab 17:30.
- 2026-12-02 · **G2b erledigt:**
  - Stufe Hoch nutzt VSM-Schatten (Radius 10, 16 Samples) → weiche Miniatur-Schatten.
  - Mittel bleibt bei PCFSoft 1024, Niedrig ohne Schattenwurf.
  - Kontaktschatten unter Möbeln und Figuren gibt es seit V1b auf allen Stufen, also auch bei Niedrig ohne Shadow-Map.
  - **G2 komplett.**
- 2026-12-02 · **G3a erledigt:**
  - `src/render/post.ts` (`PostPipeline`, TSL): GTAO in halber Auflösung, Normalen als 8-bit-MRT, mit Denoise.
  - Danach Bloom, Tonemapping (`renderOutput`) und FXAA.
  - In `?debug=1` lassen sich GTAO, Bloom und FXAA einzeln schalten (`setPost`).
  - Aktiv nur auf Stufe Hoch; Mittel rendert weiter direkt mit MSAA.
  - Draw Calls im Demo bei Hoch: ca. 300.
- 2026-12-02 · **G3b erledigt:**
  - Tilt-Shift: Gauß-Blur in halber Auflösung außerhalb eines scharfen Bands, Stärke über den Kamera-Abstand (`setTiltShift`); in der Übersicht voll, nah aus.
  - Warme Farbkorrektur (RGB × 1,04/1,0/0,93, Sättigung 1,08) und Vignette auf dem tonegemappten Bild.
  - Stufe **Mittel** nutzt jetzt die Post-Pipeline mit Farbkorrektur, Vignette und FXAA (ohne GTAO, Bloom, Tilt-Shift).
  - Stufe **Hoch** nutzt alles, **Niedrig** keine Post-Pipeline.
  - Alle sechs Effekte sind in `?debug=1` einzeln schaltbar.
  - **G3 komplett.**
- 2026-12-02 · **G4a erledigt:**
  - Figuren aus `people/person.glb` mit `AnimationMixer` je Person (SkeletonUtils-Clone).
  - Clips Idle, Walk, Sit und Eat mit Überblendung 0,25 s; nur Figuren im Kamera-Frustum werden animiert.
  - Hemd wird pro Person eingefärbt (Material „Shirt“), Zubehör wie Kochmütze, Schürze und Fliege bleibt prozedural. Passanten nutzen dasselbe Modell.
  - Das Modell ist ein selbst erzeugtes Beispiel (`npm run models:sample`), nach `npm run assets` 44 kB. Ohne Modell bleiben die prozeduralen Figuren.
  - **Echte CC0-Figuren:** Ein Quaternius-Charakter mit Clips namens Idle/Walk/Sit/Eat (oder umbenannt) nach `assets/models/people/person.glb`, dann `npm run assets`.
- 2026-12-02 · **G4b erledigt:**
  - Münzen-Partikel beim Bezahlen (`src/render/coins.ts`): 3–8 goldene Münzen je nach Betrag, gepoolt, max. 48.
  - Dampf über den Herden (V3a) und Passanten mit dem animierten Modell (V2b + G4a) gab es schon.
  - Hinweis: Im Headless-Screenshot nicht festzuhalten (zu langsame Software-Frames), daher per Code geprüft.
  - **G4 komplett.**

## Visuelles Upgrade V1–V3 (ohne externe Assets, vor G1)

**Ausgangslage:** Der Screenshot zeigt flaches Licht und eine leere Umgebung, die Kamera ist zu weit weg.

### V1 Licht & Kamera
- [x] Directional Light als Sonne mit weichen, klar sichtbaren Schatten von Möbeln, Figuren und Wänden. PCFSoft, Shadow-Frustum eng ums Restaurant.
- [x] Hemisphere- und Umgebungslicht reduzieren für mehr Kontrast: warmes Sonnenlicht, kühlere Schatten.
- [x] Fake-AO:
  - dunkle Kontaktschatten-Decals unter Tischen, Stühlen, Figuren und Säulen
  - Abdunklung in den Wandecken
- [x] Stehlampen mit emissiven Schirmen und PointLight (nur Qualität Hoch). Abends dominieren sie das Licht.
- [x] Start-Zoom näher, sodass das Restaurant etwa 80 % der Breite füllt. Beim Reinzoomen wird der Blickwinkel flacher.
- [x] „+X €“-Text: größer, mit dunkler Kontur und kurzem Pop-Effekt.

### V2 Umgebung
- [x] Die Szene endet nicht im Leeren: Gehweg, Straße mit prozedural fahrenden Autos, Bäume und Hecken, 2–3 Nachbarfassaden als Kulisse, Laternen.
- [x] Passanten auf dem Gehweg (aus dem vorhandenen Figuren-Code). Einige biegen als Gäste ab; das ist rein visuell gekoppelt an `groupArrived`.
- [x] Rand-Fade: Nebel bzw. Farbverlauf zum Hintergrund, Himmelsfarbe nach Tageszeit.
- [x] Rasenfläche: Außenterrasse mit Sonnenschirmen oder Beeten statt leerer Fläche.

### V3 Details & Leben
- [x] Tische mit Tellern, Gläsern und Besteck. Das Essen erscheint beim Servieren.
- [x] Küche: Töpfe und Pfannen, Dampf-Partikel beim Kochen.
- [x] Säulen schlanker.
- [x] Boden mit leichter Fliesen-Variation.
- [x] Wände mit Sockelleiste bzw. Holzpaneel.
- [x] Größere Fenster mit Lichteinfall.
- [x] Figuren: angedeutetes Gesicht, Arme schwingen, eigene Sitz- und Esspose.

**Prüfung V1–V3:**
- `npm run shot` vorher und nachher mit gleicher Kamera und `?scenario=demo`, nebeneinander in den PR.
- Stufe Mittel bleibt bei ≥ 45 fps.

## Grafik-Upgrade G1–G5 („Anno-Look“: Wimmel-Diorama, warmes Licht, Miniatur-Unschärfe)

### G1 Renderer & Asset-Pipeline
- [x] Umstieg auf `WebGPURenderer` (`three/webgpu`) mit WebGL2-Fallback.
  - Im `?debug=1`-Overlay: Backend, Draw Calls, Dreiecke, FPS.
  - Achtung: Der aktuelle `EffectComposer` und `UnrealBloomPass` sind nur für WebGL. Unter WebGPU muss das auf die TSL-Postprocessing-Pipeline (`PostProcessing`) umgestellt werden.
- [x] Qualitätsstufen Niedrig / Mittel / Hoch:
  - automatische Wahl per FPS-Messung beim Start
  - manuell umschaltbar und in localStorage gemerkt
  - ersetzt die heutige Option „Schön/Schnell“ (`getPref('quality')`)
- [x] GLB-Modelle unter `public/models/`, dazu eine Registry Objekttyp → Modell. Fehlt ein Modell, werden weiter die prozeduralen Grundformen aus `meshes.ts` genutzt.
- [x] `npm run assets`: Kompression mit gltf-transform (Meshopt, KTX2/WebP). Loader passend konfigurieren (MeshoptDecoder, KTX2Loader mit Transcoder unter `public/`).
- [x] Fehlen Modelle, kommen passende CC0-Quellen mit Zielpfaden in die PR-Beschreibung, zum Beispiel:
  - Kenney „Furniture Kit“ → `public/models/furniture/*.glb`
  - Kenney „Food Kit“ → `public/models/food/*.glb`
  - Quaternius „Ultimate Animated Character Pack“ → `public/models/people/*.glb`
  - Poly Haven HDRI (1k) → `public/hdri/*.hdr`

### G2 Licht & Atmosphäre
- [x] HDRI-Umgebungslicht (≤ 1k), der Sonnenstand folgt der Spielzeit. Abends warme Innenlampen und Fensterlicht.
- [x] Weiche Schatten, Kontaktschatten unter Möbeln und Figuren.

### G3 Post-Processing (Hoch, teils Mittel)
- [x] GTAO, Bloom für Lampen, Tilt-Shift-Unschärfe abhängig vom Zoom, warme Farbkorrektur, Vignette, FXAA/SMAA.
- [x] Jeder Effekt ist einzeln per Debug-Schalter abschaltbar.

### G4 Leben
- [x] Animierte GLB-Figuren (Gehen, Stehen, Sitzen, Essen) über `AnimationMixer`. Nur sichtbare Figuren werden animiert.
- [x] Partikel: Dampf über den Herden, Münzen beim Bezahlen. Außenbereich mit Straße und Passanten (baut auf V2 auf).

### G5 Kamera & Performance
- [x] Zoom von der Übersicht bis zur Nahaufnahme, nah mit flacherem Winkel und sanftem Nachgleiten.
- [x] Tippen auf einen Gast lässt die Kamera ihm folgen.
- [x] Budget (Draw Calls und Ladegröße erfüllt; fps am Gerät per `?bench=1` prüfen):
  - Stufe Mittel ≥ 45 fps auf iPhone-12-Klasse
  - weniger als 200 Draw Calls
  - Erstladen unter 15 MB

**Prüfung G1–G5:**
- `npm run shot` für jede Qualitätsstufe.
- Headless-Chrome hat eventuell kein WebGPU. Dann prüfen die Screenshots den WebGL-Fallback, WebGPU testet der Nutzer am Handy.

## Backlog Phase 2: Tiefe, Inhalt, Qualität (Dezember 2026, hat Vorrang)

Der Auftrag steht wörtlich im Anhang „Phase-2-Auftrag“ und ist bei Unklarheiten maßgeblich.

**Grundsätze**
- Web-Stack bleibt, kein Engine-Wechsel.
- Ziel ist eine App für iPad, iPhone und Mac (später Capacitor). Bis dahin eine kostenlose Web-App.
- Sprachen: Deutsch und Englisch; Inhalte werden geglättet statt als Ländervarianten gebaut.
- Tiefe vor Breite.

**Ablauf**
- Je Meilenstein ein PR.
- P0 zuerst: Bei P0 zuerst gründlich nachdenken. Das Audit ist reine Doku, danach kommen die P0b-Befunde aus dem Spieltest (höchste Priorität fürs Spielgefühl), dann die Audit-Maßnahmen.
- Die Kündigungs-Erkennbarkeit hat innerhalb von P0b Vorrang.

**Bestehender Backlog**
- B1–B16 sind erledigt.
- B6 (Export/Import) ist schon live.
- B8 (Filialen) ist gebaut, wird aber zurückgestellt: kein weiterer Ausbau, das Audit entscheidet über Verbleib.
- B17–B20 sind zurückgestellt. Sie gehen in P6 (geführter Start, kleine Ziele) und P2 (Lesbarkeit) auf.
- B1 (Balancing) wird nach P0–P3 neu aufgesetzt.

| Schritt | Thema | Inhalt / Abnahme |
|---|---|---|
| [x] P0 | Design-Audit | Jedes System, jeden Schalter und jede Option prüfen: Gibt es einen spürbaren Vor- und Nachteil? Ergebnis als Tabelle `docs/design-audit.md` (System · Problem · Maßnahme), noch ohne Code |
| [x] P0b-1 | Kündigungen unübersehbar | Meldung im Ereignis-Feed und Toast mit Grund, Vorwarnung (Symbol in Liste und an Figur), Reaktion (Gespräch/Gehalt/Schicht mit Erfolgschance), Abschnitt „Personal“ im Tagesbericht. Abnahme: auch bei 4× und geschlossenem Panel nicht zu übersehen |
| [x] P0b-2 | Level 1: Platz und Limit | Grundfläche passend zum Tischlimit (Platz-Test im Balancing), Meldung „zu klein“ nur mit konkretem Weg (noch X ★ / Y Gäste), optional Hinterzimmer als Zwischenschritt |
| [x] P0b-3 | Terrasse in Ausbaustufen | Automatisch bestückt; Stufen Einfach / Gemütlich (Heizpilze) / Wetterfest / Premium mit Plätzen, Öffnungstagen, Zufriedenheit und Energiekosten |
| [x] P0b-4 | Theke raus | Ausgabe und Kassieren über Küchenpass und Kellner; Bar bleibt als freischaltbares Element |
| [x] P0b-5 | Auslastung sichtbar (1) | HUD: Tische belegt/gesamt, Wartende, offene Bestellungen; Auslastung je Mitarbeiter mit Ampel (Liste und Figur); Engpass im Klartext |
| [x] P0b-6 | Auslastung sichtbar (2) | Heatmap (beliebte/gemiedene Tische, Laufwege), Tagesverlauf der Auslastung als Diagramm im Bericht |
| [x] P0b-7 | Wochen-Schichtplan | Raster Mitarbeiter × Tage, „wie letzte Woche“, Bedarf je Schicht mit Warnung, Folgen für die Stimmung, „Plan vorschlagen“ |
| [x] P0c | Audit-Maßnahmen | Maßnahmen aus `docs/design-audit.md` umsetzen (ggf. mehrere PRs, z. B. Kartenzahlung als Ereignis) |
| [x] P1a | Layout-Test | Screenshots iPhone hoch / iPad quer / Mac-Fenster, Erkennung überlappender, abgeschnittener oder herausragender Bedienelemente, schlägt im CI fehl |
| [x] P1b | Textregel + Text-Check | Regel in CLAUDE.md; Check meldet verdächtige UI-Texte („sollte“, TODO, Claude, Platzhalter, überlange Buttons) |
| [x] P1c | Sprachdateien de/en | Alle Texte in Sprachdateien, kein fest verdrahteter Text; Sprachwahl |
| [x] P2a | Icon-Set | Emojis durch einheitliches, lizenzfreies Icon-Set ersetzen |
| [x] P2b | Spiel-Look | Eigene Spielschrift, gestaltete Panels (Papier/Holz/Kreide), Buttons mit Zuständen und Animation, Lesbarkeit (aus B20) |
| [x] P2c | Querformat | Vollwertiges Layout für iPad quer und Mac |
| [x] P2d | Touch-Steuerung | Verschieben/Zoomen/Tippen zuverlässig, keine verschluckten Gesten, kein versehentliches Auswählen; Gesten-Tests |
| [x] P2e | Maus & Tastatur | Eingabeart automatisch erkennen (Wechsel zur Laufzeit), Maus (Ziehen, Rad, Rechtsklick), Tastatur (WASD, +/-, Leertaste, 1–4, Esc, Kürzel), Hilfe-Seite je Eingabeart, Tests |
| [x] P2f | Spielmenü | Startbildschirm (Fortsetzen, Neues Spiel, Laden/Speichern, Einstellungen inkl. Sprache und Steuerung, Hilfe), Pausemenü |
| [x] P3a | Zutaten & Lieferanten | Rezepte aus Zutaten mit Qualitätsstufen, Preisen und Lieferanten |
| [x] P3b | Köche als Persönlichkeiten | Fähigkeiten je Küche/Rezept, Erfahrung, Spezialisierung, Signature-Gerichte, Ruhm |
| [x] P3c | Gerichtqualität | Wertung aus Rezept, Zutaten und Koch, sichtbar und spürbar · erledigt: `src/sim/dishes.ts` – jeder Teller fließt in eine laufende Wertung je Gericht (1–5 Sterne). Die Speisekarte zeigt die Sterne und woher die Qualität kommt (Zutaten, Küche). Gut bewertete Gerichte werden häufiger bestellt (×0,8 bis ×1,4). Am Tisch erscheint 😋 oder 😖, Gästestimmen nennen herausragende Teller beim Namen. Meldungen kommen bei 5 Sternen und beim Absturz auf 2 Sterne. Spielstand v27 |
| [x] P3d | Kochwettbewerbe | Ereignisse mit Ruhm, Preisgeld, Freischaltungen · erledigt: `src/sim/contests.ts`. Etwa alle 9 Tage kommt eine Einladung mit Startgeld. Dein bestbewertetes Gericht tritt mit dem passenden Koch an. Den Platz entscheiden Wertung, Signaturgericht, Ruhm und etwas Glück. Die Stufen sind Stadtpokal (Feld 74 %), Regionalmeisterschaft (84 %) und Goldene Kochmütze (92 %). Siege bringen Preisgeld, Ruf, Ruhm für den Koch und 6 Tage mehr Andrang. Der zweite Sieg schaltet Feinkost vor Stufe 3 frei, der dritte bringt dauerhaft mehr Feinschmecker. Spielstand v28 |
| [x] P4a | Gegenspieler-Kette | Aggressive Kette wirbt Standorte, Personal und Gäste ab und reagiert auf deine Erfolge · erledigt: `src/sim/chain.ts` – die Kette „Tellerwerk“ kommt ab Tag 15, sobald du bekannt bist (Bewertung, Ruf, Stufe, Wettbewerbssiege). Sie hat eine Stärke von 0 bis 100 und zieht abwechselnd: Filiale nebenan (je −3 % Gäste, höchstens 4), Abwerben des besten Kochs, Fake-Bewertungen und ein höheres Mietgebot bei deinem Vermieter. Je erfolgreicher du bist, desto öfter zieht sie (alle 4–8 Tage) und desto schneller wächst sie. Gegenwehr kostet Geld und schwächt sie, Hinnehmen stärkt sie. Ein Koch mit Signaturgericht bleibt ohne Gehaltserhöhung. Bei Stärke 0 zieht die Kette ab, und du bekommst 10 Tage +12 % Gäste. Restaurant-Check › Stadt zeigt Stärke und Filialen. Spielstand v29 |
| [x] P4b | Hauptfigur & Kapitel | Persönliches Ziel, roter Faden über die Stufen, Wendepunkte · erledigt: `src/sim/campaign.ts`. Der rote Faden ist Großtante Erna, die ihr Leben lang ein Lokal wollte und sich nie getraut hat. Dein Ziel: die erste Adresse der Stadt. Vier Kapitel, eins je Karrierestufe, jedes beginnt mit einem Wendepunkt: Postkarte an Tag 2, Erna kommt zum Essen, ihr Ex-Verlobter Viktor ist Expansionschef von „Tellerwerk“ (holt die Kette, falls sie noch nicht da ist), Ernas Rezeptbuch mit dem letzten Wunsch. Das Finale kommt mit Stufe 4, der Goldenen Kochmütze und vertriebener Kette. 🎯 Dein Weg zeigt Kapitel und Ziel-Häkchen. Die alte Erbschaft ist jetzt Ernas Erspartes, weil Erna noch lebt. Kein neuer Spielstand-Teil: Kapitel ergeben sich aus der Stufe und den gesehenen Ereignissen |
| [x] P4c | Ereignisse einbetten | Bestehende Ereignisse in die Story; Sonderthemen international verständlich (Getränkelieferant statt Bierbindung) · erledigt: Immer nur ein Gegner: Burger-Kette und „Goldener Löffel“ kommen nicht, solange „Tellerwerk“ in der Stadt ist. Die anonyme Anzeige beim Gesundheitsamt führt dann zu Tellerwerk. Ernas Erspartes kommt erst nach ihrer Postkarte. Bei der Einladung zur Goldenen Kochmütze im 4. Kapitel fiebert Erna mit. Aus Brauereidarlehen und Bierbezug wird das Darlehen vom Getränkelieferanten gegen Exklusivvertrag (Ids bleiben, Spielstände laufen weiter) |
| [x] P5a | Inhalte als Daten | `src/content/*.json` mit Schema und Validierungstest · erledigt: `src/content/` enthält die Daten als JSON, ein kleines eigenes Schema in `schema.ts` (Typen string/number/text/array/object/record, Eindeutigkeit, Platzhalter-Abgleich de/en, keine doppelten Leerzeichen) und `SCHEMAS` in `index.ts`. `tests/content.test.ts` prüft jede Datei, dass jede Datei ein Schema hat und dass der Prüfer selbst Fehler findet. Spielertexte stehen als `{ de, en }` und werden mit `loc()` aus `src/i18n` angezeigt. Erster Umzug: Vor- und Nachnamen sowie Namensvorschläge (`names.json`) |
| [x] P5b | 50 Köche | Name, Herkunft, Persönlichkeit, Macken, Stärken/Schwächen, Lieblingsgericht, Hintergrund – de/en · erledigt: `src/content/cooks.json` mit 50 Köchen (13/13/12/12 je Küche, alle vier Eigenarten). Jeder hat Name, Herkunft, Stärke, Schwäche, Macke, Lieblingsgericht und eine kurze Geschichte, auf Deutsch und Englisch. Koch-Bewerber kommen aus diesem Pool, ohne zusätzliche Zufallszahlen und nie doppelt. Heimatküche und Eigenart stammen aus dem Eintrag, der schwache Gang kostet 4 % Qualität. Die Bewerberliste zeigt Herkunft und Macke, die Personalkarte die ganze Geschichte. Spielstand v30 |
| [x] P5c | Namen & Leben | 30 Restaurantnamen je Standort/Stil; mehr Gästetypen, Stammgäste mit Geschichten, Kritiker, Stadtgerede · erledigt: 30 Restaurantnamen je Küchenstil (`restaurants.json`). Der Einstieg zeigt drei davon, „🎲 Andere Namen“ zeigt die nächsten. 20 Stammgäste mit eigener Geschichte (`regulars.json`), je Spiel drei verschiedene. Vier Kritiker mit Namen, Medium, Eigenheit und eigenen Schlagzeilen (`critics.json`). 36 Zeilen Stadtgerede (`gossip.json`) je nach Lage: Bewertung, Kette da oder weg, Wettbewerbssieg, Erna, Jahreszeit, berühmter Koch. Restaurant-Check › Stadt zeigt täglich zwei davon. Die Gästetypen bleiben bei drei Segmenten, die Vielfalt kommt über Stammgäste, Kritiker und Stimmen. Der Icon-Font erfasst jetzt auch Emojis aus `src/content/*.json` |
| [x] P6a | Ökonomie-Kurve | Kleineres Startkapital mit geführten ersten Käufen, spürbare Einnahmen je Gast, Trinkgeld/Tagesboni, kurze erste Tage; Balancing misst Zeit bis zum ersten Kauf und zwischen Käufen (Ziel: wenige Minuten) · erledigt: Der Eröffnungsabend dauert nur 17–23 Uhr (Löhne anteilig), ab Tag 2 gelten die normalen Zeiten. „Neueröffnung“ bringt 3 Tage +30 % Andrang. Auf Stufe 1–2 gibt es ein Trinkgeldglas: 2 € je bedientem Gast an Tagen mit Ø-Zufriedenheit ab 70 %. Das Startkapital bleibt, weil weniger Geld die Abstände zwischen Käufen verlängert hat. `tests/balancing-pace.test.ts` misst mit `purchaseTimes` (Autoplay mit 600 € Reserve): erster Kauf sofort, danach höchstens 6 Minuten Echtzeit Abstand (gemessen 40–310 s, vorher bis 490 s). Kein neuer Spielstand-Teil |
| [x] P6b | Kleine Ziele & Überbrückung | Häufige kleine Ziele mit Belohnung; Geldüberbrückung mit Zielkonflikt (Kleinkredit, Aktion, Catering) · erledigt: `src/sim/dailies.ts` gibt jeden Morgen Tagesaufgaben aus, zwei auf Stufe 1, ab Stufe 2 drei. Mögliche Aufgaben: Gäste bewirten, Umsatz, ein Gericht verkaufen (das gestern am wenigsten gefragte), gelobt werden, Ø-Zufriedenheit 80 %. Die Ziele liegen etwa 10–30 % über dem Vortag. Die Belohnung (50–150 €) kommt sofort mit Hinweis und Münzton, die Zufriedenheit zählt erst bei Feierabend. Die Auswahl hängt nur am Tag und zieht keine Zufallszahl. Restaurant-Check › Ziele zeigt „Heute“ mit Fortschritt. Überbrückung: Bei weniger als 1.500 € in der Kasse kommt der Catering-Auftrag. Er zahlt sofort 250 € + 150 € je Stufe + 60 € je Koch, dafür hat das Essen an dem Tag 8 % weniger Qualität und die Köche sind müder. Kleinkredit, Dispo und Lieferanten-Deals gab es schon. Fehler behoben: Story-Einnahmen und -Ausgaben des Tages (Food-Truck, Catering, Strafen) wurden am Abend überschrieben und fehlten im Tagesgewinn. Spielstand v31 |
| [x] P6c | Geführter Einstieg | Erste 10 Minuten: Systeme schrittweise freischalten (aus B19), natürliche Haltepunkte am Tagesende mit Ausblick · erledigt: `src/sim/intro.ts`. Am ersten Tag zeigt die Leiste unten nur 🔨 👥 📋 📊. 📣 Marketing kommt an Tag 2 dazu, 🏢 Betrieb an Tag 3, jeweils mit Hinweis „🔓 Neu: …“. Der neue Knopf pulsiert, bis du ihn öffnest. Ab Stufe 2 und in der Demo ist alles offen. Jeder Tagesbericht endet mit „🔭 Morgen“: wie viel los sein wird (Wochentag), was neu dazukommt, das Ende des Eröffnungs-Andrangs, was bis zur nächsten Stufe fehlt und dass neue Tagesaufgaben warten. Tagesaufgaben und Trinkgeldglas stehen im Bericht als eigene grüne Zeilen unter „Sonstiges“ |
| [x] P6d | Spielgefühl | Sounds, kleine Animationen, Rückmeldung bei jeder Aktion · erledigt: Vier neue Klänge aus dem Synthesizer (keine Dateien): Kasse beim Kaufen, Belohnung (Ziele, Tagesaufgaben, Weiterbildung, 5-Sterne-Gericht), Freischalten und eine kurze Fanfare (Stufe, Umzug, berühmter Koch, Signaturgericht). Jede Geldbewegung, die du selbst auslöst (Kaufen, Verkaufen, Entscheidungen, Kredite), schwebt als „−360 €“ bzw. „+250 €“ von der Kassenanzeige weg, und die Anzeige hüpft kurz. Tagesaufgaben-Belohnungen ebenso. Abgelehnte Aktionen geben einen Fehlerton und am Handy ein kurzes Vibrieren (aus, wenn der Ton aus ist). Bei „Bewegung reduzieren“ wird nur ausgeblendet statt bewegt |
| [x] AS-1 | Ausstattungsstufen | Einfach/gehoben/edel für Tische, Stühle, Herde, Deko, Licht, Geschirr mit messbarer Wirkung; Freischaltung über Stufe/Bewertung/Story; kleiner Startkatalog · erledigt: `src/sim/furnish.ts`. Gekauft wird immer „Einfach“, das ist der kleine Startkatalog. Danach wertest du auf: Möbel antippen, dann „⬆ Gehoben ✦ · 55 €“. „Gehoben“ gibt es ab Stufe 2 oder 4,0 ★, „Edel“ ab Stufe 3 oder nach einem Wettbewerbssieg. Wirkung: Tische (mit Stühlen) bringen +5 € bzw. +9 € je Gast (ein Getränk mehr, ohne Wareneinsatz), bequemere Plätze (+3 %/+6 % Zufriedenheit) und Ambiente +1/+2. Herde bringen +4 %/+8 % Qualität, Pflanzen und Lampen Ambiente ×1,5/×2. Geschirr gilt fürs ganze Restaurant (Speisekarte › Zutaten, 200 €/600 €) und bringt +3 %/+6 % Qualität. Darstellung: lange weiße Tischdecke, bei „Edel“ dazu Läufer und Kerze, Kupfer- und Goldleisten am Herd, Sockel unter Pflanze und Lampe. Spielstand v32 |
| [x] AS-2 | Upgrade & Amortisation | Upgrade statt Neukauf mit Anrechnung; Balancing-Test: jeder Kauf amortisiert sich in 1–2 Spieltagen · erledigt: Beim Aufwerten zahlst du nur den Unterschied, das alte Stück wird voll angerechnet. Ein Stück ist einfach 100 %, gehoben 115 % und edel 140 % des Grundpreises wert, Tische samt Stühlen. Der Verkaufserlös richtet sich nach dem aktuellen Wert. `tests/furnish.test.ts` misst über 8 Seeds (vorher 4, zu knapp am Zufall) und 2 Spieltage, dass aufgewertete Tische mindestens ihren Preis wieder einspielen (gemessen 1,0–2,2× je Seed). Herd, Deko und Geschirr wirken über Qualität, Ambiente und Bewertung. Ihre Wirkung ist im Test messbar, ihr Geldwert in 2 Tagen geht aber im Zufall unter. Darum sind sie billig: 90 € für einen Herd, 5–10 € für Deko |
| [x] PL-1 | Smartes Platzieren | Schweben über dem Finger, Einrasten grün/rot, Auto-Ausrichtung, Drehknopf am Möbel, Platzvorschlag, Rückgängig · erledigt: `src/sim/placement.ts` (`snapSpot`). Passt der Platz unter dem Finger nicht (Wand, belegt, Eingang, versperrter Weg), rastet das Stück auf dem nächsten freien Feld im Umkreis von einem Feld ein. Erst wird dieselbe Drehung probiert, dann gedreht, das ist die Auto-Ausrichtung. Der Hinweis sagt dann „Eingerastet – loslassen zum Platzieren“. Geld-, Stufen- und Tischgrenzen werden nicht weggeschoben, sie bleiben als Fehler stehen. Am Touchscreen schwebt das Möbel beim Zielen und Verschieben 56 px über dem Finger, die Maus zielt genau. Grün/rot-Vorschau, Drehen und Rückgängig gab es schon. Den Drehknopf gibt es weiter in der Bauleiste und auf der Möbelkarte, nicht als eigenen Knopf am Möbel im 3D-Bild |
| [x] PL-2 | Bereich füllen | Fläche antippen → „Vierertische hier“; ersetzt den globalen Aufräumen-Knopf · erledigt: `src/sim/fill.ts`. In der Bauleiste ersetzt „🧩 Fläche füllen“ den Knopf „🧹 Aufräumen“. Danach tippst du auf eine freie Fläche: Die zusammenhängende freie Fläche im selben Bereich wird mit Vierertischen gefüllt, in die Lücken kommen Zweiertische. Die normalen Regeln gelten: Wege bleiben frei, ein Feld Abstand zu Küche und Bar, Stopp bei Tischgrenze oder leerer Kasse. Alles zusammen ist ein Schritt für „↶ Zurück“ (volles Geld zurück). Das nächtliche Aufräumen (`autoArrange`) bleibt für Umzug und Autoplay erhalten, hat aber keinen eigenen Knopf mehr |
| [x] PL-3 | Layout mit Bedeutung | Fensterplätze beliebter, Küche/WC/Eingang unbeliebter, Wege wirken, gemütliche Ecken; Beliebtheit beim Platzieren anzeigen · erledigt: `src/sim/appeal.ts`. Jeder Tischplatz hat eine Beliebtheit von −1 bis +1. Am Fenster +0,35 (die Fensterlage teilen sich Sim und 3D-Bild in `GLAZING`, auf der kleinen Fläche zählen nur linke und vordere Wand). Deko in der Nähe macht den Platz gemütlich (+0,2), in der Ecke +0,1. Neben Herd und Pass −0,35, an der Eingangstür −0,3, am meistgelaufenen Kellnerweg laut Heatmap −0,2. Gäste bekommen den beliebtesten freien Tisch zuerst und sind dort bis zu 5 % zufriedener bzw. unzufriedener. Beim Zielen zeigt der Hinweis „Platz ★★★ · Fenster, gemütlich“, die Tischkarte ebenso. Das WC hat keinen eigenen Platz in der Sim, deshalb zählt nur die Eingangstür |
| [x] PL-4 | Platzier-Test | iPhone / iPad quer / Mac mit Maus: Tisch-Set inkl. Drehen in höchstens 3 Gesten · erledigt: `scripts/place.mjs` (`npm run place`, läuft im CI). Der Test räumt die Demo-Tische ab und öffnet die Bauleiste, das zählt nicht als Geste. Dann kommen drei echte Gesten: 4er-Set antippen, ↻ Drehen, auf den Boden tippen (Touch bzw. Mausklick). Geprüft wird: genau ein Tisch mehr, Drehung 90°, keine Seitenfehler. Ergebnis: iPhone, iPad quer und Mac schaffen es je in 3 Gesten. Nebenbei behoben: Die „Was fehlt?“-Anzeige verschwindet, solange der Tagesbericht offen ist, und lange Wörter darin brechen um (Fehler bei großer Schrift im CI) |
| [–] P7 | Anonyme Statistiken | Gestrichen (Nutzerentscheid Dezember 2026): kein Tracking |
| [ ] P8 | Capacitor-App | Später: Verpackung für iPad/iPhone/Mac, Speichern in der App |
| [x] P9 | WC ist eine Tür | Die Felder vor den beiden WC-Türen bleiben frei wie der Eingang; Tische daneben sind unbeliebter · erledigt: Die WC-Türen liegen in `RESTROOM_DOORS` (`src/sim/zones.ts`), das 3D-Bild nutzt dieselben Werte. Die zwei Bodenfelder davor sind gesperrt (`restroomCells` in `reservedCells`), die Meldung heißt jetzt „Eingang und Türen bleiben frei“. Ein Tisch direkt daneben bekommt −0,3 Beliebtheit mit dem Grund „am WC“. Die Demo-Lampe stand vor der WC-Tür und steht jetzt am Fenster. Alte Spielstände behalten Möbel, die dort schon stehen, neu stellen geht nicht mehr |
| [x] P10 | Bestseller & Ladenhüter | Speisekarte zeigt Verkäufe der letzten 7 Tage je Gericht, Marge und Tipp (aus B17) · erledigt: `src/sim/sales.ts` wertet die Tagesberichte der letzten 7 Tage aus: verkaufte Teller, Marge je Teller (Preis minus Wareneinsatz) und ein Urteil je Gang wie in der klassischen Speisekarten-Analyse. 🏆 Renner (beliebt, gute Marge): so lassen. 🐴 Arbeitspferd (beliebt, wenig Marge): Preis etwas anheben. 💎 Geheimtipp (selten, gute Marge): als Tagesgericht anbieten. 🐌 Ladenhüter (selten, wenig Marge): von der Karte nehmen. „Beliebt“ heißt mindestens 70 % des Durchschnitts im selben Gang. Neue Gerichte bekommen erst nach 3 vollen Tagen ein Urteil, dafür merkt sich die Karte den Tag, an dem ein Gericht dazukam (`since`, Spielstand v33). Oben auf der Karte stehen Bestseller und Ladenhüter der Woche |
| [x] P11 | Drehknopf am Möbel | Rest aus PL-1 · erledigt: Ein ausgewähltes Möbelstück zeigt im 3D-Bild an seiner vorderen rechten Ecke einen runden ↻-Knopf (44 px). Ein Tipp dreht es um 90°, der Knopf wandert mit der Kamera mit. Fest eingebaute und automatisch gestellte Stücke haben keinen Knopf, bei offenem Dialog ist er ausgeblendet |
| [x] P12 | Text-Reste | Restliche deutsche Texte außerhalb von `t()` · erledigt: Der Sprach-Test hielt `toast('…')` und `setHint('…')` für übersetzt, weil beide auf „t(“ enden. Jetzt zählt nur ein echtes `t(`. Dadurch gefunden und übersetzt: Bauhinweise (am Rechner „klicken“ statt „tippen“), Drehen, Rückgängig, Kamera folgt, Krankmeldung, „▶ gleich“ |
| [x] P13 | Bubbles & Ordnung (Spieltest iPad) | Leere Sprechblasen, Beschriftungen überlagern die Knöpfe · erledigt: Seit dem einfarbigen Icon-Font (P2a) nahm das Symbol die Füllfarbe der Blase an, Creme auf Creme, die Blasen waren leer. Auch das 🔒 an gesperrten Einbauten war betroffen. Jetzt sind die Blasen farbig mit weißem Symbol und kleinem Zipfel: rot bei Ärger (😠 😤 😖), grün bei Freude und beim Zahlen (😊 😋 💶), gelb beim Warten (⏳), blau bei Bestellung (✋ 📝), orange bei Essen und Küche (🍽 🍲 🔥 🥵), türkis beim Putzen, braun in der Pause. Sie sind größer und ploppen beim Erscheinen kurz auf. Die Schilder „🔒 Terrasse · Ausbau“, „🔒 Biergarten · Ausbau“ und „📦 Lager“ erscheinen nur noch im Baumodus und stehen im Spiel nicht mehr neben den Knöpfen. „⛔ … geschlossen“ bleibt sichtbar |

## Backlog (laufende Weiterentwicklung, ein Schritt pro Lauf)

Reihenfolge = Priorität. Jeder Schritt: umsetzen, `npm run check` + `npm run build`, PR, mergen (Nutzerwunsch: nach jedem Paket mergen), Fortschritts-Notiz.

| Status | Schritt | Inhalt |
|---|---|---|
| [x] B1 | Balancing-Durchlauf | 30 Spieltage headless mit allen neuen Systemen (Stufen, Kredite, Deals, Lieferdienst, Club, Schulungen) für mehrere Seeds: Stufenaufstieg in sinnvoller Zeit, kein Dauerverlust; Werte nachjustieren, Test ergänzen |
| [x] B2 | Tipps für neue Systeme | Kontext-Tipps beim ersten Mal: Stufen/„Dein Weg“, Bank & Deals, Einbauten, Lieferdienst, Schulungen, Aufräumen, Umzug |
| [x] B3 | Aufräumen schneller & Stil | Aufräumen zeitlich verteilen bzw. beschleunigen (< 0,3 s am Handy), Option „kompakt“ vs. „gleichmäßig verteilt“ |
| [x] B4 | Gäste weichen aus | Gäste, Personal und Passanten blockieren sich nicht mehr gegenseitig (Zellen-Reservierung beim Laufen) |
| [x] B5 | Lieferanten-Ereignisse | Sonderangebote (Großmarkt-Rabatt), Engpässe (Gericht nicht lieferbar), Qualitätsschwankungen |
| [x] B6 | Spielstand sichern | Export/Import des Spielstands als Text (Backup, Gerätewechsel) in den Optionen |
| [x] B7 | Erfolge für neue Systeme | Ziele für Umzug, Club-Nacht, Lieferdienst, Meisterkurs, Stammgast-Treue |
| [x] B8 | Mehrere Filialen | Zweites Lokal eröffnen und zwischen Filialen wechseln (groß, ggf. aufteilen) |
| [x] B9 | Filialen im Tagesbericht | Tagesbericht zeigt die Ergebnisse aller Filialen und die Firmenkasse, Warnung bei Filialen im Minus |
| [x] B10 | Tagesgericht | Täglich wechselndes Tagesgericht mit Rabatt: lockt Gäste, verkauft übrige Zutaten, Stammgäste mögen es |
| [x] B11 | Konkurrenz im Viertel | Ein Rivale eröffnet in der Nähe: Preiskampf, Abwerben von Personal, Reaktionen über Werbung/Qualität |
| [x] B12 | Spielhilfe | „Wie funktioniert …?“-Seite: Ziele, Stufen, Geld, Gäste, Personal kurz erklärt (Optionen und Karriere-Panel) |
| [x] B13 | Stammgäste & Tagesgericht | Stammgäste wünschen sich mal ein bestimmtes Tagesgericht; Erfüllen gibt Treue (Rest aus B10) |
| [x] B14 | Filialleitung wählen | Beim Eröffnen günstige oder erfahrene Leitung (Lohn vs. Ergebnis), später austauschbar |
| [x] B15 | Saisonale Gerichte | Je Jahreszeit 1–2 Saisonrezepte (z. B. Spargel, Kürbis), nur in ihrer Saison bestellbar, Gäste lieben sie |
| [x] B16 | Leistung am Handy | Bildrate mit vielen Gästen messen (?bench=1), Figuren/Schatten bei Bedarf vereinfachen |
| [x] B17 | Bestseller & Ladenhüter | Speisekarte zeigt Verkäufe der letzten 7 Tage je Gericht, Marge und Tipp (rauswerfen/Preis anpassen) |
| [x] B18 | Wochen-Herausforderungen | Aufgegangen in P6b (Tagesaufgaben) – Jede Woche eine kleine Aufgabe (z. B. 0 verlorene Gäste an einem Tag) mit Belohnung (Geld/Ruf) |
| [x] B19 | Geführter Start | Aufgegangen in P6c (geführter Einstieg) – Die ersten 3 Tage als kleine Missionskette (Tisch stellen, Preis anpassen, Tagesgericht …) mit Häkchen |
| [x] B20 | Lesbarkeit | Option „Große Schrift“ und kontrastreichere Texte für kleine Handys |
| [ ] S4b | KI-Stimmen | wartet auf Nutzer (Kosten, API-Schlüssel, Proxy) – überspringen |

## Neue Nutzerwünsche (Dezember 2026) – nächste Pakete

Reihenfolge nach Wirkung aufs Spielgefühl:

| Status | Schritt | Inhalt |
|---|---|---|
| [x] N1 | Unschärfe nur am Rand; Foyer mit Teppich, Empfangspult und Garderobe (nicht bebaubar); WC-Türen; Kellereingang mit Club-Schild |
| [x] N2 | Karriere: klein starten (max. ~5 Tische), klares Ziel je Stufe, Ausbauten erst ab Stufe, Fixkosten-Vorschau vor jedem Kauf |
| [x] N3 | Umzug: mittleres Lokal (Innenstadt) oder großes Lokal (Hafen), je mit eigenen Story-Strängen |
| [x] N4 | Deko-Plätze vorplatziert (Brunnen, Regale …), ausgegraut, per Kauf freischalten |
| [x] N5 | Bar ab Stufe 2 (vorplatziert, ausgegraut): puffert wartende Gäste, braucht Barkeeper |
| [x] N6 | Bildungspyramide: Schulungen für das Personal (Grundlagen → Fach → Meister), kosten Geld und Zeit |
| [x] N7 | Keller-Club ausbauen: Barpersonal, Security, DJs buchen oder fest anstellen, Club-Nächte wählbar |
| [x] N8 | Lieferdienst (à la Lieferando): eigener Liefer-Manager und Fahrer, Plattformgebühr, Bestellungen nebenher |

## Offene Spielwünsche (nach den Grafik-Paketen, `src/sim` erlaubt)
- [x] Passanten und Gäste weichen einander aus, statt durcheinander zu laufen (B4: Ausweichen in der Darstellung).
- [x] Weitere Story-Stränge, zum Beispiel Fußball-EM mit Public Viewing, Erbschaft oder Filialangebot, Gewerkschaft und Streik, Lebensmittelpreise, Hochzeitsfeier als Großbuchung (S2a/S2b).
- [x] Image-Ebene vertiefen: Speisekarte bzw. Zutaten verschieben das Image automatisch (Billigzutaten → Imbiss, Premium → Feinschmecker) (S2c).
- [x] Personal antippen → Detailkarte (Name, Können, Stimmung, aktuelle Aufgabe), Pausen (S1a). Schichten offen (S1b).

### Ideen für später
- [x] Mehrere Restaurants / Filialen (Standortwechsel per Umzug: N3, Filialen: B8/B9/B14)
- [x] Größere bzw. erweiterbare Räume (kleines Ladenlokal → Umzug, N3)
- [x] Lieferanten-Ereignisse (Sonderangebote, Engpässe): B5
- [x] Personal antippen → Detailkarte, Schichten/Pausen (S1a/S1b)

## Inhalts-Pakete S1–S4 (nach V1–V3, vor oder parallel zu G1–G5)

Hier darf `src/sim` geändert werden. Bei jeder Formatänderung `SAVE_VERSION` erhöhen und `migrate()` ergänzen.

### S1 Personal-Detailkarte
- [x] Antippen einer Figur oder Tippen in der Personalliste öffnet eine Detailkarte:
  - Name, Rolle, Können (Sterne) und Erfahrung bis zum nächsten Stern
  - Stimmung mit Grund (Lohn, Auslastung, Trinkgeld)
  - aktuelle Aufgabe („nimmt Bestellung an Tisch 4 auf“)
  - heute erledigte Aufgaben, Lohn
- [x] Aktionen direkt auf der Karte: Lohn erhöhen, Pause schicken, Entlassen, Kamera folgt.
- [x] Optional: Schichtplan (Früh/Spät), Pausen und Krankmeldungen.
- [x] Zur Figur ein kleines Porträt, gezeichnet aus Hemdfarbe und Outfit.

### S2 Weitere Story-Stränge
Vorhandene Engine in `src/sim/story.ts`. Neue Ereignisse werden als `EVENTS`-Einträge ergänzt, mehrstufige Stränge über `schedule()`.
- [x] **Fußball-EM:**
  - Fernseher kaufen? Public Viewing an Spieltagen bringt Andrang bei Getränken, das Essen leidet.
  - Finale mit Ausgang per Würfel.
- [x] **Hochzeits-Großbuchung:** ein Abend exklusiv mit Festpreis-Menü. Absage riskiert Ruf, Annahme bedeutet Stress für Küche und Personal.
- [x] **Streik bzw. Gewerkschaft:** Team fordert mehr Lohn – nachgeben, verhandeln oder aussitzen (Kündigungen).
- [x] **Erbschaft bzw. Investor:** Geldspritze gegen Gewinnbeteiligung oder Auflagen.
- [x] **Lebensmittelpreise steigen:** Einsatz +X % für Wochen – Preise anheben oder Marge opfern.
- [x] **Food-Truck-Festival:** eigenen Truck mieten (Nebengeschäft auf Zeit).
- [x] **Stammgast-Geschichten:** wiederkehrende Gäste mit Namen, eigenen Wünschen und Mini-Quests.
- [x] **Image-Kopplung:** Billigzutaten bzw. Premium verschieben das Image automatisch ein wenig, ebenso Preise.

### S3 Musik
- [x] Ruhige, prozedurale Hintergrundmusik über WebAudio, ohne Dateien. Alternativ CC0-Loops unter `public/audio/` (nur nach Rückfrage).
- [x] Die Stimmung folgt dem Spiel:
  - Tempo und Instrumente nach Tageszeit: morgens leicht, abends jazzig
  - voller Laden = dichter
  - Story-Ereignis = kurzer Stinger
  - Club-Nacht = Beat
- [x] Eigene Lautstärke für Musik und Effekte im Optionsmenü, gemerkt in localStorage. Musik startet erst nach der ersten Berührung (iOS).

### S4 KI-Stimmen
- [x] **Erste Stufe, ohne Kosten und ohne Server:** Web Speech API (`speechSynthesis`) mit deutscher Stimme des Geräts.
  - Story-Ereignisse vorlesen (Nachrichtensprecher-Stil)
  - Gäste-Zitate und Begrüßungen des Oberkellners kurz einsprechen
  - Abschaltbar, eigene Lautstärke, nicht mehr als eine Stimme gleichzeitig
- [ ] **Zweite Stufe, optional:** natürliche KI-Stimmen (TTS-Dienst) für die Story-Texte.
  - Erst klären: Kosten, API-Key und Datenschutz.
  - Der Key darf nie im Client-Code oder Repo landen. Dafür ist ein kleiner Proxy bzw. eine Serverless-Funktion nötig, weil GitHub Pages nur statische Dateien ausliefert.
  - Alternative: Story-Texte vorab einmalig vertonen und als komprimierte Audiodateien unter `public/audio/voice/` ablegen.
- [x] Untertitel bleiben immer sichtbar, Stimmen sind nur Zusatz.

**Prüfung S1–S4:**
- Tests für neue Sim-Logik (Story-Ereignisse, Personal-Aktionen).
- Playwright-Screenshots der Detailkarte.
- Audio prüft der Nutzer am Handy (headless nicht hörbar).

## Anhang: Originalauftrag (wörtlich, maßgeblich bei Unklarheiten)

> Grafik-Upgrade Richtung „Anno-Look“ (Wimmel-Diorama, warmes Licht, Miniatur-Unschärfe). Ergänze PLAN.md um G1–G5, setze NUR G1 um, öffne einen PR und stoppe. src/sim bleibt unangetastet.
>
> **G1 Renderer & Asset-Pipeline**
> - Umstieg auf WebGPURenderer ('three/webgpu') mit WebGL2-Fallback. Im ?debug=1-Overlay: Backend, Draw Calls, Dreiecke, FPS.
> - Qualitätsstufen Niedrig/Mittel/Hoch: automatisch per FPS-Messung beim Start, manuell umschaltbar, in localStorage gemerkt.
> - GLB-Modelle unter public/models, Registry Objekttyp → Modell, Fallback auf die bisherigen Grundformen, wenn ein Modell fehlt.
> - npm run assets: Kompression mit gltf-transform (Meshopt, KTX2/WebP), Loader passend konfiguriert.
>
> **G2 Licht & Atmosphäre**
> - HDRI-Umgebungslicht (≤ 1k), Sonnenstand folgt der Spielzeit, abends warme Innenlampen und Fensterlicht.
> - Weiche Schatten, Kontaktschatten unter Möbeln und Figuren.
>
> **G3 Post-Processing (Hoch, teils Mittel)**
> - GTAO, Bloom für Lampen, Tilt-Shift-Unschärfe abhängig vom Zoom, warme Farbkorrektur, Vignette, FXAA/SMAA.
> - Jeder Effekt einzeln per Debug-Schalter abschaltbar.
>
> **G4 Leben**
> - Animierte GLB-Figuren (Gehen, Stehen, Sitzen, Essen) via AnimationMixer, nur sichtbare Figuren animieren.
> - Partikel: Dampf über Herden, Münzen beim Bezahlen. Außenbereich mit Straße und Passanten.
>
> **G5 Kamera & Performance**
> - Zoom von Übersicht bis Nahaufnahme, nah = flacherer Winkel, sanftes Nachgleiten, Tippen auf Gast = Kamera folgt.
> - Budget: Stufe Mittel ≥ 45 fps auf iPhone-12-Klasse, < 200 Draw Calls, Erstladen < 15 MB.
>
> **Prüfung**
> - npm run shot für jede Qualitätsstufe. Headless-Chrome hat evtl. kein WebGPU – dann prüfen die Screenshots den WebGL-Fallback; WebGPU teste ich am Handy.
> - Fehlen Modelle: In der PR-Beschreibung passende CC0-Quellen (Kenney, Quaternius, Poly Haven) mit Zielpfaden auflisten, damit ich sie hochlade.
>
> Stand: Screenshot zeigt flaches Licht, leere Umgebung, Kamera zu weit weg. Ergänze PLAN.md um V1–V3 (vor G1), setze NUR V1 um, PR, stopp. src/sim unangetastet.
>
> **V1 Licht & Kamera (ohne externe Assets)**
> - Directional Light als Sonne mit weichen, klar sichtbaren Schatten (Möbel, Figuren, Wände), PCFSoft, Shadow-Frustum eng ans Restaurant.
> - Hemisphere-/Umgebungslicht reduzieren → mehr Kontrast; warmes Sonnenlicht, kühlere Schatten.
> - Fake-AO: dunkle Kontaktschatten-Decals unter Tischen, Stühlen, Figuren, Säulen; Abdunklung in Wandecken.
> - Stehlampen: emissive Schirme + PointLight (nur Qualität Hoch), abends dominieren sie.
> - Start-Zoom näher (Restaurant füllt ~80 % der Breite), beim Reinzoomen flacherer Winkel.
> - „+X €“-Text: größer, dunkle Kontur, kurzer Pop-Effekt.
>
> **V2 Umgebung**
> - Szene endet nicht im Leeren: Gehweg, Straße mit fahrenden Autos (prozedural), Bäume/Hecken, 2–3 Nachbarfassaden als Kulisse, Laternen.
> - Passanten auf dem Gehweg (aus vorhandenem Figuren-Code), einige biegen als Gäste ab.
> - Rand-Fade: Nebel/Farbverlauf zum Hintergrund, Himmelsfarbe nach Tageszeit.
> - Rasenfläche: Außenterrasse mit Sonnenschirmen oder Beeten statt leerer Fläche.
>
> **V3 Details & Leben**
> - Tische: Teller, Gläser, Besteck; Essen erscheint beim Servieren.
> - Küche: Töpfe/Pfannen, Dampf-Partikel beim Kochen.
> - Säulen schlanker; Boden mit leichter Fliesen-Variation, Wände mit Sockelleiste/Holzpaneel, größere Fenster mit Lichteinfall.
> - Figuren: Arme, angedeutetes Gesicht, Laufanimation (Arme schwingen), Sitz- und Esspose.
>
> **Prüfung**
> - npm run shot vor/nach (gleiche Kamera, ?scenario=demo), Screenshots nebeneinander in die PR-Beschreibung.
> - Stufe Mittel weiter ≥ 45 fps.

- **2026-12-02 · G5a erledigt:** Kamera gleitet nach dem Wischen sanft aus (Geschwindigkeit aus den letzten Pan-Schritten, exponentiell gebremst). Tippen auf Gast oder Personal → Kamera folgt der Figur (Toast „Kamera folgt“), Wischen beendet das Folgen. Zoom-Winkelkurve (56° Übersicht → 36° Nahaufnahme) war schon da. Neu: `tests/camera.test.ts` (Raum-Fit, Winkelkurve, Nachgleiten, Folgen). Offen: G5b.

- **2026-12-02 · G5b Teil 1 + Nutzerwünsche:**
  - Draw Calls (ganzer Frame inkl. Schatten/Post, Zähler korrigiert): Niedrig 808 → 134, Mittel 1197 → 168, Hoch 1254 → 187. Statische Kulisse zusammengeführt (`render/merge.ts`, einfarbige Flächen als Vertex-Farben), Möbel als ein Batch (Originale nur noch auf Pick-Layer), Figuren als ein Skinned Mesh (`render/skinify.ts`), Autos je ein Mesh. Erstladen 5,1 MB.
  - Bugfix „Grafik friert ein“: Schwebende Beträge und Reservierungsschilder haben pro Anzeige Texturen erzeugt und freigegeben → WebGPU-Bindings kaputt, jedes Bild warf einen Fehler. Jetzt Pool bzw. Cache, Render-Fehler stoppen die Schleife nicht mehr.
  - Ladebildschirm (`#boot` in index.html, `ui/loading.ts`): sofort sichtbar, Fortschritt (Grafik, Einrichtung, Licht/Figuren, Shader via `compileAsync`), verschwindet nach den ersten echten Frames.
  - Sound neu: weiche Marimba-/Glocken-/Holzklänge mit Filter, Echo und Kompressor statt Rechteck/Sägezahn; Mindestabstand je Sound; Stufen an/leise/aus.
  - Tagesbericht: Tabs „Heute“ (Trend-Chips gegenüber gestern) und „Verlauf & Trends“ (7/14/30 Tage, Trendsätze, Charts Gewinn/Umsatz/Gäste/Bewertung/Kasse mit Antipp-Tooltip, Tabellenansicht). Logik in `ui/trends.ts` (getestet).
  - Offen in G5b: `?bench=1`, fps auf echtem Gerät messen.

- **2026-12-02 · G5b erledigt:** `?bench=1` startet die Demo, wärmt 2 s auf und misst dann 10 s mit drehender Kamera: fps, 95-%-Frametime, Draw Calls, Dreiecke und Ladegröße. Das Ergebnis erscheint als Karte mit Budget-Haken und liegt in `window.__bench`. Headless (SwiftShader, Niedrig): 72 Draw Calls, 0,4 MB. Die fps sind nur auf echter Hardware aussagekräftig, deshalb misst der Nutzer am Handy (`?bench=1&quality=medium`). Nächster Schritt: S1a.

- **2026-12-02 · S1a erledigt:** Personal-Detailkarte (`ui/staffCard.ts`). Sie öffnet sich beim Antippen einer Personal-Figur oder des Namens in der Personalliste; Gäste antippen lässt weiterhin die Kamera folgen. Inhalt: Können mit Erfahrungsbalken, aktuelle Aufgabe live (`taskText`, Tische nummeriert über `tableNumber`), heute erledigte Aufgaben, Stimmung mit Gründen (`moraleForecast`, dieselben Zahlen wie das nächtliche Update), Lohn gegenüber fair. Aktionen: +12 % Lohn, Pause (einmal pro Tag, etwa eine halbe Spielstunde, Stimmung +8 %, ☕-Symbol), Kamera folgt, Entlassen mit Rückfrage. Sim: `doneToday`, `breakTicks`, `breakUsed`, Befehl `sendBreak`, SAVE_VERSION 9 mit Migration. Tests: `tests/staff-card.test.ts`. Nächster Schritt: S1b.

- **2026-12-02 · Hotfix leere 3D-Ansicht (iPhone, WebGPU):** Nutzer sah nach dem Laden nur die Himmelsfarbe, das HUD lief. In headless WebGL2 nicht nachstellbar, auch nachts bei Regen nicht. Unter WebGPU melden sich GPU-Fehler asynchron (`uncapturederror`, `device.lost`) statt als Exception. Neu: Schlägt das Rendern wiederholt fehl oder geht das Gerät verloren, lädt das Spiel einmalig mit WebGL2 neu und merkt sich das (Pref `webglFallback`). Klappt auch das nicht, erscheint ein Hinweis mit der Fehlermeldung und dem Knopf „Grafik auf Niedrig“.

- **2026-12-02 · Finanzen (Nutzerwunsch):**
  - Hausbank (`sim/bank.ts`): drei Kredite (2.000 / 6.000 / 15.000 €) mit Annuität und Tageszins nach Bewertung und Verschuldung, Kreditrahmen aus Bewertung und Gewinn, vorzeitige Ablöse mit 1 % Gebühr.
  - Dispo: Zinsen im Minus; zwei Nächte über dem Limit bedeuten Insolvenz (`gameOverReason`).
  - Lieferanten- und Graumarkt-Deals (`sim/deals.ts`): Brauereidarlehen, Zapfanlage gegen Bierbindung, Werbekostenzuschuss, Siebträger gegen Bohnenbezug, „Getränke-Toni“ und Kredithai (nur bei knapper Kasse). Mit Mindestabnahme Getränke/Tag, Ausgleichszahlung, Einkaufspreis- und Qualitätseffekt, Vertragsstrafe, Kontrollen und Folgen verpasster Raten.
  - Zinsen und Vertragskosten zählen in den Gewinn, die Tilgung nicht.
  - Statistik: Bestseller pro Gericht (`dishes`/`dishRevenue`), Summen seit Eröffnung (`totals`). Finanzen-Panel (Kasse antippen) mit den Tabs Zahlen, Verlauf, Bank und Deals; Tagesbericht mit Zins-, Vertrags- und Tilgungszeilen sowie Nachtereignissen.
  - SAVE_VERSION 10.
  - Bugfixes: „Neues Spiel“ nach Pleite (visibilitychange speicherte den alten Stand zurück); Chips in der oberen Leiste waren nicht antippbar.

- **2026-12-02 · Bugfix zugestellter Raum:** Bisher prüfte das Bauen nur freie Felder. Bei vielen Tischen war der Weg von der Tür zu Tischen, Herd und Theke versperrt: Personal blieb an der Tür, 0 Gäste wurden bedient, ohne Meldung, und der Check riet sogar zu „mehr Plätzen“. Neu:
  - Wegeprüfung beim Bauen und Verschieben (`blocksPath`; ausgebaute, gerade geschlossene Flächen gelten als begehbar).
  - Restaurant-Check „🚧 Wege“ mit Tischnummern.
  - Rote pulsierende Markierung unter unerreichbaren Möbeln.
  - Unerreichbare Möbel lassen sich trotz „in Benutzung“ verschieben oder verkaufen.
  - Tests: `tests/access.test.ts`.
- **2026-12-02 · Bugfix Reservierung:** Eine Reservierung blieb auf „angekommen“, wenn die Gruppe vor dem Hinsetzen wieder ging, etwa weil die Geduld in der Schlange riss. Der Tisch blieb dann den ganzen Abend blockiert (Schild „📅 18:30“ um 22 Uhr). Jetzt wird der Tisch freigegeben (Status „wieder gegangen“). Spätestens eine Stunde nach der Reservierungszeit gibt es eine Sicherheitsfreigabe.
- **2026-12-02 · Nutzerwünsche:**
  - Bugfix Pflanzen als Schatten: Komprimierte GLB-Modelle (Int16-Koordinaten) wurden beim Zusammenfassen bzw. Skinning auf ±1 abgeschnitten. Neu: `render/floatGeometry.ts` wandelt vorher in Float32 um. Das betraf auch die Figuren.
  - Baumenü nur noch mit Tisch-Sets (keine Einzeltische und -stühle).
  - Drag & Drop zum Aufräumen: Ein Tisch nimmt beim Verschieben oder Drehen seine Stühle mit (`moveGroup`, `planGroupMove`); die Vorschau zeigt das ganze Set; Hinweis „gedrückt halten & ziehen“ in der Auswahlkarte.

- **2026-12-02 · N1 erledigt:** Tilt-Shift nur noch an den äußeren 20 % oben und unten und schwächer. Foyer 3×3 hinter der Tür (`FOYER`, reserviert) mit Teppich, Empfangspult und Garderobe (`FOYER_FURNITURE` als Einbauten) sowie Schild „Bitte warten“. Alte Möbel dort werden beim Laden voll erstattet (SAVE_VERSION 11). Zwei WC-Türen an der linken Wand. Kellereingang an der Straßenecke: vernagelte Luke, offene Treppe bzw. Neon-Schild „CLUB“.

- **2026-12-02 · N2 erledigt:** Karriere-Stufen (`sim/career.ts`):
  - 🌱 Neueröffnung (max. 5 Tische) → 💬 Geheimtipp (8, Terrasse, Nebengeschäft) → 🔥 Stadtgespräch (12, Biergarten, Keller, Großkredit) → 🏆 Institution (unbegrenzt, Club).
  - Je drei Ziele (Bewertung, Gäste, Gewinn seit Eröffnung); Aufstieg am Tagesende mit Toast.
  - Panel „Dein Weg“ (Bewertungs-Chip antippen) mit Ziel-Fortschritt, Fixkosten pro Tag und Break-even-Gästen.
  - Gesperrte Ausbauten zeigen „🔒 Ab Stufe X“; der Großkredit ist erst ab Stufe 3 verfügbar.
  - Alte Spielstände und die Demo bekommen die Stufe, die zu ihrem Ausbau passt (SAVE_VERSION 12).
- **2026-12-02 · Licht & Terrasse:** Feste Raumbeleuchtung (4 warme Deckenlichter, abends und an grauen Tagen an) plus Wandleuchten; das Lokal ist nachts auch ohne Stehlampen hell. Terrasse: Pflanzkästen außerhalb der Tischfelder, Holzgeländer zur Straße mit Lücke an der Tür.

- **2026-12-02 · N4 + N5 erledigt:** Einbauten (`sim/fixtures.ts`): Bar (ab Stufe 2), Brunnen (Stufe 3), Aquarium (Stufe 2) und zwei Bücherregale stehen ausgegraut mit 🔒 an festen Plätzen (erster freier Kandidat; Wege bleiben frei). Antippen → „Freischalten“. Sie lassen sich nicht verkaufen oder verschieben, solange sie gesperrt sind, und bringen erst danach Ambiente. Brunnen, Aquarium und Regale sind nicht mehr im Baumenü. Bar: neue Rolle Barkeeper (Bewerber erst, wenn eine Bar steht). Mit offener Bar bestellen wartende Gruppen alle 20 s eine Runde (4 € pro Person) und ihre Geduld sinkt halb so schnell. Der Bericht zeigt „davon Bar“. SAVE_VERSION 13 (Einbauten werden in alten Ständen ergänzt, wo Platz ist).

- **2026-12-02 · N8 erledigt:** Lieferdienst (`sim/delivery.ts`):
  - Vertrag mit der fiktiven Plattform „FoodFlitzer“ ab Stufe 2: 30 % Provision, 15 € pro Tag, 0,60 € Verpackung je Gericht. Lässt sich pausieren oder kündigen.
  - Neue Rolle Liefer-Manager (Bewerber erst mit Vertrag). Ohne Manager gibt es keine Bestellungen; seine Fähigkeit erhöht Rate und Kapazität.
  - Bestellungen kommen nach der Andrangskurve × Bewertung, die eigenen Köche kochen sie (Konkurrenz zum Saal). Fertige Bestellungen holt der Fahrer an der Theke ab (Münzen, „🛵 +x €“).
  - Zu spät (>75 Spielminuten) gibt schlechte Online-Bewertungen und die Beschwerde „Lieferung zu spät“.
  - Bericht: „davon Lieferdienst“ und „Liefer-App (Provision, Verpackung)“. SAVE_VERSION 14.

- **2026-12-02 · N6 erledigt:** Bildungspyramide (`sim/training.ts`) pro Mitarbeiter:
  - 🧱 Basis „Hygiene & Service“ (150 €, Abendkurs: Stimmung und Hygiene-Score).
  - 🎯 Fachkurs je Rolle (450 €, 1 Tag weg, ab 2★: +1★, 8 % schneller).
  - 👑 Meisterkurs (1.200 €, 2 Tage weg, ab 4★ und Restaurant-Stufe 3: +1★, 15 % schneller, Köche +Qualität).
  - Kurse starten am nächsten Morgen; wer auf Schulung ist, fehlt im Lokal (auch Empfang, Bar, Lieferdienst).
  - UI als Pyramide in der Personal-Karte; Kosten als „Weiterbildung“ im Bericht. SAVE_VERSION 15.

- **2026-12-02 · N7 erledigt:** Keller-Club mit Crew (`sim/business.ts`):
  - Club-Nächte: nur Samstag, Fr+Sa, Do–Sa oder täglich, mit Wochentags-Zug (Samstag am vollsten).
  - Barpersonal 0–4 (85 € pro Nacht, ~45 Gäste je Kraft; ohne Bar keine Getränke).
  - Security 0–3 (110 € pro Nacht, ~1 pro 70 Gäste; fehlt sie, drohen Schlägereien mit 400 € Schaden und Rufverlust).
  - DJ: keiner (Zug 0,55), Resident (70 € pro Tag fest, 0,9) oder Gast-DJ (260 € pro Nacht, 1,2).
  - Ereignisse der Club-Nacht stehen im Bericht. SAVE_VERSION 16 (alte Clubs bekommen eine Crew passend zu den alten Pauschalkosten).

- **2026-12-02 · N3 erledigt:** Kleiner Start und Umzug (`sim/relocation.ts`):
  - Neue Spiele starten im Ladenlokal `premises: 'small'` (10×12 Felder vorne links, seit P0b-2; Rest ist Lager mit Innenwänden, Betonboden, Kisten und Schild) mit Küche und 3 Tischen.
  - Biergarten und Keller brauchen das große Lokal.
  - Ab Stufe 3 im Panel „Dein Weg“: Umzug für die Nacht planen. Zur Wahl stehen 🏛️ Gewölbe am Marktplatz (Altstadt, 6.000 €) und ⚓ Alte Lagerhalle am Hafen (10.000 €, Hof-Biergarten inklusive).
  - Personal, Karte, Geld, Kredite, Verträge und Stufe ziehen mit; Küche und Tische werden neu aufgestellt, Deko verkauft, freigeschaltete Einbauten bleiben freigeschaltet. Der Ruf startet bei 80 %.
  - Standort-Geschichten: Altstadt (Weihnachtsmarkt, Reisebusse), Hafen (Kreuzfahrtschiff, Fischer-Fang, Hafengeburtstag).
  - Alte Spielstände behalten den vollen Raum. SAVE_VERSION 17.

- **2026-12-02 · S1b erledigt (geplanter Lauf):**
  - Schichten (`sim/shifts.ts`): ganzer Tag, Früh- oder Spätschicht; halbe Schichten kosten 60 % Lohn. Außerhalb der Schicht ist die Person nicht im Lokal (laufende Aufgabe geht zurück in die Queue).
  - Krankmeldungen am Morgen (~1,5 %, mehr bei schlechter Stimmung; Lohn läuft weiter, Toast und Log).
  - Porträt in der Personal-Karte (Rollenfarbe, Symbol, Initialen); Schichtwahl in der Karte. SAVE_VERSION 18.
  - Nächster Schritt laut Tabelle: S2a.

- **2026-12-02 · S2a erledigt (geplanter Lauf):**
  - Fußball-EM (Sommer): TV kaufen → 3 Spieltage mit Fan-Menü oder leiser Karte, Finale per Würfel (Sieg = Party, Niederlage = 2 Tage Flaute). Ohne TV: Image +.
  - Hochzeit: +3.200 €, ein Abend geschlossen, Team-Stimmung −; Ergebnis hängt an den Köchen. Absage kostet etwas Ruf.
  - Streik: Nachgeben (+10 % Lohn), Verhandeln (50 %: +5 %, sonst Warnstreik) oder Aussitzen (2 Tage Notbetrieb, Stimmung −−).
  - Außerdem: Fälschlich abgehakte S2–S4-Punkte in PLAN.md wieder auf offen gesetzt. Nächster Schritt: S2b.

- **2026-12-02 · S2b erledigt:**
  - Investor: 15.000 € gegen 25 % vom Tagesgewinn für 30 Tage plus Premium-Zutaten, oder Gegenangebot 10.000 € für 15 % (60 %). Neues Modifier-Feld `profitShare`.
  - Erbschaft von Großtante Erna: 4.000 € oder 1.500 € plus Ernas Rezepte (Qualität und Ruf).
  - Lebensmittelpreise +15 % für 14 Tage: Karte +10 %, Marge opfern oder billiger einkaufen.
  - Food-Truck-Festival: 500 € Miete, Ertrag nach Kochkönnen und Ruf, Köche müde.

- **2026-12-02 · S2c erledigt:**
  - Drei Stammgäste mit Namen (`sim/regulars.ts`, eigene deterministische Zufallsquelle, damit die Haupt-Sequenz unverändert bleibt). Morgens gelegentlich ein Wunsch (Gericht auf die Karte oder Ambiente 60 %); erfüllt → Treue +1, Ruf +2; nach 7 Tagen offen → Treue −1. Treue über dem Start bringt Gäste (+1,5 % je Punkt).
  - Image driftet jeden Abend zu Zutaten- und Preisniveau.
  - Tab „Stamm“ im Restaurant-Check mit Herzen, Wünschen und Image-Skala (Ist und Ziel). SAVE_VERSION 19.

- **2026-12-02 · S3a erledigt:** Prozedurale Musik (`ui/music.ts`, WebAudio, keine Dateien):
  - Tag: Bossa mit E-Piano, Bass und Besen; abends langsamer und jazziger (9er-Akkorde); geschlossen: ruhige Flächen.
  - Andrang beschleunigt das Tempo und bringt mehr Noten und Besen.
  - Club-Nacht: gedämpfter Kick ab 21 Uhr. Stinger bei Aufstieg und Tagesende.
  - Eigener Regler „Musik: an/leise/aus“ (Standard leise), pausiert im Hintergrund.

- **2026-12-02 · S4a erledigt:** Vorlesen per Web Speech API (`ui/voice.ts`, deutsche Stimme, Standard aus, Schalter in den Optionen). Story-Ereignisse und Ergebnisse mit Erzählerstimme, Stammgast-Wünsche in höherer Stimmlage, Stufen-Aufstieg. Emojis werden nicht vorgelesen, der Text bleibt sichtbar. S4b wartet auf den Nutzer (Kosten, API-Schlüssel, Proxy).
- **2026-12-02 · Bugfix Flackern an Mauern:** Die Abschlussleiste abgesenkter Wände wurde auf ~2 cm gestaucht und flimmerte beim Zoomen; jetzt feste Höhe (oben verankert, nicht gemerged). Kamera-Tiefenbereich 1,5–180 statt 0,5–300 für weniger Z-Fighting auf dem Handy.

- **2026-12-02 · Aufräumen & ruhiger Start (Nutzerwunsch):**
  - 🧹 „Aufräumen“ im Baumenü (`sim/arrange.ts`): Tische (mit Stühlen), lose Stühle und Deko im Raum werden neu gesetzt. Vier Scan-Reihenfolgen × zwei Drehungen werden probiert; gewählt wird die Anordnung, nach der die meisten weiteren 2er-Sets passen. Alles bleibt erreichbar, ist es nicht besser, bleibt alles, wie es ist. Sitzen gerade Gäste, wird über Nacht aufgeräumt (`plannedTidy`).
  - Wegeprüfung jetzt auch für jeden Stuhl eines Sets (vorher konnten Stühle ohne Zugang entstehen).
  - Eröffnungsphase im Ladenlokal: Tag 1 etwa 60 % der Gäste, +8 % pro Tag, ab Tag 6 voll – keine Platzprobleme am ersten Tag.

- **2026-12-02 · B1 erledigt (Balancing):** Bot-Spieler `sim/autoplay.ts` (Tische bis Limit, Personal je 3 Tische, Herd je Koch, Kartenzahlung bei Beschwerden, Ambiente bis 60 %, Umzug mit Polster). 12 Läufe à 45 Tage über alle Viertel. Änderungen:
  - Ladenlokal zahlt 60 % Miete und hat 80 % Laufkundschaft (plus Eröffnungsphase).
  - Abgewiesene Passanten (volle Schlange) senken die Bewertung nicht mehr.
  - Pleite erst bei 3 Verlusttagen **und** leerer Kasse (vorher auch mit 20.000 € im Plus).
  - Stufenziele: 3 = 3,5★ / 400 Gäste / 2.000 €; 4 = 3,9★ / 1.500 / 8.000 €.
  - Ergebnis: Stufe 2 an Tag 5–9, Stufe 3 an Tag 11–16, Stufe 4 als Langzeitziel; keine Pleiten.
  - Test `tests/balancing-career.test.ts` (3 Viertel, 30 Tage).

- **2026-12-02 · B2 erledigt:** Tipps in zwei Gruppen: Grundlagen in fester Reihenfolge, dazu neun Kontext-Tipps, sobald ihr Moment kommt (Dein Weg, Einbauten, Aufräumen, Geld/Bank, Vertreter-Deals, Stufe 2, Weiterbildung, Stammgast-Wunsch, Umzug). Den Tipp zur Pleite-Regel an die neue Regel angepasst.

- **2026-12-02 · B3 erledigt:**
  - Aufräumen etwa 2,5× schneller (186 → ~80 ms headless): Cache für die „vorher blockiert“-Menge, feste Begehbarkeits-Karte statt Zonenprüfung pro Zelle, Tischzählung nur bei echtem Limit.
  - Der Cache-Schlüssel der Begehbarkeit berücksichtigt jetzt Grundriss und Lokalgröße (möglicher veralteter Stand nach dem Umzug behoben).
  - Stil wählbar in den Optionen: „kompakt (mehr Platz)“ oder „gleichmäßig verteilt“ (jeder Tisch dort, wo er am weitesten von Küche und anderen Tischen entfernt ist). Auch das nächtliche Aufräumen nutzt den gewählten Stil.

- **2026-12-02 · B4 erledigt:** Ausweichen in der Darstellung (`PeopleLayer.separate`): Figuren näher als ~0,55 weichen sanft aus (Laufende vor allem seitlich), Passanten machen wartenden Gästen auf dem Gehweg Platz. Die Sim bleibt unverändert, daher kein Einfluss auf Balancing und Determinismus. Gemessen: überlappende Paare −76 % (17 → 4 in 12 Stichproben).

**B5 erledigt:** Drei neue Lieferanten-Ereignisse: Großmarkt-Rabatt (300 € vorab → 6 Tage −20 % Zutatenkosten), Engpass (3 Tage +25 % Einkauf oder ein Hauptgericht pausieren – Gäste können es dann nicht bestellen) und schwankende Qualität (einen Tag weniger Andrang oder zwei Tage schlechtere Qualität). Neues Effekt-Feld `unavailable`, `storyUnavailable()` filtert die Bestellwahl. Test `tests/supplier.test.ts`.

**B6 erledigt:** Optionen → „Spielstand-Code kopieren“ / „Spielstand-Code laden“. Der Code ist gzip-komprimiert und Base64-kodiert, beginnt mit `RSIMZ:` (ohne Kompression `RSIM:`) und ist bei einem typischen Stand nur wenige KB groß. Beim Laden durchläuft er `deserialize()` inklusive Migration, Fehler werden auf Deutsch gemeldet, pleite gegangene Stände werden abgelehnt. Der Code wird beim Öffnen vorberechnet, weil iOS die Zwischenablage nur direkt im Tipp beschreiben lässt. Neu: `src/app/saveCode.ts` und der Test `tests/save-code.test.ts`.

**B7 erledigt:** Es gibt 7 neue Ziele (insgesamt jetzt 18): Stufe „Geheimtipp“, ein Stammgast mit voller Treue, Umzug, 15 Lieferungen an einem Tag, Meisterkurs bestanden, erste Club-Nacht und Stufe „Institution“. Die Ziele erscheinen automatisch im Restaurant-Check. Test: `tests/goals-b7.test.ts`.

**Fix Spielstand-Versionen:** Spielstände lagen unter `restaurant-sim-save-v<Version>`. Deshalb wurde ein Stand nach jeder Erhöhung von `SAVE_VERSION` nicht mehr gefunden, und das Spiel begann neu. `loadGame()` sucht jetzt auch unter älteren Schlüsseln (ab v4), rüstet den Stand über `migrate()` hoch und verschiebt ihn auf den aktuellen Schlüssel. „Neues Spiel“ löscht alle Versionen. Test: `tests/save-keys.test.ts`.

**B8 erledigt:** Filialen gibt es ab Stufe 3, maximal 2 zusätzlich zum eigenen Lokal.
- **Eröffnen:** kostet 12.000 €, davon gehen 5.000 € als Startkasse an die Filiale. Jede Filiale braucht ein freies Viertel und ist ein vollständiger eigener Spielstand im kleinen Lokal.
- **Betrieb:** Jede Nacht spielt eine Filialleitung (der Bot aus `autoplay`) den Tag der Filiale durch und kostet 110 €/Tag. Geht eine Filiale pleite, wird sie geschlossen.
- **Betrieb → Filialen:** Übersicht mit Firmenkasse, Geld hin und zurück überweisen und „Selbst übernehmen“. Beim Übernehmen wird der Zustand ausgetauscht, gespeichert und die Seite neu geladen.
- **Technik:** `SAVE_VERSION` 20; `migrate()` rüstet auch verschachtelte Filial-Stände hoch.
- **Neues Ziel:** 🏬 eigene Filiale.
- **Code:** `src/sim/branches.ts`, Test `tests/branches.test.ts`.

**B9 erledigt:** Die Filialleitungen rechnen jetzt am Tagesende ab (`endDay` → `runBranches`). Der Tagesbericht zeigt pro Filiale Gäste und Gewinn/Verlust, dazu die Firmenkasse gesamt. Gerät eine Filiale ins Minus, erscheint eine Warnung. Neues Feld: `DayReport.branches`.

**B10 erledigt:** Unter Speisekarte → Karte → „⭐ Tagesgericht“ lässt sich ein Gericht wählen (keine Getränke).
- **Wirkung:** 15 % günstiger und 2,5× so oft bestellt.
- **Andrang:** in den ersten 3 Tagen +6 % Gäste; danach lässt der Reiz über 3 Tage nach, die Anzeige zeigt 🆕/⏳/😴.
- **Format:** Neues optionales Feld `special` im Zustand (ohne Migration); Modul `src/sim/special.ts`, Test `tests/special.test.ts`.
- **Nicht umgesetzt:** Die Kopplung an Stammgäste aus der Beschreibung fehlt noch.

**B11 erledigt:** Neuer Handlungsstrang „Goldener Löffel“ (ab Tag 12, nicht gleichzeitig mit der Burger-Kette):
- **Eröffnung:** gelassen bleiben, Probiertage (400 €) oder auf Qualität setzen.
- **Nach 4 Tagen Abwerbeversuch:** Der beste Kellner bzw. Koch bekommt ein Angebot. Optionen: Gehalt erhöhen, Bonus zahlen oder ziehen lassen.
- **Nach 8 Tagen Preiskampf:** Karte 10 % billiger, nicht mitmachen oder Tagesgericht bewerben.
- **Nach 14 Tagen Showdown:** Ab 3,7 ★ gibt der Rivale auf (+10 % Gäste). Sonst zieht sich der Kampf 2 Wochen weiter (−5 %).

Test: `tests/rival.test.ts`.

**B12 erledigt:** Neue Hilfeseite „❓ Wie funktioniert …?“, erreichbar über ☰ Optionen und unten in „🎯 Dein Weg“. Sie hat 9 aufklappbare Themen: Ziel und Stufen, Geld, Gäste, Personal, Bauen, Speisekarte, Ausbau und Filialen, Ereignisse, Spielstand. Zahlen wie Tischlimits, Filialkosten und Tagesgericht-Rabatt werden direkt aus der Sim gelesen und bleiben so aktuell. Datei: `src/ui/helpPanel.ts`.

**B13 erledigt:** Neue Wunschart `special` bei Stammgästen: Mit 30 % Chance wünscht sich ein Stammgast ein Gericht der Karte als ⭐ Tagesgericht. Wird es gewählt, steigt die Treue wie bei anderen Wünschen. Offene Wünsche stehen in der Speisekarte direkt über den Tagesgericht-Chips. Es gibt keine Formatänderung, weil der Wunsch ein neuer Union-Fall ist. Tests: `tests/special.test.ts`.

**B14 erledigt:** Jede Filiale hat eine wählbare Leitung, jederzeit in der Filialkarte umstellbar:
- 👔 **Solide:** 110 €/Tag.
- 🎩 **Erfahren:** 230 €/Tag, +10 % Gäste und zufriedenere Gäste. Die Wirkung liegt als dauerhafter Modifier `manager` im Zustand der Filiale.
- **Beim „Selbst übernehmen“** wechselt die Leitung in das Lokal, das du verlässt.

Es gibt keine Migration, weil `Branch.manager` optional ist (Standard: solide). Tests: `tests/branches.test.ts`.

**B15 erledigt:** Fünf Saisongerichte für alle Küchen (`SEASONAL_RECIPES` in `content.ts`, `Recipe.season`):
- 🌷 Bärlauch-Suppe und Spargel, ☀️ Erdbeer-Becher, 🍂 Kürbissuppe, ❄️ Glühwein.
- Außerhalb ihrer Saison bestellt niemand diese Gerichte, auch nicht über den Lieferdienst. In der Saison werden sie 1,8× so gern bestellt.
- Mindestens ein Saisongericht auf der Karte bringt +4 % Gäste.
- Die Speisekarte zeigt „Saison!“ bzw. „⛔ nur im …“.

Modul: `src/sim/seasonal.ts`, Test: `tests/seasonal.test.ts`.

**B16 erledigt:**
- **Messung headless:** Ein Filialtag dauert etwa 23 ms auf dem Desktop (Schätzung Handy etwa 100 ms je Filiale, einmal am Tagesende). 600 Sim-Ticks dauern 9 ms. Die Simulation ist also kein Engpass, sondern das Rendering.
- **`AutoQuality`:** misst nach der Startprüfung dauerhaft weiter. Zwei 8-s-Fenster hintereinander unter 24 fps stufen eine Qualitätsstufe herunter (nie automatisch hoch). Frame-Lücken über 0,5 s, etwa bei verstecktem Tab, werden ignoriert. Beim Herunterstufen kommt eine Meldung.
- **Optionen:** Der Text lautet „Auto (passt sich laufend an)“.
- **Test:** `tests/auto-quality.test.ts`.

## Anhang: Phase-2-Auftrag (wörtlich, maßgeblich bei Unklarheiten)

Restaurant-Sim – Backlog Phase 2: Tiefe, Inhalt, Qualität
Anweisung an Claude Code: Übernimm diesen Backlog in PLAN.md (vor B1–B8 einsortieren, B8 Filialen zurückstellen). Arbeite Meilenstein für Meilenstein, je ein PR. Nimm dir bei P0 ausdrücklich Zeit zum Nachdenken, bevor du Code schreibst.
Grundsatzentscheidungen
• Wir bleiben beim Web-Stack (TypeScript, Vite, Three.js). Kein Engine-Wechsel.
• Ziel: Veröffentlichung als App (iPad, iPhone, Mac) über Capacitor/Xcode. Ob Apple-Developer-Account und Monetarisierung kommen, ist noch offen. Bis dahin kostenlos als Web-App (Home-Bildschirm, ggf. itch.io).
• Sprachen: Deutsch und Englisch. Keine Ländervarianten, sondern Inhalte so glätten, dass sie in beiden Sprachen funktionieren.
• Tiefe vor Breite: lieber weniger Systeme, die fesseln, als viele flache.
P0 – Design-Audit & Aufräumen
• Gehe jedes System, jeden Schalter und jede Option durch. Regel: Jede Entscheidung braucht einen spürbaren Vor- und Nachteil.
• Ohne echten Zielkonflikt: streichen, automatisch einbauen oder als einmalige Story-Entscheidung mit Folgen umsetzen. Beispiel Kartenzahlung: kein Schalter, sondern Ereignis („Gäste fragen nach Kartenzahlung“, Terminal-Angebot mit Miete und Gebühren gegen schnelleres Kassieren und Zufriedenheit).
• Ergebnis als Tabelle in docs/design-audit.md: System, Problem, Maßnahme. Erst danach umsetzen.
P0b – Befunde aus dem Spieltest (Bugs & Logikfehler)
Diese Punkte zuerst beheben, sie stören das Spielgefühl am stärksten.
[ ] Level 1 zu klein: Das Spiel meldet ständig „Laden zu klein“, aber es passen keine Tische mehr hin und das Limit ist erreicht. Widerspruch auflösen:
    ◦ Grundfläche so groß, dass das Tisch-Limit von Level 1 tatsächlich Platz findet (Platz-Test im Balancing).
    ◦ Die Meldung nur zeigen, wenn der Spieler etwas tun kann, und dann mit konkretem Weg: „Nächste Stufe schaltet mehr Fläche frei – noch X ★ / Y Gäste“.
    ◦ Optional Zwischenschritt: Nebenraum oder Hinterzimmer gegen Geld erweitern, bevor der große Umzug kommt.
[ ] Terrasse (Level 2) lässt sich nicht logisch ausstatten. Neu: Die Terrasse wird automatisch mit Tischen und Deko bestückt, der Spieler entscheidet über Ausbaustufen:
    1.  Einfach: Bistrotische, Sonnenschirme, nur bei gutem Wetter offen.
    2.  Gemütlich: Heizpilze, Pflanzkübel, Lichterketten – auch an kühlen Abenden nutzbar.
    3.  Wetterfest: Zelt oder Markise mit Seitenwänden, auch bei Regen und im Winter offen.
    4.  Premium: Lounge-Ecke, Außenbar, Windschutz aus Glas.
    ◦ Jede Stufe mit Wirkung: mehr Plätze, mehr Öffnungstage pro Jahreszeit, höhere Zufriedenheit; Kosten für Strom/Gas bei Heizpilzen.
[ ] Kündigungen sind nicht erkennbar. Neu:
    ◦ Deutliche Meldung im Ereignis-Feed und kurzer Hinweis-Toast: „Lena (Kellnerin) hat gekündigt – Grund: zu viele Überstunden“.
    ◦ Vorwarnung: Unzufriedenes Personal zeigt ein Warnsymbol in der Personalliste und auf der Figur, einige Tage vor der Kündigung.
    ◦ Reaktionsmöglichkeit: Gespräch führen, Gehalt erhöhen, Schicht ändern – mit Erfolgschance.
    ◦ Im Tagesbericht: Abschnitt „Personal“ mit Neuzugängen, Kündigungen und Stimmungstrend.
[ ] Theke raus: Die Theke im Gastraum entfernen. Ausgabe und Kassieren laufen über Küchenpass und Kellner; eine Bar bleibt als eigenes, freischaltbares Element.
[ ] Kündigung im Test erneut nicht mitbekommen – Priorität für den Punkt oben erhöhen. Abnahme: Eine Kündigung ist auch bei 4× Tempo und geschlossenem Personal-Panel nicht zu übersehen.
[ ] Auslastung transparent machen (Personal, Tische, Küche):
    ◦ Live-Anzeige im HUD: belegte Tische / alle Tische, wartende Gäste, offene Bestellungen.
    ◦ Pro Mitarbeiter Auslastung in % mit Ampel (unterfordert / gut / überlastet), in der Liste und als Symbol an der Figur.
    ◦ Engpass-Hinweis im Klartext: „Küche ist der Engpass – Gäste warten im Schnitt 6 Min aufs Essen“.
    ◦ Optionale Überlagerung auf der Karte (Heatmap): beliebte und gemiedene Tische, Laufwege der Kellner.
    ◦ Tagesbericht: Auslastung im Tagesverlauf (Stoßzeiten mittags/abends) als Diagramm.
[ ] Schichtsystem ausbauen (Früh/Spät/Ganztags gibt es schon):
    ◦ Wochenplan als Raster: Mitarbeiter × Tage, Schichten per Tippen zuweisen; Vorlage „wie letzte Woche“.
    ◦ Bedarf sichtbar: Erwarteter Andrang je Schicht neben der Besetzung, Warnung bei Unter- oder Überbesetzung.
    ◦ Folgen: Überstunden senken die Stimmung, freie Tage und Wunschschichten steigern sie.
    ◦ Automatik-Knopf „Plan vorschlagen“ als Startpunkt, danach manuell anpassen.
P1 – UI-Qualität & Qualitätssicherung
• Automatischer Layout-Test bei jedem PR: Screenshots auf iPhone hoch, iPad quer und Mac-Fenster. Test erkennt überlappende, abgeschnittene oder aus dem Bild ragende Bedienelemente und blockiert den PR.
• Textregel in CLAUDE.md: Spielertexte kurz und in Spielersprache. Anweisungen, Entwicklernotizen oder Prompt-Formulierungen landen nie im UI. Ein Check durchsucht alle UI-Texte nach Verdächtigen (z. B. „sollte“, „TODO“, „Claude“, Platzhalter, überlange Buttontexte) und meldet sie.
• Alle Texte in Sprachdateien (de, en). Kein fest verdrahteter Text im Code.
P2 – Spiel-Look statt Website-Look
• Emojis durch ein einheitliches, lizenzfreies Icon-Set ersetzen (z. B. Game-Icons im selben Stil).
• Eigene Spielschrift, gestaltete Panels (Papier-, Holz- oder Kreidetafel-Optik), Buttons mit Zuständen und kurzer Animation.
• Querformat für iPad und Mac als vollwertiges Layout, nicht nur gestreckt.
• 3D-Grafik bleibt vorerst stilisiert. Hochwertigere Modelle später als eigener Schritt.
P2b – Steuerung & Spielmenü
• Touch-Navigation überarbeiten: Verschieben, Zoomen und Tippen müssen auf iPhone und iPad zuverlässig funktionieren (keine verschluckten Gesten, kein versehentliches Auswählen beim Verschieben).
• Eingabeart automatisch erkennen (Touch, Maus, Tastatur) und die Bedienung daran anpassen, z. B. Hover-Infos nur mit Maus, größere Ziele bei Touch. Wechsel zur Laufzeit erlaubt.
• Maussteuerung: Ziehen zum Verschieben, Mausrad zum Zoomen, Rechtsklick zum Abbrechen.
• Tastatursteuerung: Kamera mit WASD/Pfeiltasten, Zoom mit +/-, Tempo mit Leertaste und 1–4, Esc für Menü/Abbrechen, Tastenkürzel für die Haupt-Panels.
• Steuerung in einer Hilfe-Seite im Spiel dokumentieren, passend zur erkannten Eingabeart.
• Richtiges Spielmenü: Startbildschirm mit Fortsetzen, Neues Spiel, Laden/Speichern, Einstellungen (Grafik, Ton, Sprache, Steuerung), Hilfe; Pausemenü im Spiel.
• Tests für Gesten und Tastenbelegung.
P3 – Herzstück Küche (Tiefe wie Restaurant Empire)
• Rezepte aus Zutaten. Zutaten haben Qualitätsstufen, Preise und Lieferanten. Bessere Zutaten verbessern das Gericht.
• Köche als Persönlichkeiten: Fähigkeiten je Küche/Rezept, Erfahrung durch Kochen, Spezialisierung, Signature-Gerichte, Ruhm.
• Jedes Gericht hat eine Qualitätswertung aus Rezept, Zutaten und Koch.
• Kochwettbewerbe als Ereignisse mit Ruhm, Preisgeld und Freischaltungen.
P4 – Gegenspieler & Story-Kampagne
• Ein Konkurrent in der Stadt (z. B. eine aggressive Restaurantkette), der Standorte, Personal und Gäste abwirbt und auf deine Erfolge reagiert.
• Hauptfigur mit persönlichem Ziel und roter Faden über alle Karriere-Stufen. Kapitel mit Wendepunkten.
• Bestehende Ereignisse in die Story einbetten. Deutsche Sonderthemen (z. B. Bierbindung) so verallgemeinern, dass sie international verständlich sind (z. B. Getränkelieferant finanziert Ausstattung gegen Exklusivvertrag).
P5 – Inhalt & Leben
• Inhalte als Datendateien im Repo (z. B. src/content/*.json), mit Schema und Validierungstest.
• 50 Köche: Name, Herkunft, Persönlichkeit, Macken, Stärken, Schwächen, Lieblingsgericht, kurze Hintergrundgeschichte, je auf Deutsch und Englisch.
• Restaurantnamen: je Standort- und Stilvariante 30 Namen, zufällig gewürfelt (für Konkurrenten und Spieler-Vorschläge).
• Mehr Gäste-Typen, Stammgäste mit Geschichten, Kritiker, Stadtgerede.
• Qualität vor Masse: Texte sollen Charakter haben, Humor dürfen sie auch. Keine austauschbaren Füllsätze.
P6 – Spielfluss, Einstieg & Gefühl
• Problem: Startbudget ist sofort ausgegeben, danach kommen nur 20–50 € pro Tag, und man wartet minutenlang ohne Aufgabe. Ziel: nie „blank und untätig“, sondern immer ein nächstes erreichbares Ziel.
• Ökonomie-Kurve neu: kleineres Startkapital mit geführten ersten Käufen, spürbare Einnahmen pro Gast von Anfang an, Trinkgeld und Tagesboni. Erste Tage kurz, Spieltempo am Anfang höher.
• Kleine Ziele mit Belohnung (z. B. „10 Gäste bedienen“, „erste 5-Sterne-Bewertung“), damit es regelmäßig etwas gibt.
• Während des Sparens immer etwas zu tun: Speisekarte und Rezepte tunen, Personal schulen, Story-Entscheidungen, Deko umstellen.
• Geldüberbrückung mit echtem Zielkonflikt statt Warten (z. B. kleiner Kredit, Sonderaktion, Catering-Auftrag).
• Geführter Einstieg in den ersten 10 Minuten: Systeme schrittweise freischalten statt alles auf einmal zeigen.
• Spielgefühl: Sounds, kleine Animationen und Rückmeldung bei jeder Aktion (Kassieren, Platzieren, Freischalten).
• Faire Pausen statt künstlicher Sperren: natürliche Haltepunkte am Tagesende mit Bericht und Ausblick auf das nächste Ziel.
• Balancing-Simulation prüft: Zeit bis zum ersten sinnvollen Kauf nach Start und zwischen Käufen in den ersten 3 Tagen (Ziel: wenige Spielminuten).
Ausstattungsstufen & Freischaltungen
• Faustregel Ökonomie: Jeder sinnvolle Kauf spielt sich in 1–2 Spieltagen wieder ein (wenige echte Minuten). Startgeld reicht nur für eine kleine Grundausstattung.
• Möbel und Geräte in Qualitätsstufen, z. B. einfach, gehoben, edel: Tische, Stühle, Herde, Deko, Beleuchtung, Geschirr.
• Höhere Stufen kosten mehr und bringen etwas Messbares: mehr Komfort und Zufriedenheit, höhere mögliche Preise, schnellere oder bessere Küche, mehr Ansehen. Jede Stufe passt zu einem Restaurant-Stil (Imbiss bis Fine Dining).
• Freischaltung über Karriere-Stufe, Bewertung oder Story-Ereignisse. Am Anfang nur wenige Teile im Katalog, damit kein Komplett-Einkauf am ersten Tag passiert.
• Upgrade statt Neukauf: vorhandene Möbel gegen Aufpreis aufwerten, alter Wert wird teilweise angerechnet.
• Balancing-Test prüft Amortisation je Artikel und Stufe.
Platzieren & Layout
Grundsatz: Der Spieler entscheidet, was wo steht; das Spiel übernimmt die Fummelarbeit. Kein reiner Automodus, der alles selbst anordnet.
• Smartes Ziehen: Das Möbelstück schwebt beim Ziehen leicht über dem Finger, rastet am Raster ein und zeigt grün/rot, ob der Platz passt.
• Auto-Ausrichtung: Stühle drehen sich zum Tisch, Tische parallel zur Wand, Herde mit dem Rücken zur Wand. Drehen nur noch, wenn man es anders will.
• Dreh-Knopf direkt am Möbelstück, schon vor dem Kauf in der Vorschau.
• Platzvorschlag: Beim Auswählen aus dem Katalog schlägt das Spiel den besten freien Platz vor; bestätigen oder wegziehen.
• Rückgängig-Knopf für die letzten Bauschritte, damit Fehler keine Angst machen.
• Bereich füllen statt „Aufräumen“: Auf eine freie Fläche tippen, z. B. „Vierertische hier“ wählen; das Spiel füllt die Fläche, danach einzeln nachschieben. Ersetzt den globalen Aufräumen-Knopf (B3).
• Layout hat spielerische Bedeutung, damit Anordnen eine echte Entscheidung ist:
    ◦ Fensterplätze beliebter, Tische neben Küche, WC oder Eingang unbeliebter.
    ◦ Kurze Wege machen Kellner schneller, lange Wege kosten Zeit und Geduld.
    ◦ Gemütliche Ecken (Deko, Licht, Abstand) steigern die Zufriedenheit; gedrängte Tische senken sie.
    ◦ Folge: Maximal platzeffizient ist nicht automatisch am besten.
• Sichtbares Feedback: Beim Platzieren kurz anzeigen, wie beliebt der Platz ist (z. B. Herzchen oder Sterne am Tisch).
• Prüfung: Platzier-Test auf iPhone, iPad quer und Mac mit Maus; ein Tisch-Set inkl. Drehen muss in höchstens 3 Gesten stehen.
P7 – Anonyme Spielstatistiken
• Datensparsame, anonyme Auswertung (ohne Login, abschaltbar): wo Spieler aufhören, Dauer der Tage, Geldänderung, welche Entscheidungen getroffen werden.
• Ziel: Balancing mit Daten statt nach Gefühl. Datenschutzhinweis im Menü.
Danach (bestehender Backlog)
• B1 Balancing über 30 Spieltage (nach P0–P3 neu aufsetzen), B6 Spielstand Export/Import (vorziehen), B2 Tipps, B3 Aufräumen, B4 Ausweichen, B5 Lieferanten-Ereignisse, B7 Erfolge. B8 Filialen zurückgestellt.
• Später: Capacitor-Verpackung für iPad, iPhone und Mac, Speichern in der App statt im Browser.

**P0 erledigt:** `docs/design-audit.md` prüft alle 47 Commands, Optionen, Katalog und Inhalte gegen die Regel „Vor- und Nachteil“.
- **Ursachen der Spieltest-Befunde:** Die Kündigung fällt über Nacht, ihr Toast liegt unter dem Tagesbericht, und sie wird nirgends protokolliert. Im Startlokal passen nur bei sehr dichter Anordnung 5 Tische, und das Umzug-Schild hängt dauerhaft. Die Theke ist intern der Küchenpass.
- **Maßnahmen:**
  - Kartenzahlung wird ein Ereignis.
  - Das Nebengeschäft wird zu „Ladenlokal nebenan“ mit Hinterzimmer, Untervermietung oder Café.
  - Der Club bekommt 3 Konzepte statt 5 Regler.
  - Entlassen kostet eine Abfindung.
  - Pausen laufen automatisch.
  - Der Aufräum-Stil wird gestrichen.
  - Die Wirkung von Werbung und Aktionen wird im Bericht sichtbar.
  - Erfolge bekommen Belohnungen.
- **Offene Fragen an den Nutzer:** Filialen-Tab ausblenden? Nebengeschäft umbauen oder streichen?

**P0b-1 erledigt:** Kündigungen kommen mit Vorwarnung und sind nicht mehr zu übersehen.
- **Vorwarnung:**
  - Unter 30 % Stimmung „denkt an Kündigung“: ⚠️ und roter Rand in der Liste, 😤 über der Figur.
  - Gekündigt wird erst nach 3 Nächten unter 15 % (`QUIT`, `unhappyNights`).
- **Kündigung:**
  - Steht als roter Block ganz oben im Tagesbericht, mit Rolle und Grund (stärkster negativer Stimmungsfaktor).
  - Landet in der Chronik, der Toast nennt den Grund.
- **Reaktion (Command `talkTo`):**
  - 💬 Gespräch: einmal täglich, 65 % Chance, 35 %, wenn der Lohn das Problem ist.
  - 🌴 Freier Tag morgen: sicher +20 %, die Person fehlt einen Tag.
  - Dazu wie bisher +12 % Lohn.
- **Entlassen:** nur noch in der Karte, kostet 3 Tageslöhne Abfindung, das Team −3 % Stimmung.
- **Tagesbericht:** Abschnitt „👥 Personal“ mit Warnungen, Neuzugängen und Stimmungstrend (`DayReport.team`).
- **Spielstände:** Keine Migration nötig, alle neuen Felder sind optional.
- **Tests:** `tests/quit.test.ts`.

**P0b-2 erledigt:** Das Startlokal passt zum Tischlimit, „zu klein“ nennt immer den Weg.
- **Startlokal:** 10 × 12 statt 9 × 11 Felder (`SMALL_ROOM`). Im kleinen Lokal stehen nur Regale als Einbauten; Bar und Aquarium kommen mit dem Hinterzimmer, der Brunnen erst im großen Raum.
- **Platz-Test** (`tests/space.test.ts`): An jedem Standort passen nach Start und 2 Pflanzen mindestens 7 Tische (Limit 5), mit Hinterzimmer mindestens 11 (Limit Stufe 2: 8).
- **Meldungen mit Restweg** (`errorText`, `pathToLevel`): Tischlimit, Lager-Fläche (neuer Fehler `storage`), Umzug und gesperrte Ausbauten nennen „noch 0,3 ★ · 80 Gäste · 400 € Gewinn“. Das Lager-Schild heißt nur noch „📦 Lager“. Biergarten/Keller zeigen „Nach dem Umzug (ab Stufe 3)“, der Karriere-Bereich zeigt Umzugsangebote erst, wenn er möglich ist.
- **Ladenlokal nebenan** (statt Nebengeschäft, ab Stufe 2):
  - 🚪 Hinterzimmer 2.400 €: Das Lager hinter der Küche wird Gastraum, +15 % Miete, nur im kleinen Lokal. Zurückbauen nur leer.
  - 🔑 Untervermieten 300 €: 42 € pro Tag.
  - ☕ Eigenes Café 3.000 €: bis ca. 120 € am Tag (3 Ausbaustufen), braucht eine eingeteilte Person, die dann im Restaurant fehlt (`annex.staffId`, `onDuty`). Ohne Person zu und mit Kosten.
- **Spielstände:** `SAVE_VERSION` 21. Kiosk und Imbiss werden zum Café, das Startlokal wächst ohne Migration.
- **Balancing-Bot:** Er stellt Herde an die Küchenwand und Tische nicht direkt vor Herd oder Pass.

**P0b-3 erledigt:** Terrasse und Biergarten haben 4 Stufen statt Einzelmöbeln und Wochen-Genehmigung (`src/sim/outdoor.ts`).
- **Stufen:**
  - 1 Einfach: ab 10 °C, trocken, nicht im Winter.
  - 2 Gemütlich: Heizpilze, Schirme, mehr Plätze; auch kühle, trockene Tage ab 3 °C; +3 % Zufriedenheit, 12 € Energie.
  - 3 Wetterfest: Markise und Windschutz; auch bei Regen, nicht im Winter; +4 %, 18 €.
  - 4 Premium: Lounge, Lichterketten, beheizte Überdachung; ganzjährig außer Schnee; +8 %, 30 €.
- **Kosten und Freischaltung:**
  - Terrasse 900 / 800 / 1.400 / 2.400 € (ab Stufe 2 / 2 / 3 / 3).
  - Biergarten 2.800 / 1.800 / 2.400 / 3.600 € (ab Stufe 3 / 3 / 3 / 4, nur nach dem Umzug).
  - Die Terrasse kostet 14 € Stadtgebühr pro offenem Tag. Gebühr und Energie stehen im Tagesbericht („Draußen“).
- **Bestückung:**
  - Feste Layouts mit Gang, keine Handarbeit (`furnishOutdoor`, Objekte mit `auto`).
  - Platzieren draußen meldet `outdoorAuto`. Eigene Altmöbel werden beim nächsten Ausbau voll erstattet.
  - Außentische zählen nicht zum Tischlimit.
  - Umbau geht nicht, solange draußen Gäste sitzen (`outdoorBusy`).
  - Der Hafen-Umzug bringt einen bestückten Hof.
- **Optik:** ab Stufe 3 Markisen-Streifen und Glas-Windschutz auf der Terrasse, halbtransparente Sonnensegel im Garten; Premium mit Lichterkette.
- **Spielstände:** `SAVE_VERSION` 22. Stand draußen schon ein Heizpilz, gilt das als Stufe 2.
- **Tests:** `tests/outdoor.test.ts`.

**P0b-4 erledigt:** Die Theke ist kein Kaufmöbel mehr, der Küchenpass gehört fest zur Küche.
- **Messung vorab** (20 Bot-Spiele, 4 Standorte × 5 Seeds): Ganz ohne Ausgabepunkt (Teller am Herd) kam Stufe 2 im Schnitt an Tag 8,5–8,8 statt 7,3, mit weniger bedienten Gästen. Darum bleibt der Pass als eigenes Objekt, wird aber nicht mehr gekauft.
- **Küchenpass** (intern weiter `counter`):
  - Wird automatisch neben den Herd gesetzt (`ensurePass`): bei neuem Spiel, beim ersten Herd und morgens, falls er fehlt.
  - Verschieben geht, Verkaufen (`passFixed`) und Kaufen nicht. Die Theke ist aus dem Bau-Menü raus (`retired`), ebenso der Reiter „Draußen“.
- **Texte:** Kellner warten am Küchenpass und holen dort das Essen. Der Restaurant-Check rät nicht mehr zur Theke.
- **Bar:** bleibt freischaltbar wie bisher.
- **Spielstände:** keine Formatänderung. Vorhandene Theken gelten als Pass.
- **Tests:** `tests/pass.test.ts`.

**P0b-5 erledigt:** Die Auslastung ist live sichtbar (`src/sim/load.ts`).
- **Je Person:** geglättete Auslastung `Staff.load` (etwa eine halbe Spielstunde, `trackLoad` je Tick).
  - Ampel: 🔵 unterfordert unter 30 %, 🟢 gut, 🔴 überlastet ab 85 %.
  - Steht in der Personalliste. Überlastete Figuren zeigen 🥵.
- **HUD-Chip unter dem Tempo:** „🍽 belegt/Tische · 🧾 offene Bestellungen“, dazu ein Engpass-Symbol.
  - Farbe: gelb bei vollen Tischen, rot bei Küchen- oder Service-Engpass.
  - Antippen zeigt die Details: Tische, Eingang, Bestellungen je Station, wartende Tische, Team-Auslastung.
- **Engpass im Klartext** (`liveLoad().bottleneck`): Küche, Service oder Plätze, mit Zahlen und einem Tipp, z. B. „Die Küche ist der Engpass – 4 Bestellungen warten, Gäste warten im Schnitt 6 Min aufs Essen“.
- **Tests:** `tests/load.test.ts`.

**P0b-6 erledigt:** Heatmap und Tagesverlauf (`src/sim/heat.ts`, `src/render/heatmap.ts`).
- **Daten:** Alle 5 Ticks werden Kellner-Positionen (Laufwege) und besetzte Tische gezählt (`SimState.heat`). Jeden Morgen halbieren sich die Werte (`fadeHeat`), so zeigt die Karte die letzten Tage. Entfernte Tische fallen raus.
- **Tische:** `tablePopularity` ab genug Daten: beliebt ab 70 % des meistgenutzten Tisches, gemieden unter 20 %.
- **Anzeige:** Im Auslastungs-Popover „🗺 Heatmap zeigen“. Laufwege gelb bis rot (skaliert aufs 90-%-Quantil, damit der Pass nicht alles überstrahlt), beliebte Tische grün, gemiedene blau. Legende oben links, Antippen blendet aus.
- **Bericht „Heute“:** Diagramm „Auslastung im Tagesverlauf“, halbstündlich: belegte Tische und Team-Auslastung in Prozent (`DayStats.loadCurve`/`staffCurve`/`curveStart`).
- **Spielstände:** nur optionale Felder, kein neues `SAVE_VERSION`.
- **Tests:** `tests/heat.test.ts`.

**P0b-7 erledigt:** Wochen-Schichtplan (`src/sim/shifts.ts`, Personal › Wochenplan).
- **Raster** Mitarbeiter × Mo–So. Antippen schaltet um: 🕘 ganztags → 🌅 früh → 🌙 spät → 🏠 frei.
  - Der Plan wiederholt sich jede Woche, damit ist „wie letzte Woche“ der Normalfall.
  - Freie Tage kosten keinen Lohn. Die Schicht-Knöpfe in der Personalkarte setzen alle Tage auf einmal (`setShift`), `setPlanDay` ändert einen Tag.
  - Gespeichert wird `Staff.week` (optional, alte Stände = jeden Tag die bisherige Schicht).
- **Bedarf:** je Wochentag und Tageshälfte aus Tischzahl × Spitzen-Andrang × Wochentag.
  - Kellner: 4 Tische pro Person, Köche: 5.
  - Die Zeile „Bedarf“ zeigt besetzt/nötig. Lücken stehen je Rolle gesammelt darunter.
- **Stimmung:** ein freier Tag gibt +0,04. Ab dem 11. Arbeitstag am Stück gibt es −0,01 pro Tag (höchstens −0,05). Gezählt wird in `Staff.streak`.
- **„Plan vorschlagen“:** jede Person bekommt bis zu zwei freie Tage an den ruhigsten Tagen, wenn der Rest den Bedarf deckt. Überzählige arbeiten die günstigere Spätschicht. Wer keinen freien Tag bekommen kann, steht im Hinweis.
- **Messung** mit dem Bot (12 Spiele à 25 Tage, Plan jeden Morgen vorgeschlagen):
  - Kellner 6/Köche 7: deutlich mehr verlorene Gäste (≈210 statt 134).
  - 4/5: 142 verlorene Gäste, mehr Gewinn (4262 statt 3885 €), Stufe 3 im Schnitt an Tag 13,6 statt 14,8.
- **Tests:** `tests/weekplan.test.ts`.

**P0c-1 erledigt (Kleinkram aus dem Audit):**
- **Automatische Pausen:** Personal geht nach mindestens 3 Stunden im Dienst in ruhigen Phasen selbst in die Pause (Auslastung unter 35 %, keine Kollegin derselben Rolle in Pause). Nach 6 Stunden geht es beim nächsten freien Moment. „Pause schicken“ bleibt als Eingriff.
- **Herd beim Koch:** Sind alle Herde belegt, bieten die Koch-Bewerbungen „Einstellen + Herd“ an. Der Herd kommt automatisch an die Küche (`stoveSpot`, vorher nur im Bot).
- **Aufräum-Stil:** Option gestrichen, Aufräumen stellt immer platzsparend.
- **Filialen:** Der Reiter ist ausgeblendet, außer man hat schon eine Filiale. Das Ziel „Filiale eröffnen“ ist ersetzt durch „Wochenplan ohne Lücken – und jeder hat frei“.
- **Öffnungszeiten:** zeigen Lohn pro Stunde und den geschätzten Umsatz der ersten und letzten Stunde (aus gestern und der Andrangskurve).
- **Tests:** `tests/p0c1.test.ts`.

**P0c-2 erledigt (Kasse & Werbung):**
- **Kartenzahlung als Entscheidung:** Wenn an einem Tag mindestens 2 Gäste nach Karte fragen, kommt am nächsten Morgen das Ereignis „Gäste fragen nach Kartenzahlung“ (`src/sim/payment.ts`). Zur Wahl:
  - 💳 Kartenterminal: 4 €/Tag + 1,5 %.
  - 🖥️ Kassensystem: 12 €/Tag + 1 %, einmalig 250 €, Kassieren 45 % schneller.
  - 💶 Nur Bargeld: Ärger der Kartenzahler halbiert (−0,04 statt −0,08), weil das Schild an der Tür hängt.
  - Danach jederzeit unter Betrieb › Kasse änderbar.
- **Spielstände:** `SAVE_VERSION` 23, `cardPayment` wird zu `payment` (an → Terminal).
- **Werbewirkung im Bericht:** Jede Ankunft trägt ihren Werbe- und Aktionsanteil (`1 − 1/Faktor`, `marketingShares`). Der Bericht zeigt dazu:
  - Gäste, Umsatz und das Ergebnis nach Wareneinsatz,
  - wie viele davon wieder gingen (volle Tische),
  - bei Aktionen zusätzlich den verschenkten Rabatt.
  - Im Werbe-Menü steht die Zeile „Gestern: …“.
- **Trinkgeld-Anlass:** Ab Tag 3, sobald 15 € Trinkgeld zusammenkommen, fragt das Team „Wem gehört das Trinkgeld?“. Die drei Regeln wirken sofort auf die Stimmung.
- **Tests:** `tests/p0c2.test.ts`.

**P0c-3 erledigt (Club-Konzepte):** Statt fünf Reglern (Eintritt, Bar, Security, DJ, Nächte) gibt es drei Konzepte (`CLUB_CONCEPTS`). Die Nächte bleiben wählbar.
- 🍺 **Kneipenabend:** kein Eintritt, 9 € Getränke, 120 € + 30 €/Stufe pro Nacht. Gleichmäßig auch unter der Woche, kein Ärger.
- 🪩 **Tanznacht:** 10 € Eintritt, 12 € Getränke, 380 € + 40 €/Stufe. Stark am Wochenende, 6 % Ärger-Risiko (250 €, Ruf −3).
- 🎤 **Event-Nacht:** 15 € Eintritt, 14 € Getränke, 900 € + 60 €/Stufe. Nur samstags richtig voll.
  - Ab 80 % Auslastung Ruf +1, unter 45 % Ruf −1.
- **Ergebnis:** Dienstags gewinnt der Kneipenabend, samstags Tanz und Event. Ein Event unter der Woche macht Verlust (Test).
- **Spielstände:** `SAVE_VERSION` 24, das Konzept wird aus den alten Einstellungen abgeleitet:
  - kein DJ oder Eintritt ≤ 3 € → Kneipe,
  - Gast-DJ und Eintritt ≥ 12 € → Event,
  - sonst Tanz.
- **Tests:** `tests/club.test.ts`.

**P1a erledigt:** `npm run layout` (`scripts/layout.mjs`) läuft im CI nach dem Build. Bei Fehlern lädt der CI-Lauf die Screenshots als Artefakt hoch.
- **Größen:** iPhone hoch 390×844 (Touch), iPad quer 1180×820 (Touch), Mac-Fenster 1280×800.
- **Szenen:** 16, nämlich HUD, alle Menüs und wichtige Reiter, Auslastung und Tagesbericht.
- **Prüfungen je sichtbarem Bedienelement:**
  - ragt aus dem Bild (seitlich immer, unten nur ohne Scroll-Container),
  - Text abgeschnitten (außer gewollter Ellipse),
  - von einem anderen Bedienelement derselben Ebene verdeckt (ein Dialog über dem HUD zählt nicht),
  - Touch-Ziel unter 44 px (Hinweis, mit `--strict` Fehler).
- **Selbsttest:** Je Größe werden absichtlich kaputte Knöpfe eingebaut. Werden sie nicht gefunden, schlägt der Lauf fehl.
- **Gefunden und behoben:** Chips, Tempo-Knöpfe, Reiter und kleine Knöpfe waren 40 px hoch, jetzt 44 px. Die Wochenplan-Felder waren 39 px breit: Die Namensspalte ist am Handy jetzt zweizeilig und schmal, ab 600 px einzeilig. Danach meldet der Check auf allen drei Größen 0 Fehler und 0 Hinweise.

**P1b erledigt:** Textregel in CLAUDE.md (Deutsch und fertig, klar statt vage, kurze Knöpfe, Du-Form, typografische Anführungszeichen).
- **`tests/texts.test.ts`** scannt alle Text-Literale in `src/` und meldet:
  - TODO, Platzhalter, Hinweise auf KI oder Claude,
  - „sollte“ und andere Weichmacher,
  - englische UI-Wörter in deutschen Texten,
  - Knöpfe über 32 Zeichen,
  - gerade Anführungszeichen und doppelte Leerzeichen.
  - Geprüft mit absichtlich eingebauten Fehltexten.
- **Layout-Check:** meldet zusätzlich sichtbares „undefined“, „NaN“, „[object Object]“, „Infinity“.
- **Behoben:** „🌴 Morgen frei geben (sicher, fehlt 1 Tag)“ (44 Zeichen) heißt jetzt „🌴 Morgen frei geben“, die Erklärung steht darunter.

**P1c-1 erledigt (Teil 1 von mehreren):** Sprach-Grundgerüst plus erste Oberflächen.
- **Entscheidung – gettext-Stil:** Der deutsche Text bleibt im Code und ist zugleich der Schlüssel (`t('Text {x}', { x })`). Das hält den Code lesbar, Platzhalter statt Zusammenkleben, und fehlt eine Übersetzung, erscheint Deutsch statt eines leeren Schlüssels.
  - `src/i18n/` (rein, darf auch von der Sim importiert werden), Englisch in `src/i18n/en.ts`.
- **Sprache:** URL `?lang=en`, sonst gespeicherte Wahl, sonst Deutsch. Optionen › „🌐 Sprache“ wechselt und lädt neu.
  - `src/app/lang.ts` wird als Erstes geladen, damit auch Tabellen auf Modulebene übersetzt werden; Einstellungen dafür in `src/app/prefs.ts` (ohne Abhängigkeiten).
  - Browsersprache folgt erst, wenn alle Texte übersetzt sind (`AUTO_DETECT`).
- **Zahlen und Beträge** formatieren nach Sprache (`en-GB`: €5,000).
- **Übersetzt:** HUD, Optionen, Ladebildschirm, Bauleiste, Auswahl, Sheet.
- **`tests/i18n.test.ts`** prüft:
  - jedes `t('…')` hat eine englische Fassung mit denselben Platzhaltern,
  - keine ungenutzten Einträge,
  - kein `${…}` in `t()`,
  - übertragene Dateien enthalten keinen deutschen Text außerhalb von `t()`.
- **Offen:** restliche Panels (Betrieb, Bericht, Finanzen, Personal, Karte, Marketing, Hilfe, Tipps, Einstieg), danach die Sim-Texte (Ereignisse, Inhalte, Befehle) und Vorlesen.

**P1c-2 erledigt:** alle Oberflächen-Panels und die Sim-Texte außer Ereignissen übersetzt (≈ 1.100 Texte).
- **Übertragen:** Betrieb, Bericht, Finanzen, Restaurant-Check, Personal (Liste, Karte, Wochenplan), Karrierestufe, Hilfe, Speisekarte, Tipps, Einstieg, Marketing, Trends, Diagramme, Ton/Musik, Meldungen in `main.ts`.
  - Halbautomatisch per Skript: Literale werden zu `t('…')`, Template-Strings zu Platzhaltern.
  - Danach von Hand nachgearbeitet: Mehrzahl als zwei ganze Sätze statt angehängter Endungen, kleingeschriebene Wörter („zu wenig“, „steigt“) ergänzt.
- **`tests/i18n.test.ts`:** prüft jetzt `main.ts` und alle `src/ui`-Dateien (außer Debug-Anzeige und Vorlesen). Erkennt auch kleingeschriebenen deutschen Text an typischen Wörtern.
- **Layout-Check auf Englisch:** `npm run layout -- --lang en`. Dabei gefunden: Reiter im Restaurant-Check zu breit, gekürzt („Needs“, „Locals“).
- **Sim übertragen:** Rezepte, Standorte, Werbung, Fehlermeldungen, Ratgeber, Gästestimmen, Ziele, Stufen, Deals, Kurse, Wochentage, Jahreszeiten, Wetter.
  - Texte werden beim Entstehen übersetzt: Einträge im Spielstand (Chronik, Stimmen) behalten ihre Sprache.
  - Tests laufen auf Deutsch und bleiben deterministisch.
  - Personen- und Lokalnamen bleiben unübersetzt.
  - Logik prüft keine Texte mehr: Umzug-Fehler über eigene Bedingungen statt `startsWith('Zu wenig')`.
- **Zahlen:** `num()` und `euro()` in `src/i18n` ersetzen `toFixed().replace('.', ',')` und `toLocaleString('de-DE')` (Bewertung „3.0“, Preise „€6“).
- **Offen (P1c-3):** Ereignisse und Handlungsstränge (`story.ts`, ≈ 450 Texte), Vorlesen (`voice.ts`, englische Stimme); danach Browsersprache automatisch (`AUTO_DETECT`).

**P1c-3 erledigt – P1c abgeschlossen:** Ereignisse und Handlungsstränge (`story.ts`, 504 Texte) übersetzt.
- **Vorlesen** spricht in der gewählten Sprache (englische Stimme, Stammgast-Wünsche: „I'd like …, please!“).
- **Browsersprache:** Wer nichts gewählt hat, bekommt Englisch, wenn der Browser nicht auf Deutsch steht (`AUTO_DETECT`). Deutsch bleibt für deutsche Browser.
- **Texttest** prüft jetzt auch `src/sim` (Namenslisten ausgenommen über `i18n-keep-start/end`).
- **CI:** zusätzlicher Layout-Check auf Englisch fürs iPhone.
- **Hinweis-Chip** oben links endet jetzt vor der Tempo-Leiste. Längere englische Texte liefen vorher in die Leiste hinein.
- **Regeln** in CLAUDE.md, Abschnitt „Sprachen (i18n)“.
- **Bewusst nicht übersetzt:** Debug-Anzeige (`?debug=1`), Personen- und Lokalnamen.

**P2a erledigt – Icon-Set:** Entscheidung: **Noto Emoji einfarbig** (Google, SIL Open Font License 1.1, aus `@fontsource/noto-emoji`, Stärke 600) statt eigener SVG-Icons. Alle 252 Symbole im Spiel bleiben Text-Zeichen, sehen aber auf iPhone, Android, Mac und Windows gleich aus. Bisher lieferte jedes System seine eigenen bunten Emojis.
- **Schnitt:** `scripts/icons.py` sucht alle Symbole in `src/` und schneidet die Schrift auf genau diese zu: 8 Dateien, zusammen 86 KB (`public/fonts/icons-*.woff2`). Die Dateien liegen im Projekt, es gibt keine externen Abrufe. Das Skript erzeugt auch `src/icons.css` (Schriftart „GameIcons“ mit genauen Zeichenbereichen) und `src/ui/iconSet.json`.
- **Neues Emoji im Code** → `python3 scripts/icons.py` erneut laufen lassen. `tests/icons.test.ts` meldet Symbole ohne Glyphe.
- **Farb-Emojis aus:** Das Steuerzeichen U+FE0F wurde aus dem Code entfernt. Der Test verbietet es, sonst nimmt Chrome wieder die bunte Systemschrift. Dazu kommt `font-variant-emoji: text`.
- **3D-Schilder** (Canvas) nutzen dieselbe Schrift (`CANVAS_FONT`). Das Spiel lädt sie vor dem ersten Bild (`loadIcons()`).
- **Bewusst Systemschrift:** einfache Zeichen wie Pfeile, ✓, ✕ und ★ kommen weiter aus der normalen Schrift (`TEXT_SYMBOLS` im Test).
- **Nebenbei:** Die Schilder in der 3D-Szene (Lager, Terrasse, Biergarten, Keller, „Bitte warten“) und die Ladeschritte sind übersetzt. Der Texttest prüft jetzt auch `src/render`.

**P2b-1 erledigt – Schrift, Knöpfe, Panels, große Schrift:**
- **Spielschrift: Nunito** (SIL Open Font License 1.1, variable Stärke, aus `@fontsource-variable/nunito`). Sie ist rund, freundlich und auch klein gut lesbar. Die Schrift liegt im Projekt, Vite bündelt sie. Auch die 3D-Schilder nutzen sie (`CANVAS_FONT`).
- **Knöpfe:** feste Unterkante, die beim Drücken einsinkt. Dazu Hover am Mac, Fokusrahmen für die Tastatur, deutlich ausgegraut wenn gesperrt und ein kurzer „Pop“ beim Aktivieren. Mit „Bewegung reduzieren“ entfallen die Animationen.
- **Panels:** Papier mit Rand und eine Holzleiste als Kopf, auf der der Titel steht. Panels gleiten herein, Dialoge springen sanft auf.
- **Lesbarkeit (B20):** Optionen › „🔤 Schrift: groß“ vergrößert die ganze Oberfläche um 15 % (`zoom`), dunkelt die Schriftfarbe ab und macht die Panels deckend. `?text=large` erzwingt das. Der Layout-Check prüft es im CI.
- **Fehler behoben:** Zehn Regeln der Form `font: 700 14px/1 inherit` waren ungültig und wurden vom Browser verworfen. Knöpfe hatten deshalb die Standardschrift des Browsers (13,3 px). Jetzt gelten die gemeinten Größen.

**P2b-2 erledigt – P2b abgeschlossen:**
- **Kreidetafel:** Das Tagesgericht steht in der Speisekarte auf einer Schiefertafel im Holzrahmen, mit kreideweißer Schrift.
- **Reiter:** Der aktive Reiter bekommt eine farbige Unterkante.
- **Status-Blasen oben** (Geld, Uhrzeit, Ruf): Papierrand und feste Unterkante wie die Knöpfe.
- **Vorlese-Texte** der Preisknöpfe („Bruschetta billiger/teurer“) waren noch nicht übersetzt.
- **Bewusst so gelassen:** Die Listen behalten weiße Karten auf Papier. Holz und Kreide bleiben Akzente, damit Zahlen gut lesbar bleiben.

**P2c erledigt – Querformat (iPad quer, Mac):**
- **Ab 900 × 560 px im Querformat** öffnen Panels als Spalte rechts (höchstens 440 px bzw. 42 % der Breite), von unterhalb der Tempo-Leiste bis zum unteren Rand. Das Restaurant bleibt links sichtbar.
- **Untere Leiste bleibt bedienbar,** links neben dem Panel. So wechselst du direkt von Personal zu Speisekarte, ohne zu schließen.
- **Kamera rückt mit:** Mit offenem Panel gleitet das Bild nach links, und die Mitte der Szene liegt in der Mitte des freien Bereichs (`CameraRig.setRightInset`, View-Offset der Kamera, gleicher Maßstab). Tippen und Ziehen treffen weiter genau.
- **Baumenü und Auswahlkarte** sind ein mittiger Streifen (höchstens 720 px) statt voller Breite.
- **Handy quer** (unter 560 px Höhe) behält bewusst das Handy-Layout. Für eine Seitenspalte ist dort zu wenig Höhe.

**P2d erledigt – Touch-Steuerung:**
- **Kein ungewolltes Drehen:** Zwei Finger drehen die Ansicht erst ab etwa 10° Verdrehung (`ROTATE_LOCK`). Dann kommt der ganze Winkel auf einmal, nichts geht verloren. Beim Zoomen mit leicht schrägen Fingern bleibt die Ansicht ruhig.
- **Langsames Tippen zählt:** Tippen bis 0,5 s (vorher 0,35 s) zählt als Tippen. Ein Druck, den kein Halten-Ziehen übernimmt, wurde vorher verschluckt, weil die Halten-Erkennung ab 0,32 s das Tippen abbrach.
- **Kein versehentliches Auswählen:** Gleitet die Kamera nach einem Wisch noch, stoppt ein Tippen sie nur und wählt nichts aus (`onDown` → `CameraRig.stopGlide`).
- **Kein Weiterrutschen:** Die Kamera gleitet erst, wenn der Finger losgelassen hat, und nur, wenn er sich dabei noch bewegt hat. Vorher rutschte das Bild unter einem ruhenden Finger weiter.
- **Keine hängenden Finger:** Ging ein Loslassen verloren (iOS-Systemgeste, Hinweisfenster), blockierte der „Geisterfinger“ alle weiteren Gesten. Jetzt räumen `lostpointercapture` und ein neuer Erstkontakt (`isPrimary`) solche Finger auf.
- **Tests:** fünf neue Gesten-Tests in `tests/gestures.test.ts`.

**P2e erledigt – Maus & Tastatur:**
- **Eingabeart** (`src/input/keys.ts`, DOM-frei): Am Start entscheiden feiner Zeiger und Hover, danach gilt, was zuletzt benutzt wurde: Finger oder Stift → Touch, Maus oder Taste → Maus. Das hilft beim iPad mit Tastatur und beim Touch-Laptop. Gespeichert als `html[data-input]`.
- **Maus:** Mit links ziehen verschiebt die Ansicht, das Rad zoomt (wie bisher). Neu: Mit rechts oder Mitte ziehen dreht die Ansicht, das Kontextmenü auf der Szene ist aus, und der Zeiger wird zur Hand.
- **Tastatur:** WASD oder Pfeile verschieben (gedrückt halten, auch schräg), Q und E drehen, +/− zoomen, die Leertaste pausiert oder setzt das alte Tempo fort, 1/2/3 stellen 1×/2×/4× ein.
- **Kürzel:** B Bauen, P Personal, K Speisekarte, M Marketing, O Betrieb, C Check, F Finanzen, H Hilfe. Esc schließt das Panel, beendet den Bau-Modus oder hebt die Auswahl auf. Die Buchstaben hängen an der physischen Taste und gelten auf QWERTZ und QWERTY gleich. Strg/⌘-Kürzel des Browsers bleiben unberührt, und in Eingabefeldern ist alles aus.
- **Tooltips** an der unteren Leiste zeigen die Taste („Personal (Taste P)“).
- **Hilfe:** Der Abschnitt „Steuerung“ zeigt die Bedienung der aktuellen Eingabeart und wechselt mit ihr.
- **Tests:** `tests/keys.test.ts` (Tasten, Kürzel, Richtungen, Wechsel der Eingabeart), dazu ein Browser-Test mit P, Esc, Leertaste und H.

**P2f erledigt – Spielmenü:**
- **Startbildschirm** (`src/ui/startMenu.ts`) bei jedem Start außerhalb der Demo:
  - „▶ Weiterspielen“ mit Restaurant, Tag und Kasse.
  - „✨ Neues Spiel“: Wenn schon ein Stand da ist, fragt das Spiel einmal nach („Wirklich? Dein Spielstand wird ersetzt“), danach folgt die Einrichtung wie bisher.
  - „📥 Spielstand-Code laden“, Sprache und Schriftgröße.
  - „Steuerung“ passend zur Eingabeart.
- **Pausemenü** (`src/ui/pauseMenu.ts`): ⚙ oben rechts (jetzt „Menü“) oder Esc, wenn nichts anderes offen ist. Das Spiel steht still, solange das Menü offen ist. „Weiter“ setzt das alte Tempo fort. Dazu „Optionen“, „Wie funktioniert …?“ und „Hauptmenü“ (speichert und geht zum Startbildschirm).
- **Esc der Reihe nach:** Pausemenü zu → Panel zu → Bau-Modus aus → Auswahl aufheben → Pausemenü auf.
- **Laden über Code** läuft für Startbildschirm und Optionen über dieselbe Funktion (`importSave`).
- **Layout-Check:** neue Szenen „pause“ und „start“ (`?menu=1` zeigt den Startbildschirm auch in der Demo). „optionen“ öffnet jetzt über das Menü.
- **Nebenbei übersetzt:** Texte in `src/app/game.ts` (Auswahlkarte: „Verkaufen +…“, „Freischalten …“, Bau-Hinweise) und `saveCode.ts`. Der Texttest prüft jetzt auch `src/app` (außer `bench.ts`).

**P3a erledigt – Zutaten & Lieferanten** (`src/sim/supply.ts`):
- **Fünf Zutatengruppen:** 🥕 Gemüse & Obst, 🥩 Fleisch & Geflügel, 🧀 Milch, Käse & Eier, 🌾 Mehl, Nudeln & Reis, 🍷 Getränke. Jedes der 70 Rezepte hat 1–3 Gruppen, die Hauptzutat zuerst (`RECIPE_GROUPS`).
- **Vier Lieferanten je Gruppe** mit eigenen Namen:
  - Discounter: Qualität 38 %, Kosten ×0,65.
  - Großhandel: 60 %, ×1.
  - Regional: 80 %, ×1,45.
  - Feinkost: 95 %, ×2,1, liefert erst ab Stufe 3.
- **Rechnung:** Grundqualität und Wareneinsatz eines Gerichts sind der gewichtete Mix seiner Gruppen. Die Hauptgruppe zählt 60 %, der Rest teilt sich 40 %. Regionales Gemüse verbessert also Bruschetta deutlich und Saltimbocca kaum.
- **Bewusst ohne Einzelzutaten:** Lagerbestand und Mengen wären am Handy zu viel Kleinkram. Die Gruppen geben die Entscheidung „Wo spare ich, wo nicht?“, ohne Buchhaltung.
- **UI:** Speisekarte › Zutaten zeigt je Gruppe, wie viele Gerichte sie nutzen, und die vier Lieferanten. Dazu Schnellwahl „Alle: Billig / Standard / Regional“.
- **Kompatibel:** Image, Stammgäste, Hygiene und Berater nutzen den Durchschnitt über die Karte (`supplyTier`). Das Sparkurs-Ereignis stellt alle Gruppen auf Discounter, der Investor hebt alle auf mindestens Regional.
- **Spielstand v25:** Die alte Zutatenstufe wird zu allen Gruppen auf derselben Stufe. Mit „Standard“ bleiben alle Zahlen gleich, das Balancing ist unverändert.
- **Tests:** `tests/supply.test.ts`.

**P3b erledigt – Köche als Persönlichkeiten** (`src/sim/cooks.ts`):
- **Heimatküche:** Die Hälfte der Köche stammt aus deiner Küche und kocht deine Gerichte besser (+0,05 Qualität). Die anderen kommen aus einer anderen Küche. Schon in der Bewerberliste sichtbar („🥨 Wirtshaus · 🎯 Perfektionist“).
- **Charakter:**
  - 🎯 Perfektionist: +0,04 Qualität, 10 % langsamer.
  - ⚡ Schnellkoch: 12 % schneller, −0,03 Qualität.
  - 🎨 Kreativkopf: übt 1,5× so schnell.
  - 🧘 Ruhiger Typ: verliert über Nacht nur halb so viel Stimmung.
- **Übung je Gericht:** Jede Portion zählt. Nach 40 Portionen beherrscht der Koch das Gericht (bis +0,05 Qualität). Das erste beherrschte Hauptgericht oder Dessert wird zum **Signature-Gericht** (+0,06, Meldung, 👨‍🍳 in der Speisekarte).
- **Ruhm (0–100):** Sehr gute Teller (ab 75 %) des Signature-Gerichts bringen Ruhm, über Nacht schwindet er leicht. Stufen 25/60/90 lösen „wird bekannt“, „die ganze Stadt spricht von …“ und „Star-Koch“ aus, dazu Ruf +1 bzw. +3. Der berühmteste Koch bringt bis +15 % Andrang.
- **Ohne Zufallsziehung:** Profile kommen aus der ID der Person. Bewerberlisten und Balancing bleiben für einen Seed gleich, und der eingestellte Koch ist genau der Bewerber, den du gesehen hast.
- **Personalkarte:** Block „👨‍🍳 Am Herd“ mit Heimatküche, Charakter, Signature-Gericht oder Übungsbalken und Ruhm-Sternen.
- **Spielstand v26:** Bestehende Köche bekommen deine Küche als Heimat und einen Charakter aus ihrer ID.
- **Nebenbei:** Die Meldung „… ist besser geworden“ und „(unter fair)“ sind jetzt übersetzt.
- **Tests:** `tests/cooks.test.ts`.
