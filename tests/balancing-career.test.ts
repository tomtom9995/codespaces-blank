import { describe, expect, it } from 'vitest';
import { autoplay } from '../src/sim/autoplay';
import { createNewGame } from '../src/sim/scenarios';
import { DEFAULT_SETUP } from '../src/sim/state';

/**
 * Balancing with a sensible bot player (B1): a new game should reach level 2
 * in about a week and level 3 in about two to three weeks, without going bankrupt.
 */
describe('career balancing (bot player, 30 days)', () => {
  for (const [location, seed] of [
    ['uni', 2],
    ['hafen', 3],
    ['villen', 2],
  ] as const) {
    it(`${location} (seed ${seed})`, () => {
      const s = createNewGame(seed, { ...DEFAULT_SETUP, location });
      const log = autoplay(s, 30);
      expect(s.phase).not.toBe('gameOver');
      expect(log).toHaveLength(30);
      const level2 = log.find((d) => d.level >= 2)?.day ?? 99;
      const level3 = log.find((d) => d.level >= 3)?.day ?? 99;
      expect(level2).toBeLessThanOrEqual(12);
      expect(level3).toBeLessThanOrEqual(25);
      expect(log.reduce((a, d) => a + d.profit, 0)).toBeGreaterThan(0);
    });
  }
});
