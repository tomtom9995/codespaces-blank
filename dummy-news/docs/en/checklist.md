# Sign-off checklist

> Language: English · [Deutsch](../de/checklist.md)

The integration is done when every item holds. Check in mock mode with the debug menu (in the Dummy app: tap “Dummy News” 5×).

## Setup

- [ ] `configure` is called once at app start, before any other SDK call.
- [ ] `clientId` is the agreed app identifier; `environment` matches the build (mock / staging / production).
- [ ] All personalizable surfaces are declared with `registerSlots` (at most 10, correct capacity, `plusOnly` set).

## Consent

- [ ] `setConsent` is called at start and on every change.
- [ ] Without `personalization`: the signal log shows “droppedConsentMissing”, no request to `/v1/recommendations` and `/v1/events`, the home page shows the editorial default.
- [ ] Revocation: buffered signals are 0, the device ID is gone.
- [ ] Without `analytics`: impressions and clicks show as “droppedAnalyticsConsentMissing” in the signal log, other signals are buffered.

## Identity

- [ ] `setUser(ssoId:)` after login/registration, `setUser(ssoId: nil)` after logout.
- [ ] Signals carry the SSO ID current at their time.

## Signals

- [ ] Every SDK call sits next to the matching analytics call (see [Tracking](tracking.md)).
- [ ] `article_read` fires only at ≥ 75 % and ≥ 15 s and at most once per view.
- [ ] `paywall_view` fires only once the paywall is visible.
- [ ] `flush()` is called when going to the background.

## Recommendations

- [ ] The home page requests all registered slots with one call.
- [ ] Every surface shows the editorial default for every fallback reason.
- [ ] Unknown IDs are ignored, missing places filled, no duplicates.
- [ ] `plusOnly` surfaces show only Plus articles.
- [ ] One impression per load per personalized surface; clicks carry `slotId` and `recommendationId`.
- [ ] Each slot can be switched on and off individually via the remote config.

## Robustness

- [ ] Simulated timeout: the home page is ready after 1.5 s at the latest, surfaces in fallback `timeout`.
- [ ] Simulated error 500: fallback `networkError`, the app keeps working.
- [ ] Empty answer: fallback `emptyResponse`.
- [ ] Global `minSdkVersion` above the SDK version: all surfaces `sdkVersionUnsupported`.
- [ ] No crash in airplane mode, after app restart or with deleted data.

## Wrap-up

- [ ] SDK version and changelog reviewed ([Versioning](versioning.md)).
- [ ] Data layer, tracking log, SDK signals and requests traced in the debug menu.
