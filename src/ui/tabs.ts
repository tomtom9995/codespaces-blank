import { button, el } from './dom';

/** Segmented tab bar; returns the container and a setter. */
export function tabs<T extends string>(items: readonly [T, string][], onChange: (id: T) => void) {
  const bar = el('div', 'tabs');
  const buttons = new Map<T, HTMLButtonElement>();
  for (const [id, label] of items) {
    const b = button('tab', label, () => onChange(id));
    buttons.set(id, b);
    bar.append(b);
  }
  return {
    el: bar,
    set(id: T) {
      for (const [k, b] of buttons) b.classList.toggle('active', k === id);
    },
    /** Shows or hides one tab. */
    show(id: T, on: boolean) {
      buttons.get(id)?.classList.toggle('hidden', !on);
    },
  };
}

/** 0..1 bar with a colour from red to green. */
export function meter(value: number, label = ''): HTMLElement {
  const wrap = el('div', 'meter');
  const fill = el('div', 'meter-fill');
  const v = Math.max(0, Math.min(1, value));
  fill.style.width = `${Math.round(v * 100)}%`;
  fill.dataset.level = v < 0.4 ? 'bad' : v < 0.7 ? 'warn' : 'ok';
  wrap.append(fill);
  if (label) wrap.title = label;
  return wrap;
}

export function skillStars(skill: number): string {
  return '★'.repeat(skill) + '☆'.repeat(Math.max(0, 5 - skill));
}
