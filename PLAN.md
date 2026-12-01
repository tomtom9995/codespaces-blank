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

### Ideen für später
- [ ] Mehrere Restaurants / Filialen, Standortwechsel
- [ ] Größere bzw. erweiterbare Räume
- [ ] Lieferanten-Ereignisse (Sonderangebote, Engpässe), Kritiker-Besuche
- [ ] Personal antippen → Detailkarte, Schichten/Pausen
