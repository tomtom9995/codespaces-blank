import { button, el } from './dom';

/** Small card for the selected object with a sell button. */
export function mountSelectionPanel(root: HTMLElement, onSell: () => void, onClose: () => void) {
  const card = el('div', 'sheet select-sheet hidden');
  const title = el('div', 'select-title');
  const info = el('div', 'select-info');
  const sell = button('btn bad', 'Verkaufen', onSell);
  const close = button('btn round', '✕', onClose);
  close.setAttribute('aria-label', 'Schließen');
  const row = el('div', 'select-row');
  const text = el('div', 'select-text');
  text.append(title, info);
  row.append(text, sell, close);
  card.append(row);
  root.appendChild(card);
  return {
    show(t: string, i: string, sellLabel: string | null) {
      title.textContent = t;
      info.textContent = i;
      sell.hidden = sellLabel === null;
      if (sellLabel) sell.textContent = sellLabel;
      card.classList.remove('hidden');
      root.classList.add('has-selection');
    },
    hide() {
      card.classList.add('hidden');
      root.classList.remove('has-selection');
    },
  };
}
