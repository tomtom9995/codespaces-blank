import type { DayReport } from '../sim/state';
import { button, el } from './dom';
import { formatMoney, formatSigned } from './format';
import { mountModal } from './sheet';
import { ratingText, stars } from './stars';

export function mountReport(root: HTMLElement, h: { onNextDay(): void; onNewGame(): void }) {
  const modal = mountModal(root);
  const line = (label: string, value: string, cls = '') => {
    const r = el('div', `report-line ${cls}`);
    r.append(el('span', '', label), el('span', '', value));
    return r;
  };
  return {
    showDay(r: DayReport) {
      modal.card.replaceChildren(
        el('div', 'modal-title', `Tagesbericht – Tag ${r.day}`),
        line('Umsatz', formatMoney(r.revenue)),
        line('Wareneinsatz', formatSigned(-r.foodCost)),
        line('Löhne', formatSigned(-r.wages)),
        line('Miete', formatSigned(-r.rent)),
        line('Gewinn', formatSigned(r.profit), r.profit >= 0 ? 'good total' : 'bad total'),
        line('Gäste bedient', String(r.served)),
        line('Gäste verloren', String(r.lost), r.lost > 0 ? 'bad' : ''),
        line('Heute', `${stars(r.dayRating)} ${ratingText(r.dayRating)}`),
        line('Bewertung', `${stars(r.rating)} ${ratingText(r.rating)}`, 'total'),
        line('Kasse', formatMoney(r.cash)),
        button('btn big good wide', 'Nächster Tag ▶', () => {
          modal.close();
          h.onNextDay();
        }),
      );
      modal.open();
    },
    showGameOver(r: DayReport | undefined, days: number) {
      modal.card.replaceChildren(
        el('div', 'modal-title', 'Pleite! 😵'),
        el('p', 'modal-text', 'Drei Tage in Folge mit Verlust – das Restaurant muss schließen.'),
        line('Durchgehalten', `${days} Tage`),
        ...(r ? [line('Letzter Tag', formatSigned(r.profit), 'bad'), line('Kasse', formatMoney(r.cash))] : []),
        button('btn big good wide', 'Neues Spiel', () => {
          modal.close();
          h.onNewGame();
        }),
      );
      modal.open();
    },
    close: () => modal.close(),
  };
}
