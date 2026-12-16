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
