# Arbeitsregeln für Claude – Dummy News

Dieses Unterprojekt ist unabhängig vom Restaurant-Simulator im Repo-Root; dessen Regeln (`../CLAUDE.md`, `PLAN.md`, `npm run check`) gelten hier **nicht**.

- Zu Beginn: `PROGRESS.md` und `git log --oneline -20` lesen, beim „Nächsten konkreten Schritt“ weitermachen.
- Kleine Schritte, nach jedem Teilschritt: `PROGRESS.md` aktualisieren, dann committen.
- Vor jedem Commit: `cd SDK && swift build && swift test` grün.
- Swift 5.9+, SwiftUI, iOS 17+, async/await, keine Third-Party-Dependencies. Code/Kommentare Englisch.
- SDK: kein force unwrap, nie crashen, Fallback statt Fehler, nur nötige API `public`.
- Änderungen an SDK-API, Events, Consent oder `openapi.yaml` → Doku in `docs/de` **und** `docs/en` im selben Commit.
- Keine Original-Logos, Markennamen oder Schriften. App-Name „Dummy News“, Premium „Plus“.
