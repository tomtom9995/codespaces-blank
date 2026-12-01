import type { Mode } from '../app/game';
import type { Speed } from '../sim/clock';
import { button, el } from './dom';
import { formatMoney } from './format';
import { ratingText } from './stars';

export interface HudHandlers {
  onBuild(): void;
  onStaff(): void;
  onMenu(): void;
  onOptions(): void;
  onCheck(): void;
  onSpeed(speed: Speed): void;
}

/** Top bar (cash, day/clock, rating, speed) and bottom action bar. */
export function mountHud(root: HTMLElement, h: HudHandlers) {
  const top = el('div', 'top-bar');
  const cash = el('div', 'chip cash');
  const clock = el('div', 'chip clock');
  const rating = el('div', 'chip rating');
  top.append(cash, clock, rating);
  root.appendChild(top);

  const speedBar = el('div', 'speed-bar');
  const speeds: [Speed, string, string][] = [
    [0, '❚❚', 'Pause'],
    [1, '1×', 'Normal'],
    [2, '2×', 'Schnell'],
    [4, '4×', 'Sehr schnell'],
  ];
  const speedButtons = new Map<Speed, HTMLButtonElement>();
  for (const [s, label, aria] of speeds) {
    const b = button('seg', label, () => h.onSpeed(s));
    b.setAttribute('aria-label', aria);
    speedButtons.set(s, b);
    speedBar.append(b);
  }
  root.appendChild(speedBar);

  // "What's missing?" hint, like a need alert in a life sim.
  const need = button('need-chip hidden', '', h.onCheck);
  root.appendChild(need);

  const bottom = el('div', 'bottom-bar');
  bottom.append(
    button('btn big', '🔨', h.onBuild),
    button('btn big', '👥', h.onStaff),
    button('btn big', '📋', h.onMenu),
    button('btn big', '📊', h.onCheck),
    button('btn big', '☰', h.onOptions),
  );
  const [buildBtn, staffBtn, menuBtn, checkBtn, optBtn] = [...bottom.children] as HTMLButtonElement[];
  buildBtn?.setAttribute('aria-label', 'Bauen');
  staffBtn?.setAttribute('aria-label', 'Personal');
  menuBtn?.setAttribute('aria-label', 'Speisekarte');
  checkBtn?.setAttribute('aria-label', 'Restaurant-Check');
  optBtn?.setAttribute('aria-label', 'Optionen');
  root.appendChild(bottom);

  return {
    setCash(value: number) {
      const text = `💰 ${formatMoney(value)}`;
      if (cash.textContent !== text) cash.textContent = text;
      cash.classList.toggle('negative', value < 0);
    },
    setClock(day: number, time: string, closing: boolean) {
      const text = `Tag ${day} · ${time}${closing ? ' 🔒' : ''}`;
      if (clock.textContent !== text) clock.textContent = text;
    },
    setRating(value: number) {
      const text = `★ ${ratingText(value)}`;
      if (rating.textContent !== text) rating.textContent = text;
    },
    setSpeed(speed: Speed) {
      for (const [s, b] of speedButtons) b.classList.toggle('active', s === speed);
    },
    /** Shows the most urgent need (or hides the chip). */
    setNeed(text: string | null, severe: boolean) {
      need.classList.toggle('hidden', !text);
      need.classList.toggle('severe', severe);
      if (text && need.textContent !== text) need.textContent = text;
    },
    setMode(mode: Mode) {
      bottom.classList.toggle('hidden', mode === 'build');
    },
  };
}
