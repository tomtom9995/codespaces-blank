# Design-Audit (P0)

Stand: Dezember 2026, Spielstand-Format v20, 223 Tests.

**Regel:** Jede Entscheidung des Spielers braucht einen spürbaren Vor- *und* Nachteil. Ohne echten Zielkonflikt gibt es drei Wege:
- **streichen**,
- **automatisch** einbauen,
- in eine **einmalige Story-Entscheidung** mit Folgen umwandeln.

Reine Einstellungen (Ton, Grafik) und Ausdrucksmittel (Farbthema, Name) sind keine Spielentscheidungen und fallen nicht unter die Regel.

**Methode:**
- Grundlage sind alle 47 Commands in `src/sim/commands.ts` (die einzige Schreib-Schnittstelle der UI), alle Panels und Optionen, der Katalog sowie die Inhalte in `content.ts`, `business.ts` und `story.ts`.
- Wo möglich wurde gemessen statt geschätzt (Headless-Proben, siehe „Befunde“).

**Urteile:**
- ✅ behalten
- 🔧 schärfen (Konflikt da, aber unsichtbar oder schwach)
- 🤖 automatisch
- 📰 Story-Entscheidung
- ✂️ streichen
- ⏸ zurückgestellt

## 1. Befunde aus dem Spieltest: Ursachen

| Befund | Ursache (im Code nachgesehen bzw. gemessen) |
|---|---|
| Kündigungen nicht erkennbar | Kündigungen passieren **über Nacht in `endDay`**. Der Toast erscheint im selben Moment, in dem der Tagesbericht aufgeht, und liegt darunter. Die Kündigung steht **weder im Tagesbericht noch in der Chronik**. Es gibt keine Vorwarnung: Bei Stimmung < 0,08 ist die Person einfach weg. |
| „Laden zu klein“, obwohl das Limit erreicht ist | Das Startlokal ist 9 × 11 Felder groß. Nach dem Start (3 Tische, Küche) passen laut Messung noch **3–5 weitere 2er-Sets**, wenn ein Algorithmus dicht packt, nach „Aufräumen“ 6–7. Das Level-1-Limit von 5 ist damit nur bei sehr dichter Anordnung erreichbar, mit 4er-Tischen und Deko praktisch nicht. Dazu hängt das Schild „Umzug für mehr Platz“ **dauerhaft** am Lager, und Ausbauten melden `needsMove`, auch wenn der Umzug noch gar nicht möglich ist. |
| Terrasse nicht logisch auszustatten | Die Terrasse ist eine freie Baufläche mit Einzelmöbeln (Schirm, Heizpilz) und einer **wochenweise zu buchenden Genehmigung**. Wer das Buchen vergisst, hat geschlossen. Das ist eine Falle, keine Entscheidung. |
| Theke im Gastraum | Die „Theke“ ist intern der **Küchenpass**: Köche legen dort ab, Kellner holen dort ab und bringen das Geschirr zurück. Als kaufbares Möbel ohne Alternative ist sie Pflicht ohne Entscheidung. |
| Auslastung unklar | Die Auslastung wird schon gemessen (`busyTicks`, Stimmungsgrund „Viel zu tun (x %)“), aber nur in der Personalkarte gezeigt. Es gibt keine Live-Anzeige und keine Engpass-Aussage. |

## 2. Systeme und Entscheidungen

### Start & Identität
| System | Entscheidung heute | Problem | Maßnahme | Wann |
|---|---|---|---|---|
| Standort | Uni / Hafen / Altstadt / Villen | Zielkonflikt vorhanden (Miete ↔ Laufkundschaft ↔ Gästemix), aber vor dem Start schwer abzuschätzen | ✅ Im Onboarding Miete, Andrang und typische Gäste als Balken zeigen | P2f |
| Küche | 4 Küchen | Unterscheiden sich nur über Rezeptlisten | ✅ Tiefe kommt mit Zutaten und Köchen | P3 |
| Name, Farbthema | frei | Ausdruck, keine Entscheidung | ✅ unverändert | – |

