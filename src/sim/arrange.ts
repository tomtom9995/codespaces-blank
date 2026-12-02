/**
 * Auto-tidy: takes all movable furniture of the room (table sets, loose
 * chairs, plants, lamps) and sets it up again in a compact, orderly way –
 * tables in rows with walkways, decor along the walls. Kitchen, fixtures and
 * outdoor furniture stay where they are. If not everything fits, nothing
 * changes.
 */
import { isTable, type ObjectType, type Rotation } from './catalog';
import type { PlacedObject, SimState } from './state';
import { MAIN_D, MAIN_W } from './state';
import { blockedObjects, canPlace, canPlaceSet, computeSeating, footprintCells, placeObject, placeSet, type SetId } from './world';
import { zoneAt } from './zones';

const DECOR: readonly ObjectType[] = ['plant', 'lamp'];

export interface ArrangeResult {
  tables: number;
  /** Further 2-person tables that fit, before and after. */
  roomBefore: number;
  roomAfter: number;
  decor: number;
  /** Free floor cells in the room before and after. */
  freeBefore: number;
  freeAfter: number;
}

function inRoom(o: PlacedObject): boolean {
  return zoneAt(o.x, o.z) === 'main';
}

function freeCells(state: SimState): number {
  let n = 0;
  for (let z = 0; z < MAIN_D; z++)
    for (let x = 0; x < MAIN_W; x++) if (canPlace(state, 'plant', x, z, 0, false) === null || canPlace(state, 'plant', x, z, 0, false) === 'noCash') n++;
  return n;
}

type Spot = [number, number, Rotation];

/** Different scan orders – the one leaving the most room for more tables wins. */
const STRATEGIES: ((x: number, z: number) => number)[] = [
  (x, z) => z * 100 + x, // rows from the back
  (x, z) => x * 100 + z, // columns from the left
  (x, z) => (MAIN_W - x) * 100 + z, // columns from the right
  (x, z) => z * 100 + (MAIN_W - x), // rows, right to left
];

function spots(order: (x: number, z: number) => number, rotFirst: Rotation): Spot[] {
  const out: Spot[] = [];
  for (let z = 0; z < MAIN_D; z++) for (let x = 0; x < MAIN_W; x++) for (const r of rotFirst === 0 ? ([0, 1] as Rotation[]) : ([1, 0] as Rotation[])) out.push([x, z, r]);
  return out.sort((a, b) => order(a[0], a[1]) - order(b[0], b[1]));
}

/** How many more 2-person sets would still fit (measure of usable space). */
function capacity(state: SimState): number {
  const snapshot = { objects: state.objects.length, occupancy: [...state.occupancy], nextId: state.nextId };
  let n = 0;
  for (const [x, z, r] of spots(STRATEGIES[0]!, 0)) {
    if (n >= 12) break; // enough to compare layouts
    if (canPlaceSet(state, 'set2', x, z, r) === null && placeSet(state, 'set2', x, z, r).ok) n++;
  }
  state.objects.length = snapshot.objects;
  state.occupancy = snapshot.occupancy;
  state.nextId = snapshot.nextId;
  return n;
}

export type ArrangeStyle = 'compact' | 'spread';

