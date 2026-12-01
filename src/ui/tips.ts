import { getPref, setPref } from '../app/save';
import type { SimState } from '../sim/state';
import { button, el } from './dom';

interface Tip {
  id: string;
  text: string;
  /** Shown once this returns true (and all earlier tips are done). */
  when(sim: SimState): boolean;
}

const TIPS: Tip[] = [
  {
    id: 'welcome',
    text: 'Willkommen! Gäste kommen durch die Tür vorne links. Kellner und Koch arbeiten von selbst – du führst das Restaurant.',
    when: () => true,
  },
  {
    id: 'camera',
    text: 'Ein Finger verschiebt, zwei Finger zoomen und drehen die Ansicht. Möbel gedrückt halten und ziehen = verschieben.',
    when: () => true,
  },
  {
    id: 'check',
    text: 'Oben links erscheint, was gerade fehlt. Unter 📊 siehst du alle Bereiche als Leisten – wie Bedürfnisse in einer Lebenssimulation.',
    when: (s) => s.dayTick > 300 || s.day > 1,
  },
  {
    id: 'icons',
    text: 'Symbole über den Köpfen: ⏳ Tisch, ✋ Bestellung, 🍽️ Essen, 💶 Rechnung. Pulsieren heißt: gleich reißt die Geduld.',
    when: (s) => s.groups.some((g) => g.phase === 'ordering' || g.phase === 'waitingFood'),
  },
  {
    id: 'build',
    text: 'Unter 🔨 stellst du Tische, Stühle und Deko auf. Deko hebt das Ambiente – wichtig für Feinschmecker.',
    when: (s) => s.dayTick > 900 || s.day > 1,
  },
  {
    id: 'staff',
    text: 'Unter 👥 → Bewerber findest du jeden Tag neue Leute. Ein Empfang macht wartende Gäste geduldiger. Achte auf die Stimmung!',
    when: (s) => s.dayStats.lost > 0 || s.day > 1,
  },
  {
    id: 'menu',
    text: 'In der Speisekarte 📋 lernst du neue Rezepte, legst Preise fest und wählst die Zutatenqualität.',
    when: (s) => s.day > 1,
  },
  {
    id: 'marketing',
    text: 'Unter 📣 Marketing schaltest du Werbung und Aktionen wie Happy Hour frei. Mehr Gäste brauchen aber auch mehr Plätze – sonst wächst die Schlange vor der Tür (🚶 oben).',
    when: (s) => s.day > 1 || s.groups.filter((g) => g.phase === 'waiting').length >= 2,
  },
  {
    id: 'speed',
    text: 'Oben rechts steuerst du das Tempo. Unter 📊 → Ziele findest du Meilensteine. Nach drei Verlusttagen in Folge ist Schluss!',
    when: (s) => s.day > 1,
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
        const next = TIPS.find((t) => !done.has(t.id));
        if (next && next.when(sim)) {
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
