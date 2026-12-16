# Tracking und Signale

> Sprache: Deutsch · [English](../en/tracking.md)

Es gibt zwei Ebenen:

1. **Analytics-Events** der App (`TrackingService`): gehen an die Analytics-Ziele, brauchen Consent `analytics`. Schema: [`docs/tracking-events.schema.json`](../tracking-events.schema.json).
2. **SDK-Signale** (`PersonalizationSDK.track`): gehen ans Personalisierungs-Backend, brauchen Consent `personalization`.

Jedes SDK-Signal wird an derselben Stelle ausgelöst wie das passende Analytics-Event.

## Analytics-Events

Jedes Event enthält `id`, `name`, `timestamp`, `parameters` und einen vollständigen Data-Layer-Snapshot (`page`, `user`, `consent`, `app`, `session`).

| Event | Wann | Pflicht-Parameter |
|---|---|---|
| `page_view` | jeder Screen-Aufruf (Startseite, Ressort, Artikel, Konto) | keine; Kontext in `dataLayer.page` |
| `article_open` | Artikelseite geöffnet (einmal pro Aufruf) | `articleId`, `ressort`, `isPlus`, `source` |
| `article_read` | Artikel gilt als gelesen (siehe unten) | `articleId`, `ressort`, `isPlus`, `readPercentage`, `dwellTimeSeconds` |
| `paywall_view` | Paywall ist auf dem Bildschirm sichtbar | `articleId`, `paywallType` |
| `login` | Anmeldung erfolgreich | `ssoId` |
| `registration` | Registrierung erfolgreich | `ssoId` |
| `logout` | Abmeldung | keine |

`source` ist die `slotId` der Startseiten-Fläche (`top7`, `bildplatz`, `nachrichtenzeile`, `plusbox`), `ressort-<name>` für die Ressort-Blöcke der Startseite, `suche` für die Suche, sonst `null`.

### Definition „gelesen“

Ein Artikel gilt als gelesen, sobald **beide** Bedingungen erfüllt sind:

- mindestens **75 %** des Artikeltexts (Einstieg + Absätze) waren im Bild, und
- mindestens **15 Sekunden** auf der Artikelseite.

Beide Werte sind einstellbar (`ReadDefinition`, im Debug-Menü). Das Event kommt höchstens einmal pro Artikelaufruf. Gesperrte Plus-Artikel ohne Abo lösen nie `article_read` aus.

### Beispiel-Payload

```json
{
  "id": "4E1C…",
  "name": "article_open",
  "timestamp": "2026-12-16T11:29:50Z",
  "parameters": { "articleId": "faz-0012", "ressort": "sport", "isPlus": false, "source": "top7" },
  "dataLayer": {
    "page": { "type": "home", "name": "Startseite" },
    "user": { "loginStatus": "logged_in", "ssoId": "sso-3a143ddf548aed4f", "subscriptionStatus": "none" },
    "consent": { "necessary": true, "analytics": true, "personalization": true },
    "app": { "version": "0.1.0", "build": "1", "platform": "ios" },
    "session": { "id": "9B2D…", "startedAt": "2026-12-16T11:20:00Z" }
  }
}
```

## SDK-Signale

| Signal | Wire-Typ | Auslöser | Consent |
|---|---|---|---|
| `.pageView(pageType:ressort:)` | `page_view` | wie `page_view` | `personalization` |
| `.articleOpened(articleId:ressort:source:)` | `article_opened` | wie `article_open` | `personalization` |
| `.articleRead(articleId:readPercentage:dwellTimeSeconds:)` | `article_read` | wie `article_read` | `personalization` |
| `.paywallView(articleId:)` | `paywall_view` | wie `paywall_view` | `personalization` |
| `.login(ssoId:)` | `login` | wie `login` | `personalization` |
| `.registration(ssoId:)` | `registration` | wie `registration` | `personalization` |
| `.logout` | `logout` | wie `logout` | `personalization` |
| `.recommendationImpression(slotId:recommendationId:articleIds:)` | `recommendation_impression` | personalisierte Fläche sichtbar, einmal pro Laden | `personalization` + `analytics` |
| `.recommendationClick(slotId:recommendationId:articleId:)` | `recommendation_click` | Artikel aus personalisierter Fläche geöffnet | `personalization` + `analytics` |

### Zuordnung Analytics → SDK

| Analytics-Event | SDK-Aufruf direkt daneben |
|---|---|
| `page_view` | `track(.pageView(pageType: page.type, ressort: page.ressort))` |
| `article_open` | `track(.articleOpened(articleId:, ressort:, source:))`, bei Empfehlung zusätzlich `track(.recommendationClick(...))` |
| `article_read` | `track(.articleRead(articleId:, readPercentage:, dwellTimeSeconds:))` |
| `paywall_view` | `track(.paywallView(articleId:))` |
| `login` / `registration` | `track(.login(ssoId:))` / `track(.registration(ssoId:))` und `setUser(ssoId:)` |
| `logout` | `track(.logout)` und `setUser(ssoId: nil)` |

In der Dummy-App erledigt `SignalMapper` diese Zuordnung zentral.

### Versand

Signale werden gepuffert und gebündelt an `POST /v1/events` gesendet:

- sobald **10** Signale im Puffer sind,
- alle **30 Sekunden**,
- beim Wechsel der App in den Hintergrund (`flush()`).

Ein Batch enthält höchstens 50 Signale. Schlägt der Versand fehl, bleiben die Signale im Puffer (höchstens 200) und werden später erneut gesendet.
