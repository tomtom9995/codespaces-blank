import type { Mode } from '../app/game';
import { button, el } from './dom';
import { formatMoney } from './format';

export interface HudHandlers {
  onBuild(): void;
}

/** Top bar (cash) and bottom action bar (build). Extended in M3/M4. */
export function mountHud(root: HTMLElement, h: HudHandlers) {
  const top = el('div', 'top-bar');
  const cash = el('div', 'chip cash');
  top.append(cash);
  root.appendChild(top);

  const bottom = el('div', 'bottom-bar');
  const build = button('btn big', '🔨 Bauen', h.onBuild);
  bottom.append(build);
  root.appendChild(bottom);

  return {
    setCash(value: number) {
      const text = `💰 ${formatMoney(value)}`;
      if (cash.textContent !== text) cash.textContent = text;
      cash.classList.toggle('negative', value < 0);
    },
    setMode(mode: Mode) {
      bottom.classList.toggle('hidden', mode === 'build');
    },
  };
}
