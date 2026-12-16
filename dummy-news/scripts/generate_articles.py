#!/usr/bin/env python3
"""Generate 100 deterministic dummy articles for the Dummy News app.

All people, places, companies and events are fictional. Output:
App/DummyNews/Resources/articles.json

Usage: python3 scripts/generate_articles.py
"""
import json
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "App" / "DummyNews" / "Resources" / "articles.json"
CREDITS = ROOT / "App" / "DummyNews" / "Resources" / "Images" / "credits.json"

COUNT = 100
PLUS_COUNT = 30
SEED = 20261216
# Newest article (faz-0001) is published at this time; older ones step back.
BASE_TIME = datetime(2026, 12, 16, 11, 30, tzinfo=timezone(timedelta(hours=1)))

RESSORTS = ["politik", "wirtschaft", "finanzen", "feuilleton", "sport", "gesellschaft", "wissen", "technik"]

AUTHORS = [
    "Lena Hartmann", "Jonas Weber", "Miriam Albrecht", "Felix Brandt", "Sophie Kessler",
    "David Lorenz", "Katharina Vogt", "Tobias Engel", "Clara Busch", "Matthias Roth",
    "Anna Seidel", "Paul Winter", "Julia Krämer", "Simon Ostermann", "Hannah Petersen",
    "Moritz Falk", "Elena Brückner", "Niklas Haag", "Theresa Lindner", "Benedikt Sauer",
]
CITIES = ["Berlin", "Frankfurt", "München", "Hamburg", "Brüssel", "Köln", "Leipzig", "Stuttgart", "Wien", "Zürich"]

# Fictional entities, filled into templates.
POOL = {
    "party": ["Bürgerallianz", "Neue Mitte", "Fortschrittspartei", "Heimatbund", "Grüne Liste"],
    "politician": ["Karin Wendt", "Markus Ebner", "Petra Lohse", "Stefan Rieger", "Ines Hofmeister", "Ralf Duvenbeck"],
    "law": ["Heizungsgesetz", "Rentenpaket", "Wehrdienstreform", "Bürgergeld-Novelle", "Digitalpakt", "Mietpreisbremse"],
    "company": ["Nordwerk AG", "Kessler Logistik", "Helio Energie", "Brandt & Söhne", "Axion Chemie", "Vantara Motors"],
    "bank": ["Rheinbank", "Hanse Kapital", "Mainkredit", "Alpenbank"],
    "asset": ["Gold", "der Dax", "Bitcoin", "Bundesanleihen", "Tech-Aktien", "der Euro"],
    "artist": ["Johanna Pfeiffer", "Viktor Lang", "Marlene Ostrowski", "Elias Fromm", "Ruth Adler"],
    "work": ["„Die stille Stadt“", "„Nachtfahrt“", "„Das Haus am Fluss“", "„Kalter Sommer“", "„Zwölf Briefe“"],
    "club": ["FC Rheinstadt", "SV Nordhafen", "Eintracht Südtal", "TSV Bergheim", "Union Elbufer"],
    "athlete": ["Lukas Brenner", "Mia Schuster", "Jannik Hoff", "Sara Okafor", "Tim Reuter"],
    "topic": ["Einsamkeit", "Vier-Tage-Woche", "Ehrenamt", "Wohnungsnot", "Generation Z", "Pflege"],
    "field": ["Klimaforschung", "Hirnforschung", "Astronomie", "Medizin", "Archäologie", "Meeresbiologie"],
    "tech": ["Künstliche Intelligenz", "Quantencomputer", "Elektroautos", "Smartphones", "Wärmepumpen", "Satelliteninternet"],
    "city": CITIES,
    "num": ["drei", "fünf", "sieben", "zehn", "zwölf", "15", "20"],
    "pct": ["2,4", "3,1", "4,8", "7,5", "12", "18"],
}

