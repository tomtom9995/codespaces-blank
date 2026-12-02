import { describe, expect, it } from 'vitest';
import { endDay } from '../src/sim/economy';
import { createDemoState } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import { activeModifiers, decide } from '../src/sim/story';

describe('S2b story strands', () => {
  it('investor: money now, a share of every good day', () => {
    const s = createDemoState(7);
    const cash = s.cash;
    s.story.pending = 'investor';
    decide(s, 0);
    expect(s.cash).toBe(cash + 15000);
    runTicks(s, 2600);
    const r = endDay(s);
    if (r.profit > 0) expect(r.notes.join()).toContain('Investor');
  });

  it('food prices: raising the menu by 10 %', () => {
    const s = createDemoState(7);
    const before = s.menu[0]!.price;
    s.story.pending = 'food_prices';
    decide(s, 0);
    expect(s.menu[0]!.price).toBeGreaterThan(before);
    expect(activeModifiers(s).some((m) => m.id === 'foodPrices')).toBe(true);
  });

  it('food truck earns money and tires the cooks; inheritance pays out', () => {
    const s = createDemoState(7);
    const cash = s.cash;
    const mood = s.staff.find((m) => m.role === 'cook')!.morale;
    s.story.pending = 'food_truck';
    decide(s, 0);
    expect(s.cash).toBeGreaterThan(cash);
    expect(s.staff.find((m) => m.role === 'cook')!.morale).toBeLessThan(mood);
    const c2 = s.cash;
    s.story.pending = 'inheritance';
    decide(s, 0);
    expect(s.cash).toBe(c2 + 4000);
  });
});
