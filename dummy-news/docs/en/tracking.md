# Tracking and signals

> Language: English · [Deutsch](../de/tracking.md)

There are two layers:

1. **Analytics events** of the app (`TrackingService`): go to the analytics destinations, require `analytics` consent. Schema: [`docs/tracking-events.schema.json`](../tracking-events.schema.json).
2. **SDK signals** (`PersonalizationSDK.track`): go to the personalization backend, require `personalization` consent.

Every SDK signal is triggered at the same place as the matching analytics event.

## Analytics events

Every event contains `id`, `name`, `timestamp`, `parameters` and a full data layer snapshot (`page`, `user`, `consent`, `app`, `session`).

| Event | When | Required parameters |
|---|---|---|
| `page_view` | every screen view (home, ressort, article, account) | none; context in `dataLayer.page` |
| `article_open` | article page opened (once per view) | `articleId`, `ressort`, `isPlus`, `source` |
| `article_read` | article counts as read (see below) | `articleId`, `ressort`, `isPlus`, `readPercentage`, `dwellTimeSeconds` |
| `paywall_view` | paywall is visible on screen | `articleId`, `paywallType` |
| `login` | login succeeded | `ssoId` |
| `registration` | registration succeeded | `ssoId` |
| `logout` | logout | none |

`source` is the `slotId` of the home surface (`top7`, `bildplatz`, `nachrichtenzeile`, `plusbox`), `ressort-<name>` for the home page's ressort blocks, `suche` for search, otherwise `null`.

### Definition of “read”

An article counts as read as soon as **both** conditions hold:

- at least **75 %** of the article text (lead + paragraphs) has been on screen, and
- at least **15 seconds** on the article page.

Both values are configurable (`ReadDefinition`, in the debug menu). The event fires at most once per article view. Locked Plus articles without a subscription never trigger `article_read`.

### Example payload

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

## SDK signals

| Signal | Wire type | Trigger | Consent |
|---|---|---|---|
| `.pageView(pageType:ressort:)` | `page_view` | like `page_view` | `personalization` |
| `.articleOpened(articleId:ressort:source:)` | `article_opened` | like `article_open` | `personalization` |
| `.articleRead(articleId:readPercentage:dwellTimeSeconds:)` | `article_read` | like `article_read` | `personalization` |
| `.paywallView(articleId:)` | `paywall_view` | like `paywall_view` | `personalization` |
| `.login(ssoId:)` | `login` | like `login` | `personalization` |
| `.registration(ssoId:)` | `registration` | like `registration` | `personalization` |
| `.logout` | `logout` | like `logout` | `personalization` |
| `.recommendationImpression(slotId:recommendationId:articleIds:)` | `recommendation_impression` | personalized slot visible, once per load | `personalization` + `analytics` |
| `.recommendationClick(slotId:recommendationId:articleId:)` | `recommendation_click` | article opened from a personalized slot | `personalization` + `analytics` |

### Mapping analytics → SDK

| Analytics event | SDK call right next to it |
|---|---|
| `page_view` | `track(.pageView(pageType: page.type, ressort: page.ressort))` |
| `article_open` | `track(.articleOpened(articleId:, ressort:, source:))`, for a recommendation also `track(.recommendationClick(...))` |
| `article_read` | `track(.articleRead(articleId:, readPercentage:, dwellTimeSeconds:))` |
| `paywall_view` | `track(.paywallView(articleId:))` |
| `login` / `registration` | `track(.login(ssoId:))` / `track(.registration(ssoId:))` and `setUser(ssoId:)` |
| `logout` | `track(.logout)` and `setUser(ssoId: nil)` |

In the Dummy app, `SignalMapper` does this mapping centrally.

### Delivery

Signals are buffered and sent in batches to `POST /v1/events`:

- as soon as **10** signals are buffered,
- every **30 seconds**,
- when the app goes to the background (`flush()`).

A batch contains at most 50 signals. If sending fails, the signals stay in the buffer (at most 200) and are sent again later.
