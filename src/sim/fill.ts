import { footprint, type Rotation } from './catalog';
import { cellIndex, DIRS, inBounds } from './grid';
import type { SimState } from './state';
import { canPlaceSet, placeSet, setParts, type PlaceError, type SetId } from './world';
import { zoneAt } from './zones';

/**
 * Fill an area (PL-2): tap a free floor area and it fills with tables – four-seaters
 * where they fit, two-seaters in the gaps – while every table stays reachable
 * (the normal placing rules apply). One command, one undo step.
 */

const MAX_REGION = 240;

/** Free cells connected to (x, z) in the same zone. */
export function freeRegion(state: SimState, x: number, z: number): Set<number> {
  const g = state.grid;
  const out = new Set<number>();
  if (!inBounds(g, x, z)) return out;
  const zone = zoneAt(x, z);
  const free = (cx: number, cz: number) => inBounds(g, cx, cz) && state.occupancy[cellIndex(g, cx, cz)] === 0 && zoneAt(cx, cz) === zone;
  if (!free(x, z)) return out;
  const queue: [number, number][] = [[x, z]];
  out.add(cellIndex(g, x, z));
  while (queue.length > 0 && out.size < MAX_REGION) {
    const [cx, cz] = queue.shift() as [number, number];
    for (const d of DIRS) {
      const nx = cx + d.x;
      const nz = cz + d.z;
      const i = cellIndex(g, nx, nz);
      if (!out.has(i) && free(nx, nz)) {
        out.add(i);
        queue.push([nx, nz]);
      }
    }
  }
  return out;
}

/** Keeps one cell between new tables and the kitchen, so cooks and waiters get through. */
function nearKitchen(state: SimState, id: SetId, x: number, z: number, rot: Rotation): boolean {
  const kitchen = state.objects.filter((o) => o.type === 'stove' || o.type === 'counter' || o.type === 'bar');
  return setParts(id, x, z, rot).some((p) =>
    kitchen.some((k) => {
      const { w, d } = footprint(k.type, k.rot);
      return p.x >= k.x - 1 && p.x <= k.x + w && p.z >= k.z - 1 && p.z <= k.z + d;
    }),
  );
}

export type FillResult = { ok: true; ids: number[]; tables: number } | { ok: false; error: PlaceError | 'noSpace' };

export function fillArea(state: SimState, x: number, z: number): FillResult {
  const region = freeRegion(state, x, z);
  if (region.size === 0) return { ok: false, error: 'occupied' };
  const g = state.grid;
  const inRegion = (id: SetId, ax: number, az: number, rot: Rotation) =>
    setParts(id, ax, az, rot).every((p) => {
      const { w, d } = footprint(p.type, p.rot);
      for (let dx = 0; dx < w; dx++) for (let dz = 0; dz < d; dz++) if (!region.has(cellIndex(g, p.x + dx, p.z + dz))) return false;
      return true;
    });
  const cells = [...region].map((i) => ({ x: i % g.width, z: Math.floor(i / g.width) })).sort((a, b) => a.z - b.z || a.x - b.x);
  const ids: number[] = [];
  let tables = 0;
  let stop: PlaceError | null = null;
  for (const id of ['set4', 'set2'] as SetId[]) {
    for (const c of cells) {
      for (const rot of [0, 1] as Rotation[]) {
        if (!inRegion(id, c.x, c.z, rot) || nearKitchen(state, id, c.x, c.z, rot)) continue;
        const err = canPlaceSet(state, id, c.x, c.z, rot);
        if (err === 'noCash' || err === 'tableLimit') {
          stop = err;
          break;
        }
        if (err) continue;
        const r = placeSet(state, id, c.x, c.z, rot);
        if (r.ok) {
          ids.push(...r.ids);
          tables++;
          break;
        }
      }
      if (stop) break;
    }
    if (stop) break;
  }
  if (tables === 0) return { ok: false, error: stop ?? 'noSpace' };
  return { ok: true, ids, tables };
}
