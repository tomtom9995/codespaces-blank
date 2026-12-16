# Integrationsanleitung

> Sprache: Deutsch · [English](../en/integration-guide.md)

Schritt für Schritt für Partner-Entwickler. Jedes Beispiel stammt aus der Dummy-App (`App/DummyNewsCore/Sources/DummyNewsCore/Personalization/`).

## 1. Package einbinden

Das SDK ist ein Swift Package ohne Abhängigkeiten (iOS 17+, Swift 5.9+).

- **Xcode:** *File › Add Package Dependencies…* › *Add Local…* › Ordner `SDK` wählen, Produkt `PersonalizationSDK` zum App-Target hinzufügen.
- **Package.swift:**

```swift
dependencies: [.package(path: "../SDK")],
targets: [.target(name: "App", dependencies: [.product(name: "PersonalizationSDK", package: "SDK")])]
```

## 2. SDK konfigurieren

Einmal beim App-Start, vor allen anderen Aufrufen:

```swift
import PersonalizationSDK

PersonalizationSDK.configure(PersonalizationConfig(
    apiBaseURL: nil,                 // nil = Mock-Modus; sonst URL des Backends
    clientId: "dummy-news-ios",      // App-Kennung des Partners
    environment: .mock,              // .mock / .staging / .production
    timeout: 1.5,                    // Sekunden, danach Fallback
    logLevel: .debug))
```

Optional: `batchSize` (Standard 10) und `flushInterval` (Standard 30 s).

## 3. Consent übergeben

Das SDK liest kein Consent-Tool selbst aus. Die App gibt den Stand beim Start und bei jeder Änderung weiter:

```swift
PersonalizationSDK.setConsent(personalization: consent.isGranted(.personalization),
                              analytics: consent.isGranted(.analytics))
consent.addObserver { state in
    PersonalizationSDK.setConsent(personalization: state.personalization, analytics: state.analytics)
}
```

Details: [Consent](consent.md).

## 4. Nutzer setzen

```swift
PersonalizationSDK.setUser(ssoId: account.state.ssoId)   // beim Start
// nach Login/Registrierung:
PersonalizationSDK.setUser(ssoId: ssoId)
// nach Logout:
PersonalizationSDK.setUser(ssoId: nil)
```

Zusätzlich führt das SDK selbst eine anonyme Geräte-ID. Darum muss sich die App nicht kümmern.

## 5. Slots registrieren

Die App meldet ihre Flächen mit Kapazität (höchstens 10):

```swift
PersonalizationSDK.registerSlots([
    SlotDefinition(id: "top7", capacity: 7, plusOnly: false),
    SlotDefinition(id: "bildplatz", capacity: 6, plusOnly: false),
    SlotDefinition(id: "nachrichtenzeile", capacity: 8, plusOnly: false),
    SlotDefinition(id: "plusbox", capacity: 4, plusOnly: true),
])
```

Registrieren heißt nicht personalisieren: Das entscheidet die Remote-Konfiguration. Siehe [Flächen-Vertrag](slots-contract.md).

## 6. Signale an vorhandene Tracking-Stellen hängen

Jeder SDK-Aufruf sitzt **direkt neben dem bestehenden Analytics-Aufruf**. Eine Zeile reicht:

```swift
tracking.articleOpen(article, source: route.source)                       // bestehend
PersonalizationSDK.track(.articleOpened(articleId: article.id,            // neu
                                        ressort: article.ressort.rawValue,
                                        source: route.source))
```

Die Dummy-App erledigt das zentral mit einem kleinen Adapter. Er hängt sich an den `TrackingService` und übersetzt jedes Analytics-Event mit `SignalMapper` in ein SDK-Signal:

```swift
tracking.addObserver { event in
    if let signal = SignalMapper.signal(for: event) { PersonalizationSDK.track(signal) }
}
```

Welche Signale wann nötig sind, steht in [Tracking](tracking.md). Wichtig: Der Adapter bekommt die Events **vor** der Analytics-Consent-Prüfung, denn das SDK prüft selbst den Zweck `personalization`.

## 7. Empfehlungen abfragen und Flächen belegen

Beim Laden der Startseite:

```swift
let result = await PersonalizationSDK.recommendations(
    for: ["top7", "bildplatz", "nachrichtenzeile", "plusbox"], context: .home)

switch result["top7"] {
case .personalized(let articleIds, let recommendationId):
    // Artikel der Fläche durch articleIds ersetzen (siehe Regeln unten)
case .fallback(let reason):
    // redaktionelle Standardbelegung zeigen
}
```

Regeln zum Belegen (umgesetzt in `HomeFeed.assemble`):

1. Unbekannte Artikel-IDs ignorieren.
2. Bei `plusOnly`-Flächen nur Plus-Artikel übernehmen.
3. Fehlen danach Artikel, mit der Standardbelegung der Fläche auffüllen.
4. Kein Artikel doppelt auf den personalisierbaren Flächen. Personalisierte Flächen werden zuerst belegt.
5. `recommendationId` nur an Artikeln merken, die aus der Empfehlung stammen, nicht an aufgefüllten.

Der Aufruf kehrt spätestens nach `timeout` zurück. Die Seite kann sofort die Standardbelegung zeigen und die Flächen tauschen, sobald das Ergebnis da ist.

## 8. Impressions und Klicks melden

```swift
// Personalisierte Fläche ist sichtbar (einmal pro Laden):
PersonalizationSDK.track(.recommendationImpression(slotId: "top7", recommendationId: recId,
                                                   articleIds: idsFromRecommendation))
// Artikel aus einer personalisierten Fläche geöffnet, neben dem article_open-Tracking:
PersonalizationSDK.track(.recommendationClick(slotId: "top7", recommendationId: recId, articleId: article.id))
```

Beide brauchen zusätzlich den Consent `analytics`.

## 9. Fallback umsetzen

Jeder Fallback-Grund führt zum selben Verhalten: **Standardbelegung zeigen**. Die App muss nicht nach Grund unterscheiden. Die Gründe dienen dem Debugging und dem Monitoring ([Liste](slots-contract.md#fallback-gründe)).

## 10. Signale beim Wechsel in den Hintergrund senden

```swift
.onChange(of: scenePhase) { _, phase in
    if phase == .background { Task { await PersonalizationSDK.flush() } }
}
```

## 11. Testen

- Mock-Modus: `apiBaseURL: nil`. Das eingebaute Mock-Backend antwortet lokal und deterministisch.
- Debug-Menü der Dummy-App (5× auf „Dummy News“ tippen): Slots an/aus, Fehler simulieren, Requests ansehen.
- Abnahme: [Checkliste](checklist.md).
