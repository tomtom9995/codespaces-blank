import { describe, expect, it } from 'vitest';
import { recipeOf } from '../src/sim/menu';
import { portionCost } from '../src/sim/menu';
import { createDemoState } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import { activeModifiers, decide, storyUnavailable } from '../src/sim/story';

describe('supplier events', () => {
  it('a paused dish cannot be ordered for three days', () => {
    const s = createDemoState(7);
    s.day = 4;
    s.story.pending = 'supplier_shortage';
    decide(s, 1);
    const out = [...storyUnavailable(s)];
    expect(out).toHaveLength(1);
    const dish = out[0]!;
    expect(recipeOf(s, dish)?.course).toBe('main');
    runTicks(s, 1800);
    expect(s.dayStats.dishes[dish] ?? 0).toBe(0);
    expect(activeModifiers(s).some((m) => m.id === 'shortage')).toBe(true);
  });

  it('the wholesale discount makes ingredients cheaper', () => {
    const s = createDemoState(7);
    const id = s.menu[0]!.recipeId;
    const before = portionCost(s, id);
    s.story.pending = 'supplier_sale';
    decide(s, 0);
    expect(portionCost(s, id)).toBeLessThan(before);
  });
});
