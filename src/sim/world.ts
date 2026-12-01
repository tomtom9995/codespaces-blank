import { CATALOG, footprint, isTable, type ObjectType, type Rotation } from './catalog';
import { CONFIG } from './config';
import { DIRS, cellIndex, inBounds } from './grid';
import type { PlacedObject, SimState } from './state';

export type PlaceError = 'outOfBounds' | 'occupied' | 'reserved' | 'noCash';
export type SellError = 'notFound' | 'inUse';
export type Result<E> = { ok: true; id: number } | { ok: false; error: E };

/** Flat cell indices covered by an object at the given placement. */
export function footprintCells(
  state: SimState,
  type: ObjectType,
  x: number,
  z: number,
  rot: Rotation,
): number[] | null {
  const { w, d } = footprint(type, rot);
  const cells: number[] = [];
  for (let dz = 0; dz < d; dz++) {
    for (let dx = 0; dx < w; dx++) {
      if (!inBounds(state.grid, x + dx, z + dz)) return null;
      cells.push(cellIndex(state.grid, x + dx, z + dz));
    }
  }
  return cells;
}

/** Validates a placement without changing state (used for the green/red preview). */
export function canPlace(
  state: SimState,
  type: ObjectType,
  x: number,
  z: number,
  rot: Rotation,
): PlaceError | null {
  const cells = footprintCells(state, type, x, z, rot);
  if (!cells) return 'outOfBounds';
  if (cells.some((c) => c === state.entrance || c === state.waitCell)) return 'reserved';
  if (cells.some((c) => state.occupancy[c] !== 0)) return 'occupied';
  if (state.cash < CATALOG[type].cost) return 'noCash';
  return null;
}

export function placeObject(
  state: SimState,
  type: ObjectType,
  x: number,
  z: number,
  rot: Rotation = 0,
): Result<PlaceError> {
  const err = canPlace(state, type, x, z, rot);
  if (err) return { ok: false, error: err };
  const id = state.nextId++;
  state.objects.push({ id, type, x, z, rot });
  for (const c of footprintCells(state, type, x, z, rot) ?? []) state.occupancy[c] = id;
  state.cash -= CATALOG[type].cost;
  return { ok: true, id };
}

export function sellObject(state: SimState, id: number): Result<SellError> {
  const idx = state.objects.findIndex((o) => o.id === id);
  const obj = state.objects[idx];
  if (!obj) return { ok: false, error: 'notFound' };
  const busy =
    state.groups.some((g) => g.tableId === id) ||
    state.guests.some((g) => g.seatId === id) ||
    state.dirtyTables.includes(id) ||
    state.staff.some((s) => s.taskId !== 0 && s.targetId === id) ||
    state.orders.some((o) => o.pickupId === id);
  if (busy) {
    return { ok: false, error: 'inUse' };
  }
  state.objects.splice(idx, 1);
  for (let i = 0; i < state.occupancy.length; i++) if (state.occupancy[i] === id) state.occupancy[i] = 0;
  state.cash += Math.floor(CATALOG[obj.type].cost * CONFIG.sellRefund);
  return { ok: true, id };
}

export function objectById(state: SimState, id: number): PlacedObject | undefined {
  return state.objects.find((o) => o.id === id);
}

export function objectAt(state: SimState, x: number, z: number): PlacedObject | undefined {
  if (!inBounds(state.grid, x, z)) return undefined;
  const id = state.occupancy[cellIndex(state.grid, x, z)] ?? 0;
  return id ? objectById(state, id) : undefined;
}

/** Guests can walk on cells without objects. */
export function isWalkable(state: SimState, index: number): boolean {
  return state.occupancy[index] === 0;
}

export interface TableSeating {
  tableId: number;
  capacity: number;
  chairIds: number[];
}

/**
 * Assigns chairs to tables: a chair belongs to a table if it is orthogonally
 * adjacent to one of the table's cells. Tables claim chairs in id order (first
 * table wins a shared chair), each up to its capacity.
 */
export function computeSeating(state: SimState): TableSeating[] {
  const claimed = new Set<number>();
  const result: TableSeating[] = [];
  for (const table of state.objects) {
    if (!isTable(table.type)) continue;
    const capacity = CATALOG[table.type].seats ?? 0;
    const chairIds: number[] = [];
    const candidates = new Set<number>();
    for (const c of footprintCells(state, table.type, table.x, table.z, table.rot) ?? []) {
      const cx = c % state.grid.width;
      const cz = Math.floor(c / state.grid.width);
      for (const d of DIRS) {
        const n = objectAt(state, cx + d.x, cz + d.z);
        if (n && n.type === 'chair') candidates.add(n.id);
      }
    }
    for (const id of [...candidates].sort((a, b) => a - b)) {
      if (chairIds.length >= capacity) break;
      if (claimed.has(id)) continue;
      claimed.add(id);
      chairIds.push(id);
    }
    result.push({ tableId: table.id, capacity, chairIds });
  }
  return result;
}
