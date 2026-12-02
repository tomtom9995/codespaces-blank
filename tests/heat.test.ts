import { describe, expect, it } from 'vitest';
import { TICKS_PER_HOUR } from '../src/sim/calendar';
import { curveHour, fadeHeat, HEAT, tablePopularity } from '../src/sim/heat';
import { createDemoState } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';

describe('heatmap and load curve (P0b-6)', () => {
  it('records waiter walks, table use and a half-hourly load curve', () => {
    const s = createDemoState(5);
    runTicks(s, 2500);
    const h = s.heat!;
    expect(h.walk.length).toBe(s.grid.width * s.grid.depth);
    expect(h.walk.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    expect(Object.values(h.tables).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    const curve = s.dayStats.loadCurve!;
    expect(Math.abs(curve.length - 2500 / HEAT.curveStep)).toBeLessThanOrEqual(1);
    expect(s.dayStats.staffCurve!.length).toBe(curve.length);
    expect(curve.every((v) => v >= 0 && v <= 1)).toBe(true);
    expect(Math.max(...curve)).toBeGreaterThan(0);
    expect(s.dayStats.curveStart).toBeGreaterThanOrEqual(s.hours.open);
  });

  it('fades overnight and forgets removed tables', () => {
    const s = createDemoState(5);
    runTicks(s, 2500);
    const before = s.heat!.walk.reduce((a, b) => a + b, 0);
    s.heat!.tables['99999'] = 50;
    fadeHeat(s);
    const after = s.heat!.walk.reduce((a, b) => a + b, 0);
    expect(after).toBeLessThan(before * 0.6);
    expect(s.heat!.tables['99999']).toBeUndefined();
  });

  it('judges tables only with enough data', () => {
    const s = createDemoState(5);
    const tables = s.objects.filter((o) => o.type === 'table2' || o.type === 'table4');
    expect(tablePopularity(s).every((t) => t.kind === 'normal')).toBe(true);
    s.heat = { walk: new Array<number>(s.grid.width * s.grid.depth).fill(0), tables: {} };
    tables.forEach((t, i) => (s.heat!.tables[String(t.id)] = i === 0 ? 0 : 300));
    const pop = tablePopularity(s);
    expect(pop[0]!.kind).toBe('avoided');
    expect(pop[1]!.kind).toBe('popular');
  });

  it('maps curve samples to half hours', () => {
    expect(curveHour(11, 0)).toBe(11);
    expect(curveHour(11, 3)).toBe(11 + (3 * HEAT.curveStep) / TICKS_PER_HOUR);
  });
});
