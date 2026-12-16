# Versioning

> Language: English · [Deutsch](../de/versioning.md)

## Semantic Versioning

The SDK follows [SemVer](https://semver.org): `MAJOR.MINOR.PATCH`. Current: **0.2.0** (`PersonalizationSDK.version`, header `X-SDK-Version`). Changes are listed in [`SDK/CHANGELOG.md`](../../SDK/CHANGELOG.md).

| Change | Version |
|---|---|
| Bug fix without API change | PATCH |
| New feature, new signals, new optional fields | MINOR |
| Removed or changed public API, changed behavior apps rely on | MAJOR |

Before 1.0.0, a MINOR bump may also be incompatible. The changelog says so when it is.

## Backward compatibility

- **Backend → SDK:** the backend may add new fields at any time; the SDK ignores unknown fields. Missing optional fields get defaults (e.g. `ttlSeconds` 900, `enabled` false). One broken list entry does not break the whole answer.
- **SDK → backend:** new SDK versions only send additional fields; existing fields keep their name and meaning until the next MAJOR version of the API contract (`/v1`).
- An incompatible API contract gets a new path (`/v2`).

## Minimum version

The remote config can set a minimum version:

- global `minSdkVersion`: if the SDK is older, **all** slots return `.fallback(.sdkVersionUnsupported)`.
- `slots[].minSdkVersion`: applies to this slot only.

The app then shows its editorial default. The SDK ignores version strings it cannot parse.

## Deprecation process

How to retire an old SDK version without breaking apps:

1. **Announce:** release the new version, send changelog and deadline to partners.
2. **Observe:** the backend evaluates `X-SDK-Version` and shows which apps still use old versions.
3. **Switch off single slots:** set `slots[].minSdkVersion`. Affected apps show the editorial default there.
4. **Switch off entirely:** set the global `minSdkVersion`. Old SDKs no longer personalize and send no recommendation requests; the app keeps working unchanged.
5. **Clean up:** after the deadline, the backend can remove code for old versions.

In the Dummy app you can play this through in the debug menu under *Mock-Backend steuern* (control mock backend).