### Bauen
| System | Entscheidung heute | Problem | Maßnahme | Wann |
|---|---|---|---|---|
| 2er- und 4er-Tisch-Sets | Platz pro Sitz ↔ Gruppen | Konflikt da, aber Lage und Abstand spielen keine Rolle | 🔧 Layout mit Bedeutung (Fenster, Wege, gedrängt) | PL-3 |
| Theke | kaufen und platzieren | Pflicht ohne Alternative (siehe Befunde) | ✂️ als Möbel streichen. 🤖 Küchenpass fest an der Küche, Bar bleibt freischaltbar | P0b-4 |
| Herd | ein Koch pro Herd | Kauf ist zwangsläufig; mehr Köche als Herde ist eine Falle | 🤖 Beim Einstellen eines Kochs ohne freien Herd den Herd direkt mit anbieten. Echte Wahl erst mit Herd-Stufen | P0c / AS-1 |
| Deko (Pflanze, Lampe, Regal) | Ambiente ↔ Geld ↔ Fläche | Konflikt da (Fläche kostet Sitzplätze), Wirkung pro Ort aber gleich | 🔧 Gemütliche Ecken zählen, gedrängte Tische nicht | PL-3 |
| Vorplatzierte Einrichtung (Bar, Brunnen, Regal, Aquarium) | freischalten gegen Geld | in Ordnung | ✅ | – |
| Sonnenschirm, Heizpilz (Einzelmöbel draußen) | platzieren | Fummelarbeit ohne Entscheidung | ✂️ Geht in den Terrassen-Stufen auf | P0b-3 |
| Aufräumen und Aufräum-Stil (Option) | Knopf, Stil kompakt/verteilt in den Optionen | Der Stil ist eine Einstellung ohne Spielfolge; ein globaler Automodus widerspricht „Spieler entscheidet“ | ✂️ Stil-Option streichen (P0c). Knopf durch „Bereich füllen“ ersetzen | P0c / PL-2 |
| Rückgängig | letzte Platzierung | in Ordnung | ✅ auf mehrere Schritte ausbauen | PL-1 |

### Personal
| System | Entscheidung heute | Problem | Maßnahme | Wann |
|---|---|---|---|---|
| Einstellen (Bewerber) | Können ↔ Lohn | Konflikt da | ✅ Persönlichkeiten machen es reicher | P3b / P5b |
| Einstellen nach Rolle (`hire`) | – | Nur noch in Tests und Bot genutzt, nicht in der UI | ✅ intern lassen | – |
| Entlassen | jederzeit | **kostet nichts**, also kein Nachteil | 🔧 Abfindung (3 Tageslöhne) und kurzer Stimmungsdämpfer im Team | P0b-1 |
| Gehalt erhöhen | +12 % Lohn → +Stimmung | beliebig oft, löst jedes Problem mit Geld | 🔧 Teil des neuen „Gesprächs“ (Gehalt, Schicht, freier Tag) mit Erfolgschance | P0b-1 |
| Pause schicken | einmal pro Tag und Person | Pflichtklick ohne Abwägung, Wirkung kaum sichtbar | 🤖 Personal nimmt Pausen selbst in ruhigen Phasen. Im Wochenplan als freie Tage planbar | P0b-7 |
| Schichten (ganz/früh/spät) | Lohn ↔ Abdeckung | Konflikt da, Bedarf aber unsichtbar | 🔧 Wochenraster mit Bedarf je Schicht, Überstunden und Wunschschichten | P0b-7 |
| Weiterbildung | Geld + Ausfalltage ↔ Können | in Ordnung | ✅ | – |
| Kündigung | (passiert) | unsichtbar, ohne Vorwarnung | 🔧 siehe Befunde | P0b-1 |
| Krankmeldungen | (passiert) | in Ordnung, Stimmung erhöht das Risiko | ✅ im Bericht „Personal“ zeigen | P0b-1 |

