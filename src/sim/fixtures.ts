/**
 * Pre-placed fixtures: a bar, a fountain, an aquarium and bookshelves stand in
 * fixed spots from the start, greyed out. Buying one unlocks it (some need a
 * career level). Saves placing big decor by hand and shows what is possible.
 */
import { CATALOG, type ObjectType, type Rotation } from './catalog';
import type { SimState } from './state';
import { blocksAccess, footprintCells, objectById } from './world';
import { cellBuildable, hasBackroom, reservedCells } from './zones';

interface Spot {
  type: ObjectType;
  /** Candidate places, the first free one is used. */
  at: readonly [number, number, Rotation][];
}

/** Level needed to unlock each fixture. */
export const FIXTURE_LEVEL: Partial<Record<ObjectType, number>> = { shelf: 1, aquarium: 2, bar: 2, fountain: 3 };

const SPOTS: readonly Spot[] = [
  { type: 'bar', at: [[9, 13, 0], [1, 12, 0], [9, 12, 0], [0, 10, 0], [6, 5, 0], [0, 12, 0]] },
  { type: 'shelf', at: [[0, 3, 0], [0, 4, 0], [0, 6, 0], [0, 8, 0]] },
  { type: 'shelf', at: [[11, 3, 0], [11, 4, 0], [11, 6, 0], [9, 6, 0], [9, 8, 0], [8, 8, 0]] },
  { type: 'aquarium', at: [[9, 0, 0], [6, 0, 0], [4, 0, 0], [7, 7, 1], [0, 10, 1]] },
  { type: 'fountain', at: [[9, 9, 0], [1, 9, 0], [5, 10, 0], [9, 4, 0]] },
];

function fits(state: SimState, type: ObjectType, x: number, z: number, rot: Rotation): number[] | null {
  const cells = footprintCells(state, type, x, z, rot);
  if (!cells) return null;
  const w = state.grid.width;
  const reserved = new Set(reservedCells(state));
  for (const c of cells) {
    if (reserved.has(c) || state.occupancy[c] !== 0) return null;
    if (!cellBuildable(state, c % w, Math.floor(c / w))) return null;
    // Main room only (inside the current premises – cellBuildable checks the storage).
    if (c % w >= 12 || Math.floor(c / w) >= 16) return null;
  }
  if (blocksAccess(state, [{ type, cells }])) return null;
  return cells;
}

/** Adds the fixtures that are not there yet, wherever a candidate spot is free. */
export function placeFixtures(state: SimState): void {
  // The starter shop stays uncluttered: only shelves along the walls. The
  // back room makes space for bar and aquarium, the fountain needs a big room.
  const small = state.premises === 'small';
  for (const spot of SPOTS) {
    if (small && (spot.type === 'fountain' || (!hasBackroom(state) && spot.type !== 'shelf'))) continue;
    const have = state.objects.filter((o) => o.type === spot.type).length;
    const wanted = SPOTS.filter((s) => s.type === spot.type).length;
    if (have >= wanted) continue;
    for (const [x, z, rot] of spot.at) {
      const cells = fits(state, spot.type, x, z, rot);
      if (!cells) continue;
      const id = state.nextId++;
      state.objects.push({ id, type: spot.type, x, z, rot, locked: true });
      for (const c of cells) state.occupancy[c] = id;
      break;
    }
  }
}

export type FixtureError = 'notFound' | 'noCash' | 'levelLocked';

export function unlockCost(type: ObjectType): number {
  return CATALOG[type].cost;
}

export function unlockFixture(state: SimState, id: number): true | FixtureError {
  const o = objectById(state, id);
  if (!o || !o.locked) return 'notFound';
  if (state.career.level < (FIXTURE_LEVEL[o.type] ?? 1)) return 'levelLocked';
  const cost = unlockCost(o.type);
  if (state.cash < cost) return 'noCash';
  state.cash -= cost;
  o.locked = false;
  return true;
}
