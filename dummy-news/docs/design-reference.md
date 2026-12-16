# Design-Referenz (intern)

Abgeleitet aus Screenshots einer deutschen Nachrichten-App (Dez. 2026). Übernommen werden nur **Aufbau und Bedienmuster**, keine Logos, Markennamen, Schriften, Fotos oder Texte. Die Screenshots selbst liegen nicht im Repo.

## Typografie & Farben
- Headlines und Fließtext: Serifenschrift → System-Serif (`.font(.system(..., design: .serif))`, „New York“).
- Meta-Texte (Kicker, Autor, Datum, Menüs, Knöpfe): Sans-Serif (System).
- Fast reines Weiß/Schwarz, Akzent Dunkel-Navy (`#120D33`-Bereich) für Primärknöpfe, Gold/Oliv (`#7A6A2A`-Bereich) für den „Abo“-Knopf. Paywall-Hintergrund hellgrau.

## Startseite
- Kopfzeile: links runder Menü-Knopf (☰), Mitte App-Name „Dummy News“ als Schriftzug (Serife), rechts runder Profil-Knopf.
- Darunter horizontal scrollbare Ressort-Leiste („Startseite“ fett, dann Ressorts).
- Aufmacher: Bild in voller Breite, dann Kicker (GROSSBUCHSTABEN, mit Plus-Badge davor), Titel groß Serif, Teaser Serif, Autor + Ort fett, rechts „…“-Menü.
- Werbeflächen mit Label „ANZEIGE“ auf hellgrauem Grund zwischen Blöcken → Dummy-Werbeflächen ohne echte Marken.
- Unten schwebende, abgerundete Leiste (Glas-Optik) mit Tabs.

## Startseiten-Bausteine (zweite Screenshot-Runde)
- **Standard-Teaserkarte** (Ressort-Blöcke, `top7` Nr. 2–4): Bild mit Seitenrand (nicht randlos), darunter Kicker (+ Plus-Badge), Titel Serif ~28 pt, Teaser Serif, Autor(en) fett Sans. Rechts neben dem Kicker „…“-Knopf (Merken, Teilen). Großzügiger Abstand zwischen Karten.
- **Abschnittskopf** z. B. für `plusbox`: große Serif-Headline „Das Beste von“ + Plus-Badge, darunter kurzer grauer Balken (ca. 60 pt breit, 3 pt hoch).
- **`nachrichtenzeile`**: reine Textliste ohne Bilder. Je Eintrag: Kicker in Großbuchstaben (Sans, klein, ggf. mit Plus-Badge und Uhrzeit), darunter Titel fett Sans, rechts „…“-Knopf. Erster Eintrag kann ein Liveblog sein: Titel fett + Serif-Teaser mit „+++“-Trennern.
- **Werbefläche „ANZEIGE“**: auch als zwei Produktkacheln nebeneinander (Dummy-Produkte, gezeichnete Platzhalter).

## Menü (Sheet, von ☰)
- Titel, Suchfeld, „Aktuell“ mit Haus-Symbol, Ressortliste mit Aufklapp-Pfeilen (Unterressorts), darunter Premium-Bereiche mit runden Gold-Icons.

## Profil (Sheet, vom Profil-Knopf)
- Benutzerkonto mit E-Mail und Abo-Status in Klammern, Vorteile Plus, Käufe wiederherstellen, Einstellungen, Push/Newsletter, Themen & Autoren, Hilfe.

## Login (Sheet)
- Titel „Willkommen“, Segment „Registrieren | Login“ (Unterstrich), Felder „Benutzername / E-Mail“, „Passwort“ mit Auge-Symbol, Login-Knopf grau/deaktiviert bis beide Felder gefüllt, „Passwort vergessen?“ als Link.

## Artikelseite
- Kicker mit Plus-Badge, Titel Serif, „Von <Autor>“ fett, Datum/Uhrzeit + „Lesezeit: n Min.“.
- Bild in voller Breite, Bildunterschrift + Bildquelle (kursiv, grau).
- Lead fett (Sans), Body Serif mit großem Zeilenabstand, Links unterstrichen.
- Schwebende Leiste unten: Zurück, Teilen, Merken, Vorlesen, Abo/Geschenk.
- Autorenbox am Ende: rundes Foto, Name, Funktion, „+ Folgen“. Darunter Werbefläche.

## Paywall (Plus-Artikel ohne Abo)
- Body nach 1–2 Absätzen weich ausgeblendet (Verlauf nach Weiß).
- Graue Box: Plus-Icon, durchgestrichener Normalpreis, Headline „Zugang zu allen Plus-Artikeln für nur 0,99 €“, 3 Häkchen-Vorteile, Primärknopf „WEITER“, Links „Login“ und „Käufe wiederherstellen“, Kleingedrucktes zu Preis/Kündigung.
