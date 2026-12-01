import { el } from './dom';

export function mountToast(root: HTMLElement): (text: string) => void {
  const t = el('div', 'toast');
  root.appendChild(t);
  let timer = 0;
  return (text) => {
    t.textContent = text;
    t.classList.add('show');
    window.clearTimeout(timer);
    timer = window.setTimeout(() => t.classList.remove('show'), 1800);
  };
}
