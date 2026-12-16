# Consent

> Sprache: Deutsch · [English](../en/consent.md)

## Zwecke (Purposes)

| Zweck | Bedeutung | Standard |
|---|---|---|
| `necessary` | Anmeldung, Abo, Einstellungen. Nicht abwählbar. | immer an |
| `analytics` | Messung: Analytics-Tracking der App, Impressions und Klicks von Empfehlungen. | aus |
| `personalization` | Personalisierung: Signale ans SDK, personalisierte Startseite. | aus |

Beim ersten Start zeigt die App ein Banner mit „Alle akzeptieren“, „Ablehnen“ und „Einstellungen“. Bis zur Entscheidung gelten alle Zwecke außer `necessary` als abgelehnt. Die Auswahl lässt sich jederzeit im Konto unter *Datenschutz › Einwilligungen* ändern.

## Übergabe ans SDK

Das SDK liest keinen Consent-Manager (CMP) selbst aus. Die App ruft bei jedem Start und jeder Änderung auf:

```swift
PersonalizationSDK.setConsent(personalization: Bool, analytics: Bool)
```

Bis zum ersten Aufruf verhält sich das SDK wie ohne Consent.

## Verhalten des SDK

| Situation | Signale | Geräte-ID | Empfehlungen |
|---|---|---|---|
| ohne `personalization` | werden verworfen, nichts gespeichert, nichts gesendet | keine | sofort `.fallback(.consentMissing)`, kein Request |
| mit `personalization`, ohne `analytics` | gespeichert und gesendet, **außer** `recommendationImpression`/`recommendationClick` | wird angelegt | personalisiert |
| mit beiden | alle gespeichert und gesendet | wird angelegt | personalisiert |
| Widerruf von `personalization` | gepufferte Signale werden **sofort gelöscht** | wird gelöscht; nach neuer Einwilligung gibt es eine neue | `.fallback(.consentMissing)` |

## Welche Daten wann gespeichert und gesendet werden

| Daten | Gespeichert (auf dem Gerät) | Gesendet | Bedingung |
|---|---|---|---|
| Geräte-ID (zufällige UUID) | ja, im eigenen Speicherbereich des SDK | mit Empfehlungs-Requests und Signal-Batches | `personalization` |
| SSO-ID | nein (nur im Arbeitsspeicher) | mit Empfehlungs-Requests und je Signal | `personalization` und eingeloggt |
| Signale (siehe [Tracking](tracking.md)) | gepuffert bis zum Versand (höchstens 200) | gebündelt an `POST /v1/events` | `personalization`, Impressions/Klicks zusätzlich `analytics` |
| Remote-Konfiguration | Cache, 15 Minuten | – | keine (enthält keine Nutzerdaten) |

Ohne Consent `analytics` sendet die Dummy-App keine Analytics-Events. Im Tracking-Log stehen sie als „verworfen: consent_missing“.

## Hinweis zur Dummy-App

`ConsentManager` (`App/DummyNewsCore`) ist der zentrale, beobachtbare Consent-Zustand. Data Layer, Tracking und SDK-Adapter hängen sich als Beobachter daran. „Consent zurücksetzen“ im Debug-Menü zeigt das Banner erneut.
