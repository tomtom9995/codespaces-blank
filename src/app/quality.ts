import type { Quality } from '../render/renderer';
import { getPref, setPref } from './save';

export type QualityPref = Quality | 'auto';
const ORDER: Quality[] = ['low', 'medium', 'high'];

export const QUALITY_LABEL: Record<QualityPref, string> = {
  auto: 'Automatisch',
  low: 'Niedrig',
  medium: 'Mittel',
  high: 'Hoch',
};

/** Stored choice; 'fast'/'high' from older versions map onto the new levels. */
export function storedQuality(): QualityPref {
  const p = getPref('quality');
  if (p === 'fast') return 'medium';
  if (p === 'low' || p === 'medium' || p === 'high') return p;
  return 'auto';
}

/** Last level the auto mode settled on (start point for the next launch). */
export function autoStart(): Quality {
  const p = getPref('quality-auto');
  return p === 'low' || p === 'medium' ? p : 'high';
}

/**
 * Auto mode: measures the frame rate for a few seconds after start and steps
 * down (high → medium → low) while it stays below 30 fps.
 */
export class AutoQuality {
  private frames = 0;
  private time = 0;
  private warmup = 1.0;
  private done = false;

  constructor(
    private current: Quality,
    private readonly apply: (q: Quality) => void,
  ) {}

  /** Call every frame with the real frame time. */
  tick(dt: number): void {
    if (this.done) return;
    if (this.warmup > 0) {
      this.warmup -= dt;
      return;
    }
    this.frames++;
    this.time += dt;
    if (this.time < 3) return;
    const fps = this.frames / this.time;
    const idx = ORDER.indexOf(this.current);
    if (fps < 30 && idx > 0) {
      this.current = ORDER[idx - 1] ?? 'low';
      this.apply(this.current);
      setPref('quality-auto', this.current);
      this.frames = 0;
      this.time = 0;
      this.warmup = 1.0;
      return;
    }
    setPref('quality-auto', this.current);
    this.done = true;
  }

  stop(): void {
    this.done = true;
  }
}
