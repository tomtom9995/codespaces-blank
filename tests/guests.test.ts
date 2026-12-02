import { describe, expect, it } from 'vitest';
import { TICKS_PER_SECOND } from '../src/sim/clock';
import { CONFIG } from '../src/sim/config';
import { spawnGroup } from '../src/sim/guests';
import { createDemoState } from '../src/sim/scenarios';
import { runTicks, stepSim } from '../src/sim/sim';
import { hireStaff } from '../src/sim/staff';
import { createSimState, deserialize, drainEvents, serialize, type SimState } from '../src/sim/state';
import { placeObject, sellObject } from '../src/sim/world';

const SEC = TICKS_PER_SECOND;
const MINUTE = 60 * SEC;

/** One 2-person table, a stove, a counter, one waiter and one cook. */
function smallRestaurant(withWaiter = true): SimState {
  const s = createSimState(3);
  placeObject(s, 'stove', 0, 0);
  placeObject(s, 'counter', 3, 0);
  placeObject(s, 'table2', 5, 5);
  placeObject(s, 'chair', 4, 5, 1);
  placeObject(s, 'chair', 6, 5, 3);
  if (withWaiter) hireStaff(s, 'waiter');
  hireStaff(s, 'cook');
  return s;
}

/** Steps without random arrivals (pushes the next arrival out of the day). */
function stepNoSpawn(s: SimState, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    s.nextArrival = Number.MAX_SAFE_INTEGER;
    stepSim(s);
  }
}

function runUntil(s: SimState, pred: () => boolean, max = 5 * MINUTE): void {
  for (let i = 0; i < max && !pred(); i++) stepNoSpawn(s, 1);
}

describe('service loop', () => {
  it('a group is seated, orders, gets food, eats, pays and leaves', () => {
    const s = smallRestaurant();
    const cash0 = s.cash;
    spawnGroup(s, 2);
    const phases = new Set<string>();
    runUntil(s, () => {
      for (const g of s.groups) phases.add(g.phase);
      return s.groups.length === 0;
    });
    expect([...phases]).toEqual(
      expect.arrayContaining(['waiting', 'seating', 'ordering', 'waitingFood', 'eating', 'paying', 'leaving']),
    );
    expect(s.stats.guestsServed).toBe(2);
    expect(s.stats.guestsLost).toBe(0);
    expect(s.dayStats.revenue).toBeGreaterThan(0);
    expect(s.dayStats.foodCost).toBeGreaterThan(0);
    expect(s.cash).toBeCloseTo(cash0 + s.dayStats.revenue - s.dayStats.foodCost, 5);
    const types = drainEvents(s).map((e) => e.type);
    expect(types).toEqual([
      'groupArrived',
      'groupSeated',
      'orderTaken',
      'foodServed',
      'payment',
      'feedback',
      'groupLeft',
    ]);
  });

  it('the table is cleaned before the next group may sit', () => {
    const s = smallRestaurant();
    spawnGroup(s, 2);
    runUntil(s, () => s.dirtyTables.length > 0);
    expect(s.dirtyTables).toHaveLength(1);
    expect(s.tasks.some((t) => t.kind === 'clean')).toBe(true);
    runUntil(s, () => s.dirtyTables.length === 0, MINUTE);
    expect(s.dirtyTables).toHaveLength(0);
  });

  it('guests sit on their chairs while eating', () => {
    const s = smallRestaurant();
    spawnGroup(s, 2);
    runUntil(s, () => s.groups[0]?.phase === 'eating');
    expect(s.guests.map((g) => `${g.x},${g.z}`).sort()).toEqual(['4,5', '6,5']);
  });

  it('without a waiter nobody orders and guests leave angry', () => {
    const s = smallRestaurant(false);
    spawnGroup(s, 2);
    runUntil(s, () => s.groups.length === 0);
    expect(s.stats.guestsServed).toBe(0);
    expect(s.stats.guestsLost).toBe(2);
    expect(s.dayStats.revenue).toBe(0);
  });

  it('without a stove the food never comes', () => {
    const s = smallRestaurant();
    const stove = s.objects.find((o) => o.type === 'stove');
    sellObject(s, stove?.id ?? 0);
    spawnGroup(s, 2);
    runUntil(s, () => s.groups.length === 0);
    expect(s.stats.guestsLost).toBe(2);
    expect(s.dayStats.foodCost).toBe(0);
  });

  it('groups too large for any table wait and leave angry', () => {
    const s = smallRestaurant();
    spawnGroup(s, 4);
    stepNoSpawn(s, CONFIG.patience.waiting + MINUTE);
    expect(s.groups).toHaveLength(0);
    expect(s.stats.guestsLost).toBe(4);
  });

  it('turns groups away when the queue is full', () => {
    const s = createSimState(1);
    for (let i = 0; i < CONFIG.maxWaitingGroups; i++) expect(spawnGroup(s, 1)).not.toBeNull();
    expect(spawnGroup(s, 3)).toBeNull();
    expect(s.stats.guestsLost).toBe(3);
  });

  it('occupied tables cannot be sold', () => {
    const s = smallRestaurant();
    spawnGroup(s, 2);
    runUntil(s, () => s.groups[0]?.phase === 'eating');
    const table = s.objects.find((o) => o.type === 'table2');
    expect(sellObject(s, table?.id ?? -1)).toEqual({ ok: false, error: 'inUse' });
  });

  it('expensive prices lower satisfaction', () => {
    const cheap = smallRestaurant();
    const pricey = smallRestaurant();
    for (const d of pricey.menu) d.price *= 2.2;
    for (const s of [cheap, pricey]) {
      spawnGroup(s, 2);
      runUntil(s, () => s.groups.length === 0);
    }
    const sat = (s: SimState) => s.dayStats.satisfactionSum / s.dayStats.satisfactionCount;
    expect(sat(pricey)).toBeLessThan(sat(cheap) - 0.12);
  });
});

describe('demo restaurant (headless)', () => {
  it('serves guests over 3 minutes and nobody stands inside furniture', () => {
    const s = createDemoState(42);
    for (let i = 0; i < 3 * MINUTE; i++) {
      stepSim(s);
      for (const p of [...s.guests, ...s.staff]) {
        if (!Number.isInteger(p.x) || !Number.isInteger(p.z)) continue;
        const id = s.occupancy[p.z * s.grid.width + p.x] ?? 0;
        if (id) expect(s.objects.find((o) => o.id === id)?.type).toBe('chair');
      }
    }
    expect(s.stats.groupsArrived).toBeGreaterThan(8);
    expect(s.stats.guestsServed).toBeGreaterThan(s.stats.guestsLost);
  });

  it('is deterministic for a seed', () => {
    const a = createDemoState(7);
    const b = createDemoState(7);
    runTicks(a, 3 * MINUTE);
    runTicks(b, 3 * MINUTE);
    expect(serialize(a)).toBe(serialize(b));
  });

  it('continues identically after save/load mid-run', () => {
    const a = createDemoState(9);
    runTicks(a, 2 * MINUTE);
    const b = deserialize(serialize(a));
    runTicks(a, 2 * MINUTE);
    runTicks(b, 2 * MINUTE);
    expect(serialize(b)).toBe(serialize(a));
  });

  it('runs a simulated day quickly', () => {
    const s = createDemoState(1);
    const t0 = performance.now();
    runTicks(s, CONFIG.dayTicks + CONFIG.overtimeTicks);
    expect(performance.now() - t0).toBeLessThan(3000);
  });
});
