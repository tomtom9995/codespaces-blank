import { COMPLAINT_LABELS } from '../sim/feedback';
import type { DayReport } from '../sim/state';
import { button, el } from './dom';
import { formatMoney, formatSigned } from './format';
import { mountModal } from './sheet';
import { ratingText, stars } from './stars';

function complaintLines(r: DayReport): HTMLElement[] {
  const top = Object.entries(r.complaints)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const out: HTMLElement[] = [
    el('div', 'report-sub', `Gästestimmen: ${r.praise} × Lob · Trinkgeld gesamt ${formatMoney(r.tips)}`),
  ];
  if (top.length > 0) {
    out.push(
      el(
        'div',
        'report-sub bad',
        `Häufigste Beschwerden: ${top.map(([k, n]) => `${COMPLAINT_LABELS[k as keyof typeof COMPLAINT_LABELS] ?? k} (${n})`).join(', ')}`,
      ),
    );
  }
  return out;
}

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
        ...(r.tipsHouse > 0 ? [line('Trinkgeld (Haus)', formatSigned(r.tipsHouse))] : []),
        ...(r.annex !== 0 ? [line('Nebengeschäft', formatSigned(r.annex))] : []),
        ...(r.club !== 0 ? [line(`Keller-Club (${r.clubGuests} Gäste)`, formatSigned(r.club))] : []),
        line('Wareneinsatz', formatSigned(-r.foodCost)),
        line('Löhne', formatSigned(-r.wages)),
        line('Miete', formatSigned(-r.rent)),
        ...(r.marketing > 0 ? [line('Werbung', formatSigned(-r.marketing))] : []),
        ...(r.cardFees > 0 ? [line('Kartenzahlung', formatSigned(-r.cardFees))] : []),
        ...(r.story !== 0 ? [line('Sonstiges (Kredit, Aktionen)', formatSigned(r.story))] : []),
        line('Gewinn', formatSigned(r.profit), r.profit >= 0 ? 'good total' : 'bad total'),
        line('Gäste bedient', String(r.served)),
        line('Gäste verloren', String(r.lost), r.lost > 0 ? 'bad' : ''),
        line('Heute', `${stars(r.dayRating)} ${ratingText(r.dayRating)}`),
        line('Bewertung', `${stars(r.rating)} ${ratingText(r.rating)}`, 'total'),
        line('Kasse', formatMoney(r.cash)),
        ...complaintLines(r),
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