# Per ressort: (kicker, title, teaser) templates.
TEMPLATES = {
    "politik": [
        ("{law}", "Koalition einigt sich auf {law}", "Nach wochenlangem Streit legen die Regierungsparteien einen Kompromiss vor. Die Opposition spricht von einem faulen Deal."),
        ("Parteivorsitz", "{politician} kandidiert für den Vorsitz der {party}", "Damit endet eine längere Hängepartie. Die Parteibasis soll im Frühjahr entscheiden."),
        ("Landtagswahl", "{party} legt in Umfragen deutlich zu", "Wenige Wochen vor der Wahl verschieben sich die Kräfteverhältnisse. Was hinter dem Trend steckt."),
        ("Bundestag", "Hitzige Debatte über das {law}", "Im Plenum prallen die Positionen aufeinander. {politician} wirft der Regierung Wortbruch vor."),
        ("EU-Gipfel", "Brüssel ringt um eine gemeinsame Linie", "Die Staats- und Regierungschefs verhandeln bis tief in die Nacht. Ein Durchbruch ist nicht in Sicht."),
        ("Analyse", "Was die Regierung jetzt liefern muss", "Die Erwartungen sind hoch, der Spielraum ist klein. Eine Bestandsaufnahme nach {num} Monaten."),
        ("Interview", "„Wir dürfen die Mitte nicht verlieren“", "{politician} über den Kurs der {party}, alte Fehler und neue Bündnisse."),
    ],
    "wirtschaft": [
        ("Industrie", "{company} streicht {num} Prozent der Stellen", "Der Konzern reagiert auf schwache Aufträge. Gewerkschaften kündigen Widerstand an."),
        ("Konjunktur", "Wirtschaft wächst stärker als erwartet", "Das Plus von {pct} Prozent überrascht Ökonomen. Doch die Risiken bleiben groß."),
        ("Mittelstand", "Wie ein Familienbetrieb aus {city} den Weltmarkt erobert", "Brandt & Söhne fertigt Teile, die in fast jedem Auto stecken. Ein Besuch."),
        ("Energie", "{company} setzt auf Wasserstoff", "Der Versorger investiert Milliarden in neue Anlagen. Kritiker zweifeln an der Rechnung."),
        ("Arbeitsmarkt", "Fachkräftemangel bremst das Handwerk", "Betriebe finden kaum noch Nachwuchs. Ein Meister aus {city} erzählt, was helfen würde."),
        ("Handel", "Innenstädte im Wandel", "Leerstand, Pop-up-Läden, neue Konzepte: Wie {city} seine Fußgängerzone retten will."),
        ("Lohnlücke", "Frauen verdienen {pct} Prozent weniger als Männer", "Die Lücke schließt sich nur langsam. Woran es hakt und was Unternehmen tun können."),
    ],
    "finanzen": [
        ("Geldanlage", "Warum {asset} gerade so gefragt ist", "Anleger suchen Sicherheit und Rendite zugleich. Was Fachleute jetzt raten."),
        ("Börse", "Dax schließt auf Rekordhoch", "Starke Quartalszahlen treiben die Kurse. Analysten warnen vor Übertreibungen."),
        ("Zinsen", "{bank} senkt die Bauzinsen", "Für Immobilienkäufer wird es etwas günstiger. Lohnt sich der Einstieg jetzt?"),
        ("Altersvorsorge", "So sparen Sie mit ETF für die Rente", "Mit kleinen Beträgen zum großen Polster: Eine Schritt-für-Schritt-Anleitung."),
        ("Steuern", "Diese {num} Fristen sollten Sie kennen", "Wer rechtzeitig handelt, spart bares Geld. Ein Überblick zum Jahresende."),
        ("Banken", "{bank} will digitaler werden", "Filialen schließen, Apps übernehmen. Was Kunden jetzt wissen müssen."),
    ],
    "feuilleton": [
        ("Literatur", "{artist} gewinnt den Buchpreis", "Der Roman {work} überzeugt die Jury. Eine Würdigung."),
        ("Kino", "{work}: Ein leiser Film, der lange nachhallt", "Die Regisseurin erzählt von Verlust und Neuanfang. Unsere Kritik."),
        ("Theater", "Ein Abend voller Wut und Zärtlichkeit", "Am Schauspielhaus {city} feiert {work} Premiere. Das Publikum jubelt."),
        ("Kunst", "Die Wiederentdeckung von {artist}", "Eine große Ausstellung zeigt das Werk der lange vergessenen Malerin."),
        ("Musik", "Wie klingt die Stadt der Zukunft?", "Ein Festival in {city} sucht Antworten zwischen Klassik und Elektro."),
        ("Ideen zu Weihnachten", "Die schönsten Bücher des Jahres", "Für Leseratten, Neugierige und Menschen, die gerne Schönes vor Augen haben."),
    ],
    "sport": [
        ("Bundesliga", "{club} gewinnt das Spitzenspiel", "Ein später Treffer entscheidet die Partie. Der Trainer lobt die Moral seiner Mannschaft."),
        ("Transfer", "{athlete} wechselt zu {club}", "Der Verein verpflichtet seinen Wunschspieler. Die Ablöse ist beachtlich."),
        ("Wintersport", "{athlete} siegt beim Weltcup", "Mit einer starken zweiten Runde holt die Deutsche ihren ersten Saisonsieg."),
        ("Analyse", "Warum {club} plötzlich so stark ist", "Neue Taktik, neue Spieler, neue Ruhe: Eine Spurensuche."),
        ("Leichtathletik", "Deutscher Rekord über 400 Meter", "{athlete} läuft in eine neue Dimension. Die Konkurrenz staunt."),
        ("Kommentar", "Der Fußball braucht mehr Mut", "Die Liga verwaltet sich selbst. Dabei liegen die Ideen längst auf dem Tisch."),
    ],
    "gesellschaft": [
        ("{topic}", "Wenn die Nachbarn die Familie ersetzen", "In {city} hat sich ein ungewöhnliches Wohnprojekt gegründet. Ein Besuch."),
        ("Porträt", "Die Frau, die {num} Jahre lang Briefe schrieb", "Sie hat nie aufgegeben. Die Geschichte einer stillen Heldin."),
        ("{topic}", "Was junge Menschen wirklich wollen", "Eine neue Studie räumt mit Klischees auf. Die Ergebnisse überraschen."),
        ("Verkehr", "Mehr Radwege, weniger Parkplätze", "{city} baut seine Innenstadt um. Nicht alle sind begeistert."),
        ("Familie", "Wie viel Bildschirmzeit ist gesund?", "Eltern sind verunsichert. Was Fachleute raten und was die Forschung sagt."),
        ("Reportage", "Eine Nacht in der Notaufnahme", "Zwischen Routine und Ausnahmezustand: Unterwegs mit dem Team einer Klinik in {city}."),
    ],
    "wissen": [
        ("{field}", "Forscher entdecken unbekannten Mechanismus", "Ein Team aus {city} beschreibt, wie Zellen sich selbst reparieren. Die Fachwelt horcht auf."),
        ("{field}", "Was Eisbohrkerne über unsere Zukunft verraten", "Tief im Eis sind Jahrtausende Klimageschichte gespeichert. Eine Expedition."),
        ("Astronomie", "Neuer Planet in der bewohnbaren Zone", "Nur {num} Lichtjahre entfernt kreist eine Welt, die der Erde ähneln könnte."),
        ("Gesundheit", "Wie Schlaf das Gedächtnis stärkt", "Neue Studien zeigen, was nachts im Gehirn passiert. Und was das für den Alltag heißt."),
        ("Archäologie", "Römisches Lager bei {city} freigelegt", "Bauarbeiter stoßen auf Mauerreste. Die Funde sind älter als gedacht."),
        ("Mathematik und KI", "Maschine löst jahrzehntealtes Rätsel", "Ein Algorithmus findet einen Beweis, an dem Generationen scheiterten. Was bedeutet das?"),
    ],
    "technik": [
        ("{tech}", "{tech}: Der große Praxistest", "Wir haben {num} Modelle ausprobiert. Nur wenige überzeugen wirklich."),
        ("Digitalisierung", "Behörden sollen schneller werden", "Ein neues Portal verspricht Anträge in Minuten. Der Start in {city} holpert."),
        ("Mobilität", "{company} zeigt sein erstes autonomes Auto", "Auf der Teststrecke fährt der Wagen fehlerfrei. Bis zur Straße ist es noch weit."),
        ("Datenschutz", "Was Apps über uns wissen", "Eine Untersuchung zeigt, wie viele Daten im Hintergrund fließen. Und wie man sich schützt."),
        ("Ratgeber", "So finden Sie den richtigen Router", "Schnelles Internet beginnt zu Hause. Worauf es beim Kauf ankommt."),
        ("{tech}", "Wie {tech} unseren Alltag verändern", "Vom Büro bis ins Wohnzimmer: Eine Bestandsaufnahme mit Ausblick."),
    ],
}

