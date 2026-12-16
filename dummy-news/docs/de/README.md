# PersonalizationSDK – Überblick

> Sprache: Deutsch · [English](../en/README.md)

Das **PersonalizationSDK** personalisiert Flächen einer Nachrichten-App, zum Beispiel den Aufmacher-Bereich der Startseite. Die Dummy-App **Dummy News** in diesem Repo ist die Test- und Entwicklungsumgebung dafür.

## Was das SDK tut

- **Signale sammeln:** Die App meldet, was Nutzer tun (Artikel geöffnet, gelesen, Paywall gesehen …). Das SDK puffert diese Signale und sendet sie gebündelt ans Backend.
- **Empfehlungen abfragen:** Für jede Fläche (Slot) fragt das SDK das Backend, welche Artikel dort stehen sollen, und liefert Artikel-IDs zurück.
- **Absichern:** Fehlt die Einwilligung, ist das Netz langsam oder antwortet das Backend falsch, liefert das SDK für die Fläche einen **Fallback**. Die App zeigt dann ihre redaktionelle Standardbelegung. Das SDK bringt die App nie zum Absturz.

Das SDK ist bewusst **dünn**: Welche Artikel und welche Regeln gelten, entscheidet das Backend. Welche Flächen überhaupt personalisiert werden, steuert die **Remote-Konfiguration** im Backend, nicht die App.

## Architektur

```mermaid
flowchart LR
    subgraph App["Partner-App (Dummy News)"]
        Views["Screens / Flächen"]
        Tracking["Analytics-Tracking"]
        Consent["Consent-Manager"]
        DL["Data Layer"]
    end
    subgraph SDK["PersonalizationSDK"]
        API["Öffentliche API"]
        Queue["Geordnete Befehlswarteschlange"]
        Engine["Engine (actor): Consent, Identität, Slots, Puffer, Config-Cache"]
        Transport["Transport"]
    end
    Backend["Personalisierungs-Backend<br/>/v1/config · /v1/recommendations · /v1/events"]
    Mock["Mock-Backend (im SDK)"]

    Consent -- setConsent --> API
    Tracking -- "track(...) direkt neben dem Analytics-Aufruf" --> API
    Views -- "recommendations(for:context:)" --> API
    DL --> Tracking
    API --> Queue --> Engine
    Engine --> Transport
    Transport -- "apiBaseURL gesetzt" --> Backend
    Transport -- "Mock-Modus" --> Mock
```

## Begriffe

| Begriff | Bedeutung |
|---|---|
| **Slot (Fläche)** | Ein Bereich der App mit eigener `slotId`, z. B. `top7`, `bildplatz`, `nachrichtenzeile`, `plusbox`. Höchstens 10 pro App. |
| **Registrierung** | Die App meldet dem SDK, welche Slots sie anbietet (`registerSlots`) und wie viele Artikel hineinpassen. |
| **Remote-Konfiguration** | Antwort von `GET /v1/config`: welche Slots aktiv sind, `maxItems`, `strategy`, `minSdkVersion`. Wird 15 Minuten zwischengespeichert. |
| **Personalisiert** | Ergebnis `.personalized(articleIds:recommendationId:)`: Die App belegt die Fläche mit diesen Artikeln. |
| **Fallback** | Ergebnis `.fallback(reason:)`: Die App zeigt ihre Standardbelegung. Gründe siehe [Flächen-Vertrag](slots-contract.md). |
| **recommendationId** | Kennung einer Empfehlung; die App meldet sie mit Impressions und Klicks zurück. |
| **Signal** | Ereignis, das die App per `track(...)` meldet. |
| **SSO-ID** | Kennung eingeloggter Nutzer (`setUser`). |
| **Geräte-ID** | Anonyme, zufällige ID des SDK. Entsteht erst mit Einwilligung und wird bei Widerruf gelöscht. |
| **Mock-Modus** | `apiBaseURL: nil` oder `environment: .mock`: Ein eingebautes Mock-Backend antwortet lokal. |

## Öffentliche API (Version 0.2.0)

```swift
PersonalizationSDK.configure(PersonalizationConfig(
    apiBaseURL: nil, clientId: "dummy-news-ios", environment: .mock,
    timeout: 1.5, logLevel: .debug))
PersonalizationSDK.setConsent(personalization: true, analytics: true)
PersonalizationSDK.setUser(ssoId: "sso-…")            // nil nach Logout
PersonalizationSDK.registerSlots([SlotDefinition(id: "top7", capacity: 7, plusOnly: false)])
PersonalizationSDK.track(.articleOpened(articleId: "faz-0001", ressort: "politik", source: "top7"))
let result = await PersonalizationSDK.recommendations(for: ["top7"], context: .home)
await PersonalizationSDK.flush()                       // z. B. beim Wechsel in den Hintergrund
```

## Weiterlesen

- [Integrationsanleitung](integration-guide.md)
- [Consent](consent.md)
- [Tracking und Signale](tracking.md)
- [Flächen-Vertrag](slots-contract.md)
- [API](api.md) · verbindlich: [`MockBackend/openapi.yaml`](../../MockBackend/openapi.yaml)
- [Versionierung](versioning.md)
- [Abnahme-Checkliste](checklist.md)
