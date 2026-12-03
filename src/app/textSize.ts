import { getPref, setPref } from './prefs';

/** Text size of the overlay (B20 readability). `?text=large` forces it (layout check). */
export type TextSize = 'normal' | 'large';

export function textSize(): TextSize {
  const q = new URLSearchParams(location.search).get('text');
  if (q === 'large' || q === 'normal') return q;
  return getPref('text') === 'large' ? 'large' : 'normal';
}

export function applyTextSize(size: TextSize = textSize()): void {
  document.documentElement.dataset.text = size;
}

export function toggleTextSize(): TextSize {
  const next: TextSize = textSize() === 'large' ? 'normal' : 'large';
  setPref('text', next);
  applyTextSize(next);
  return next;
}
