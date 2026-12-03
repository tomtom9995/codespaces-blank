import { createRegulars } from './regulars';
import { placeFixtures } from './fixtures';
import { levelFor } from './career';
import type { ObjectType, Rotation } from './catalog';
import { LOCATIONS } from './content';
import { checkGoals } from './goals';
import { generateReservations } from './reservations';
import { addToMenu, learnRecipe } from './menu';
import { generateCandidates, hireStaff } from './staff';
import { DEFAULT_SETUP, SMALL_ROOM, createSimState, type RestaurantSetup, type SimState } from './state';
import { placeObject, placeSet } from './world';
import { openingBuzz } from './story';
import { pickDailies } from './dailies';
import { INTRO_SKIP } from './intro';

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
 * New game: a small shop (the front-left part of the building, the rest is
 * storage) with a starter kitchen, three tables, a plant, one waiter and one
 * cook. Moving to bigger premises comes later (career).
 */
export function createNewGame(seed: number, setup: RestaurantSetup = DEFAULT_SETUP): SimState {
  const s = createSimState(seed, setup);
  s.layout = setup.location;
  s.premises = 'small';
  s.cash = 1e6;
  furnishStarter(s);
  hireStaff(s, 'waiter', { skill: 2 });
  hireStaff(s, 'cook', { skill: 2 });
  placeFixtures(s);
  s.regulars = createRegulars(s);
  s.cash = LOCATIONS[setup.location].startCash;
  openingBuzz(s);
  pickDailies(s);
  // Opening night: the first day is a short evening (17–23 h), regular hours from day 2 (P6a).
  s.hours = { open: 17, close: s.nextHours.close };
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
  pickDailies(s);
  // Goals met by the setup itself are not news.
  checkGoals(s);
  s.events = [];
  // The demo shows a grown restaurant: its level fits what is built.
  placeFixtures(s);
  s.regulars = createRegulars(s);
  const lvl = levelFor(s);
  s.career = { level: lvl, history: [{ level: lvl, day: 1 }] };
  s.story.flags.push(INTRO_SKIP); // the demo shows every system
  return s;
}

/** Kitchen and a few tables in the small shop; pieces that do not fit this floor plan are skipped. */
function furnishStarter(s: SimState): void {
  const z0 = SMALL_ROOM.z0;
  const tryPut = (type: ObjectType, x: number, z: number, rot: Rotation = 0) => placeObject(s, type, x, z, rot).ok;
  for (const [x, z] of [
    [0, z0],
    [1, z0 + 1],
  ] as const)
    if (tryPut('stove', x, z)) break;
  for (const [x, z] of [
    [2, z0],
    [3, z0],
    [5, z0],
  ] as const)
    if (tryPut('counter', x, z)) break;
  let tables = 0;
  for (const [set, x, z] of [
    ['set4', 5, z0 + 2],
    ['set2', 2, z0 + 4],
    ['set4', 5, z0 + 6],
    ['set2', 2, z0 + 7],
    ['set2', 7, z0 + 4],
  ] as const) {
    if (tables >= 3) break;
    if (placeSet(s, set, x, z, 0).ok) tables++;
  }
  for (const [x, z] of [
    [8, z0],
    [0, z0 + 3],
  ] as const)
    if (tryPut('plant', x, z)) break;
}
