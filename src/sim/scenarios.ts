import type { Rotation } from './catalog';
import { createSimState, type SimState } from './state';
import { placeObject } from './world';

/**
 * A furnished starter restaurant: kitchen along the back wall, a counter,
 * three 2-person and three 4-person tables with chairs, plants.
 * Front edge (z = 15) holds the door at x = 6.
 */
export function createDemoState(seed: number): SimState {
  const s = createSimState(seed);
  s.cash = 20000;
  const put = (type: Parameters<typeof placeObject>[1], x: number, z: number, rot: Rotation = 0) => {
    const r = placeObject(s, type, x, z, rot);
    if (!r.ok) throw new Error(`demo: cannot place ${type} at ${x},${z}: ${r.error}`);
  };

  // Kitchen
  put('stove', 0, 0);
  put('stove', 2, 0);
  put('counter', 0, 2);
  put('counter', 2, 2);
  put('plant', 11, 0);
  put('plant', 0, 15);
  put('plant', 11, 15);

  // 4-person tables (2×1) with chairs above and below.
  for (const [x, z] of [
    [6, 2],
    [9, 2],
    [6, 6],
  ] as const) {
    put('table4', x, z);
    put('chair', x, z - 1, 0);
    put('chair', x + 1, z - 1, 0);
    put('chair', x, z + 1, 2);
    put('chair', x + 1, z + 1, 2);
  }

  // 2-person tables with chairs left and right.
  for (const [x, z] of [
    [2, 7],
    [2, 11],
    [9, 10],
  ] as const) {
    put('table2', x, z);
    put('chair', x - 1, z, 1);
    put('chair', x + 1, z, 3);
  }
  s.cash = 5000;
  return s;
}
