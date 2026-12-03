import { objectValue } from './furnish';
import { t } from '../i18n';
import { CATALOG, footprint, isTable, type ObjectType, type Rotation } from './catalog';
import { CONFIG } from './config';
import { DIRS, cellIndex, inBounds } from './grid';
import { findPath } from './pathfinding';
import type { PlacedObject, SimState } from './state';
import { levelInfo, tableCount } from './career';
import { cellBuildable, cellOpen, edgeOpen, isOutdoorZone, outsidePremises, premisesKey, reservedCells, zoneAt } from './zones';

export type PlaceError = 'outOfBounds' | 'occupied' | 'reserved' | 'noCash' | 'locked' | 'storage' | 'outdoorAuto' | 'blocksPath' | 'tableLimit';
export type SellError = 'notFound' | 'inUse' | 'fixtureLocked' | 'outdoorAuto' | 'passFixed';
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
  checkAccess = true,
): PlaceError | null {
  const cells = footprintCells(state, type, x, z, rot);
  if (!cells) return 'outOfBounds';
  const reserved = reservedCells(state);
  if (cells.some((c) => reserved.includes(c))) return 'reserved';
  const w = state.grid.width;
  if (cells.some((c) => outsidePremises(state, c % w, Math.floor(c / w)))) return 'storage';
  if (cells.some((c) => !cellBuildable(state, c % w, Math.floor(c / w)))) return 'locked';
  // Terrace and garden furnish themselves with their stage.
  if (cells.some((c) => isOutdoorZone(zoneAt(c % w, Math.floor(c / w))))) return 'outdoorAuto';
  if (cells.some((c) => state.occupancy[c] !== 0)) return 'occupied';
  if (isTable(type)) {
    const max = levelInfo(state).maxTables;
    if (Number.isFinite(max) && tableCount(state) >= max) return 'tableLimit';
  }
  if (checkAccess && blocksAccess(state, [{ type, cells }])) return 'blocksPath';
  if (state.cash < CATALOG[type].cost) return 'noCash';
  return null;
}

// ------------------------------------------------------------------ access

/** Furniture people must be able to walk up to. */
function needsAccess(type: ObjectType): boolean {
  return isTable(type) || type === 'chair' || type === 'stove' || type === 'counter';
}

/**
 * Walkable cells reachable on foot from the waiting spot inside the door.
 * `assumeOpen`: treat built areas that are closed today (terrace without
 * permit, bad weather) as open – for checking a layout while building.
 */
export function reachableCells(state: SimState, assumeOpen = false): Uint8Array {
  const n = state.grid.width * state.grid.depth;
  const seen = new Uint8Array(n);
  const start = state.waitCell;
  const floor = assumeOpen ? buildMask(state) : openMask(state);
  const walk = (i: number) => state.occupancy[i] === 0 && floor[i] === 1;
  if (!walk(start)) return seen;
  const queue = [start];
  seen[start] = 1;
  const w = state.grid.width;
  while (queue.length > 0) {
    const c = queue.pop()!;
    const x = c % w;
    const z = Math.floor(c / w);
    for (const { x: dx, z: dz } of DIRS) {
      if (!inBounds(state.grid, x + dx, z + dz)) continue;
      const nb = cellIndex(state.grid, x + dx, z + dz);
      if (seen[nb] || !walk(nb) || !edgeOpen(state, c, nb)) continue;
      seen[nb] = 1;
      queue.push(nb);
    }
  }
  return seen;
}

/** Is any cell next to these cells reachable (through an open edge)? */
function touches(state: SimState, cells: readonly number[], reach: Uint8Array): boolean {
  const w = state.grid.width;
  for (const c of cells) {
    const x = c % w;
    const z = Math.floor(c / w);
    for (const { x: dx, z: dz } of DIRS) {
      if (!inBounds(state.grid, x + dx, z + dz)) continue;
      const nb = cellIndex(state.grid, x + dx, z + dz);
      if (reach[nb] && edgeOpen(state, c, nb)) return true;
    }
  }
  return false;
}

