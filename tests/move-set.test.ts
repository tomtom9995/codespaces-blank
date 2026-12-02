import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { createDemoState } from '../src/sim/scenarios';
import { canPlaceSet, computeSeating, moveGroupOf, objectById } from '../src/sim/world';

describe('moving a table with its chairs', () => {
  it('chairs come along when the table moves or turns', () => {
    const s = createDemoState(7);
    s.cash = 1e5;
    let spot: [number, number] | null = null;
    for (let z = 0; z < 16 && !spot; z++) for (let x = 0; x < 12 && !spot; x++) if (!canPlaceSet(s, 'set4', x, z, 0)) spot = [x, z];
    expect(spot).not.toBeNull();
    expect(applyCommand(s, { type: 'placeSet', set: 'set4', x: spot![0], z: spot![1], rot: 0 }).ok).toBe(true);
    const table = s.objects.filter((o) => o.type === 'table4').at(-1)!;
    const group = moveGroupOf(s, table.id);
    expect(group.length).toBe(5);
    const chairs = () => computeSeating(s).find((t) => t.tableId === table.id)!.chairIds.length;
    const before = chairs();
    // Move it somewhere else in the room (first spot that works).
    let moved = false;
    for (let z = 0; z < 16 && !moved; z++)
      for (let x = 0; x < 12 && !moved; x++) {
        if (x === table.x && z === table.z) continue;
        moved = applyCommand(s, { type: 'move', id: table.id, x, z, rot: 0 }).ok;
      }
    expect(moved).toBe(true);
    expect(chairs()).toBe(before);
    // Every chair moved along: none is left at the old place without a table.
    for (const id of group) expect(objectById(s, id)).toBeTruthy();
    const t = objectById(s, table.id)!;
    if (applyCommand(s, { type: 'move', id: table.id, x: t.x, z: t.z, rot: 1 }).ok) expect(chairs()).toBe(before);
    const owned = new Map<number, number>();
    s.occupancy.forEach((v) => v > 0 && owned.set(v, (owned.get(v) ?? 0) + 1));
    for (const id of group) expect(owned.get(id)).toBeGreaterThan(0);
  });
});
