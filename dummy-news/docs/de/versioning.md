# Versionierung

> Sprache: Deutsch · [English](../en/versioning.md)

## Semantic Versioning

Das SDK folgt [SemVer](https://semver.org): `MAJOR.MINOR.PATCH`. Aktuell: **0.2.0** (`PersonalizationSDK.version`, Header `X-SDK-Version`). Änderungen stehen in [`SDK/CHANGELOG.md`](../../SDK/CHANGELOG.md).

| Änderung | Version |
|---|---|
| Fehlerbehebung ohne API-Änderung | PATCH |
| Neue Funktion, neue Signale, neue optionale Felder | MINOR |
| Entfernte oder geänderte öffentliche API, geändertes Verhalten, auf das sich Apps verlassen | MAJOR |

Vor 1.0.0 kann auch ein MINOR-Sprung inkompatibel sein. Das steht dann im Changelog.

## Abwärtskompatibilität

- **Backend → SDK:** Das Backend darf jederzeit neue Felder ergänzen; das SDK ignoriert unbekannte Felder. Fehlende optionale Felder bekommen Standardwerte (z. B. `ttlSeconds` 900, `enabled` false). Ein kaputter Eintrag in einer Liste kippt nicht die ganze Antwort.
- **SDK → Backend:** Neue SDK-Versionen schicken nur zusätzliche Felder; bestehende Felder behalten Name und Bedeutung bis zur nächsten MAJOR-Version des API-Vertrags (`/v1`).
- Ein inkompatibler API-Vertrag bekommt einen neuen Pfad (`/v2`).

## Mindestversion

Die Remote-Konfiguration kann eine Mindestversion setzen:

- `minSdkVersion` global: Ist das SDK älter, liefern **alle** Slots `.fallback(.sdkVersionUnsupported)`.
- `slots[].minSdkVersion`: gilt nur für diesen Slot.

Die App zeigt dann ihre Standardbelegung. Nicht lesbare Versionsangaben ignoriert das SDK.

## Abschaltprozess

So wird eine alte SDK-Version stillgelegt, ohne dass Apps kaputtgehen:

1. **Ankündigen:** neue Version veröffentlichen, Changelog und Termin an Partner.
2. **Beobachten:** Backend wertet `X-SDK-Version` aus und zeigt, welche Apps noch alte Versionen nutzen.
3. **Einzelne Slots abschalten:** `slots[].minSdkVersion` setzen. Betroffene Apps zeigen dort die Standardbelegung.
4. **Ganz abschalten:** globales `minSdkVersion` setzen. Alte SDKs personalisieren nichts mehr und senden keine Empfehlungs-Requests; die App läuft unverändert weiter.
5. **Aufräumen:** Nach Ablauf der Frist kann das Backend Code für alte Versionen entfernen.

In der Dummy-App lässt sich das im Debug-Menü unter *Mock-Backend steuern* durchspielen.
