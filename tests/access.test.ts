import { describe, expect, it } from 'vitest';
import { computeNeeds, topNeed } from '../src/sim/advisor';
import { applyCommand } from '../src/sim/commands';
import { createDemoState } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import { blockedObjects, canPlace } from '../src/sim/world';

describe('walkways', () => {
  it('filling the room never cuts anyone off, and guests still get served', () => {
    const s = createDemoState(7);
    s.cash = 1e6;
    for (let z = 0; z < 16; z++)
      for (let x = 0; x < 12; x++) {
        applyCommand(s, { type: 'placeSet', set: 'set4', x, z, rot: 0 });
        applyCommand(s, { type: 'place', object: 'plant', x, z, rot: 0 });
      }
    expect(blockedObjects(s)).toEqual([]);
    runTicks(s, 1500);
    expect(s.dayStats.served).toBeGreaterThan(0);
  });

  it('refuses a piece that would block the only way, with a clear error', () => {
    const s = createDemoState(7);
    s.cash = 1e6;
    let refused = 0;
    for (let z = 0; z < 16; z++)
      for (let x = 0; x < 12; x++) if (canPlace(s, 'plant', x, z, 0) === 'blocksPath') refused++;
    expect(refused).toBeGreaterThan(0);
  });

  it('old saves with a blocked room get a loud warning instead of "more seats"', () => {
    const s = createDemoState(7);
    // Wall off the tables the way an old save could have it (bypassing the check).
    for (let i = 0; i < s.occupancy.length; i++) {
      const x = i % s.grid.width;
      const z = Math.floor(i / s.grid.width);
      if (s.occupancy[i] === 0 && z < 12 && z > 2 && x > 0 && x < 11) s.occupancy[i] = 99999;
    }
    expect(blockedObjects(s).length).toBeGreaterThan(0);
    const need = topNeed(s);
    expect(need?.id).toBe('access');
    expect(computeNeeds(s).find((n) => n.id === 'seats')?.advice).toContain('Wege');
  });

  it('a blocked table stuck as "in use" can still be moved away', () => {
    const s = createDemoState(7);
    const table = s.objects.find((o) => o.type === 'table4' || o.type === 'table2')!;
    s.dirtyTables.push(table.id);
    expect(applyCommand(s, { type: 'sell', id: table.id }).ok).toBe(false); // reachable + dirty → in use
    for (let i = 0; i < s.occupancy.length; i++) {
      const x = i % s.grid.width;
      const z = Math.floor(i / s.grid.width);
      if (s.occupancy[i] === 0 && z < 12 && z > 2 && x > 0 && x < 11) s.occupancy[i] = 99999;
    }
    expect(blockedObjects(s).some((o) => o.id === table.id)).toBe(true);
    expect(applyCommand(s, { type: 'sell', id: table.id }).ok).toBe(true);
    expect(s.dirtyTables).not.toContain(table.id);
  });
});

describe('reservations', () => {
  it('a party that leaves before sitting down frees its table', async () => {
    const { stepReservations, heldTables } = await import('../src/sim/reservations');
    const s = createDemoState(7);
    runTicks(s, 10);
    const table = s.objects.find((o) => o.type === 'table4' || o.type === 'table2')!;
    s.reservations.push({ id: 999, hour: 11, size: 2, segment: 'regular', tableId: table.id, status: 'arrived', noShow: false } as never);
    expect([...heldTables(s).values()]).toContain(table.id);
    stepReservations(s);
    expect([...heldTables(s).values()]).not.toContain(table.id);
    expect(s.reservations.find((r) => r.id === 999)!.status).toBe('left');
  });
});

describe('foyer', () => {
  it('is kept free and old furniture there is refunded on load', async () => {
    const { serialize, deserialize, foyerCells, FOYER } = await import('../src/sim/state');
    const s = createDemoState(7);
    expect(canPlace(s, 'plant', FOYER.x, FOYER.z, 0)).toBe('reserved');
    // An old save with a plant in the foyer.
    const raw = JSON.parse(serialize(s));
    raw.version = 10;
    const id = 77777;
    raw.objects.push({ id, type: 'plant', x: FOYER.x, z: FOYER.z, rot: 0 });
    raw.occupancy[FOYER.z * s.grid.width + FOYER.x] = id;
    const cash = raw.cash;
    const l = deserialize(JSON.stringify(raw));
    expect(l.objects.some((o) => o.id === id)).toBe(false);
    expect(l.cash).toBe(cash + 30);
    expect(foyerCells(l.grid.width).every((c) => l.occupancy[c] === 0)).toBe(true);
  });
});
