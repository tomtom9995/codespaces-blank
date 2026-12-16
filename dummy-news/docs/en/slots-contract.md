# Slots contract

> Language: English · [Deutsch](../de/slots-contract.md)

## Who decides what

| Who | Decides |
|---|---|
| **App** | which surfaces exist and how many articles fit (`registerSlots`), and how a surface is filled |
| **Backend (remote config)** | which registered slots are personalized, `maxItems`, `strategy`, minimum version |
| **SDK** | nothing editorial: it filters by config, requests and returns results or fallbacks |

An app registers at most **10** slots. Additional ones are ignored and logged.

## The Dummy app's surfaces

| slotId | Surface | Capacity | Plus only |
|---|---|---|---|
| `top7` | lead area (1 large, 2–4 medium, 5–7 compact) | 7 | no |
| `bildplatz` | image carousel | 6 | no |
| `nachrichtenzeile` | news without images | 8 | no |
| `plusbox` | “Das Beste von Plus” | 4 | yes |

## Remote config

`GET /v1/config?clientId=…`:

```json
{
  "ttlSeconds": 900,
  "minSdkVersion": null,
  "slots": [
    { "slotId": "top7", "enabled": true, "maxItems": 7, "strategy": "affinity", "minSdkVersion": null }
  ]
}
```

| Field | Meaning | Missing |
|---|---|---|
| `ttlSeconds` | cache duration in the SDK | 900 (15 min) |
| `minSdkVersion` (global) | minimum version for all slots | no minimum |
| `slots[].enabled` | personalize the slot | `false` |
| `slots[].maxItems` | at most this many articles | the slot's capacity |
| `slots[].strategy` | identifier for the backend; the SDK only passes it through | – |
| `slots[].minSdkVersion` | minimum version for this slot | none |

A slot is requested only if it is **registered**, listed in the config with `enabled: true`, and the SDK version satisfies both minimum versions. The SDK requests `min(maxItems, capacity)` articles.

## Result per slot

- `.personalized(articleIds:recommendationId:)`
- `.fallback(reason:)`

### Fallback reasons

| Reason | Meaning |
|---|---|
| `disabled` | slot not registered, not in the config or switched off there (`maxItems: 0` counts too) |
| `consentMissing` | no `personalization` consent |
| `timeout` | no answer within `timeout` (default 1.5 s) |
| `networkError` | network error, HTTP status outside 2xx, config could not be loaded |
| `sdkVersionUnsupported` | SDK older than `minSdkVersion` (global or slot) |
| `emptyResponse` | answer without usable article IDs for the slot, or answer unreadable |
| `notConfigured` | `configure` was not called |

## Rules for filling the surfaces

1. **Fallback:** show the editorial default, regardless of the reason.
2. **Personalized:** replace the surface's articles with the IDs, in the given order.
3. Ignore unknown IDs; for `plusOnly`, keep only Plus articles.
4. Too few hits: fill up with the surface's editorial default.
5. No article twice across the personalizable surfaces; fill personalized surfaces first.
6. Report impressions and clicks with `recommendationId` and `slotId` only for articles that came from the recommendation.
7. If a personalized answer yields no article after step 3, treat it like `emptyResponse`.

## Try it out

In the Dummy app's debug menu (tap “Dummy News” 5×), under *Mock-Backend steuern* (control mock backend), switch each surface on and off, set `maxItems` and `minSdkVersion`, or simulate errors. With *Flächen markieren* (mark slots) the home page shows “P” for personalized surfaces and the fallback reason otherwise.
