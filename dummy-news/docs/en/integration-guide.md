# Integration guide

> Language: English · [Deutsch](../de/integration-guide.md)

Step by step for partner developers. Every example comes from the Dummy app (`App/DummyNewsCore/Sources/DummyNewsCore/Personalization/`).

## 1. Add the package

The SDK is a Swift package without dependencies (iOS 17+, Swift 5.9+).

- **Xcode:** *File › Add Package Dependencies…* › *Add Local…* › choose the `SDK` folder, add the `PersonalizationSDK` product to the app target.
- **Package.swift:**

```swift
dependencies: [.package(path: "../SDK")],
targets: [.target(name: "App", dependencies: [.product(name: "PersonalizationSDK", package: "SDK")])]
```

## 2. Configure the SDK

Once at app start, before any other call:

```swift
import PersonalizationSDK

PersonalizationSDK.configure(PersonalizationConfig(
    apiBaseURL: nil,                 // nil = mock mode; otherwise the backend URL
    clientId: "dummy-news-ios",      // the partner's app identifier
    environment: .mock,              // .mock / .staging / .production
    timeout: 1.5,                    // seconds, then fallback
    logLevel: .debug))
```

Optional: `batchSize` (default 10) and `flushInterval` (default 30 s).

## 3. Pass consent

The SDK does not read a consent tool itself. The app passes the state at start and on every change:

```swift
PersonalizationSDK.setConsent(personalization: consent.isGranted(.personalization),
                              analytics: consent.isGranted(.analytics))
consent.addObserver { state in
    PersonalizationSDK.setConsent(personalization: state.personalization, analytics: state.analytics)
}
```

Details: [Consent](consent.md).

## 4. Set the user

```swift
PersonalizationSDK.setUser(ssoId: account.state.ssoId)   // at start
// after login/registration:
PersonalizationSDK.setUser(ssoId: ssoId)
// after logout:
PersonalizationSDK.setUser(ssoId: nil)
```

The SDK also keeps its own anonymous device ID. The app does not need to handle it.

## 5. Register slots

The app declares its surfaces with their capacity (at most 10):

```swift
PersonalizationSDK.registerSlots([
    SlotDefinition(id: "top7", capacity: 7, plusOnly: false),
    SlotDefinition(id: "bildplatz", capacity: 6, plusOnly: false),
    SlotDefinition(id: "nachrichtenzeile", capacity: 8, plusOnly: false),
    SlotDefinition(id: "plusbox", capacity: 4, plusOnly: true),
])
```

Registering does not mean personalizing: the remote config decides that. See [Slots contract](slots-contract.md).

## 6. Attach signals to existing tracking calls

Every SDK call sits **right next to the existing analytics call**. One line is enough:

```swift
tracking.articleOpen(article, source: route.source)                       // existing
PersonalizationSDK.track(.articleOpened(articleId: article.id,            // new
                                        ressort: article.ressort.rawValue,
                                        source: route.source))
```

The Dummy app does this centrally with a small adapter. It observes the `TrackingService` and turns each analytics event into an SDK signal with `SignalMapper`:

```swift
tracking.addObserver { event in
    if let signal = SignalMapper.signal(for: event) { PersonalizationSDK.track(signal) }
}
```

Which signals are needed when is listed in [Tracking](tracking.md). Important: the adapter receives events **before** the analytics consent check, because the SDK checks the `personalization` purpose itself.

## 7. Request recommendations and fill the slots

When loading the home page:

```swift
let result = await PersonalizationSDK.recommendations(
    for: ["top7", "bildplatz", "nachrichtenzeile", "plusbox"], context: .home)

switch result["top7"] {
case .personalized(let articleIds, let recommendationId):
    // replace the slot's articles with articleIds (see rules below)
case .fallback(let reason):
    // show the editorial default
}
```

Fill rules (implemented in `HomeFeed.assemble`):

1. Ignore unknown article IDs.
2. For `plusOnly` slots, keep only Plus articles.
3. If articles are still missing, fill up with the slot's editorial default.
4. No article twice across the personalizable slots. Personalized slots are filled first.
5. Keep the `recommendationId` only on articles that came from the recommendation, not on filler.

The call returns after `timeout` at the latest. The page can show the editorial default immediately and swap the slots once the result arrives.

## 8. Report impressions and clicks

```swift
// A personalized slot is visible (once per load):
PersonalizationSDK.track(.recommendationImpression(slotId: "top7", recommendationId: recId,
                                                   articleIds: idsFromRecommendation))
// Article opened from a personalized slot, next to the article_open tracking:
PersonalizationSDK.track(.recommendationClick(slotId: "top7", recommendationId: recId, articleId: article.id))
```

Both also require `analytics` consent.

## 9. Implement the fallback

Every fallback reason leads to the same behavior: **show the editorial default**. The app does not need to distinguish reasons. They exist for debugging and monitoring ([list](slots-contract.md#fallback-reasons)).

## 10. Send signals when going to the background

```swift
.onChange(of: scenePhase) { _, phase in
    if phase == .background { Task { await PersonalizationSDK.flush() } }
}
```

## 11. Test

- Mock mode: `apiBaseURL: nil`. The built-in mock backend answers locally and deterministically.
- Dummy app debug menu (tap “Dummy News” 5×): switch slots on/off, simulate errors, inspect requests.
- Sign-off: [Checklist](checklist.md).
