import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/sim/catalog';
import { cellIndex, cellOf } from '../src/sim/grid';
import { createSimState } from '../src/sim/state';
import { canPlace, computeSeating, objectAt, placeObject, sellObject } from '../src/sim/world';

describe('placing and selling objects', () => {
  it('places an object, charges its cost and occupies its footprint', () => {
    const s = createSimState(1);
    const cash0 = s.cash;
    const r = placeObject(s, 'table4', 3, 4, 0);
    expect(r.ok).toBe(true);
    expect(s.cash).toBe(cash0 - CATALOG.table4.cost);
    expect(objectAt(s, 3, 4)?.type).toBe('table4');
    expect(objectAt(s, 4, 4)?.type).toBe('table4');
    expect(objectAt(s, 5, 4)).toBeUndefined();
  });

  it('rotates footprints', () => {
    const s = createSimState(1);
    placeObject(s, 'stove', 0, 0, 1);
    expect(objectAt(s, 0, 1)?.type).toBe('stove');
    expect(objectAt(s, 1, 0)).toBeUndefined();
  });

  it('rejects overlap, out-of-bounds, the entrance and missing cash', () => {
    const s = createSimState(1);
    placeObject(s, 'plant', 5, 5);
    expect(canPlace(s, 'table4', 4, 5, 0)).toBe('occupied');
    expect(canPlace(s, 'table4', 11, 0, 0)).toBe('locked');
    expect(canPlace(s, 'table4', 19, 0, 0)).toBe('outOfBounds');
    expect(canPlace(s, 'plant', -1, 0, 0)).toBe('outOfBounds');
    const door = cellOf(s.grid, s.entrance);
    expect(canPlace(s, 'plant', door.x, door.z, 0)).toBe('reserved');
    const wait = cellOf(s.grid, s.waitCell);
    expect(canPlace(s, 'plant', wait.x, wait.z, 0)).toBe('reserved');
    s.cash = 10;
    expect(placeObject(s, 'stove', 0, 0)).toEqual({ ok: false, error: 'noCash' });
  });

  it('sells for half the price and frees the cells', () => {
    const s = createSimState(1);
    const r = placeObject(s, 'stove', 0, 0);
    if (!r.ok) throw new Error('place failed');
    const cashAfterBuy = s.cash;
    expect(sellObject(s, r.id).ok).toBe(true);
    expect(s.cash).toBe(cashAfterBuy + CATALOG.stove.cost / 2);
    expect(s.occupancy.every((o) => o === 0)).toBe(true);
    expect(sellObject(s, r.id)).toEqual({ ok: false, error: 'notFound' });
  });

  it('does not change state when placement fails', () => {
    const s = createSimState(1);
    const before = JSON.stringify(s);
    placeObject(s, 'table4', 11, 0);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('seating', () => {
  it('assigns adjacent chairs to tables up to capacity', () => {
    const s = createSimState(1);
    placeObject(s, 'table2', 5, 5);
    for (const [x, z] of [
      [4, 5],
      [6, 5],
      [5, 4],
    ] as const) {
      placeObject(s, 'chair', x, z);
    }
    const seating = computeSeating(s);
    expect(seating).toHaveLength(1);
    expect(seating[0]?.capacity).toBe(2);
    expect(seating[0]?.chairIds).toHaveLength(2);
  });

  it('a chair shared by two tables belongs to the first table only', () => {
    const s = createSimState(1);
    placeObject(s, 'table2', 3, 3);
    placeObject(s, 'table2', 5, 3);
    placeObject(s, 'chair', 4, 3);
    const [a, b] = computeSeating(s);
    expect(a?.chairIds).toHaveLength(1);
    expect(b?.chairIds).toHaveLength(0);
  });

  it('ignores chairs that only touch diagonally', () => {
    const s = createSimState(1);
    placeObject(s, 'table2', 3, 3);
    placeObject(s, 'chair', 4, 4);
    expect(computeSeating(s)[0]?.chairIds).toEqual([]);
    expect(cellIndex(s.grid, 4, 4)).toBeGreaterThan(0);
  });
});

describe('table sets, moving and undo', () => {
  it('a 4-set places a table with four chairs facing it, as one purchase', async () => {
    const { placeSet, setCost } = await import('../src/sim/world');
    const s = createSimState(1);
    const cash = s.cash;
    const r = placeSet(s, 'set4', 4, 4, 0);
    expect(r.ok).toBe(true);
    expect(s.objects.filter((o) => o.type === 'chair')).toHaveLength(4);
    expect(s.cash).toBe(cash - setCost('set4'));
    expect(computeSeating(s)[0]?.chairIds).toHaveLength(4);
    // Rotated variant also works and the seats belong to the table.
    expect(placeSet(s, 'set2', 9, 9, 1).ok).toBe(true);
    expect(computeSeating(s).map((t) => t.chairIds.length).sort()).toEqual([2, 4]);
  });

  it('a set is all-or-nothing', async () => {
    const { placeSet } = await import('../src/sim/world');
    const s = createSimState(1);
    placeObject(s, 'plant', 3, 4);
    const before = JSON.stringify(s.objects);
    expect(placeSet(s, 'set2', 4, 4, 0)).toEqual({ ok: false, error: 'occupied' });
    expect(JSON.stringify(s.objects)).toBe(before);
  });

  it('moving is free and validated', async () => {
    const { moveObject } = await import('../src/sim/world');
    const s = createSimState(1);
    const r = placeObject(s, 'stove', 0, 0);
    if (!r.ok) throw new Error('place');
    placeObject(s, 'plant', 5, 5);
    const cash = s.cash;
    expect(moveObject(s, r.id, 4, 5, 0)).toEqual({ ok: false, error: 'occupied' });
    expect(moveObject(s, r.id, 2, 3, 1).ok).toBe(true);
    expect(objectAt(s, 2, 4)?.type).toBe('stove');
    expect(objectAt(s, 0, 0)).toBeUndefined();
    expect(s.cash).toBe(cash);
  });

  it('undo refunds the full price', async () => {
    const { placeSet, undoPlacement } = await import('../src/sim/world');
    const s = createSimState(1);
    const cash = s.cash;
    const r = placeSet(s, 'set4', 4, 4, 0);
    if (!r.ok) throw new Error('place');
    expect(undoPlacement(s, r.ids).ok).toBe(true);
    expect(s.cash).toBe(cash);
    expect(s.objects).toHaveLength(0);
  });
});