# Generic sentences for article bodies; {city}, {num} etc. are filled in.
BODY_SENTENCES = [
    "Die Entwicklung kommt für viele Beobachter nicht überraschend.",
    "Schon seit Monaten hatten sich die Anzeichen gemehrt.",
    "In {city} verfolgt man die Lage mit großem Interesse.",
    "Fachleute mahnen zur Geduld, denn belastbare Zahlen liegen erst in einigen Wochen vor.",
    "Die Reaktionen fallen gemischt aus.",
    "Während die einen von einem wichtigen Signal sprechen, sehen andere vor allem offene Fragen.",
    "Entscheidend wird sein, wie die nächsten Schritte aussehen.",
    "Ein Sprecher wollte sich auf Anfrage nicht äußern.",
    "Hinter den Kulissen wird bereits über Alternativen gesprochen.",
    "Die Zahlen sprechen eine deutliche Sprache: In den vergangenen {num} Jahren hat sich vieles verändert.",
    "Wer genauer hinschaut, erkennt ein komplexes Bild.",
    "Dabei geht es um mehr als um Details.",
    "Viele Betroffene fühlen sich mit ihren Sorgen allein gelassen.",
    "Andere wiederum sehen in der neuen Lage eine Chance.",
    "Ob der eingeschlagene Weg trägt, muss sich erst zeigen.",
    "Die Debatte dürfte in den kommenden Wochen weiter an Fahrt aufnehmen.",
    "Klar ist schon jetzt: Einfache Antworten gibt es nicht.",
    "Ein Blick zurück hilft, die heutige Situation einzuordnen.",
    "Damals war die Ausgangslage eine völlig andere.",
    "Heute stehen die Beteiligten vor neuen Herausforderungen.",
    "Mehrere Studien kommen zu ähnlichen Ergebnissen.",
    "Allerdings unterscheiden sich die Annahmen im Detail erheblich.",
    "Kritiker bemängeln vor allem die fehlende Transparenz.",
    "Befürworter verweisen dagegen auf erste Erfolge.",
    "Auch international wird die Entwicklung aufmerksam beobachtet.",
    "In Nachbarländern gibt es bereits vergleichbare Ansätze.",
    "Die Erfahrungen dort sind allerdings gemischt.",
    "Am Ende wird es auf die Umsetzung ankommen.",
    "Bis dahin bleibt vieles offen.",
    "Eine Entscheidung wird für das kommende Frühjahr erwartet.",
]

