import { t } from '../i18n';
import { getPref, setPref } from '../app/save';
import type { SimState } from '../sim/state';
import { button, el } from './dom';

interface Tip {
  id: string;
  text: string;
  /** Shown once this returns true (and all earlier tips are done). */
  when(sim: SimState): boolean;
  /** Context tip: shown whenever its moment comes, independent of the order. */
  context?: boolean;
}

const TIPS: Tip[] = [
  {
    id: 'welcome',
    text: t('Willkommen! Gäste kommen durch die Tür vorne links. Kellner und Koch arbeiten von selbst – du führst das Restaurant.'),
    when: () => true,
  },
  {
    id: 'camera',
    text: t('Ein Finger verschiebt, zwei Finger zoomen und drehen die Ansicht. Möbel gedrückt halten und ziehen = verschieben.'),
    when: () => true,
  },
  {
    id: 'check',
    text: t('Oben links erscheint, was gerade fehlt. Unter 📊 siehst du alle Bereiche als Leisten – wie Bedürfnisse in einer Lebenssimulation.'),
    when: (s) => s.dayTick > 300 || s.day > 1,
  },
  {
    id: 'icons',
    text: t('Symbole über den Köpfen: ⏳ Tisch, ✋ Bestellung, 🍽 Essen, 💶 Rechnung. Pulsieren heißt: gleich reißt die Geduld.'),
    when: (s) => s.groups.some((g) => g.phase === 'ordering' || g.phase === 'waitingFood'),
  },
  {
    id: 'build',
    text: t('Unter 🔨 stellst du Tisch-Sets und Deko auf. Deko hebt das Ambiente – wichtig für Feinschmecker.'),
    when: (s) => s.dayTick > 900 || s.day > 1,
  },
  {
    id: 'staff',
    text: t('Unter 👥 → Bewerber findest du jeden Tag neue Leute. Ein Empfang macht wartende Gäste geduldiger. Achte auf die Stimmung!'),
    when: (s) => s.dayStats.lost > 0 || s.day > 1,
  },
  {
    id: 'menu',
    text: t('In der Speisekarte 📋 lernst du neue Rezepte, legst Preise fest und wählst die Zutatenqualität.'),
    when: (s) => s.day > 1,
  },
  {
    id: 'marketing',
    text: t('Unter 📣 Marketing schaltest du Werbung und Aktionen wie Happy Hour frei. Mehr Gäste brauchen aber auch mehr Plätze – sonst wächst die Schlange vor der Tür (🚶 oben).'),
    when: (s) => s.day > 1 || s.groups.filter((g) => g.phase === 'waiting').length >= 2,
  },
  {
    id: 'speed',
    text: t('Oben rechts steuerst du das Tempo. Unter 📊 → Ziele findest du Meilensteine. Pleite bist du nach drei Verlusttagen in Folge bei leerer Kasse.'),
    when: (s) => s.day > 1,
  },
  // ---- context tips for the bigger systems (shown when they become relevant)
  {
    id: 'career',
    text: t('Oben auf ★ tippen: „Dein Weg“ zeigt deine Stufe, die drei Ziele für die nächste und deine Fixkosten pro Tag.'),
    when: (s) => s.day >= 2,
    context: true,
  },
  {
    id: 'fixtures',
    text: t('Blasse Möbel mit 🔒 sind Einbauten (Bar, Regale, Aquarium …). Antippen und freischalten – das hebt das Ambiente.'),
    when: (s) => s.day >= 3 && s.objects.some((o) => o.locked),
    context: true,
  },
  {
    id: 'tidy',
    text: t('Viel Platz frei? 🔨 → 🧩 Fläche füllen, dann auf die freie Fläche tippen: Sie wird mit Tischen gefüllt, die Wege bleiben frei.'),
    when: (s) => s.objects.filter((o) => o.type === 'table2' || o.type === 'table4').length >= 4 && s.day >= 2,
    context: true,
  },
  {
    id: 'money',
    text: t('Knapp bei Kasse? Oben auf 💰 tippen: Statistik, Bank-Kredite und Lieferanten-Deals. Lies das Kleingedruckte!'),
    when: (s) => s.cash < 1500 || s.day >= 4,
    context: true,
  },
  {
    id: 'deals',
    text: t('Ein Vertreter war da (💰 → Deals). Geld vom Getränkelieferanten ist zinslos, bindet dich aber an eine Mindestabnahme pro Tag.'),
    when: (s) => s.finance.offers.length > 0,
    context: true,
  },
  {
    id: 'level2',
    text: t('Neue Stufe! Mehr Tische, Terrasse, Ladenlokal nebenan, Bar und Lieferdienst (🏢 → Ausbau) sind jetzt möglich.'),
    when: (s) => s.career.level >= 2,
    context: true,
  },
  {
    id: 'training',
    text: t('Personal antippen → 🎓 Weiterbildung: Ein Fachkurs bringt einen Stern mehr – die Person fehlt aber einen Tag.'),
    when: (s) => s.day >= 5 && s.staff.some((m) => m.skill >= 2),
    context: true,
  },
  {
    id: 'regulars',
    text: t('Ein Stammgast hat einen Wunsch (📊 → Stamm). Erfüllst du ihn, wird er treuer und bringt Freunde mit.'),
    when: (s) => s.regulars.some((r) => r.wish),
    context: true,
  },
  {
    id: 'backroom',
    text: t('Geheimtipp! Der Laden nebenan ist frei (🏢 Ausbau): als Hinterzimmer für mehr Tische, zum Untervermieten oder als eigenes Café.'),
    when: (s) => s.career.level >= 2 && s.premises === 'small' && !s.expansions.annex.kind,
    context: true,
  },
  {
    id: 'move',
    text: t('Stadtgespräch! Unter ★ → „Dein Weg“ kannst du jetzt umziehen – ins Gewölbe in der Altstadt oder in die Halle am Hafen.'),
    when: (s) => s.career.level >= 3 && s.premises === 'small',
    context: true,
  },
];

const PREF = 'tips-done';

/** Sequential, dismissable hints. Progress is remembered per device. */
export function mountTips(root: HTMLElement) {
  const card = el('div', 'tip hidden');
  const text = el('div', 'tip-text');
  const ok = button('btn small', 'OK', () => {
    const tip = current;
    if (!tip) return;
    done.add(tip.id);
    setPref(PREF, [...done].join(','));
    current = null;
    card.classList.add('hidden');
  });
  card.append(el('div', 'tip-icon', '💡'), text, ok);
  root.appendChild(card);
  const done = new Set((getPref(PREF) ?? '').split(',').filter(Boolean));
  let current: Tip | null = null;

  return {
    update(sim: SimState, blocked: boolean) {
      if (blocked) {
        card.classList.add('hidden');
        return;
      }
      if (!current) {
        // The basics in order; context tips whenever their moment has come.
        const basic = TIPS.find((t) => !t.context && !done.has(t.id));
        const next =
          basic && basic.when(sim) ? basic : TIPS.find((t) => t.context && !done.has(t.id) && t.when(sim));
        if (next) {
          current = next;
          text.textContent = next.text;
        }
      }
      card.classList.toggle('hidden', !current);
    },
    reset() {
      done.clear();
      current = null;
      setPref(PREF, '');
    },
  };
}
