import { describe, expect, it } from 'vitest';
import { purchaseTimes } from '../src/sim/autoplay';
import { createNewGame } from '../src/sim/scenarios';
import { DEFAULT_SETUP } from '../src/sim/state';

/**
 * P6a economy curve: in the first three days a careful player (autoplay keeps
 * a 600 € reserve) can buy something every few minutes of real time.
 */
describe('early pace', () => {
  for (const location of ['uni', 'hafen', 'altstadt', 'villen'] as const)
    it(`${location}: purchases come every few minutes`, () => {
      const s = createNewGame(2, { ...DEFAULT_SETUP, location });
      const times = purchaseTimes(s, 3);
      expect(times.length).toBeGreaterThanOrEqual(3);
      expect(times[0]).toBeLessThanOrEqual(60);
      const gaps = times.slice(1).map((v, i) => v - times[i]!);
      expect(Math.max(...gaps)).toBeLessThanOrEqual(360);
    });

  it('opening night is short and busy', () => {
    const s = createNewGame(1);
    expect(s.hours.open).toBe(17);
    expect(s.nextHours.open).toBe(11);
    expect(s.story.modifiers.some((m) => m.id === 'opening' && (m.traffic ?? 1) > 1)).toBe(true);
  });
});
