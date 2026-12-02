import { describe, expect, it } from 'vitest';
import { season } from '../src/sim/calendar';
import { applyCommand } from '../src/sim/commands';
import { CUISINES, SEASONAL_RECIPES } from '../src/sim/content';
import { arrivalsPerMinute, chooseOrder } from '../src/sim/guests';
import { createDemoState } from '../src/sim/scenarios';
import type { Group, SimState } from '../src/sim/state';

function withDish(id: string): SimState {
  const s = createDemoState(8);
  s.cash = 99999;
  // The demo menu is full: make room with a dish of the same course.
  const course = SEASONAL_RECIPES.find((r) => r.id === id)!.course;
  const same = s.menu.filter((m) => CUISINES[s.setup.cuisine].recipes.find((r) => r.id === m.recipeId)?.course === course);
  applyCommand(s, { type: 'removeFromMenu', id: (same.at(-1) ?? s.menu.at(-1))!.recipeId });
  applyCommand(s, { type: 'learnRecipe', id });
  applyCommand(s, { type: 'addToMenu', id });
  return s;
}

function orders(s: SimState, id: string): number {
  const g = { size: 4, segment: 'budget' } as unknown as Group;
  let n = 0;
  for (let i = 0; i < 200; i++) n += chooseOrder(s, g).dishes.filter((d) => d === id).length;
  return n;
}

describe('seasonal dishes', () => {
  it('every kitchen can learn them', () => {
    for (const c of Object.values(CUISINES)) for (const r of SEASONAL_RECIPES) expect(c.recipes.some((x) => x.id === r.id)).toBe(true);
  });

  it('only orderable in their season, then they draw more guests', () => {
    const probe = createDemoState(8);
    const now = season(probe);
    const inSeason = SEASONAL_RECIPES.find((r) => r.season === now && r.course !== 'drink');
    const offSeason = SEASONAL_RECIPES.find((r) => r.season !== now && r.course !== 'drink')!;
    const off = withDish(offSeason.id);
    expect(off.menu.some((m) => m.recipeId === offSeason.id)).toBe(true);
    expect(orders(off, offSeason.id)).toBe(0);
    if (inSeason) {
      const base = arrivalsPerMinute(probe);
      const on = withDish(inSeason.id);
      expect(orders(on, inSeason.id)).toBeGreaterThan(0);
      expect(arrivalsPerMinute(on)).toBeGreaterThan(base);
    }
  });
});
