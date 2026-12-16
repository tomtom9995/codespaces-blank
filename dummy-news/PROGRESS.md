# PROGRESS – Dummy News + PersonalizationSDK

Status: `[ ]` offen · `[~]` in Arbeit · `[x]` fertig

## Nächster konkreter Schritt
Alle Schritte 0.1–5.8 sind erledigt; unter Linux ist alles grün. Offen ist nur die **Prüfung auf dem Mac** (siehe „Nur auf dem Mac verifizierbar“): App in Xcode 16+ bauen, SwiftUI-Kompilierfehler beheben, Abnahme mit `docs/de/checklist.md` durchgehen. Ohne Mac: nur Feinschliff nach Rückmeldung des Nutzers.

## Definition of Done – Stand
- [x] App mit 100 Artikeln, Startseiten-Flächen, Ressorts, Artikelseite, Consent, Fake-Login/SSO-ID, Plus-Abo, Paywall, Data Layer
- [x] Tracking im Dry Mode mit JSON-Schema, geprüft gegen echte Events
- [x] SDK mit Consent, Identität, Signalen/Batching, Slots/Remote-Config, Empfehlungen mit Fallbacks, Transports inkl. Mock, OpenAPI, Versionierung; 34 SDK-Tests + 65 Core-Tests grün
- [x] Integration + Debug-Menü (5× auf den Titel)
- [x] Doku DE + EN: README, integration-guide, consent, tracking, slots-contract, api, versioning, checklist
- [ ] App auf dem Mac gebaut und im Simulator abgenommen (hier nicht möglich)

## Fortsetzungs-Prompt
> Lies `dummy-news/PROGRESS.md` und `git log --oneline -20` und arbeite am nächsten offenen Schritt weiter, bis das Projekt laut Definition of Done fertig ist.

## Phase 0 – Setup
- [x] 0.1 Umgebung prüfen
- [x] 0.2 Repo-Struktur, `PROGRESS.md`, SDK-Package-Skelett (`swift build` / `swift test` grün)

## Phase 1 – Dummy-App
- [x] 1.1 Xcode-Projekt + Navigation (Kopfzeile, Ressort-Leiste, schwebende Tab-Leiste Start/Ressorts/Konto, Menü- und Profil-Sheet) + Paket `DummyNewsCore`
- [x] 1.2a Generator-Skript `scripts/generate_articles.py` → `articles.json` (100 Artikel, `faz-0001`…`faz-0100`, ~30 % Plus); zusätzlich zu den Pflichtfeldern: `kicker` (Dachzeile), `lead` (fetter Einstieg), `imageCaption`, `imageCredit`, `readingTimeMinutes`; einzelne Artikel mit mehreren Autoren, 1–2 Liveblogs (`isLiveblog`)
- [x] 1.2c Bilder: `scripts/fetch_images.py` lädt 100 Picsum-Fotos (Seed = Artikel-ID) nach `App/DummyNews/Resources/Images/` + `credits.json`
- [x] 1.2b Modell `Article` + `ArticleStore` (lädt JSON aus dem Bundle), Bild aus Bundle, Fallback: gezeichneter Platzhalter (Ressortfarbe + SF Symbol)
- [x] 1.3a Startseite: `top7`, `bildplatz`, `nachrichtenzeile`, `plusbox` als eigene Views mit `slotId`, darunter Ressort-Blöcke
- [x] 1.3b Ressortseiten + Artikelseite (Kicker, Lesezeit, Bildunterschrift + Quelle, Lead, Autorenbox, schwebende Aktionsleiste)
- [x] 1.3c Menü-Sheet (Suche, Ressorts)
- [x] 1.4 Consent-Banner + `ConsentManager` (necessary/analytics/personalization, persistent, im Konto änderbar)
- [x] 1.5 Login-Sheet (Registrieren | Login, Passwort-Auge, Knopf erst bei Eingabe aktiv), Profil-Sheet, Fake-Login/Registrierung, SSO-ID (`sso-<hash>`), Plus-Abo-Schalter, Logout
- [x] 1.6 Paywall (`PaywallType.hard`, vorbereitet für `metered`): Text ausgeblendet, graue Box mit Preis, 3 Vorteilen, „WEITER“, Login
- [x] 1.7 `DataLayer` (page/user/consent/app/session)

