import type { Rotation } from './catalog';
import type { PlaceError } from './world';

/**
 * Smart placing (PL-1): when the spot under the finger does not fit, look
 * for the nearest spot that does – same rotation first, then turned – so a
 * tap next to a wall or another table still places the piece where it
 * obviously was meant to go.
 */

/** Errors a nearby spot or another rotation can fix (not money, level or limits). */
const SPOT_ERRORS: ReadonlySet<PlaceError> = new Set(['outOfBounds', 'occupied', 'reserved', 'blocksPath']);

export function fixableBySpot(err: PlaceError | null): boolean {
  return err !== null && SPOT_ERRORS.has(err);
}

export interface Spot {
  x: number;
  z: number;
  rot: Rotation;
  /** True when it differs from the tapped spot or the chosen rotation. */
  snapped: boolean;
}

/** Offsets within one cell, nearest first (straight before diagonal). */
const RING: readonly [number, number][] = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
];

/**
 * The tapped spot if it fits, else the nearest that does. `check` returns
 * the error for an anchor cell and rotation. Without `turn` the rotation stays.
 */
export function snapSpot(x: number, z: number, rot: Rotation, check: (x: number, z: number, rot: Rotation) => PlaceError | null, turn = true): Spot | null {
  const first = check(x, z, rot);
  if (first === null) return { x, z, rot, snapped: false };
  if (!fixableBySpot(first)) return null;
  const rots: Rotation[] = turn ? [rot, ((rot + 1) % 4) as Rotation, ((rot + 3) % 4) as Rotation, ((rot + 2) % 4) as Rotation] : [rot];
  for (const r of rots)
    for (const [dx, dz] of RING) {
      if (r === rot && dx === 0 && dz === 0) continue;
      if (check(x + dx, z + dz, r) === null) return { x: x + dx, z: z + dz, rot: r, snapped: true };
    }
  return null;
}
