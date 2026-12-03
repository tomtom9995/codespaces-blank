import { t } from '../i18n';
import { button, el } from './dom';
import { mountModal } from './sheet';

export interface PauseMenuHandlers {
  /** Opened: stop the clock. */
  onPause(): void;
  /** Closed with „Weiter“: run again. */
  onResume(): void;
  onOptions(): void;
  onHelp(): void;
  onMainMenu(): void;
}

/** Pause menu (P2f): ⚙ or Esc. The game stands still while it is open. */
export function mountPauseMenu(root: HTMLElement, h: PauseMenuHandlers) {
  const modal = mountModal(root);
  let open = false;
  const close = (then?: () => void) => {
    if (!open) return;
    open = false;
    modal.close();
    h.onResume();
    then?.();
  };
  const head = el('div', 'pause-head');
  const x = button('btn round', '✕', () => close());
  x.setAttribute('aria-label', t('Schließen'));
  head.append(el('div', 'modal-title', t('⏸ Pause')), x);
  modal.card.classList.add('pause-card');
  modal.card.append(
    head,
    button('btn big good wide', t('▶ Weiter'), () => close()),
    button('btn wide', t('☰ Optionen'), () => close(h.onOptions)),
    button('btn wide', t('❓ Wie funktioniert …?'), () => close(h.onHelp)),
    button('btn wide', t('🏠 Hauptmenü'), () => {
      open = false;
      h.onMainMenu();
    }),
    el('div', 'panel-foot', t('Das Spiel steht still, solange dieses Menü offen ist. Gespeichert wird automatisch.')),
  );
  return {
    get isOpen() {
      return open;
    },
    open() {
      if (open) return;
      open = true;
      h.onPause();
      modal.open();
    },
    close: () => close(),
  };
}
