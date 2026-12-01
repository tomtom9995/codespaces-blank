import { CATALOG, footprint, isTable, type ObjectType, type Rotation } from './catalog';
import { CONFIG } from './config';
import { DIRS, cellIndex, inBounds } from './grid';
import { findPath } from './pathfinding';
import type { PlacedObject, SimState } from './state';
import { cellBuildable, cellOpen, edgeOpen, reservedCells } from './zones';

export type PlaceError = 'outOfBounds' | 'occupied' | 'reserved' | 'noCash' | 'locked';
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
  const reserved = reservedCells(state);
  if (cells.some((c) => reserved.includes(c))) return 'reserved';
  if (cells.some((c) => !cellBuildable(state, c % state.grid.width, Math.floor(c / state.grid.width)))) return 'locked';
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
  if (objectBusy(state, id)) {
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

/** Per-state cache of which cells are open today (zones, season, weather, permits). */
const openCache = new WeakMap<SimState, { key: string; mask: Uint8Array }>();

export function openMask(state: SimState): Uint8Array {
  const e = state.expansions;
  const heaters = state.objects.filter((o) => o.type === 'heater').length;
  const key = `${state.day}|${e.terrace.level}|${e.terrace.permitUntil}|${e.garden.level}|${state.calendar.weather}|${state.calendar.temperature}|${heaters}`;
  const hit = openCache.get(state);
  if (hit && hit.key === key) return hit.mask;
  const { width, depth } = state.grid;
  const mask = new Uint8Array(width * depth);
  for (let z = 0; z < depth; z++) for (let x = 0; x < width; x++) mask[z * width + x] = cellOpen(state, x, z) ? 1 : 0;
  openCache.set(state, { key, mask });
  return mask;
}

/** Guests and staff can walk on open cells without objects. */
export function isWalkable(state: SimState, index: number): boolean {
  return state.occupancy[index] === 0 && openMask(state)[index] === 1;
}

/** A* between two cells honouring walls, zones and furniture (goal may be blocked). */
export function pathBetween(state: SimState, start: number, goal: number): number[] | null {
  return findPath(
    state.grid,
    start,
    goal,
    (i) => isWalkable(state, i),
    (a, b) => edgeOpen(state, a, b),
  );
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
  const mask = openMask(state);
  for (const table of state.objects) {
    if (!isTable(table.type)) continue;
    if (mask[cellIndex(state.grid, table.x, table.z)] !== 1) continue;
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

// ------------------------------------------------------------------ Sets, moving, undo

export type SetId = 'set2' | 'set4';

export interface SetDef {
  id: SetId;
  name: string;
  icon: string;
  hint: string;
}

export const SETS: Readonly<Record<SetId, SetDef>> = {
  set2: { id: 'set2', name: '2er-Set', icon: '🍽️', hint: 'Tisch + 2 Stühle' },
  set4: { id: 'set4', name: '4er-Set', icon: '🍽️', hint: 'Tisch + 4 Stühle' },
};

export interface SetPart {
  type: ObjectType;
  x: number;
  z: number;
  rot: Rotation;
}

/** Table plus chairs around it; (x, z) is the table's top-left cell. */
export function setParts(id: SetId, x: number, z: number, rot: Rotation): SetPart[] {
  const r = (rot % 2) as 0 | 1;
  if (id === 'set2') {
    return r === 0
      ? [
          { type: 'table2', x, z, rot: 0 },
          { type: 'chair', x: x - 1, z, rot: 1 },
          { type: 'chair', x: x + 1, z, rot: 3 },
        ]
      : [
          { type: 'table2', x, z, rot: 0 },
          { type: 'chair', x, z: z - 1, rot: 0 },
          { type: 'chair', x, z: z + 1, rot: 2 },
        ];
  }
  return r === 0
    ? [
        { type: 'table4', x, z, rot: 0 },
        { type: 'chair', x, z: z - 1, rot: 0 },
        { type: 'chair', x: x + 1, z: z - 1, rot: 0 },
        { type: 'chair', x, z: z + 1, rot: 2 },
        { type: 'chair', x: x + 1, z: z + 1, rot: 2 },
      ]
    : [
        { type: 'table4', x, z, rot: 1 },
        { type: 'chair', x: x - 1, z, rot: 1 },
        { type: 'chair', x: x - 1, z: z + 1, rot: 1 },
        { type: 'chair', x: x + 1, z, rot: 3 },
        { type: 'chair', x: x + 1, z: z + 1, rot: 3 },
      ];
}

export function setCost(id: SetId): number {
  return setParts(id, 0, 0, 0).reduce((a, p) => a + CATALOG[p.type].cost, 0);
}

/** Validates a whole set (cells must be free, buildable and distinct). */
export function canPlaceSet(state: SimState, id: SetId, x: number, z: number, rot: Rotation): PlaceError | null {
  const parts = setParts(id, x, z, rot);
  const seen = new Set<number>();
  for (const p of parts) {
    const err = canPlace(state, p.type, p.x, p.z, p.rot);
    if (err && err !== 'noCash') return err;
    for (const c of footprintCells(state, p.type, p.x, p.z, p.rot) ?? []) {
      if (seen.has(c)) return 'occupied';
      seen.add(c);
    }
  }
  if (state.cash < setCost(id)) return 'noCash';
  return null;
}

/** Places a table with its chairs in one go; returns all new ids. */
export function placeSet(
  state: SimState,
  id: SetId,
  x: number,
  z: number,
  rot: Rotation,
): { ok: true; ids: number[] } | { ok: false; error: PlaceError } {
  const err = canPlaceSet(state, id, x, z, rot);
  if (err) return { ok: false, error: err };
  const ids: number[] = [];
  for (const p of setParts(id, x, z, rot)) {
    const r = placeObject(state, p.type, p.x, p.z, p.rot);
    if (r.ok) ids.push(r.id);
  }
  return { ok: true, ids };
}

function objectBusy(state: SimState, id: number): boolean {
  return (
    state.groups.some((g) => g.tableId === id) ||
    state.guests.some((g) => g.seatId === id) ||
    state.dirtyTables.includes(id) ||
    state.staff.some((s) => s.taskId !== 0 && s.targetId === id) ||
    state.orders.some((o) => o.pickupId === id)
  );
}

/** Moves (and/or rotates) an object for free. */
export function moveObject(state: SimState, id: number, x: number, z: number, rot: Rotation): Result<PlaceError | SellError> {
  const obj = objectById(state, id);
  if (!obj) return { ok: false, error: 'notFound' };
  if (objectBusy(state, id)) return { ok: false, error: 'inUse' };
  const old = footprintCells(state, obj.type, obj.x, obj.z, obj.rot) ?? [];
  for (const c of old) state.occupancy[c] = 0;
  const cash = state.cash;
  state.cash = Number.MAX_SAFE_INTEGER; // moving is free
  const err = canPlace(state, obj.type, x, z, rot);
  state.cash = cash;
  if (err) {
    for (const c of old) state.occupancy[c] = id;
    return { ok: false, error: err };
  }
  obj.x = x;
  obj.z = z;
  obj.rot = rot;
  for (const c of footprintCells(state, obj.type, x, z, rot) ?? []) state.occupancy[c] = id;
  return { ok: true, id };
}

/** Undo of a fresh placement: removes the objects and refunds the full price. */
export function undoPlacement(state: SimState, ids: number[]): Result<SellError> {
  if (ids.some((id) => !objectById(state, id))) return { ok: false, error: 'notFound' };
  if (ids.some((id) => objectBusy(state, id))) return { ok: false, error: 'inUse' };
  for (const id of ids) {
    const obj = objectById(state, id);
    if (!obj) continue;
    state.objects = state.objects.filter((o) => o.id !== id);
    for (let i = 0; i < state.occupancy.length; i++) if (state.occupancy[i] === id) state.occupancy[i] = 0;
    state.cash += CATALOG[obj.type].cost;
  }
  return { ok: true, id: ids[0] ?? 0 };
}
