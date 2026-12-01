import { formatMoney } from './format';

/** Minimal M0 top bar; becomes the real HUD in M3. */
export function mountHud(root: HTMLElement): { setCell(text: string): void; setCash(value: number): void } {
  const bar = document.createElement('div');
  bar.className = 'top-bar';
  const cash = document.createElement('div');
  cash.className = 'chip';
  cash.textContent = `💰 ${formatMoney(5000)}`;
  const cell = document.createElement('div');
  cell.className = 'chip';
  cell.textContent = 'Tippe auf eine Fliese';
  bar.append(cash, cell);
  root.appendChild(bar);
  return {
    setCell: (text) => {
      cell.textContent = text;
    },
    setCash: (value) => {
      const text = `💰 ${formatMoney(value)}`;
      if (cash.textContent !== text) cash.textContent = text;
    },
  };
}
