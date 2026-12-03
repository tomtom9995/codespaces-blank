import { t } from '../i18n';
import { button, el } from './dom';

export interface SelectionHandlers {
  onSell(): void;
  onMove(): void;
  onRotate(): void;
  onUpgrade(): void;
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
  // Furnishing tier (AS-1): upgrade what is standing, the old piece counts towards it.
  const upgrade = button('btn good wide', '', h.onUpgrade);
  const upgradeNote = el('div', 'select-hint');
  const upRow = el('div', 'select-upgrade');
  upRow.append(upgrade, upgradeNote);
  const hint = el('div', 'select-hint', t('Tipp: Möbel gedrückt halten und ziehen, um sie zu verschieben.'));
  card.append(head, actions, upRow, hint);
  root.appendChild(card);
  return {
    show(t: string, i: string, sellLabel: string | null, up: { label: string; note: string; ok: boolean } | null = null) {
      title.textContent = t;
      info.textContent = i;
      upRow.hidden = up === null;
      if (up) {
        upgrade.textContent = up.label;
        upgrade.disabled = !up.ok;
        upgradeNote.textContent = up.note;
      }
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