# Used when a ressort template would repeat an existing title.
GENERIC = [
    ("Hintergrund", "Was hinter dem Streit in {city} steckt", "Seit Wochen wird gestritten. Wir erklären, worum es geht und wie es weitergeht."),
    ("Fragen und Antworten", "{num} Fragen zur Lage in {city}", "Was bekannt ist, was nicht und was jetzt passiert: Ein Überblick."),
    ("Kommentar", "Warum {city} jetzt handeln muss", "Abwarten ist keine Strategie. Ein Plädoyer für mehr Entschlossenheit."),
    ("Report", "Ein Jahr danach: Ein Besuch in {city}", "Damals war die Aufregung groß. Was ist von den Versprechen geblieben?"),
    ("Zahl des Tages", "{pct} Prozent: Eine Zahl sorgt für Aufsehen", "Neue Daten zeigen eine überraschende Entwicklung. Was sie bedeutet."),
]

LIVEBLOG = (
    "Liveblog",
    "Gipfel in {city}: Verhandlungen gehen in die Verlängerung",
    "Delegationen ringen um Abschlusserklärung +++ {politician}: „Wir sind nah dran“ +++ alle Neuigkeiten im Liveblog",
)

CAPTIONS = [
    "Symbolbild", "Blick auf {city}", "Szene am Rande der Veranstaltung", "Archivaufnahme",
    "Die Lage vor Ort", "Ein Moment der Ruhe", "Impressionen aus {city}",
]

