# API

> Sprache: Deutsch · [English](../en/api.md)

Verbindlich ist die OpenAPI-3.1-Spezifikation [`MockBackend/openapi.yaml`](../../MockBackend/openapi.yaml). Das eingebaute Mock-Backend des SDK setzt genau diesen Vertrag um. `scripts/validate_openapi.py` prüft bei jedem Lauf von `scripts/check.sh` die Beispiele der Spezifikation und echten SDK-Verkehr gegen die Schemas.

## Allgemein

- Jede Anfrage trägt die Header `X-SDK-Version` (z. B. `0.2.0`), `X-SDK-Platform` (`ios`) und `X-Client-Id`.
- JSON, Zeitangaben als ISO 8601.
- Antworten werden tolerant gelesen: Unbekannte Felder ignoriert das SDK, fehlende optionale Felder bekommen Standardwerte, kaputte Listeneinträge werden übersprungen.
- Artikel-IDs stammen aus dem ID-Raum der App (hier `faz-0001` bis `faz-0100`).

## Endpunkte

### `GET /v1/config`

Remote-Konfiguration der Slots für eine App (`clientId` als Query-Parameter). Das SDK speichert sie `ttlSeconds` lang zwischen und lädt sie direkt nach `configure` vor. Format und Regeln: [Flächen-Vertrag](slots-contract.md).

### `POST /v1/recommendations`

Empfehlungen für einen Nutzer und Kontext.

- **Request:** `clientId`, `sdkVersion`, `context` (`pageType`, optional `ressort`/`articleId`), `user` (`deviceId`, optional `ssoId`), `slots` (nur aktive, je `slotId`, `maxItems`, `plusOnly`, `strategy`).
- **Response:** `requestId` und je Slot `slotId`, `recommendationId`, `articleIds`.
- Fehlt ein Slot in der Antwort oder hat er keine IDs: `emptyResponse`. Status außerhalb 2xx: `networkError`. Zu langsam: `timeout`.

### `POST /v1/events`

Gebündelte Signale: `clientId`, `deviceId`, `sdkVersion`, `sentAt`, `events[]` (höchstens 50). Jedes Event hat `type`, `timestamp`, optional `ssoId` und je nach Typ weitere Felder (siehe [Tracking](tracking.md)). Antwort `202`.

## Mock-Backend

Ohne `apiBaseURL` (oder mit `environment: .mock`) beantwortet das SDK alle Endpunkte lokal:

- künstliche Latenz 200–800 ms,
- simulierbare Fehler: Timeout, HTTP 500, leere Antwort,
- deterministische Empfehlungen: mehr Artikel aus den meistgelesenen Ressorts des Nutzers (geöffnet +1, gelesen +2), gelesene Artikel fallen weg, keine Dubletten über Slots; `strategy: "recency"` sortiert nur nach Aktualität.
