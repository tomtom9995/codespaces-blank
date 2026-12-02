import { describe, expect, it } from 'vitest';
import { autoArrange } from '../src/sim/arrange';
import { tableCount } from '../src/sim/career';
import { applyCommand } from '../src/sim/commands';
import { endDay } from '../src/sim/economy';
import { arrivalsPerMinute, openingRamp } from '../src/sim/guests';
import { createDemoState, createNewGame } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import { blockedObjects, computeSeating } from '../src/sim/world';

describe('auto tidy', () => {
  it('keeps every table and chair, leaves everything reachable and makes room', () => {
    const s = createDemoState(7);
    const tables = tableCount(s);
    const seats = computeSeating(s).reduce((a, t) => a + t.chairIds.length, 0);
    const r = autoArrange(s);
    expect(typeof r).toBe('object');
    if (typeof r !== 'object') return;
    expect(tableCount(s)).toBe(tables);
    expect(computeSeating(s).reduce((a, t) => a + t.chairIds.length, 0)).toBe(seats);
    expect(blockedObjects(s)).toEqual([]);
    expect(r.roomAfter).toBeGreaterThanOrEqual(r.roomBefore);
    // Guests still get served afterwards.
    runTicks(s, 1500);
    expect(s.dayStats.served).toBeGreaterThan(0);
  });

  it('with guests seated it is planned for tonight', () => {
    const s = createDemoState(7);
    runTicks(s, 900);
    expect(s.groups.some((g) => g.tableId)).toBe(true);
    const r = applyCommand(s, { type: 'autoArrange' });
    expect(r.ok).toBe(true);
    expect(s.plannedTidy).toBe(true);
    endDay(s);
    applyCommand(s, { type: 'startDay' });
    expect(s.plannedTidy).toBe(false);
    expect(blockedObjects(s)).toEqual([]);
  });

  it('a new shop starts quiet: fewer guests on day 1 than later', () => {
    const s = createNewGame(3);
    expect(openingRamp(s)).toBeLessThan(0.7);
    const day1 = arrivalsPerMinute(s);
    s.day = 8;
    expect(arrivalsPerMinute(s)).toBeGreaterThan(day1);
  });
});

describe('tidy styles', () => {
  it('spread keeps every table reachable and spaces them out', () => {
    const s = createDemoState(7);
    const tables = tableCount(s);
    const r = autoArrange(s, 'spread');
    expect(typeof r).toBe('object');
    expect(tableCount(s)).toBe(tables);
    expect(blockedObjects(s)).toEqual([]);
    const t = s.objects.filter((o) => o.type === 'table2' || o.type === 'table4');
    const minGap = Math.min(...t.flatMap((a, i) => t.slice(i + 1).map((b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z))));
    expect(minGap).toBeGreaterThanOrEqual(3);
  });

  it('is fast enough for a phone (well under a second headless)', () => {
    const s = createDemoState(7);
    const t = performance.now();
    autoArrange(s, 'compact');
    expect(performance.now() - t).toBeLessThan(600);
  });
});
