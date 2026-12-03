import { t } from '../i18n';
import { BRANCH } from '../sim/branches';
import { LEVELS } from '../sim/career';
import { SPECIAL } from '../sim/special';
import { el } from './dom';
import type { InputMode } from '../input/keys';
import { formatMoney } from './format';
import { mountSheet } from './sheet';

/** One topic: a title and a few short paragraphs. */
type Topic = [string, string[]];

/** Controls for the device in use first; the other way is mentioned briefly. */
export function controls(mode: InputMode): Topic {
  const touch = [
    t('Ein Finger ziehen: Ansicht verschieben. Zwei Finger: zoomen und drehen.'),
    t('Tippen: Gast, Mitarbeiter oder Möbel auswählen. Gedrückt halten und ziehen: Möbel verschieben (im Bau-Modus).'),
  ];
  const mouse = [
    t('Maus: Mit links ziehen verschiebt die Ansicht, das Mausrad zoomt, mit rechts ziehen dreht. Klick wählt aus.'),
    t('Tastatur: W A S D oder Pfeiltasten verschieben, Q und E drehen, + und − zoomen. Leertaste pausiert, 1, 2 und 3 stellen das Tempo ein.'),
    t('Kürzel: B Bauen, P Personal, K Speisekarte, M Marketing, O Betrieb, C Check, F Finanzen, H Hilfe. Esc schließt das Fenster oder beendet den Bau-Modus.'),
  ];
  return mode === 'mouse'
    ? [t('🖱 Steuerung'), [...mouse, t('Mit Touchscreen: ziehen, mit zwei Fingern zoomen, tippen.')]]
    : [t('👆 Steuerung'), [...touch, t('Mit Maus und Tastatur geht es auch: Kürzel stehen hier, sobald du sie benutzt.')]];
}

