# Flächen-Vertrag (Slots)

> Sprache: Deutsch · [English](../en/slots-contract.md)

## Wer entscheidet was

| Wer | Entscheidet |
|---|---|
| **App** | welche Flächen es gibt und wie viele Artikel hineinpassen (`registerSlots`), und wie eine Fläche belegt wird |
| **Backend (Remote-Konfiguration)** | welche registrierten Flächen personalisiert werden, `maxItems`, `strategy`, Mindestversion |
| **SDK** | nichts Inhaltliches: Es filtert nach Konfiguration, fragt an und liefert Ergebnisse oder Fallbacks |

Eine App registriert höchstens **10** Slots. Weitere werden ignoriert und im Log gemeldet.

## Die Flächen der Dummy-App

| slotId | Fläche | Kapazität | Nur Plus |
|---|---|---|---|
| `top7` | Aufmacher-Bereich (1 groß, 2–4 mittel, 5–7 kompakt) | 7 | nein |
| `bildplatz` | Bilder-Karussell | 6 | nein |
| `nachrichtenzeile` | Nachrichten ohne Bilder | 8 | nein |
| `plusbox` | „Das Beste von Plus“ | 4 | ja |

## Remote-Konfiguration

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

| Feld | Bedeutung | Fehlt |
|---|---|---|
| `ttlSeconds` | Cache-Dauer im SDK | 900 (15 Min.) |
| `minSdkVersion` (global) | Mindestversion für alle Slots | keine Mindestversion |
| `slots[].enabled` | Slot personalisieren | `false` |
| `slots[].maxItems` | höchstens so viele Artikel | Kapazität des Slots |
| `slots[].strategy` | Kennung für das Backend; das SDK reicht sie nur durch | – |
| `slots[].minSdkVersion` | Mindestversion für diesen Slot | keine |

Ein Slot wird nur angefragt, wenn er **registriert** ist, in der Konfiguration mit `enabled: true` steht und die SDK-Version beide Mindestversionen erfüllt. Angefragt werden `min(maxItems, Kapazität)` Artikel.

## Ergebnis je Slot

- `.personalized(articleIds:recommendationId:)`
- `.fallback(reason:)`

### Fallback-Gründe

| Grund | Bedeutung |
|---|---|
| `disabled` | Slot nicht registriert, nicht in der Konfiguration oder dort aus (`maxItems: 0` zählt auch) |
| `consentMissing` | kein Consent `personalization` |
| `timeout` | keine Antwort innerhalb von `timeout` (Standard 1,5 s) |
| `networkError` | Netzwerkfehler, HTTP-Status außerhalb 2xx, Konfiguration nicht ladbar |
| `sdkVersionUnsupported` | SDK älter als `minSdkVersion` (global oder Slot) |
| `emptyResponse` | Antwort ohne verwertbare Artikel-IDs für den Slot, oder Antwort nicht lesbar |
| `notConfigured` | `configure` wurde nicht aufgerufen |

## Regeln zum Belegen der Flächen

1. **Fallback:** redaktionelle Standardbelegung zeigen, unabhängig vom Grund.
2. **Personalisiert:** Artikel der Fläche in der gelieferten Reihenfolge durch die IDs ersetzen.
3. Unbekannte IDs ignorieren, bei `plusOnly` nur Plus-Artikel.
4. Zu wenige Treffer: mit der Standardbelegung der Fläche auffüllen.
5. Kein Artikel doppelt auf den personalisierbaren Flächen; personalisierte Flächen zuerst belegen.
6. Impressions und Klicks nur mit `recommendationId` und `slotId` für Artikel melden, die aus der Empfehlung stammen.
7. Ergibt eine personalisierte Antwort nach Schritt 3 keinen Artikel, wie `emptyResponse` behandeln.

## Ausprobieren

Im Debug-Menü der Dummy-App (5× auf „Dummy News“ tippen) unter *Mock-Backend steuern* jede Fläche einzeln an- und ausschalten, `maxItems` und `minSdkVersion` setzen oder Fehler simulieren. Mit *Flächen markieren* zeigt die Startseite „P“ für personalisierte Flächen und sonst den Fallback-Grund.
