# PersonalizationSDK – Overview

> Language: [Deutsch](../de/README.md) · English

The **PersonalizationSDK** personalizes surfaces of a news app, for example the lead area of the home page. The dummy app **Dummy News** in this repository is its test and development environment.

## What the SDK does

- **Collect signals:** The app reports what users do (article opened, read, paywall seen …). The SDK buffers these signals and sends them to the backend in batches.
- **Fetch recommendations:** For each surface (slot) the SDK asks the backend which articles to show and returns article IDs.
- **Stay safe:** Without consent, on a slow network or a broken backend answer, the SDK returns a **fallback** for the slot. The app then shows its editorial default. The SDK never crashes the app.

The SDK is deliberately **thin**: the backend decides which articles and rules apply. Which surfaces are personalized at all is controlled by the backend's **remote config**, not by the app.

## Architecture

```mermaid
flowchart LR
    subgraph App["Partner app (Dummy News)"]
        Views["Screens / surfaces"]
        Tracking["Analytics tracking"]
        Consent["Consent manager"]
        DL["Data layer"]
    end
    subgraph SDK["PersonalizationSDK"]
        API["Public API"]
        Queue["Ordered command queue"]
        Engine["Engine (actor): consent, identity, slots, buffer, config cache"]
        Transport["Transport"]
    end
    Backend["Personalization backend<br/>/v1/config · /v1/recommendations · /v1/events"]
    Mock["Mock backend (inside the SDK)"]

    Consent -- setConsent --> API
    Tracking -- "track(...) right next to the analytics call" --> API
    Views -- "recommendations(for:context:)" --> API
    DL --> Tracking
    API --> Queue --> Engine
    Engine --> Transport
    Transport -- "apiBaseURL set" --> Backend
    Transport -- "mock mode" --> Mock
```

## Terms

| Term | Meaning |
|---|---|
| **Slot (surface)** | An area of the app with its own `slotId`, e.g. `top7`, `bildplatz`, `nachrichtenzeile`, `plusbox`. At most 10 per app. |
| **Registration** | The app tells the SDK which slots it offers (`registerSlots`) and how many articles fit. |
| **Remote config** | Answer of `GET /v1/config`: which slots are active, `maxItems`, `strategy`, `minSdkVersion`. Cached for 15 minutes. |
| **Personalized** | Result `.personalized(articleIds:recommendationId:)`: the app fills the surface with these articles. |
| **Fallback** | Result `.fallback(reason:)`: the app shows its default. Reasons: see [slot contract](slots-contract.md). |
| **recommendationId** | ID of a recommendation; the app reports it back with impressions and clicks. |
| **Signal** | Event the app reports via `track(...)`. |
| **SSO ID** | ID of logged-in users (`setUser`). |
| **Device ID** | Anonymous random ID of the SDK. Created only with consent and deleted on revocation. |
| **Mock mode** | `apiBaseURL: nil` or `environment: .mock`: a built-in mock backend answers locally. |

## Public API (version 0.2.0)

```swift
PersonalizationSDK.configure(PersonalizationConfig(
    apiBaseURL: nil, clientId: "dummy-news-ios", environment: .mock,
    timeout: 1.5, logLevel: .debug))
PersonalizationSDK.setConsent(personalization: true, analytics: true)
PersonalizationSDK.setUser(ssoId: "sso-…")            // nil after logout
PersonalizationSDK.registerSlots([SlotDefinition(id: "top7", capacity: 7, plusOnly: false)])
PersonalizationSDK.track(.articleOpened(articleId: "faz-0001", ressort: "politik", source: "top7"))
let result = await PersonalizationSDK.recommendations(for: ["top7"], context: .home)
await PersonalizationSDK.flush()                       // e.g. when the app moves to the background
```

## Read on

- [Integration guide](integration-guide.md)
- [Consent](consent.md)
- [Tracking and signals](tracking.md)
- [Slot contract](slots-contract.md)
- [API](api.md) · binding: [`MockBackend/openapi.yaml`](../../MockBackend/openapi.yaml)
- [Versioning](versioning.md)
- [Acceptance checklist](checklist.md)
