import { describe, expect, it } from 'vitest';
import { MAX_FRAME_DELTA, TICKS_PER_SECOND, advanceClock, clockAlpha, createClock } from '../src/sim/clock';

describe('fixed-step clock', () => {
  it('produces 10 ticks per real second at 1×', () => {
    const c = createClock(1);
    let ticks = 0;
    for (let i = 0; i < 60; i++) ticks += advanceClock(c, 1 / 60);
    expect(ticks).toBe(TICKS_PER_SECOND);
  });

  it('scales with speed', () => {
    const c = createClock(4);
    let ticks = 0;
    for (let i = 0; i < 60; i++) ticks += advanceClock(c, 1 / 60);
    expect(ticks).toBe(TICKS_PER_SECOND * 4);
  });

  it('does nothing when paused', () => {
    const c = createClock(0);
    expect(advanceClock(c, 1)).toBe(0);
  });

  it('clamps huge deltas (tab switch, stalls)', () => {
    const c = createClock(1);
    expect(advanceClock(c, 30)).toBe(Math.floor(MAX_FRAME_DELTA * TICKS_PER_SECOND));
  });

  it('exposes an interpolation alpha in [0, 1)', () => {
    const c = createClock(1);
    advanceClock(c, 0.05);
    expect(clockAlpha(c)).toBeCloseTo(0.5, 5);
  });
});
