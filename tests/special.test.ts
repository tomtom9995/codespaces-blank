import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { arrivalsPerMinute, chooseOrder } from '../src/sim/guests';
import { recipeOf } from '../src/sim/menu';
import { createDemoState } from '../src/sim/scenarios';
import { specialFreshness, specialTraffic } from '../src/sim/special';
import type { Group } from '../src/sim/state';

function mains(s: ReturnType<typeof createDemoState>): string[] {
  return s.menu.filter((m) => recipeOf(s, m.recipeId)?.course === 'main').map((m) => m.recipeId);
}

function count(s: ReturnType<typeof createDemoState>, id: string): number {
  let n = 0;
  const g = { size: 4, segment: 'budget' } as unknown as Group;
  for (let i = 0; i < 300; i++) n += chooseOrder(s, g).dishes.filter((d) => d === id).length;
  return n;
}

describe('daily special', () => {
  it('is ordered more often and draws more guests while new', () => {
    const s = createDemoState(4);
    const id = mains(s)[1]!;
    const before = count(s, id);
    const traffic = arrivalsPerMinute(s);
    expect(applyCommand(s, { type: 'setSpecial', recipeId: id }).ok).toBe(true);
    expect(count(s, id)).toBeGreaterThan(before * 1.5);
    expect(arrivalsPerMinute(s)).toBeGreaterThan(traffic);
  });

  it('wears off after a few days and drinks cannot be a special', () => {
    const s = createDemoState(4);
    applyCommand(s, { type: 'setSpecial', recipeId: mains(s)[0]! });
    expect(specialFreshness(s)).toBe(1);
    s.day += 6;
    expect(specialFreshness(s)).toBe(0);
    expect(specialTraffic(s)).toBe(1);
    const drink = s.menu.find((m) => recipeOf(s, m.recipeId)?.course === 'drink');
    if (drink) expect(applyCommand(s, { type: 'setSpecial', recipeId: drink.recipeId }).ok).toBe(false);
  });
});

describe('regulars and the daily special', () => {
  it('a special wish is fulfilled by choosing that dish as special', async () => {
    const { regularsEvening } = await import('../src/sim/regulars');
    const s = createDemoState(4);
    const r = s.regulars[0]!;
    const id = mains(s)[0]!;
    r.wish = { kind: 'special', recipe: id, since: s.day };
    const before = r.loyalty;
    regularsEvening(s);
    expect(r.wish).not.toBeNull(); // not yet
    applyCommand(s, { type: 'setSpecial', recipeId: id });
    regularsEvening(s);
    expect(r.wish).toBeNull();
    expect(r.loyalty).toBe(Math.min(5, before + 1));
  });

  it('special wishes do come up over time', async () => {
    const { regularsMorning } = await import('../src/sim/regulars');
    const s = createDemoState(4);
    let seen = false;
    for (let d = 1; d < 80 && !seen; d++) {
      s.day = d;
      for (const r of s.regulars) r.wish = null;
      regularsMorning(s);
      seen = s.regulars.some((r) => r.wish?.kind === 'special');
    }
    expect(seen).toBe(true);
  });
});
