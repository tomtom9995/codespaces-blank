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
    text: 'Willkommen! Gäste kommen durch die Tür vorne links. Kellner und Koch arbeiten von selbst – du kümmerst dich ums Restaurant.',
    when: () => true,
  },
  {
    id: 'camera',
    text: 'Mit einem Finger verschieben, mit zwei Fingern zoomen. Tippe Möbel an, um sie zu verkaufen.',
    when: () => true,
  },
  {
    id: 'build',
    text: 'Unter 🔨 Bauen stellst du Tische und Stühle auf. Ein Stuhl zählt nur, wenn er direkt neben einem Tisch steht.',
    when: (s) => s.dayTick > 300 || s.day > 1,
  },
  {
    id: 'icons',
    text: 'Symbole über den Köpfen zeigen, worauf Gäste warten: ⏳ Tisch, ✋ Bestellung, 🍽️ Essen, 💶 Rechnung. Pulsieren heißt: gleich reißt die Geduld.',
    when: (s) => s.groups.some((g) => g.phase === 'ordering' || g.phase === 'waitingFood'),
  },
  {
    id: 'staff',
    text: 'Gäste gehen verärgert? Stelle unter 👥 mehr Kellner oder Köche ein – das kostet aber Lohn.',
    when: (s) => s.dayStats.lost > 0 || s.day > 1,
  },
  {
    id: 'menu',
    text: 'In der Speisekarte 📋 legst du die Preise fest. Zu teuer verärgert Gäste und senkt die Bewertung ★.',
    when: (s) => s.day > 1,
  },
  {
    id: 'speed',
    text: 'Oben rechts steuerst du das Tempo: ⏸ Pause, 1×, 2× oder 4×. Nach drei Verlusttagen in Folge ist Schluss!',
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