## Phase 2 – Tracking (Dry Mode)
- [x] 2.1 `TrackingService` + `TrackingDestination`, Consent-Gating (analytics)
- [x] 2.2 Destinations: Console, DryRun (In-App-Log), MockHTTP
- [x] 2.3 Events: page_view, paywall_view, article_open (inkl. source/slotId), login, registration, logout
- [x] 2.4 article_read (≥ 75 % Scroll und ≥ 15 s, konfigurierbar)
- [x] 2.5 JSON-Schema der Events in `docs/`

## Phase 3 – PersonalizationSDK
- [x] 3.1 Grundgerüst: öffentliche API, Actor, Logger, Header `X-SDK-Version`/`X-SDK-Platform`
- [x] 3.2 `configure(PersonalizationConfig)`
- [x] 3.3 Consent-Schnittstelle (`setConsent`, Signale löschen bei Widerruf)
- [x] 3.4 Identität (`setUser`, anonyme Geräte-ID, Reset bei Widerruf)
- [x] 3.5 Signale `track(...)` + Batching (10 Events / 30 s / Hintergrund)
- [x] 3.6 Slots: `registerSlots`, Remote-Config `/v1/config` mit TTL-Cache
- [x] 3.7 `recommendations(for:context:)` mit `.personalized` / `.fallback(reason)`, Impression/Click
- [x] 3.8 `Transport`: `URLSessionTransport`, `MockTransport` (deterministisch, Latenz, Fehler) + `MockBackend/openapi.yaml`
- [x] 3.9 SemVer, tolerantes Parsen, `minSdkVersion`-Check
- [x] 3.10 Unit-Tests (Consent, Slot-Filter, Fallbacks, Batching, Parsing, Versions-Check)

## Phase 4 – Integration + Debug-Menü
- [x] 4.1 Adapter `TrackingService` → SDK
- [x] 4.2 Startseite belegt Flächen aus SDK, Badge „P“ / Fallback-Grund im Debug-Modus
- [x] 4.3 Debug-Menü (5× auf Titel): Mock-Config, Fehler-Simulation, Data Layer, Event-Logs, Requests/Responses, Reset-Buttons

## Phase 5 – Doku (DE + EN, laufend)
- [x] 5.1 README.md (inkl. Mermaid-Architektur)
- [x] 5.2 integration-guide.md
- [x] 5.3 consent.md
- [x] 5.4 tracking.md
- [x] 5.5 slots-contract.md
- [x] 5.6 api.md
- [x] 5.7 versioning.md
- [x] 5.8 checklist.md

