import { t } from '../i18n';
import type { Quality } from '../render/renderer';
import { getPref, setPref } from './save';

export type QualityPref = Quality | 'auto';
const ORDER: Quality[] = ['low', 'medium', 'high'];

export const QUALITY_LABEL: Record<QualityPref, string> = {
  auto: t('Automatisch'),
  low: t('Niedrig'),
  medium: t('Mittel'),
  high: t('Hoch'),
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
 * down (high → medium → low) while it stays below 30 fps. Afterwards it keeps
 * watching in longer windows: a busy evening with many guests that stays below
 * 24 fps for two windows in a row also steps down. It never steps up again on
 * its own (no flickering back and forth).
 */
const WATCH_WINDOW = 8;
const WATCH_FPS = 24;

export class AutoQuality {
  private frames = 0;
  private time = 0;
  private warmup = 1.0;
  /** Start check finished; now only the long-term watch runs. */
  private settled = false;
  private slowWindows = 0;
  private stopped = false;

  constructor(
    private current: Quality,
    private readonly apply: (q: Quality) => void,
  ) {}

  get level(): Quality {
    return this.current;
  }

  /** Call every frame with the real frame time. */
  tick(dt: number): void {
    if (this.stopped) return;
    // Hidden tab / debugger pause: not a real frame time.
    if (dt > 0.5) return;
    if (this.warmup > 0) {
      this.warmup -= dt;
      return;
    }
    this.frames++;
    this.time += dt;
    const window = this.settled ? WATCH_WINDOW : 3;
    if (this.time < window) return;
    const fps = this.frames / this.time;
    this.frames = 0;
    this.time = 0;
    const idx = ORDER.indexOf(this.current);
    if (!this.settled) {
      if (fps < 30 && idx > 0) return this.stepDown(idx);
      setPref('quality-auto', this.current);
      this.settled = true;
      return;
    }
    this.slowWindows = fps < WATCH_FPS ? this.slowWindows + 1 : 0;
    if (this.slowWindows >= 2 && idx > 0) this.stepDown(idx);
  }

  private stepDown(idx: number): void {
    this.current = ORDER[idx - 1] ?? 'low';
    this.apply(this.current);
    setPref('quality-auto', this.current);
    this.slowWindows = 0;
    this.warmup = 1.0;
  }

  stop(): void {
    this.stopped = true;
  }
}
