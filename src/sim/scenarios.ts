import type { ObjectType, Rotation } from './catalog';
import { CONFIG } from './config';
import { hireStaff } from './staff';
import { createSimState, type SimState } from './state';
import { placeObject } from './world';

function placer(s: SimState) {
  return (type: ObjectType, x: number, z: number, rot: Rotation = 0) => {
    const r = placeObject(s, type, x, z, rot);
    if (!r.ok) throw new Error(`scenario: cannot place ${type} at ${x},${z}: ${r.error}`);
  };
}

function addTable2(put: ReturnType<typeof placer>, x: number, z: number): void {
  put('table2', x, z);
  put('chair', x - 1, z, 1);
  put('chair', x + 1, z, 3);
}

function addTable4(put: ReturnType<typeof placer>, x: number, z: number): void {
  put('table4', x, z);
  put('chair', x, z - 1, 0);
  put('chair', x + 1, z - 1, 0);
  put('chair', x, z + 1, 2);
  put('chair', x + 1, z + 1, 2);
}

/**
 * New game: a small starter kitchen, two 2-person and two 4-person tables,
 * one waiter and one cook. The rest of the room is the player's to fill.
 */
export function createNewGame(seed: number): SimState {
  const s = createSimState(seed);
  s.cash = 100000;
  const put = placer(s);
  put('stove', 0, 0);
  put('counter', 2, 0);
  addTable4(put, 5, 3);
  addTable4(put, 5, 7);
  addTable2(put, 2, 7);
  addTable2(put, 9, 7);
  hireStaff(s, 'waiter');
  hireStaff(s, 'cook');
  s.cash = CONFIG.startCash;
  return s;
}

/**
 * Demo: a fully furnished restaurant with kitchen, counter, three 2-person and
 * three 4-person tables, plants, two waiters and two cooks.
 */
export function createDemoState(seed: number): SimState {
  const s = createSimState(seed);
  s.cash = 100000;
  const put = placer(s);

  // Kitchen
  put('stove', 0, 0);
  put('stove', 2, 0);
  put('counter', 0, 2);
  put('counter', 2, 2);
  put('plant', 11, 0);
  put('plant', 0, 15);
  put('plant', 11, 15);

  for (const [x, z] of [
    [6, 2],
    [9, 2],
    [6, 6],
  ] as const) {
    addTable4(put, x, z);
  }
  for (const [x, z] of [
    [2, 7],
    [2, 11],
    [9, 10],
  ] as const) {
    addTable2(put, x, z);
  }
  hireStaff(s, 'waiter');
  hireStaff(s, 'waiter');
  hireStaff(s, 'cook');
  hireStaff(s, 'cook');
  s.cash = 5000;
  return s;
}
