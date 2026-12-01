import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/sim/catalog';
import { CONFIG } from '../src/sim/config';
import { cellIndex, cellOf } from '../src/sim/grid';
import { createSimState } from '../src/sim/state';
import { canPlace, computeSeating, objectAt, placeObject, sellObject } from '../src/sim/world';

describe('placing and selling objects', () => {
  it('places an object, charges its cost and occupies its footprint', () => {
    const s = createSimState(1);
    const r = placeObject(s, 'table4', 3, 4, 0);
    expect(r.ok).toBe(true);
    expect(s.cash).toBe(CONFIG.startCash - CATALOG.table4.cost);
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
    expect(canPlace(s, 'table4', 11, 0, 0)).toBe('outOfBounds');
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
