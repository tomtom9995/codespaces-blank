import { describe, expect, it } from 'vitest';
import { LOAD, liveLoad, loadLevel, trackLoad } from '../src/sim/load';
import { createDemoState, createNewGame } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import type { Staff } from '../src/sim/state';

describe('live load (P0b-5)', () => {
  it('per-person load is smoothed and banded like a traffic light', () => {
    const m = { load: 0 } as Staff;
    for (let i = 0; i < LOAD.span * 3; i++) trackLoad(m, true);
    expect(m.load!).toBeGreaterThan(0.9);
    expect(loadLevel(m.load!)).toBe('busy');
    for (let i = 0; i < LOAD.span * 3; i++) trackLoad(m, false);
    expect(loadLevel(m.load!)).toBe('idle');
    expect(loadLevel(0.5)).toBe('ok');
  });

  it('a running restaurant reports tables, orders and staff load', () => {
    const s = createDemoState(5);
    runTicks(s, 2500);
    const l = liveLoad(s);
    expect(l.tablesTotal).toBeGreaterThan(0);
    expect(l.tablesUsed).toBeLessThanOrEqual(l.tablesTotal);
    expect(s.staff.some((m) => (m.load ?? 0) > 0.05)).toBe(true);
  });

  it('names the kitchen when orders pile up and nobody cooks', () => {
    const s = createNewGame(5);
    s.hours = { ...s.nextHours }; // full day, not the short opening night
    runTicks(s, 1500);
    s.staff = s.staff.filter((m) => m.role !== 'cook');
    for (let i = 0; i < 3; i++) s.orders.push({ id: 900 + i, groupId: 0, tableId: 0, dishes: [], state: 'queued', pickupId: 0, costCharged: false, quality: 0 });
    const b = liveLoad(s).bottleneck;
    expect(b?.kind).toBe('kitchen');
    expect(b?.text).toMatch(/Kein Koch/);
  });

  it('is quiet when the restaurant is closed', () => {
    const s = createNewGame(5);
    s.phase = 'report';
    expect(liveLoad(s).bottleneck).toBeNull();
  });
});