TAGS = {
    "politik": ["Bundesregierung", "Parteien", "Wahlen", "EU"],
    "wirtschaft": ["Unternehmen", "Konjunktur", "Arbeitsmarkt", "Energie"],
    "finanzen": ["Geldanlage", "Börse", "Zinsen", "Altersvorsorge"],
    "feuilleton": ["Literatur", "Kino", "Theater", "Kunst", "Musik"],
    "sport": ["Fußball", "Bundesliga", "Wintersport", "Leichtathletik"],
    "gesellschaft": ["Familie", "Wohnen", "Verkehr", "Porträt"],
    "wissen": ["Forschung", "Gesundheit", "Klima", "Weltraum"],
    "technik": ["Digitales", "Mobilität", "Datenschutz", "Ratgeber"],
}


def fill(text: str, rng: random.Random, fixed: dict) -> str:
    """Replace {key} placeholders; keys in `fixed` stay consistent within an article."""
    out = text
    for key, values in POOL.items():
        token = "{" + key + "}"
        while token in out:
            if key not in fixed:
                fixed[key] = rng.choice(values)
            out = out.replace(token, fixed[key], 1)
    return out


def paragraphs(rng: random.Random, fixed: dict, count: int) -> list[str]:
    result = []
    for _ in range(count):
        sentences = rng.sample(BODY_SENTENCES, rng.randint(3, 5))
        result.append(" ".join(fill(s, rng, fixed) for s in sentences))
    return result


def main() -> None:
    rng = random.Random(SEED)
    credits = {}
    if CREDITS.exists():
        credits = {c["imageName"]: c for c in json.loads(CREDITS.read_text())}

    # Balanced ressort assignment (12-13 each), shuffled deterministically.
    ressorts = [RESSORTS[i % len(RESSORTS)] for i in range(COUNT)]
    rng.shuffle(ressorts)
    plus_ids = set(rng.sample(range(1, COUNT + 1), PLUS_COUNT))
    liveblog_ids = {3, 41}
    template_index = {r: 0 for r in RESSORTS}
    used_titles: set[str] = set()

    articles = []
    published = BASE_TIME
    for n in range(1, COUNT + 1):
        article_id = f"faz-{n:04d}"
        ressort = ressorts[n - 1]
        fixed: dict = {}
        if n in liveblog_ids:
            kicker, title, teaser = LIVEBLOG
            ressort = "politik"
        else:
            templates = TEMPLATES[ressort]
            kicker, title, teaser = templates[template_index[ressort] % len(templates)]
            template_index[ressort] += 1
        kicker_t, title_t, teaser_t = kicker, title, teaser
        kicker, title, teaser = (fill(t, rng, fixed) for t in (kicker, title, teaser))
        attempts = 0
        while title in used_titles:
            # Retry with fresh placeholder values, then fall back to generic templates.
            fixed = {}
            source = (kicker_t, title_t, teaser_t) if attempts < 10 else rng.choice(GENERIC)
            kicker, title, teaser = (fill(t, rng, fixed) for t in source)
            attempts += 1
        used_titles.add(title)

        body = paragraphs(rng, fixed, rng.randint(12, 16))
        lead = teaser
        words = sum(len(p.split()) for p in body) + len(lead.split())
        authors = rng.sample(AUTHORS, 1 if rng.random() < 0.8 else rng.randint(2, 3))
        credit = credits.get(article_id, {})

        articles.append({
            "id": article_id,
            "title": title,
            "teaser": teaser,
            "kicker": kicker,
            "lead": lead,
            "body": body,
            "ressort": ressort,
            "author": ", ".join(authors),
            "authorLocation": rng.choice(CITIES),
            "publishedAt": published.isoformat(),
            "imageName": article_id,
            "imageCaption": fill(rng.choice(CAPTIONS), rng, fixed),
            "imageCredit": f"{credit['author']} / Unsplash" if credit.get("author") else "Unsplash",
            "isPlus": n in plus_ids,
            "isLiveblog": n in liveblog_ids,
            "readingTimeMinutes": max(1, round(words / 200)),
            "tags": sorted(rng.sample(TAGS[ressort], 2)),
        })
        published -= timedelta(minutes=rng.randint(15, 70))

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(articles, indent=2, ensure_ascii=False) + "\n")
    plus = sum(a["isPlus"] for a in articles)
    print(f"wrote {len(articles)} articles ({plus} Plus) to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
