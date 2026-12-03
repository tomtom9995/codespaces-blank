import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { ambienceScore } from '../src/sim/feedback';
import { createNewGame } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import { hireStaff } from '../src/sim/staff';
import { blockedObjects } from '../src/sim/world';

describe('pre-placed fixtures and the bar', () => {
  it('a new game has greyed-out fixtures that do nothing until unlocked', () => {
    const s = createNewGame(5);
    // The starter shop only has shelves; the back room brings bar and aquarium.
    expect(new Set(s.objects.filter((o) => o.locked).map((o) => o.type))).toEqual(new Set(['shelf']));
    s.career.level = 2;
    s.cash = 1e5;
    expect(applyCommand(s, { type: 'openAnnex', kind: 'backroom' }).ok).toBe(true);
    s.career.level = 1;
    const fixtures = s.objects.filter((o) => o.locked);
    const types = fixtures.map((o) => o.type);
    expect(types).toContain('bar');
    expect(types).toContain('aquarium');
    expect(types).not.toContain('fountain');
    expect(blockedObjects(s)).toEqual([]);
    const before = ambienceScore(s);
    const shelf = fixtures.find((o) => o.type === 'shelf')!;
    expect(applyCommand(s, { type: 'sell', id: shelf.id }).ok).toBe(false);
    expect(applyCommand(s, { type: 'unlockFixture', id: shelf.id }).ok).toBe(true);
    expect(ambienceScore(s)).toBeGreaterThan(before);
    // The bar needs level 2.
    const bar = fixtures.find((o) => o.type === 'bar')!;
    expect(applyCommand(s, { type: 'unlockFixture', id: bar.id }).ok).toBe(false);
  });

  it('an open bar earns money from waiting guests and keeps them longer', () => {
    const run = (withBar: boolean) => {
      const s = createNewGame(5);
      s.hours = { ...s.nextHours }; // full day, not the short opening night
      s.career.level = 2;
      s.cash = 1e5;
      applyCommand(s, { type: 'openAnnex', kind: 'backroom' });
      const bar = s.objects.find((o) => o.type === 'bar')!;
      if (withBar) {
        applyCommand(s, { type: 'unlockFixture', id: bar.id });
        hireStaff(s, 'bartender');
      }
      runTicks(s, 2000);
      return s;
    };
    const without = run(false);
    const withBar = run(true);
    expect(withBar.dayStats.barRevenue).toBeGreaterThan(0);
    expect(without.dayStats.barRevenue).toBe(0);
    expect(withBar.dayStats.lost).toBeLessThanOrEqual(without.dayStats.lost);
  });
});
