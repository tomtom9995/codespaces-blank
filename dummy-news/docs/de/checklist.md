# Abnahme-Checkliste

> Sprache: Deutsch · [English](../en/checklist.md)

Die Integration ist fertig, wenn alle Punkte erfüllt sind. Prüfen mit Mock-Modus und Debug-Menü (in der Dummy-App: 5× auf „Dummy News“ tippen).

## Einrichtung

- [ ] `configure` wird einmal beim App-Start aufgerufen, vor allen anderen SDK-Aufrufen.
- [ ] `clientId` ist die vereinbarte App-Kennung; `environment` passt zum Build (Mock / Staging / Produktion).
- [ ] Alle personalisierbaren Flächen sind mit `registerSlots` gemeldet (höchstens 10, Kapazität stimmt, `plusOnly` gesetzt).

## Consent

- [ ] `setConsent` wird beim Start und bei jeder Änderung aufgerufen.
- [ ] Ohne `personalization`: Signal-Log zeigt „droppedConsentMissing“, kein Request an `/v1/recommendations` und `/v1/events`, Startseite zeigt die Standardbelegung.
- [ ] Widerruf: gepufferte Signale sind 0, Geräte-ID ist weg.
- [ ] Ohne `analytics`: Impressions und Klicks stehen als „droppedAnalyticsConsentMissing“ im Signal-Log, andere Signale werden gepuffert.

## Identität

- [ ] Nach Login/Registrierung `setUser(ssoId:)`, nach Logout `setUser(ssoId: nil)`.
- [ ] Signale tragen die SSO-ID ihres Zeitpunkts.

## Signale

- [ ] Jeder SDK-Aufruf sitzt neben dem passenden Analytics-Aufruf (siehe [Tracking](tracking.md)).
- [ ] `article_read` kommt erst bei ≥ 75 % und ≥ 15 s und höchstens einmal pro Aufruf.
- [ ] `paywall_view` kommt erst, wenn die Paywall sichtbar ist.
- [ ] Beim Wechsel in den Hintergrund wird `flush()` aufgerufen.

## Empfehlungen

- [ ] Startseite fragt alle registrierten Slots mit einem Aufruf an.
- [ ] Jede Fläche zeigt bei jedem Fallback-Grund die Standardbelegung.
- [ ] Unbekannte IDs werden ignoriert, fehlende Plätze aufgefüllt, keine Dubletten.
- [ ] `plusOnly`-Flächen zeigen nur Plus-Artikel.
- [ ] Impression einmal pro Laden je personalisierter Fläche; Klick mit `slotId` und `recommendationId`.
- [ ] Jeder Slot lässt sich über die Remote-Konfiguration einzeln an- und ausschalten.

## Robustheit

- [ ] Simulierter Timeout: Startseite steht nach spätestens 1,5 s, Flächen im Fallback `timeout`.
- [ ] Simulierter Fehler 500: Fallback `networkError`, App läuft weiter.
- [ ] Leere Antwort: Fallback `emptyResponse`.
- [ ] Globales `minSdkVersion` über der SDK-Version: alle Flächen `sdkVersionUnsupported`.
- [ ] Kein Absturz bei Flugmodus, App-Neustart oder gelöschten Daten.

## Abschluss

- [ ] SDK-Version und Changelog geprüft ([Versionierung](versioning.md)).
- [ ] Data Layer, Tracking-Log, SDK-Signale und Requests im Debug-Menü nachvollzogen.