### Betrieb & Kasse
| System | Entscheidung heute | Problem | Maßnahme | Wann |
|---|---|---|---|---|
| Öffnungszeiten | längere Zeiten = mehr Lohn ↔ mehr Gäste | Konflikt da, aber der Andrang je Stunde ist nicht neben den Kosten sichtbar | 🔧 Erwarteten Andrang und Lohnkosten je Stunde zeigen | P0b-7 |
| Trinkgeld-Regel | Kellner / Topf / Haus | Konflikt da (Stimmung ↔ Kasse) | ✅ einmalig im Onboarding bzw. per Story-Anlass statt versteckt in „Kasse“ | P0c |
| Kartenzahlung | Schalter an/aus | Kein echter Konflikt: 4 €/Tag sind fast nichts, sobald Gäste fragen. Der Schalter ist dann immer richtig. | 📰 Ereignis „Gäste fragen nach Kartenzahlung“ mit Angeboten: günstiges Terminal (Miete + 1,5 % Gebühr) / Leasing mit Kassensystem (teurer, schnelleres Kassieren) / ablehnen (manche Gäste verärgert, Barzahler-Image). Schalter entfällt | P0c |
| Werbung (5 Kanäle, stapelbar) | Kosten ↔ Andrang und Gästemix | Konflikt da, aber **keine Rückmeldung**, ob es sich lohnt; Dauerabos werden vergessen | 🔧 „Gestern durch Werbung: ~x Gäste, y € Umsatz“ je Kanal. Werbung bringt nichts, wenn die Tische voll sind (bleibt so, wird sichtbar) | P0c |
| Aktionen (Mittagsmenü, Happy Hour, Karte) | Rabatt ↔ Andrang | Konflikt da (Rabatt verpufft bei voller Auslastung), aber unsichtbar | 🔧 Wirkung im Bericht zeigen | P0c |
| Zutaten-Stufe (global, 3 Stufen) | Qualität ↔ Einsatz | flach, eine Einstellung für alles | 🔧 wird durch Zutaten je Gericht und Lieferanten ersetzt | P3a |
| Speisekarte, Preise, Rezepte | fairer Preis, Auswahl ↔ Kartenplätze | in Ordnung | ✅ | – |
| Tagesgericht, Saisongerichte | Rabatt ↔ Andrang, Saison ↔ Kartenplatz | in Ordnung | ✅ | – |

### Geld
| System | Entscheidung heute | Problem | Maßnahme | Wann |
|---|---|---|---|---|
| Kredite, Dispo | Geld jetzt ↔ Zinsen | in Ordnung | ✅ als Überbrückung im Einstieg nutzen | P6b |
| Lieferanten-Deals | Ausstattung/Geld ↔ Bindung, Preise | Konflikt da; Begriffe sind deutsch-spezifisch (Bierbindung) | 🔧 verallgemeinern: Getränkelieferant finanziert Ausstattung gegen Exklusivvertrag | P4c |

### Ausbau
| System | Entscheidung heute | Problem | Maßnahme | Wann |
|---|---|---|---|---|
| Terrasse + Genehmigung (wochenweise) | bauen, Möbel, Genehmigung buchen | Fummelarbeit, Genehmigung als Vergessensfalle | 🔧 4 Ausbaustufen, automatisch bestückt; Gebühr läuft automatisch mit | P0b-3 |
| Biergarten | bauen, Stufen | gleiches Muster wie Terrasse | 🔧 gleiches Stufenmodell | P0b-3 |
| Nebengeschäft (Kiosk / Café / Imbiss) | kaufen, ausbauen | **reine Geldmaschine**: einmal zahlen, danach täglicher Gewinn ohne jede Entscheidung oder Folge | 📰 umbauen zu „Ladenlokal nebenan wird frei“: **Hinterzimmer** (mehr Plätze im kleinen Lokal; löst zugleich P0b-2) / **untervermieten** (feste Einnahme) / **eigenes Café** (mehr Gewinn, braucht Personal aus deinem Team). Bestehende Nebengeschäfte bleiben | P0b-2 / P0c |
| Keller-Club | 5 Regler: Nächte, Eintritt, Barpersonal, Security, DJ | zu viele Stellschrauben, deren Wirkung niemand abschätzen kann | 🔧 3 Club-Konzepte als Paket (Kneipenabend / Tanznacht / Event) mit klaren Vor- und Nachteilen; Nächte bleiben wählbar, Rest automatisch passend | P0c |
| Lieferdienst | Vertrag, Pause, Kündigen | in Ordnung (Provision und Küchenkapazität ↔ Umsatz) | ✅ | – |
| Umzug | Stadt ↔ Hafen | in Ordnung | ✅ | – |
| Filialen | eröffnen, Leitung, Geld schieben, übernehmen | Passive Geldquelle, wenig echte Entscheidung; **laut Auftrag zurückgestellt** | ⏸ Vorschlag: Filialen-Tab ausblenden, bis P4 (Konkurrenzkette um Standorte) ihm Bedeutung gibt. Bestehende Filialen in Spielständen laufen weiter | P0c (Nutzer entscheidet) |

