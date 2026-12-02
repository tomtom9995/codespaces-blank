import { outdoorWeather, season } from './calendar';
import { cellIndex, inBounds } from './grid';
import { LAYOUTS } from './content';
import { DOOR_X, FOYER_FURNITURE, MAIN_D, MAIN_W, SMALL_ROOM, foyerCells, type SimState } from './state';

/**
 * The lot: main room (12×16) with the door at the front, terrace rows on the
 * sidewalk in front (split by an aisle to the door), a garden to the right and
 * the street corner (not usable) in front of the garden.
 */
export type Zone = 'main' | 'terrace' | 'garden' | 'aisle' | 'street';

export const GARDEN_DOOR_Z = 8;
export const TERRACE_ROWS = [2, 3] as const; // rows owned at level 1, 2
export const GARDEN_COLS = [4, 8] as const; // columns owned at level 1, 2

export function zoneAt(x: number, z: number): Zone {
  if (x < MAIN_W && z < MAIN_D) return 'main';
  if (x < MAIN_W) return x === DOOR_X ? 'aisle' : 'terrace';
  if (z < MAIN_D) return 'garden';
  return 'street';
}

export function isOutdoorZone(zone: Zone): boolean {
  return zone === 'terrace' || zone === 'garden';
}

/** Owned = bought; may still be closed today (winter, rain, no permit). */
export function zoneOwned(state: SimState, x: number, z: number): boolean {
  const zone = zoneAt(x, z);
  if (zone === 'main' || zone === 'aisle') return true;
  if (zone === 'terrace') {
    const lvl = state.expansions.terrace.level;
    return lvl > 0 && z - MAIN_D < (TERRACE_ROWS[lvl - 1] ?? 0);
  }
  if (zone === 'garden') {
    const lvl = state.expansions.garden.level;
    return lvl > 0 && x - MAIN_W < (GARDEN_COLS[lvl - 1] ?? 0);
  }
  return false;
}

/** Heaters (Heizpilze) let guests sit outside on cooler days. */
function hasHeater(state: SimState, zone: Zone): boolean {
  return state.objects.some((o) => o.type === 'heater' && zoneAt(o.x, o.z) === zone);
}

export function outdoorOpen(state: SimState, zone: 'terrace' | 'garden'): boolean {
  if (zone === 'terrace') {
    const t = state.expansions.terrace;
    if (t.level === 0 || t.permitUntil < state.day) return false;
  } else if (state.expansions.garden.level === 0) return false;
  if (outdoorWeather(state)) return true;
  // With a heater: any dry day outside of winter above 3 °C.
  const w = state.calendar.weather;
  return hasHeater(state, zone) && w !== 'rain' && w !== 'snow' && state.calendar.temperature >= 3 && season(state) !== 'winter';
}

/** Walls / pillars of the room's floor plan. */
export function isStructure(state: SimState, x: number, z: number): boolean {
  if (FOYER_FURNITURE.some((f) => f.x === x && f.z === z)) return true;
  if (outsidePremises(state, x, z)) return true;
  return LAYOUTS[state.layout].blocks.some((b) => x >= b.x && x < b.x + b.w && z >= b.z && z < b.z + b.d);
}

/** Whether a cell can be walked on / used today. */
export function cellOpen(state: SimState, x: number, z: number): boolean {
  if (!inBounds(state.grid, x, z)) return false;
  if (isStructure(state, x, z)) return false;
  const zone = zoneAt(x, z);
  if (zone === 'main' || zone === 'aisle') return true;
  if (zone === 'street') return false;
  return zoneOwned(state, x, z) && outdoorOpen(state, zone);
}

export function cellBuildable(state: SimState, x: number, z: number): boolean {
  if (isStructure(state, x, z)) return false;
  const zone = zoneAt(x, z);
  return zone !== 'aisle' && zone !== 'street' && zoneOwned(state, x, z);
}

/**
 * Walls between zones: main ↔ garden only through the garden door,
 * main ↔ terrace only through the front door.
 */
export function edgeOpen(state: SimState, from: number, to: number): boolean {
  const w = state.grid.width;
  const ax = from % w;
  const az = Math.floor(from / w);
  const bx = to % w;
  const bz = Math.floor(to / w);
  const za = zoneAt(ax, az);
  const zb = zoneAt(bx, bz);
  if (za === zb) return true;
  const pair = [za, zb].sort().join('|');
  if (pair === 'garden|main') return az === GARDEN_DOOR_Z && bz === GARDEN_DOOR_Z;
  if (pair === 'main|terrace') return false;
  if (pair === 'aisle|main') return ax === DOOR_X && bx === DOOR_X;
  return true;
}

/** Cells that are never buildable (door path, queue spot, garden door). */
export function reservedCells(state: SimState): number[] {
  const g = state.grid;
  const cells = [...foyerCells(g.width), cellIndex(g, MAIN_W, GARDEN_DOOR_Z)];
  for (let z = MAIN_D; z < g.depth; z++) cells.push(cellIndex(g, DOOR_X, z));
  return cells;
}

/** The starter shop has turned the storage behind the kitchen into a back room. */
export function hasBackroom(state: SimState): boolean {
  return state.premises === 'small' && state.expansions.annex.kind === 'backroom';
}

/** Usable part of the main room (null = all of it). */
export function premisesRect(state: SimState): { x0: number; x1: number; z0: number; z1: number } | null {
  if (state.premises !== 'small') return null;
  return hasBackroom(state) ? { ...SMALL_ROOM, z0: 0 } : SMALL_ROOM;
}

/** Changes whenever the usable room changes (for caches). */
export function premisesKey(state: SimState): string {
  return `${state.premises}${hasBackroom(state) ? '+back' : ''}`;
}

/** Main-room cells that belong to the storage behind the wall while in the small starter shop. */
export function outsidePremises(state: SimState, x: number, z: number): boolean {
  const r = premisesRect(state);
  if (!r) return false;
  if (x >= MAIN_W || z >= MAIN_D || x < 0 || z < 0) return false;
  return x < r.x0 || x >= r.x1 || z < r.z0 || z >= r.z1;
}