function topics(): Topic[] {
  const levels = LEVELS.map((l) => `${l.icon} ${l.name}${Number.isFinite(l.maxTables) ? t(' (bis {maxTables} Tische)', { maxTables: l.maxTables }) : ''}`).join(' → ');
  return [
    [
      t('🎯 Worum geht es?'),
      [
        t('Du führst ein Restaurant – vom kleinen Lokal bis zur Institution der Stadt. Das Ziel: zufriedene Gäste, schwarze Zahlen und die nächste Karrierestufe.'),
        t('Die Stufen: {levels}. Welche drei Ziele dich zur nächsten Stufe bringen, siehst du, wenn du oben die Bewertung (★) antippst – dort öffnet sich „🎯 Dein Weg“.', { levels }),
        t('Pleite bist du nach drei Verlusttagen in Folge mit leerer Kasse – oder wenn die Bank den Dispo kündigt.'),
      ],
    ],
    [
      t('💰 Geld & Kosten'),
      [
        t('Jeden Tag kosten Löhne, Miete und Werbung Geld – auch ohne Gäste. In „🎯 Dein Weg“ (★ oben antippen) steht unter „Fixkosten pro Tag“, wie viele Gäste du täglich brauchst, um sie zu decken.'),
        t('Wer zu schnell ausbaut, wird von den Fixkosten gefressen. Erst wenn die Tage zuverlässig Gewinn bringen, lohnt sich der nächste Tisch, Koch oder Ausbau.'),
        t('Knapp bei Kasse? Unter 💰 gibt es Kredite und Lieferanten-Deals – beides kostet auf Dauer mehr, als es bringt.'),
      ],
    ],
    [
      t('🙂 Gäste & Bewertung'),
      [
        t('Gäste achten auf Service (Wartezeit), Essen, Preis, Ambiente und Auswahl. Die Sterne bilden sich langsam aus vielen Tagen.'),
        t('Der 📊 Restaurant-Check zeigt, welches Bedürfnis gerade am meisten fehlt – das ist meist der schnellste Hebel.'),
        t('Stammgäste kommen öfter, je treuer sie sind. Erfüllte Wünsche machen sie treuer.'),
      ],
    ],
    [
      t('👥 Personal'),
      [
        t('Kellner nehmen Bestellungen auf und bringen das Essen, Köche kochen – ein Koch pro Herd. Faustregel: ein Kellner und ein Koch pro drei Tische.'),
        t('Schlechte Laune kostet Tempo und irgendwann kündigen Leute. Pausen, Gehaltserhöhungen und Trinkgeld helfen.'),
        t('Über die Bildungspyramide (Mitarbeiter antippen) werden Leute besser: Basis → Fach → Meister.'),
      ],
    ],
    [
      t('🔨 Bauen & Platz'),
      [
        t('Tische kommen immer als Set mit Stühlen. Gäste und Personal brauchen Wege – jeder Stuhl muss erreichbar sein, sonst wird er rot markiert.'),
        t('Zu eng? Im Bau-Modus räumt 🧹 „Aufräumen“ die Möbel automatisch platzsparend in Reihen.'),
        t('Ausgegraute Einrichtung (Bar, Brunnen, Regale) steht schon da und wird gegen Geld freigeschaltet. Das kleine Lokal vom Start kannst du später gegen ein größeres tauschen (Umzug unter „🎯 Dein Weg“).'),
      ],
    ],
    [
      t('📋 Speisekarte'),
      [
        t('Preise über dem fairen Preis schrecken ab, darunter verschenkst du Marge. „Fair“ steht unter jedem Gericht.'),
        t('Das ⭐ Tagesgericht ist {price} % günstiger, wird viel öfter bestellt und lockt ein paar Tage lang mehr Gäste – danach lohnt sich ein Wechsel.', { price: Math.round((1 - SPECIAL.price) * 100) }),
        t('Neue Rezepte bringen Auswahl, schwierige brauchen gute Köche. Bessere Zutaten heben die Qualität, kosten aber mehr Einsatz.'),
      ],
    ],
    [
      t('🏢 Ausbau & Laden nebenan'),
      [
        t('Mit den Stufen öffnen sich Terrasse, Ladenlokal nebenan, Biergarten, Keller-Club und Lieferdienst (🏢 Betrieb → Ausbau). Draußen sitzt man nur bei gutem Wetter.'),
        t('Ladenlokal nebenan (ab Stufe 2): als Hinterzimmer mehr Platz für Tische (nur im kleinen Lokal), untervermietet eine feste Tageseinnahme oder als eigenes Café mehr Gewinn – dafür arbeitet eine Person aus deinem Team dort statt im Restaurant.'),
        t('Ab Stufe {minLevel} kannst du Filialen eröffnen ({cost}). Eine Filialleitung führt sie (solide ab {managerWage} am Tag oder erfahren und teurer, dafür mit mehr Gästen); du kannst jederzeit selbst übernehmen.', { minLevel: BRANCH.minLevel, cost: formatMoney(BRANCH.cost), managerWage: formatMoney(BRANCH.managerWage) }),
      ],
    ],
    [
      t('📰 Ereignisse'),
      [
        t('Morgens oder zu bestimmten Uhrzeiten passieren Dinge: Lieferanten, Konkurrenz, Presse, Feste. Jede Entscheidung hat Folgen – aktive Effekte und die Chronik stehen im 📊 Restaurant-Check.'),
      ],
    ],
    [
      t('💾 Spielstand'),
      [
        t('Gespeichert wird nach jedem Tag und beim Verlassen automatisch. Unter ☰ Optionen kannst du den Stand als Code kopieren (Backup, anderes Gerät) und wieder laden.'),
      ],
    ],
  ];
}

/** „Wie funktioniert …?“ – short explanations, opened from Options and the career panel. */
export function mountHelpPanel(root: HTMLElement) {
  const sheet = mountSheet(root, t('❓ Wie funktioniert …?'));
  let built = false;
  let mode: InputMode = 'touch';
  return {
    /** Touch or mouse/keyboard: the controls topic follows the device in use. */
    setMode(m: InputMode) {
      if (m === mode) return;
      mode = m;
      built = false;
    },
    open(topic = 0) {
      if (!built) {
        built = true;
        sheet.body.replaceChildren();
        [...topics(), controls(mode)].forEach(([title, paras], i) => {
          const d = el('details', 'help-topic');
          d.append(el('summary', '', title), ...paras.map((p) => el('p', '', p)));
          if (i === topic) d.open = true;
          sheet.body.append(d);
        });
      }
      sheet.open();
    },
  };
}