/**
 * Objects nobody can walk up to (from the door): tables, chairs, stoves,
 * counters. Furniture on cells closed today (terrace in winter) is skipped.
 */
export function blockedObjects(state: SimState, reach = reachableCells(state), assumeOpen = false): PlacedObject[] {
  const w = state.grid.width;
  return state.objects.filter((o) => {
    if (!needsAccess(o.type)) return false;
    const cells = footprintCells(state, o.type, o.x, o.z, o.rot) ?? [];
    if (!assumeOpen && cells.some((c) => !cellOpen(state, c % w, Math.floor(c / w)))) return false;
    return !touches(state, cells, reach);
  });
}

/** Cache of the "already blocked" set per layout (same for many candidate checks in a row). */
let beforeCache: { state: SimState; key: number; ids: Set<number> } | null = null;

function layoutKey(state: SimState): number {
  let h = state.objects.length;
  const occ = state.occupancy;
  for (let i = 0; i < occ.length; i++) h = (Math.imul(h, 31) + (occ[i] ?? 0) * (i + 1)) | 0;
  return h;
}

function blockedBefore(state: SimState): Set<number> {
  const key = layoutKey(state);
  if (beforeCache && beforeCache.state === state && beforeCache.key === key) return beforeCache.ids;
  const ids = new Set(blockedObjects(state, reachableCells(state, true), true).map((o) => o.id));
  beforeCache = { state, key, ids };
  return ids;
}

/**
 * Would occupying these cells cut someone off? True if a piece that is
 * reachable now becomes unreachable, or a new table/stove/counter could not be reached.
 */
export function blocksAccess(state: SimState, parts: readonly { type: ObjectType; cells: readonly number[] }[]): boolean {
  if (!parts.some((p) => p.cells.length > 0)) return false;
  const before = blockedBefore(state);
  const saved = parts.flatMap((p) => p.cells.map((c) => [c, state.occupancy[c] ?? 0] as const));
  for (const [c] of saved) state.occupancy[c] = -1;
  try {
    const reach = reachableCells(state, true);
    if (blockedObjects(state, reach, true).some((o) => !before.has(o.id))) return true;
    // Every new table, chair, stove and counter must be reachable – guests need to get to their chair.
    return parts.some((p) => needsAccess(p.type) && !touches(state, p.cells, reach));
  } finally {
    for (const [c, v] of saved) state.occupancy[c] = v;
  }
}

