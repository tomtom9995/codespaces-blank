import { describe, expect, it } from 'vitest';
import { TICKS_PER_SECOND } from '../src/sim/clock';
import { CONFIG } from '../src/sim/config';
import { spawnGroup } from '../src/sim/guests';
import { createDemoState } from '../src/sim/scenarios';
import { runTicks, stepSim } from '../src/sim/sim';
import { createSimState, deserialize, drainEvents, serialize, type SimState } from '../src/sim/state';
import { placeObject } from '../src/sim/world';

const MINUTE = 60 * TICKS_PER_SECOND;

function oneTableState(): SimState {
  const s = createSimState(3);
  placeObject(s, 'table2', 5, 5);
  placeObject(s, 'chair', 4, 5, 1);
  placeObject(s, 'chair', 6, 5, 3);
  return s;
}

/** Steps without random arrivals by pinning the RNG far from spawning. */
function stepNoSpawn(s: SimState, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    s.rng.s = 0x12345678; // first draw of this state is > spawn chance
    stepSim(s);
  }
}

describe('guest lifecycle', () => {
  it('a group walks in, sits down, dines and leaves happily', () => {
    const s = oneTableState();
    const g = spawnGroup(s, 2);
    expect(g?.phase).toBe('arriving');
    const phases = new Set<string>();
    for (let i = 0; i < 2 * MINUTE && s.groups.length > 0; i++) {
      stepNoSpawn(s, 1);
      for (const grp of s.groups) phases.add(grp.phase);
    }
    expect([...phases]).toEqual(expect.arrayContaining(['waiting', 'seating', 'dining', 'leaving']));
    expect(s.groups).toHaveLength(0);
    expect(s.guests).toHaveLength(0);
    expect(s.stats.guestsServed).toBe(2);
    expect(s.stats.guestsLost).toBe(0);
    const types = drainEvents(s).map((e) => e.type);
    expect(types).toEqual(['groupArrived', 'groupSeated', 'groupLeft']);
  });

  it('guests sit on their chairs while dining', () => {
    const s = oneTableState();
    spawnGroup(s, 2);
    for (let i = 0; i < MINUTE && s.groups[0]?.phase !== 'dining'; i++) stepNoSpawn(s, 1);
    expect(s.groups[0]?.phase).toBe('dining');
    const spots = s.guests.map((g) => `${g.x},${g.z}`).sort();
    expect(spots).toEqual(['4,5', '6,5']);
  });

  it('groups too large for any table wait and leave angry', () => {
    const s = oneTableState();
    spawnGroup(s, 4);
    stepNoSpawn(s, CONFIG.patienceTicks + MINUTE);
    expect(s.groups).toHaveLength(0);
    expect(s.stats.guestsLost).toBe(4);
    expect(s.stats.guestsServed).toBe(0);
  });

  it('without tables every arriving guest is lost', () => {
    const s = createSimState(11);
    runTicks(s, 10 * MINUTE);
    expect(s.stats.groupsArrived).toBeGreaterThan(5);
    expect(s.stats.guestsServed).toBe(0);
    expect(s.stats.guestsLost).toBeGreaterThan(0);
  });

  it('turns groups away when the queue is full', () => {
    const s = createSimState(1);
    for (let i = 0; i < CONFIG.maxWaitingGroups; i++) expect(spawnGroup(s, 1)).not.toBeNull();
    expect(spawnGroup(s, 3)).toBeNull();
    expect(s.stats.guestsLost).toBe(3);
  });

  it('occupied tables and chairs cannot be sold', async () => {
    const { sellObject } = await import('../src/sim/world');
    const s = oneTableState();
    spawnGroup(s, 2);
    for (let i = 0; i < MINUTE && s.groups[0]?.phase !== 'dining'; i++) stepNoSpawn(s, 1);
    const table = s.objects.find((o) => o.type === 'table2');
    expect(sellObject(s, table?.id ?? -1)).toEqual({ ok: false, error: 'inUse' });
  });
});

describe('demo restaurant (headless)', () => {
  it('serves guests over 10 minutes and never gets stuck', () => {
    const s = createDemoState(42);
    runTicks(s, 10 * MINUTE);
    expect(s.stats.groupsArrived).toBeGreaterThan(10);
    expect(s.stats.guestsServed).toBeGreaterThan(s.stats.guestsLost);
    // Nobody stands inside furniture except seated guests on chairs.
    for (const g of s.guests) {
      if (Number.isInteger(g.x) && Number.isInteger(g.z)) {
        const id = s.occupancy[g.z * s.grid.width + g.x] ?? 0;
        if (id) expect(s.objects.find((o) => o.id === id)?.type).toBe('chair');
      }
    }
  });

  it('is deterministic for a seed', () => {
    const a = createDemoState(7);
    const b = createDemoState(7);
    runTicks(a, 5 * MINUTE);
    runTicks(b, 5 * MINUTE);
    expect(serialize(a)).toBe(serialize(b));
  });

  it('continues identically after save/load mid-run', () => {
    const a = createDemoState(9);
    runTicks(a, 3 * MINUTE);
    const b = deserialize(serialize(a));
    runTicks(a, 3 * MINUTE);
    runTicks(b, 3 * MINUTE);
    expect(serialize(b)).toBe(serialize(a));
  });

  it('runs a simulated hour quickly', () => {
    const s = createDemoState(1);
    const t0 = performance.now();
    runTicks(s, 60 * MINUTE);
    expect(performance.now() - t0).toBeLessThan(3000);
  });
});