### Story, Ziele, Rückmeldung
| System | Entscheidung heute | Problem | Maßnahme | Wann |
|---|---|---|---|---|
| Story-Ereignisse (36) | 2–3 Optionen | Einzelne Optionen könnten dominant sein (nicht geprüft) | 🔧 Test, der jede Option headless gegen die anderen spielt und Optionen markiert, die in Geld, Ruf und Gästen auf allen Achsen besser sind | P4c |
| Karriereziele (3 je Stufe) | – | gut als Hauptpfad | ✅ | – |
| Erfolge (19) | – | **ohne Belohnung**, laufen parallel zu den Karrierezielen | 🔧 kleine Belohnungen (Geld/Ruf/Freischaltung); häufige kleine Ziele für den Einstieg | P6b |
| Reservierungen, Stammgäste-Wünsche | – | Leben ohne Schalter, Wünsche sind kleine Aufgaben | ✅ | – |
| Restaurant-Check, Tipps, Hilfe | Information | in Ordnung | ✅ Hilfe passt sich der Eingabeart an | P2e |

### Optionen (Einstellungen)
| Option | Problem | Maßnahme |
|---|---|---|
| Musik, Ton, Vorlesen, Grafik, Tipps | Einstellungen, keine Spielentscheidung | ✅ wandern ins Spielmenü (P2f) |
| Aufräum-Stil | Spielmechanik als Einstellung versteckt | ✂️ streichen (P0c) |

## 3. Umsetzungsreihenfolge

1. **P0b-1 Kündigungen:** Vorwarnung, Gespräch, Bericht. Inklusive Abfindung beim Entlassen.
2. **P0b-2 Level-1-Platz:**
   - Startlokal so bemessen, dass 5 Tische inklusive Küche und etwas Deko passen; Platz-Test im Balancing.
   - „Umzug“-Hinweise nur, wenn er erreichbar ist, mit Restweg.
   - Hinterzimmer als Zwischenschritt aus dem umgebauten Nebengeschäft.
3. **P0b-3 Terrasse und Biergarten in Stufen.**
4. **P0b-4 Theke raus:** Küchenpass fest an der Küche.
5. **P0b-5/6 Auslastung sichtbar.**
6. **P0b-7 Wochen-Schichtplan:** inklusive automatischer Pausen.
7. **P0c Audit-Rest, ein PR pro Block:**
   - **Kasse und Werbung:** Kartenzahlung als Ereignis, Werbe- und Aktionswirkung im Bericht, Trinkgeld-Anlass.
   - **Club-Konzepte.**
   - **Kleinkram:** Aufräum-Stil streichen, Herd beim Koch anbieten, Filialen-Tab (nach Nutzerentscheid).

**Spielstände:**
- Jede Formatänderung bekommt eine Migration (`SAVE_VERSION`).
- Was gestrichen wird, wird beim Laden sinnvoll umgewandelt, zum Beispiel:
  - vorhandene Theken → Küchenpass,
  - Einzel-Heizpilze → Terrassenstufe „Gemütlich“,
  - Kartenzahlung an → Terminal-Vertrag.

## 4. Entscheidungen (Nutzer: „alle Freiheiten“)

1. **Filialen:** Der Tab wird ausgeblendet, bis P4 (Konkurrenzkette um Standorte) ihm Bedeutung gibt. Bestehende Filialen in Spielständen laufen weiter und erscheinen weiter im Tagesbericht.
2. **Nebengeschäft:** wird umgebaut zu **„Ladenlokal nebenan“**. Zur Wahl stehen:
   - **Hinterzimmer:** mehr Plätze, Zwischenschritt vor dem Umzug.
   - **Untervermieten:** feste Einnahme, kein Aufwand.
   - **Eigenes Café:** mehr Gewinn, bindet aber eine Kraft aus deinem Team.

   Bestehende Nebengeschäfte gelten als „eigenes Café“. Umgesetzt mit P0b-2.