export function placeObject(
  state: SimState,
  type: ObjectType,
  x: number,
  z: number,
  rot: Rotation = 0,
  checkAccess = true,
): Result<PlaceError> {
  const err = canPlace(state, type, x, z, rot, checkAccess);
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
  if (obj.locked) return { ok: false, error: 'fixtureLocked' };
  if (obj.auto) return { ok: false, error: 'outdoorAuto' };
  if (obj.type === 'counter') return { ok: false, error: 'passFixed' };
  if (objectBusy(state, id)) {
    return { ok: false, error: 'inUse' };
  }
  state.objects.splice(idx, 1);
  for (let i = 0; i < state.occupancy.length; i++) if (state.occupancy[i] === id) state.occupancy[i] = 0;
  state.cash += Math.floor(objectValue(obj) * CONFIG.sellRefund);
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

function openMaskKey(state: SimState): string {
  const e = state.expansions;
  const heaters = state.objects.filter((o) => o.type === 'heater').length;
  return `${state.day}|${e.terrace.level}|${e.terrace.permitUntil}|${e.garden.level}|${state.calendar.weather}|${state.calendar.temperature}|${heaters}|${state.layout}|${premisesKey(state)}`;
}

export function openMask(state: SimState): Uint8Array {
  const key = openMaskKey(state);
  const hit = openCache.get(state);
  if (hit && hit.key === key) return hit.mask;
  const { width, depth } = state.grid;
  const mask = new Uint8Array(width * depth);
  for (let z = 0; z < depth; z++) for (let x = 0; x < width; x++) mask[z * width + x] = cellOpen(state, x, z) ? 1 : 0;
  openCache.set(state, { key, mask });
  return mask;
}

/** Cells that are open today or at least built (terrace without permit …) – cached like openMask. */
const buildCache = new WeakMap<SimState, { key: string; mask: Uint8Array }>();
function buildMask(state: SimState): Uint8Array {
  const e = state.expansions;
  const key = `${e.terrace.level}|${e.garden.level}|${state.layout}|${openMaskKey(state)}`;
  const hit = buildCache.get(state);
  if (hit && hit.key === key) return hit.mask;
  const { width, depth } = state.grid;
  const mask = new Uint8Array(width * depth);
  for (let z = 0; z < depth; z++)
    for (let x = 0; x < width; x++) mask[z * width + x] = cellOpen(state, x, z) || cellBuildable(state, x, z) ? 1 : 0;
  buildCache.set(state, { key, mask });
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
  set2: { id: 'set2', name: t('2er-Set'), icon: '🍽', hint: t('Tisch + 2 Stühle') },
  set4: { id: 'set4', name: t('4er-Set'), icon: '🍽', hint: t('Tisch + 4 Stühle') },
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
    const err = canPlace(state, p.type, p.x, p.z, p.rot, false);
    if (err && err !== 'noCash') return err;
    for (const c of footprintCells(state, p.type, p.x, p.z, p.rot) ?? []) {
      if (seen.has(c)) return 'occupied';
      seen.add(c);
    }
  }
  const cells = parts.map((p) => ({ type: p.type, cells: footprintCells(state, p.type, p.x, p.z, p.rot) ?? [] }));
  if (blocksAccess(state, cells)) return 'blocksPath';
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
    const r = placeObject(state, p.type, p.x, p.z, p.rot, false);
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

// ------------------------------------------------------------------ move a table with its chairs

export interface MovePart {
  id: number;
  type: ObjectType;
  x: number;
  z: number;
  rot: Rotation;
}

/** The table plus the chairs that belong to it (or just the object). */
export function moveGroupOf(state: SimState, id: number): number[] {
  const o = objectById(state, id);
  if (!o) return [];
  if (!isTable(o.type)) return [id];
  const chairs = computeSeating(state).find((t) => t.tableId === id)?.chairIds ?? [];
  return [id, ...chairs];
}

/**
 * Where every piece of the group ends up when the lead object goes to (x, z)
 * with rotation `rot`: chairs keep their place around the table and turn with it.
 */
export function planGroupMove(state: SimState, id: number, x: number, z: number, rot: Rotation): MovePart[] {
  const lead = objectById(state, id);
  if (!lead) return [];
  const old = footprint(lead.type, lead.rot);
  const next = footprint(lead.type, rot);
  const ocx = lead.x + old.w / 2;
  const ocz = lead.z + old.d / 2;
  const ncx = x + next.w / 2;
  const ncz = z + next.d / 2;
  const k = (((rot - lead.rot) % 4) + 4) % 4;
  const parts: MovePart[] = [];
  for (const pid of moveGroupOf(state, id)) {
    const o = objectById(state, pid);
    if (!o) continue;
    if (pid === id) {
      parts.push({ id: pid, type: o.type, x, z, rot });
      continue;
    }
    const f = footprint(o.type, o.rot);
    let dx = o.x + f.w / 2 - ocx;
    let dz = o.z + f.d / 2 - ocz;
    // Quarter turns about the vertical axis (same direction as the renderer's rotation.y).
    for (let i = 0; i < k; i++) [dx, dz] = [dz, -dx];
    const r = ((o.rot + k) % 4) as Rotation;
    const nf = footprint(o.type, r);
    parts.push({ id: pid, type: o.type, x: Math.round(ncx + dx - nf.w / 2), z: Math.round(ncz + dz - nf.d / 2), rot: r });
  }
  return parts;
}

/** Validates a group move as if the group were not there. */
export function canMoveGroup(state: SimState, parts: readonly MovePart[]): PlaceError | SellError | null {
  if (parts.some((p) => objectById(state, p.id)?.locked)) return 'fixtureLocked';
  if (parts.some((p) => objectBusy(state, p.id))) return 'inUse';
  const saved: [number, number][] = [];
  state.occupancy.forEach((v, i) => {
    if (parts.some((p) => p.id === v)) saved.push([i, v]);
  });
  for (const [i] of saved) state.occupancy[i] = 0;
  const cash = state.cash;
  state.cash = Number.MAX_SAFE_INTEGER;
  try {
    const seen = new Set<number>();
    for (const p of parts) {
      const err = canPlace(state, p.type, p.x, p.z, p.rot, false);
      if (err) return err;
      for (const c of footprintCells(state, p.type, p.x, p.z, p.rot) ?? []) {
        if (seen.has(c)) return 'occupied';
        seen.add(c);
      }
    }
    const cells = parts.map((p) => ({ type: p.type, cells: footprintCells(state, p.type, p.x, p.z, p.rot) ?? [] }));
    if (blocksAccess(state, cells)) return 'blocksPath';
    return null;
  } finally {
    state.cash = cash;
    for (const [i, v] of saved) state.occupancy[i] = v;
  }
}

/** Moves a table together with its chairs (or a single object) for free. */
export function moveGroup(state: SimState, id: number, x: number, z: number, rot: Rotation): Result<PlaceError | SellError> {
  if (!objectById(state, id)) return { ok: false, error: 'notFound' };
  const parts = planGroupMove(state, id, x, z, rot);
  const err = canMoveGroup(state, parts);
  if (err) return { ok: false, error: err };
  for (let i = 0; i < state.occupancy.length; i++) if (parts.some((p) => p.id === state.occupancy[i])) state.occupancy[i] = 0;
  for (const p of parts) {
    const o = objectById(state, p.id)!;
    o.x = p.x;
    o.z = p.z;
    o.rot = p.rot;
    for (const c of footprintCells(state, p.type, p.x, p.z, p.rot) ?? []) state.occupancy[c] = p.id;
  }
  return { ok: true, id };
}

/**
 * The kitchen pass (where plates go out) belongs to the kitchen: there is
 * always one next to a stove. Placed for free when missing (new game, old
 * saves without one, first stove after selling everything).
 */
export function ensurePass(state: SimState): void {
  if (state.objects.some((o) => o.type === 'counter')) return;
  const cash = state.cash;
  state.cash = Number.MAX_SAFE_INTEGER;
  try {
    for (const st of state.objects.filter((o) => o.type === 'stove')) {
      const { w, d } = footprint(st.type, st.rot);
      const spots: [number, number, Rotation][] = [
        [st.x + w, st.z, st.rot],
        [st.x - 2, st.z, st.rot],
        [st.x, st.z + d, 0],
        [st.x, st.z - 1, 0],
        [st.x + w, st.z + 1, 0],
      ];
      for (const [x, z, rot] of spots) if (placeObject(state, 'counter', x, z, rot).ok) return;
    }
  } finally {
    state.cash = cash;
  }
}

/** Where another stove goes: next to the kitchen along its wall, never in front of the pass. */
export function stoveSpot(state: SimState): { x: number; z: number } | null {
  const first = state.objects.find((o) => o.type === 'stove');
  const counters = state.objects.filter((o) => o.type === 'counter');
  let best: { x: number; z: number; score: number } | null = null;
  for (let z = 0; z < state.grid.depth; z++)
    for (let x = 0; x < state.grid.width; x++) {
      if (canPlace(state, 'stove', x, z, 0) !== null) continue;
      const front = counters.some((c) => Math.abs(c.z - z) <= 1 && x >= c.x - 1 && x <= c.x + 1);
      const score = (first ? Math.abs(z - first.z) * 3 + Math.abs(x - first.x) : z) + (front ? 100 : 0);
      if (!best || score < best.score) best = { x, z, score };
    }
  return best && { x: best.x, z: best.z };
}

/** Cooks without a stove of their own (one cook works per stove). */
export function cooksWithoutStove(state: SimState): number {
  const stoves = state.objects.filter((o) => o.type === 'stove').length;
  return Math.max(0, state.staff.filter((m) => m.role === 'cook').length - stoves);
}
