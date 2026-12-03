import { t } from '../i18n';
import { EVENTS, pendingText } from '../sim/story';
import type { SimState } from '../sim/state';
import { button, el } from './dom';
import { formatMoney } from './format';
import { mountModal } from './sheet';

/** Plague-Inc-style decision cards: kicker, headline, text and choices. */
export function mountStoryModal(root: HTMLElement, onDecide: (option: number) => boolean, speak: (text: string) => void = () => {}) {
  const modal = mountModal(root);
  modal.card.classList.add('story-card');
  let shownFor = '';

  const showOutcome = (sim: SimState) => {
    const o = sim.story.outcome;
    sim.story.outcome = null;
    if (!o || !o.text) {
      modal.close();
      return;
    }
    speak(`${o.title}. ${o.text}`);
    modal.card.replaceChildren(
      el('div', 'story-kicker', t('Ergebnis')),
      el('div', 'story-title', o.title),
      el('p', 'story-text', o.text),
      button('btn big good wide', t('Weiter'), () => modal.close()),
    );
  };

  return {
    /** Shows the pending event if there is one (idempotent). */
    sync(sim: SimState) {
      const id = sim.story.pending;
      if (!id) {
        shownFor = '';
        return;
      }
      if (id === shownFor) return;
      shownFor = id;
      const ev = EVENTS[id];
      if (!ev) return;
      const text = pendingText(sim);
      const opts = ev.options(sim);
      const head = el('div', 'story-head');
      head.append(el('div', 'story-icon', ev.icon), el('div', 'story-kicker', ev.kicker));
      const list = el('div', 'story-options');
      opts.forEach((o, i) => {
        const b = button('story-option', '', () => {
          if (onDecide(i)) {
            shownFor = '';
            showOutcome(sim);
          }
        });
        b.append(el('div', 'story-option-label', o.label));
        if (o.hint) b.append(el('div', 'story-option-hint', o.hint));
        if (o.cost && sim.cash < o.cost) {
          b.disabled = true;
          b.append(el('div', 'story-option-hint bad', t('Dafür fehlen {cost}', { cost: formatMoney(o.cost - sim.cash) })));
        }
        list.append(b);
      });
      modal.card.replaceChildren(head, el('div', 'story-title', ev.title), el('p', 'story-text', text), list);
      speak(`${ev.kicker}. ${ev.title}. ${text}`);
      modal.open();
    },
  };
}
