/**
 * Fixed-step clock. Converts variable frame deltas into a whole number of
 * simulation ticks; the remainder is exposed as `alpha` for render
 * interpolation. Pure logic: no DOM, no timers.
 */
export const TICKS_PER_SECOND = 10;
export const TICK_SECONDS = 1 / TICKS_PER_SECOND;
/** Upper bound for a single frame delta (seconds) – avoids spiral of death after stalls. */
export const MAX_FRAME_DELTA = 0.25;
/** Hard cap on ticks per frame, even at 4× speed. */
export const MAX_TICKS_PER_FRAME = 20;

export type Speed = 0 | 1 | 2 | 4;

export interface Clock {
  accumulator: number;
  speed: Speed;
}

export function createClock(speed: Speed = 1): Clock {
  return { accumulator: 0, speed };
}

/**
 * Advances the clock by a real-time delta and returns how many ticks to run.
 */
export function advanceClock(clock: Clock, realDeltaSeconds: number): number {
  if (clock.speed === 0) return 0;
  const dt = Math.min(Math.max(realDeltaSeconds, 0), MAX_FRAME_DELTA) * clock.speed;
  clock.accumulator += dt;
  let ticks = Math.floor(clock.accumulator / TICK_SECONDS + 1e-9);
  if (ticks > MAX_TICKS_PER_FRAME) {
    ticks = MAX_TICKS_PER_FRAME;
    clock.accumulator = 0;
  } else {
    clock.accumulator = Math.max(0, clock.accumulator - ticks * TICK_SECONDS);
  }
  return ticks;
}

/** Interpolation factor in [0, 1) between the last and the next tick. */
export function clockAlpha(clock: Clock): number {
  return Math.min(clock.accumulator / TICK_SECONDS, 1);
}