## Entscheidungen
- **Ort:** Projekt liegt im Unterordner `dummy-news/` des Repos `codespaces-blank` (Branch `claude/eager-brahmagupta-tskfxh`), weil das Anlegen eines eigenen Repos aus der Cloud-Session verweigert wurde (HTTP 403). Der Ordner ist eigenständig und kann 1:1 in ein eigenes Repo verschoben werden.
- **Umgebung:** Linux (Ubuntu 24.04), kein Xcode. Swift 6.0.3 unter `/opt/swift/usr/bin` installiert (nicht persistent – in neuer Session erneut installieren, siehe unten). Package nutzt `swift-tools-version:5.9`.
- **SDK** baut mit reinem Swift + Foundation (Plattformen iOS 17 / macOS 14), damit `swift build` / `swift test` unter Linux laufen. UIKit/SwiftUI nur in der App.
- **Bilder:** Picsum (Unsplash-Fotos), per Seed deterministisch, einmalig geladen und im Bundle (offline, reproduzierbar, ~5 MB). `imageName` = Artikel-ID. Motive sind zufällig, nicht ressortbezogen. 94 verschiedene Fotos auf 100 Artikel (Picsum liefert für manche Seeds dasselbe Foto). Urheber in `credits.json`, Nennung im Konto-Tab unter „Bildnachweise“ (Schritt 1.5). Fehlt ein Bild → gezeichneter Platzhalter.
- **Optik/Navigation:** nach `docs/design-reference.md` (Screenshots vom Nutzer). Navigation: Kopfzeile mit ☰ (Menü-Sheet = Ressorts) und Profil-Knopf (Sheet = Konto), Ressort-Leiste oben, schwebende Tab-Leiste unten (Start, Ressorts, Konto). Damit bleiben die drei Tabs aus dem Auftrag erhalten. Keine Werbeflächen.
- **`nachrichtenzeile`:** wie im Screenshot Kicker + fetter Titel ohne Bild; die im Auftrag geforderte Uhrzeit steht klein vor dem Kicker („11:09 · KICKER“).
- **Artikel:** `body` ist ein Array von Absätzen. Mehrere Autoren stehen kommagetrennt in `author`. Zusatzfelder: `kicker`, `lead`, `authorLocation`, `imageCaption`, `imageCredit` (Picsum-Fotograf), `isLiveblog` (faz-0003, faz-0041), `readingTimeMinutes`. Alles erfunden, fester Seed.
- **Redaktionelle Standardbelegung:** `EditorialHome` in Core (top7 = 7 neueste, nachrichtenzeile = Liveblogs + nächste, bildplatz 6, plusbox 4 Plus, je Ressort 4), keine Dubletten. Dient später als Fallback.
- **Navigation:** ein `NavigationStack(path:)` in `RootView`; Ziele `ArticleRoute(articleId, source)` und `Ressort`. `source` = `slotId` auf der Startseite, `ressort-<name>` in Ressort-Blöcken der Startseite, `nil` auf Ressortseiten. Artikelseite nutzt die System-Navigationsleiste (Wisch-Zurück bleibt erhalten), Teilen/Merken in schwebender Leiste.
- **Speicher:** `KeyValueStore`-Protokoll (`UserDefaultsStore` in der App, `InMemoryStore` in Tests), Werte als JSON.
- **Consent:** `ConsentManager` (`@Observable`) mit `addObserver` für Tracking/SDK; Banner als nicht wegwischbares Sheet, solange `needsBanner`; `reset()` zeigt es wieder.
- **Konto:** `AccountManager` (Fake): Login braucht gültige E-Mail + beliebiges Passwort, Registrierung ≥ 6 Zeichen. SSO-ID = `sso-` + FNV-1a-64 (hex) der normalisierten E-Mail (CryptoKit fehlt unter Linux). Abo auch ohne Login möglich; Logout setzt beides zurück. Events über `addObserver` (`login`, `registration`, `logout`, `subscriptionChanged`). Fehler als Codes (`AccountError`), Texte in der App.
- **Paywall:** `PaywallPolicy.decide` in Core; sichtbar bleiben Lead + 1 Absatz. `metered` existiert als Typ, verhält sich aber wie `hard`. Typ hängt an `AppModel.paywallType` (später im Debug-Menü umschaltbar). „WEITER“ setzt das simulierte Abo.
- **Data Layer:** `DataLayer` in Core, Snapshot `page/user/consent/app/session` (JSON mit sortierten Schlüsseln). Consent/Account fließen über Observer ein (vor Tracking registriert). Screens rufen `setPage` in `.onAppear`; das Profil-Sheet stellt beim Schließen die Seite darunter ohne neuen Seitenaufruf wieder her (`notify: false`). Sitzung = App-Start.
- **Debug-Menü:** Grundgerüst schon in 1.7 (5× auf den Titel tippen, `onTapGesture(count: 5)`), bisher nur „Data Layer“ live.
- **Tracking:** `TrackingService` in Core, Consent `analytics` aus dem Data Layer gelesen. Verworfene Events landen mit `dropped(consent_missing)` im `TrackingLog`, erfasste über `DryRunDestination`. Destinations: Console, DryRun, MockHTTP (ohne Endpoint nur geloggt, Header `Content-Type`, `X-Client-Id`). `page_view` automatisch über `DataLayer.addPageObserver`, `login`/`registration`/`logout` über Account-Observer.
- **article_open:** einmal pro Artikelaufruf (`@State didTrackOpen`), `source` aus `ArticleRoute`.
- **paywall_view / article_read:** Scroll-Positionen über `PreferenceKey` im benannten Koordinatenraum der ScrollView (iOS 17 hat kein `onScrollGeometryChange`). Paywall zählt, sobald sie im Bild ist. „Gelesen“ = `ReadDefinition` (Standard ≥ 75 % des Textblocks Lead+Body, ≥ 15 s, einstellbar über `AppModel.readDefinition`), 1-s-Tick für reine Verweildauer. Gesperrte Plus-Artikel lösen nie `article_read` aus.
- **Event-Schema:** `docs/tracking-events.schema.json` (Draft 2020-12, je Event eigene Parameter-Definition). Abgesichert doppelt: Swift-Test vergleicht Felder, `scripts/validate_events.py` validiert echte Events mit `jsonschema` (läuft in `check.sh`, wird ohne Paket übersprungen).
- **SDK-Aufbau:** statische Fassade `PersonalizationSDK` → `Client` (eine Instanz, in Tests mehrere). Sync-Aufrufe laufen über `CommandQueue` (`AsyncStream`, strikt geordnet) in den `actor Engine` (Zustand, kein Netz). Netz außerhalb der Queue. `withTimeout` kehrt garantiert pünktlich zurück, auch wenn die Operation Abbruch ignoriert. Konfigurations-Abruf wird zwischen Vorladen und Abfrage geteilt.
- **SDK-Fallback-Gründe:** wie Auftrag plus `notConfigured`. Kaputtes JSON bei Empfehlungen → `emptyResponse`, HTTP ≠ 2xx/Transportfehler → `networkError`.
- **SDK-Consent:** ohne `personalization` nichts speichern/senden, Widerruf löscht Puffer und Geräte-ID. Impressions/Klicks brauchen zusätzlich `analytics` (Messung).
- **Mock-Backend:** im SDK (`MockBackend` actor + `MockTransport`), Einstellungen und Profile persistent. App übergibt Katalog (`Debug.setMockCatalog`) und Start-Slots (`Debug.seedMockSlots`). Regel: Ressort-Affinität (geöffnet +1, gelesen +2) + Aktualität + nutzerspezifischer Jitter, gelesene Artikel raus, keine Dubletten über Slots; `strategy: recency` = nur Aktualität.
- **Verträge abgesichert:** `scripts/validate_openapi.py` prüft Beispiele der `openapi.yaml` und echten SDK-Verkehr (Dump aus `WireDumpTests`) gegen die Schemas; läuft in `check.sh`.
- **Integration:** `PersonalizationBridge` in Core (configure, registerSlots, Consent/Account → SDK, Tracking-Observer → `SignalMapper` → `track`). `TrackingService`-Observer bekommen Events **vor** der Analytics-Prüfung (SDK prüft `personalization` selbst). Klick-Meldung sitzt in `ArticleView` direkt neben `tracking.articleOpen`; Impression beim Erscheinen einer personalisierten Fläche (einmal pro Laden). Hinter einem Protokoll `PersonalizationClient`, damit Core-Tests einen Spy nutzen.
- **Flächen belegen (`HomeFeed`):** erst personalisierte Slots (IDs auflösen, Unbekannte und plusOnly-Verstöße weglassen, mit Standard auffüllen), dann Fallback-Slots; keine Dubletten über die vier Flächen. Neu laden: App-Start, Herunterziehen, Consent-/Login-Änderung. `recommendationId` nur an Artikeln aus der Personalisierung.
- **Debug-Menü (4.3):** Anzeige/Regeln (Markierungen, Paywall-Typ, Lese-Definition), Mock-Backend (je Slot an/aus, `maxItems`, Strategie, `minSdkVersion`; global `minSdkVersion`, Cache-Dauer; Fehler Timeout/500/leer; Latenz), SDK-Zustand (live, inkl. Mock-Profil), Data Layer, Tracking-Log, SDK-Signale, SDK-Netzwerk mit Payloads, Zurücksetzen (Consent, Geräte-ID, alles). Schließen lädt die Startseite neu. Mock-Änderungen leeren den Config-Cache sofort.
- **App-Projekt:** `.xcodeproj` von Hand geschrieben, Format Xcode 16 (`objectVersion 77`, `PBXFileSystemSynchronizedRootGroup`): alle Dateien unter `App/DummyNews/` gehören automatisch zum Target, auch Bilder/JSON als Ressourcen. **Braucht Xcode 16 oder neuer.** Prüfung unter Linux: `scripts/check_pbxproj.py`.
- **`App/DummyNewsCore`:** lokales Swift Package mit der UI-freien App-Logik (Modelle, Consent, Data Layer, Tracking), hängt vom SDK ab und ist unter Linux mit `swift test` prüfbar. Die App-Target enthält nur SwiftUI-Views. `@Observable` (Observation) läuft auch unter Linux.
- **Alle Prüfungen:** `scripts/check.sh` (pbxproj + `swift build`/`swift test` für SDK und Core + Event- und OpenAPI-Validierung).
- **SwiftUI-Prüfdurchgang (ohne Compiler):** alle 21 Dateien gegen die öffentlichen Schnittstellen von Core/SDK abgeglichen (Signaturen, Enum-Fälle, Identifiable/Hashable, iOS-17-APIs). Kein sicherer Kompilierfehler gefunden. Gehärtet: `onPreferenceChange` mit `MainActor.assumeIsolated` (Xcode-16-SDK übergibt einen `@Sendable`-Closure), `PreferenceKey.defaultValue` als `let`, Vorschau von `RootView` mit `AppModel`, lange String-Ausdrücke aufgeteilt. App-Target: `SWIFT_VERSION = 5.0`, Concurrency-Hinweise sind dort Warnungen.
- **Doku:** `docs/de` und `docs/en` gleich gegliedert; UI-Bezeichnungen in der englischen Doku auf Deutsch zitiert (die App-Oberfläche ist deutsch), mit englischer Erklärung in Klammern.

