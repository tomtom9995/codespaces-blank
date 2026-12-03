import { t } from '../i18n';
import { button, el } from './dom';

export interface SelectionHandlers {
  onSell(): void;
  onMove(): void;
  onRotate(): void;
  onClose(): void;
}

/** Card for the selected object: rotate, move, sell. */
export function mountSelectionPanel(root: HTMLElement, h: SelectionHandlers) {
  const card = el('div', 'sheet select-sheet hidden');
  const title = el('div', 'select-title');
  const info = el('div', 'select-info');
  const close = button('btn round', '✕', h.onClose);
  close.setAttribute('aria-label', t('Schließen'));
  const head = el('div', 'select-row');
  const text = el('div', 'select-text');
  text.append(title, info);
  head.append(text, close);
  const rotate = button('btn', t('↻ Drehen'), h.onRotate);
  const move = button('btn', t('✥ Verschieben'), h.onMove);
  const sell = button('btn bad', t('Verkaufen'), h.onSell);
  const actions = el('div', 'select-actions');
  actions.append(rotate, move, sell);
  const hint = el('div', 'select-hint', t('Tipp: Möbel gedrückt halten und ziehen, um sie zu verschieben.'));
  card.append(head, actions, hint);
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
    setMoving(moving: boolean) {
      hint.textContent = moving
        ? t('Tippe auf den neuen Platz (oder halten & ziehen).')
        : t('Tipp: Möbel gedrückt halten und ziehen, um sie zu verschieben.');
      move.classList.toggle('active', moving);
    },
    hide() {
      card.classList.add('hidden');
      root.classList.remove('has-selection');
    },
  };
}
