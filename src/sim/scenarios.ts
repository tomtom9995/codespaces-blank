import { placeFixtures } from './fixtures';
import { levelFor } from './career';
import type { ObjectType, Rotation } from './catalog';
import { LOCATIONS } from './content';
import { checkGoals } from './goals';
import { generateReservations } from './reservations';
import { addToMenu, learnRecipe } from './menu';
import { generateCandidates, hireStaff } from './staff';
import { DEFAULT_SETUP, createSimState, type RestaurantSetup, type SimState } from './state';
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
 * a plant, one waiter and one cook. The rest of the room is the player's to fill.
 */
export function createNewGame(seed: number, setup: RestaurantSetup = DEFAULT_SETUP): SimState {
  const s = createSimState(seed, setup);
  s.layout = setup.location;
  s.cash = 1e6;
  const put = placer(s);
  put('stove', 0, 0);
  put('counter', 2, 0);
  addTable4(put, 5, 3);
  addTable4(put, 5, 7);
  addTable2(put, 2, 7);
  addTable2(put, 9, 7);
  put('plant', 11, 0);
  hireStaff(s, 'waiter', { skill: 2 });
  hireStaff(s, 'cook', { skill: 2 });
  placeFixtures(s);
  s.cash = LOCATIONS[setup.location].startCash;
  generateCandidates(s);
  generateReservations(s);
  return s;
}

/**
 * Demo: a fully furnished restaurant – kitchen with two stoves and counters,
 * three 2-person and three 4-person tables, decor, a fuller menu and a team
 * of two waiters, two cooks and a host.
 */
export function createDemoState(seed: number, setup: RestaurantSetup = DEFAULT_SETUP): SimState {
  const s = createSimState(seed, setup);
  s.layout = setup.location;
  s.cash = 1e6;
  s.career.level = 4; // furnish freely, the fitting level is set at the end
  const put = placer(s);

  put('stove', 0, 0);
  put('stove', 2, 0);
  put('counter', 0, 2);
  put('counter', 2, 2);
  put('plant', 11, 0);
  put('plant', 0, 15);
  put('plant', 11, 15);
  put('lamp', 4, 0);
  put('shelf', 0, 5, 1);
  put('aquarium', 9, 14);
  put('lamp', 0, 11);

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
  hireStaff(s, 'waiter', { skill: 3 });
  hireStaff(s, 'waiter', { skill: 2 });
  hireStaff(s, 'cook', { skill: 3 });
  hireStaff(s, 'cook', { skill: 2 });
  hireStaff(s, 'host', { skill: 2 });
  // A couple of extra recipes so the menu covers every course.
  for (const r of ['caprese', 'lasagne', 'pannacotta']) {
    learnRecipe(s, r);
    addToMenu(s, r);
  }
  s.cash = 5000;
  generateCandidates(s);
  generateReservations(s);
  // Goals met by the setup itself are not news.
  checkGoals(s);
  s.events = [];
  // The demo shows a grown restaurant: its level fits what is built.
  placeFixtures(s);
  const lvl = levelFor(s);
  s.career = { level: lvl, history: [{ level: lvl, day: 1 }] };
  return s;
}