## Nur auf dem Mac verifizierbar
- Bauen und Starten der App (`xcodebuild`, iOS-Simulator), SwiftUI-Code (wird unter Linux nicht übersetzt!), Optik, Debug-Menü-Bedienung.
- Erster Mac-Test: `App/DummyNews.xcodeproj` in Xcode 16+ öffnen, Schema „DummyNews“, iPhone-Simulator, ⌘R. Signing: unter „Signing & Capabilities“ ein Team wählen (für den Simulator nicht nötig).
- Hintergrund-Flush des SDK über App-Lifecycle.

## Offene Fragen
- Repo: Nutzer hat entschieden, im Unterordner zu bleiben.
- Geplante Folgeaufgabe: vom Nutzer gewünscht, am 16.12.2026 12:35 UTC gelaufen (Prüfdurchgang SwiftUI-Code, siehe Entscheidungen). Keine weitere geplant.

## Swift unter Linux neu installieren
```bash
curl -sSL -o /tmp/swift.tgz https://download.swift.org/swift-6.0.3-release/ubuntu2404/swift-6.0.3-RELEASE/swift-6.0.3-RELEASE-ubuntu24.04.tar.gz
mkdir -p /opt/swift && tar xzf /tmp/swift.tgz -C /opt/swift --strip-components=1
cd dummy-news/SDK && /opt/swift/usr/bin/swift test
```
