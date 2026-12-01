import { priceFactor } from '../sim/menu';
import type { SimState } from '../sim/state';
import { button, el } from './dom';
import { formatMoney, formatMoneyExact } from './format';
import { mountSheet } from './sheet';

export function mountMenuPanel(root: HTMLElement, onPrice: (dish: string, price: number) => void) {
  const sheet = mountSheet(root, '📋 Speisekarte');
  let lastKey = '';
  const render = (sim: SimState) => {
    const key = sim.menu.map((d) => d.price).join(',');
    if (key === lastKey) return;
    lastKey = key;
    sheet.body.replaceChildren();
    for (const d of sim.menu) {
      const row = el('div', 'row dish-row');
      const main = el('div', 'row-main');
      const f = priceFactor(d);
      const mood = f > 1.25 ? 'Zu teuer' : f > 1.05 ? 'Etwas teuer' : f < 0.85 ? 'Sehr günstig' : 'Fair';
      const sub = el('div', 'row-sub', `Fair ${formatMoney(d.basePrice)} · Einsatz ${formatMoneyExact(d.cost)} · ${mood}`);
      sub.dataset.mood = f > 1.25 ? 'bad' : f > 1.05 ? 'warn' : 'ok';
      main.append(el('div', 'row-title', `${d.icon} ${d.name}`), sub);
      const minus = button('btn round small-round', '−', () => onPrice(d.id, d.price - 1));
      const plus = button('btn round small-round', '+', () => onPrice(d.id, d.price + 1));
      minus.setAttribute('aria-label', `${d.name} billiger`);
      plus.setAttribute('aria-label', `${d.name} teurer`);
      const price = el('div', 'price', formatMoney(d.price));
      row.append(main, minus, price, plus);
      sheet.body.append(row);
    }
    sheet.body.append(el('div', 'panel-foot', 'Zu hohe Preise senken die Zufriedenheit – und damit die Bewertung.'));
  };
  return {
    open(sim: SimState) {
      lastKey = '';
      render(sim);
      sheet.open();
    },
    refresh(sim: SimState) {
      if (sheet.isOpen) render(sim);
    },
    close: () => sheet.close(),
  };
}
