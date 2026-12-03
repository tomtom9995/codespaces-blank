import { describe, expect, it } from 'vitest';
import { snapSpot } from '../src/sim/placement';
import { createNewGame } from '../src/sim/scenarios';
import { canPlaceSet } from '../src/sim/world';
import type { Rotation } from '../src/sim/catalog';

describe('smart placing (PL-1)', () => {
  it('keeps a spot that fits', () => {
    expect(snapSpot(3, 3, 0, () => null)).toEqual({ x: 3, z: 3, rot: 0, snapped: false });
  });

  it('snaps to the nearest free cell, then turns', () => {
    const free = (x: number, z: number, r: Rotation) => (x === 4 && z === 3 && r === 0 ? null : 'occupied');
    expect(snapSpot(3, 3, 0, free)).toEqual({ x: 4, z: 3, rot: 0, snapped: true });
    const turned = (x: number, z: number, r: Rotation) => (x === 3 && z === 3 && r === 1 ? null : 'outOfBounds');
    expect(snapSpot(3, 3, 0, turned)).toEqual({ x: 3, z: 3, rot: 1, snapped: true });
    expect(snapSpot(3, 3, 0, turned, false)).toBeNull();
  });

  it('does not hide money or level problems behind another spot', () => {
    expect(snapSpot(3, 3, 0, () => 'noCash')).toBeNull();
    expect(snapSpot(3, 3, 0, () => 'tableLimit')).toBeNull();
  });

  it('a table set tapped on a wall lands next to it in the real room', () => {
    const s = createNewGame(1);
    s.cash = 1e5;
    const check = (x: number, z: number, r: Rotation) => canPlaceSet(s, 'set2', x, z, r);
    let hits = 0;
    for (let z = 0; z < 16; z++)
      for (let x = 0; x < 12; x++) {
        if (check(x, z, 0) === null) continue;
        const spot = snapSpot(x, z, 0, check);
        if (spot) {
          expect(check(spot.x, spot.z, spot.rot)).toBeNull();
          expect(Math.abs(spot.x - x) + Math.abs(spot.z - z)).toBeLessThanOrEqual(2);
          hits++;
        }
      }
    expect(hits).toBeGreaterThan(0);
  });
});
