# API

> Language: English · [Deutsch](../de/api.md)

The binding contract is the OpenAPI 3.1 specification [`MockBackend/openapi.yaml`](../../MockBackend/openapi.yaml). The SDK's built-in mock backend implements exactly this contract. On every run of `scripts/check.sh`, `scripts/validate_openapi.py` checks the spec's examples and real SDK traffic against the schemas.

## General

- Every request carries the headers `X-SDK-Version` (e.g. `0.2.0`), `X-SDK-Platform` (`ios`) and `X-Client-Id`.
- JSON, timestamps as ISO 8601.
- Responses are read tolerantly: the SDK ignores unknown fields, missing optional fields get defaults, broken list entries are skipped.
- Article IDs come from the app's ID space (here `faz-0001` to `faz-0100`).

## Endpoints

### `GET /v1/config`

Slot remote config for an app (`clientId` as query parameter). The SDK caches it for `ttlSeconds` and prefetches it right after `configure`. Format and rules: [Slots contract](slots-contract.md).

### `POST /v1/recommendations`

Recommendations for a user and context.

- **Request:** `clientId`, `sdkVersion`, `context` (`pageType`, optional `ressort`/`articleId`), `user` (`deviceId`, optional `ssoId`), `slots` (active ones only, each with `slotId`, `maxItems`, `plusOnly`, `strategy`).
- **Response:** `requestId` and per slot `slotId`, `recommendationId`, `articleIds`.
- A slot missing from the answer or without IDs: `emptyResponse`. Status outside 2xx: `networkError`. Too slow: `timeout`.

### `POST /v1/events`

Batched signals: `clientId`, `deviceId`, `sdkVersion`, `sentAt`, `events[]` (at most 50). Each event has `type`, `timestamp`, optional `ssoId` and further fields depending on the type (see [Tracking](tracking.md)). Answer `202`.

## Mock backend

Without `apiBaseURL` (or with `environment: .mock`) the SDK answers all endpoints locally:

- artificial latency 200–800 ms,
- simulated errors: timeout, HTTP 500, empty answer,
- deterministic recommendations: more articles from the user's most-read ressorts (opened +1, read +2), read articles are dropped, no duplicates across slots; `strategy: "recency"` sorts by recency only.