export function autoArrange(state: SimState, style: ArrangeStyle = 'compact'): ArrangeResult | 'noSpace' | 'busy' {
  if (state.groups.some((g) => g.tableId) || state.dirtyTables.length > 0 || state.staff.some((s) => s.taskId)) return 'busy';
  const seating = computeSeating(state);
  const movable = state.objects.filter((o) => inRoom(o) && !o.locked && (isTable(o.type) || o.type === 'chair' || DECOR.includes(o.type)));
  if (movable.length === 0) return { tables: 0, decor: 0, freeBefore: freeCells(state), freeAfter: freeCells(state), roomBefore: capacity(state), roomAfter: capacity(state) };
  // What to set up again.
  const sets: SetId[] = [];
  for (const o of movable) if (isTable(o.type)) sets.push(o.type === 'table4' ? 'set4' : 'set2');
  sets.sort((a, b) => (a === b ? 0 : a === 'set4' ? -1 : 1));
  const seatedChairs = new Set(seating.flatMap((t) => t.chairIds));
  const looseChairs = movable.filter((o) => o.type === 'chair' && !seatedChairs.has(o.id)).length;
  const decor = movable.filter((o) => DECOR.includes(o.type)).map((o) => o.type);

  // Snapshot to roll back.
  const before = { objects: state.objects.map((o) => ({ ...o })), occupancy: [...state.occupancy], nextId: state.nextId, cash: state.cash };
  const freeBefore = freeCells(state);
  const roomBefore = capacity(state);
  const level = state.career.level;
  const ids = new Set(movable.map((o) => o.id));
  state.objects = state.objects.filter((o) => !ids.has(o.id));
  for (let i = 0; i < state.occupancy.length; i++) if (ids.has(state.occupancy[i]!)) state.occupancy[i] = 0;
  state.cash = Number.MAX_SAFE_INTEGER;
  state.career.level = 4; // same tables as before – no new limit check

  const rollback = (): 'noSpace' => {
    state.objects = before.objects;
    state.occupancy = before.occupancy;
    state.nextId = before.nextId;
    state.cash = before.cash;
    state.career.level = level;
    return 'noSpace';
  };

  // Tables: compact = try every scan order and keep the one that leaves the most room;
  // spread = each table goes where it is farthest from the others (airy, even).
  const base = { objects: [...state.objects], occupancy: [...state.occupancy], nextId: state.nextId };
  let best: { objects: PlacedObject[]; occupancy: number[]; nextId: number; cap: number } | null = null;
  if (style === 'spread') {
    const all = spots(STRATEGIES[0]!, 0);
    const centres: [number, number][] = state.objects.filter((o) => o.type === 'stove' || o.type === 'counter').map((o) => [o.x + 0.5, o.z + 0.5]);
    let ok = true;
    for (const set of sets) {
      let pick: Spot | null = null;
      let bestDist = -1;
      for (const sp of all) {
        if (canPlaceSet(state, set, sp[0], sp[1], sp[2]) !== null) continue;
        const d = centres.length ? Math.min(...centres.map(([cx, cz]) => Math.abs(cx - sp[0]) + Math.abs(cz - sp[1]))) : 0;
        if (d > bestDist) {
          bestDist = d;
          pick = sp;
        }
      }
      if (!pick || !placeSet(state, set, pick[0], pick[1], pick[2]).ok) {
        ok = false;
        break;
      }
      centres.push([pick[0] + 0.5, pick[1] + 0.5]);
    }
    if (ok) best = { objects: state.objects.map((o) => ({ ...o })), occupancy: [...state.occupancy], nextId: state.nextId, cap: capacity(state) };
  } else {
    for (const order of STRATEGIES) {
      for (const rot of [0, 1] as Rotation[]) {
        state.objects = [...base.objects];
        state.occupancy = [...base.occupancy];
        state.nextId = base.nextId;
        const order2 = spots(order, rot);
        let ok = true;
        for (const set of sets) {
          const spot = order2.find(([x, z, r]) => canPlaceSet(state, set, x, z, r) === null);
          if (!spot || !placeSet(state, set, spot[0], spot[1], spot[2]).ok) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        const cap = capacity(state);
        if (!best || cap > best.cap) best = { objects: state.objects.map((o) => ({ ...o })), occupancy: [...state.occupancy], nextId: state.nextId, cap };
      }
    }
  }
  if (!best) return rollback();
  state.objects = best.objects;
  state.occupancy = best.occupancy;
  state.nextId = best.nextId;
  const candidates = spots(STRATEGIES[0]!, 0);
  // Loose chairs are sold back implicitly? No – keep them: put them next to a wall.
  const wallSpots = candidates.filter(([x, z]) => x === 0 || z === 0 || x === MAIN_W - 1 || z === MAIN_D - 1 || touchesStructure(state, x, z));
  for (let i = 0; i < looseChairs; i++) {
    const spot = wallSpots.find(([x, z]) => canPlace(state, 'chair', x, z, 0) === null);
    if (!spot || !placeObject(state, 'chair', spot[0], spot[1], 0).ok) return rollback();
  }
  // Decor along the walls (or anywhere left if the walls are full).
  for (const type of decor) {
    const spot = wallSpots.find(([x, z]) => canPlace(state, type, x, z, 0) === null) ?? candidates.find(([x, z]) => canPlace(state, type, x, z, 0) === null);
    if (!spot || !placeObject(state, type, spot[0], spot[1], 0).ok) return rollback();
  }
  if (blockedObjects(state).length > 0) return rollback();
  state.cash = before.cash;
  state.career.level = level;
  const roomAfter = capacity(state);
  // Compact only keeps the new layout if it is not worse; spread is a deliberate choice.
  if (style === 'compact' && roomAfter < roomBefore) return rollback();
  return { tables: sets.length, decor: decor.length, freeBefore, freeAfter: freeCells(state), roomBefore, roomAfter };
}

function touchesStructure(state: SimState, x: number, z: number): boolean {
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const cells = footprintCells(state, 'plant', x + dx, z + dz, 0);
    if (!cells) return true;
    const c = cells[0]!;
    if (canPlace(state, 'plant', x + dx, z + dz, 0, false) === 'locked' || state.occupancy[c] !== 0) return true;
  }
  return false;
}
