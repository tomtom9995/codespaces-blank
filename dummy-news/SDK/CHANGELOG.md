# Changelog

All notable changes to PersonalizationSDK. Format: [Keep a Changelog](https://keepachangelog.com), versioning: [SemVer](https://semver.org).
Wire contract: `MockBackend/openapi.yaml`.

## [Unreleased]

## [0.2.0] – 2026-12-16
### Added
- Public API `PersonalizationSDK`: `configure`, `setConsent`, `setUser`, `registerSlots`, `track`, `recommendations(for:context:)`, `flush`, `version`.
- `PersonalizationConfig` (`apiBaseURL`, `clientId`, `environment`, `timeout`, `logLevel`, `batchSize`, `flushInterval`).
- Slot contract: up to 10 registered slots; remote config `GET /v1/config` cached for `ttlSeconds` (default 15 min).
- Results per slot: `.personalized(articleIds:recommendationId:)` or `.fallback(reason:)` with `disabled`, `consentMissing`, `timeout`, `networkError`, `sdkVersionUnsupported`, `emptyResponse`, `notConfigured`.
- Signals with batching (10 signals, 30 s, `flush()`), persisted buffer, retry on failure.
- Consent gating: nothing stored or sent without `personalization`; revocation deletes signals and device ID. Impressions/clicks also need `analytics`.
- Anonymous device ID (UUID), reset on revocation.
- Headers `X-SDK-Version`, `X-SDK-Platform`, `X-Client-Id` on every request.
- Tolerant response parsing; `minSdkVersion` (global and per slot).
- Built-in mock backend (deterministic, artificial latency, simulated timeout/500/empty answers).
- `PersonalizationSDK.Debug` for test apps (state, logs, mock control).

## [0.1.0] – 2026-12-16
### Added
- Package skeleton with `SDKInfo` (version, platform).
