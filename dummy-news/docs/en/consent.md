# Consent

> Language: English · [Deutsch](../de/consent.md)

## Purposes

| Purpose | Meaning | Default |
|---|---|---|
| `necessary` | Login, subscription, settings. Cannot be deselected. | always on |
| `analytics` | Measurement: the app's analytics tracking, recommendation impressions and clicks. | off |
| `personalization` | Personalization: signals to the SDK, personalized home page. | off |

On first launch the app shows a banner with “Alle akzeptieren” (accept all), “Ablehnen” (reject) and “Einstellungen” (settings). Until the user decides, every purpose except `necessary` counts as rejected. The choice can be changed at any time in the account under *Datenschutz › Einwilligungen*.

## Passing consent to the SDK

The SDK does not read a consent management platform (CMP) itself. The app calls at every start and every change:

```swift
PersonalizationSDK.setConsent(personalization: Bool, analytics: Bool)
```

Until the first call the SDK behaves as if there were no consent.

## SDK behavior

| Situation | Signals | Device ID | Recommendations |
|---|---|---|---|
| without `personalization` | dropped, nothing stored, nothing sent | none | immediately `.fallback(.consentMissing)`, no request |
| with `personalization`, without `analytics` | stored and sent, **except** `recommendationImpression`/`recommendationClick` | created | personalized |
| with both | all stored and sent | created | personalized |
| `personalization` revoked | buffered signals are **deleted immediately** | deleted; a new one is created after renewed consent | `.fallback(.consentMissing)` |

## Which data is stored and sent when

| Data | Stored (on device) | Sent | Condition |
|---|---|---|---|
| Device ID (random UUID) | yes, in the SDK's own storage area | with recommendation requests and signal batches | `personalization` |
| SSO ID | no (memory only) | with recommendation requests and per signal | `personalization` and logged in |
| Signals (see [Tracking](tracking.md)) | buffered until sent (at most 200) | batched to `POST /v1/events` | `personalization`, impressions/clicks also `analytics` |
| Remote config | cache, 15 minutes | – | none (contains no user data) |

Without `analytics` consent the Dummy app sends no analytics events. The tracking log lists them as “verworfen: consent_missing”.

## Note on the Dummy app

`ConsentManager` (`App/DummyNewsCore`) is the central, observable consent state. Data layer, tracking and the SDK adapter observe it. “Consent zurücksetzen” (reset consent) in the debug menu shows the banner again.
