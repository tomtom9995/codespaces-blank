import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { recipeOf } from '../src/sim/menu';
import { menuSales, salesExtremes } from '../src/sim/sales';
import { createDemoState } from '../src/sim/scenarios';
import { deserialize, emptyDayStats, serialize, type DayReport, type SimState } from '../src/sim/state';

/** Fake day reports: `sold[id]` portions per day for `days` days. */
function history(s: SimState, days: number, sold: Record<string, number>): void {
  s.reports = [];
  for (let d = 1; d <= days; d++) {
    const dishRevenue: Record<string, number> = {};
    for (const [id, n] of Object.entries(sold)) dishRevenue[id] = n * (s.menu.find((m) => m.recipeId === id)?.price ?? 0);
    s.reports.push({ ...emptyDayStats(), day: d, dishes: { ...sold }, dishRevenue } as unknown as DayReport);
  }
  s.day = days + 1;
}

describe('bestsellers and slow movers (B17)', () => {
  it('sorts the dishes of a course into star, workhorse, gem and slow mover', () => {
    const s = createDemoState(1);
    const mains = s.menu.filter((m) => recipeOf(s, m.recipeId)?.course === 'main');
    expect(mains.length).toBeGreaterThanOrEqual(2);
    const [a, b] = mains as [(typeof mains)[0], (typeof mains)[0]];
    // a: sells a lot at a high price, b: hardly sells at a low price.
    a.price = (recipeOf(s, a.recipeId)?.basePrice ?? 10) * 1.2;
    b.price = (recipeOf(s, b.recipeId)?.basePrice ?? 10) * 0.6;
    const sold: Record<string, number> = { [a.recipeId]: 20, [b.recipeId]: 1 };
    for (const m of mains.slice(2)) sold[m.recipeId] = 8;
    history(s, 7, sold);
    const rows = menuSales(s);
    const ra = rows.find((x) => x.recipeId === a.recipeId)!;
    const rb = rows.find((x) => x.recipeId === b.recipeId)!;
    expect(ra.sold).toBe(140);
    expect(ra.days).toBe(7);
    expect(ra.verdict).toBe('star');
    expect(rb.verdict).toBe('dog');
    const { best, worst } = salesExtremes(s);
    expect(best?.recipeId).toBe(a.recipeId);
    expect(worst?.recipeId).toBe(b.recipeId);
  });

  it('popular but cheap is a workhorse, pricey but rare is a hidden gem', () => {
    const s = createDemoState(2);
    const mains = s.menu.filter((m) => recipeOf(s, m.recipeId)?.course === 'main');
    const [a, b] = mains as [(typeof mains)[0], (typeof mains)[0]];
    a.price = (recipeOf(s, a.recipeId)?.basePrice ?? 10) * 0.6;
    b.price = (recipeOf(s, b.recipeId)?.basePrice ?? 10) * 1.6;
    const sold: Record<string, number> = { [a.recipeId]: 20, [b.recipeId]: 2 };
    for (const m of mains.slice(2)) sold[m.recipeId] = 10;
    history(s, 7, sold);
    const rows = menuSales(s);
    expect(rows.find((x) => x.recipeId === a.recipeId)?.verdict).toBe('workhorse');
    expect(rows.find((x) => x.recipeId === b.recipeId)?.verdict).toBe('puzzle');
  });

  it('a dish fresh on the menu gets no verdict yet, and that survives saving', () => {
    const s = createDemoState(3);
    history(s, 7, {});
    const extra = s.menu.find((m) => recipeOf(s, m.recipeId)?.course !== 'main')!;
    const id = extra.recipeId;
    expect(applyCommand(s, { type: 'removeFromMenu', id }).ok).toBe(true);
    s.day = 6;
    expect(applyCommand(s, { type: 'addToMenu', id }).ok).toBe(true);
    s.day = 8;
    const row = menuSales(s).find((x) => x.recipeId === id)!;
    expect(row.days).toBe(1);
    expect(row.verdict).toBe('new');
    const loaded = deserialize(serialize(s))!;
    expect(loaded.menu.find((m) => m.recipeId === id)?.since).toBe(6);
  });
});
