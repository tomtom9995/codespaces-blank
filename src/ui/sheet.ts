import { t } from '../i18n';
import { button, el } from './dom';

let openSheet: { close(): void } | null = null;

/** Closes the open panel (Esc). False if none was open. */
export function closeOpenSheet(): boolean {
  if (!openSheet) return false;
  openSheet.close();
  return true;
}

/** Bottom sheet with a title and close button; only one is open at a time. */
export function mountSheet(root: HTMLElement, title: string, onClose?: () => void) {
  const sheet = el('div', 'sheet panel-sheet hidden');
  const head = el('div', 'panel-head');
  const h = el('div', 'panel-title', title);
  const close = button('btn round', '✕', () => api.close());
  close.setAttribute('aria-label', t('Schließen'));
  head.append(h, close);
  const body = el('div', 'panel-body');
  sheet.append(head, body);
  root.appendChild(sheet);
  const api = {
    body,
    get isOpen() {
      return !sheet.classList.contains('hidden');
    },
    open() {
      if (openSheet && openSheet !== api) openSheet.close();
      openSheet = api;
      sheet.classList.remove('hidden');
      root.classList.add('has-panel');
    },
    close() {
      if (sheet.classList.contains('hidden')) return;
      sheet.classList.add('hidden');
      if (openSheet === api) openSheet = null;
      root.classList.remove('has-panel');
      onClose?.();
    },
    setTitle(t: string) {
      h.textContent = t;
    },
  };
  return api;
}
export type Sheet = ReturnType<typeof mountSheet>;

/** Centered modal card (day report, game over). */
export function mountModal(root: HTMLElement) {
  const backdrop = el('div', 'modal-backdrop hidden');
  const card = el('div', 'modal-card');
  backdrop.appendChild(card);
  root.appendChild(backdrop);
  return {
    card,
    open() {
      backdrop.classList.remove('hidden');
      root.classList.add('has-modal');
    },
    close() {
      backdrop.classList.add('hidden');
      if (!root.querySelector('.modal-backdrop:not(.hidden)')) root.classList.remove('has-modal');
    },
  };
}
