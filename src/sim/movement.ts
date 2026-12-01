import { cellIndex, cellOf } from './grid';
import { findPath } from './pathfinding';
import type { SimState, Walker } from './state';
import { footprintCells, isWalkable, objectById } from './world';

/** Cell the walker stands on, or is stepping into next. */
export function anchorCell(state: SimState, w: Walker): number {
  return w.path[0] ?? cellIndex(state.grid, Math.round(w.x), Math.round(w.z));
}

/** Path from the walker's anchor cell to `goal` (goal may be blocked), keeping the current step. */
export function pathTo(state: SimState, w: Walker, goal: number): number[] | null {
  const start = anchorCell(state, w);
  const rest = findPath(state.grid, start, goal, (i) => isWalkable(state, i));
  if (!rest) return null;
  return w.path.length > 0 ? [start, ...rest] : rest;
}

/**
 * Shortest path to a free cell next to one of `targets` (object cells).
 * Returns null if none is reachable.
 */
export function pathNextTo(state: SimState, w: Walker, targets: readonly number[]): number[] | null {
  let best: number[] | null = null;
  const start = anchorCell(state, w);
  for (const t of targets) {
    const p = pathTo(state, w, t);
    if (!p) continue;
    // Drop the final step onto the object itself.
    const trimmed = p.slice(0, -1);
    if (trimmed.length === 0 && w.path.length === 0 && start === t) continue;
    if (!best || trimmed.length < best.length) best = trimmed;
  }
  return best;
}

/** Cells to approach for an object: its footprint, plus chairs for tables. */
export function approachCells(state: SimState, objectId: number, extra: readonly number[] = []): number[] {
  const o = objectById(state, objectId);
  if (!o) return [];
  const cells = footprintCells(state, o.type, o.x, o.z, o.rot) ?? [];
  for (const id of extra) {
    const c = objectById(state, id);
    if (c) cells.push(cellIndex(state.grid, c.x, c.z));
  }
  return cells;
}

/**
 * Moves a walker along its path at `speed` cells per tick.
 * Returns the unused movement budget.
 */
export function moveWalker(state: SimState, w: Walker, speed: number, keepPrev = false): number {
  if (!keepPrev) {
    w.px = w.x;
    w.pz = w.z;
  }
  let budget = speed;
  while (budget > 0 && w.path.length > 0) {
    const target = cellOf(state.grid, w.path[0] as number);
    const dx = target.x - w.x;
    const dz = target.z - w.z;
    const dist = Math.abs(dx) + Math.abs(dz);
    if (dist <= budget + 1e-9) {
      w.x = target.x;
      w.z = target.z;
      w.path.shift();
      budget -= dist;
    } else {
      w.x += (dx / dist) * budget;
      w.z += (dz / dist) * budget;
      budget = 0;
    }
  }
  return budget;
}

/** Straight-line move toward a free (off-grid) point. Returns the unused budget, or -1 if not there yet. */
export function glideToward(w: Walker, tx: number, tz: number, budget: number): number {
  const dx = tx - w.x;
  const dz = tz - w.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= budget + 1e-9) {
    w.x = tx;
    w.z = tz;
    return budget - dist;
  }
  w.x += (dx / dist) * budget;
  w.z += (dz / dist) * budget;
  return -1;
}

export function teleport(state: SimState, w: Walker, cell: number): void {
  const c = cellOf(state.grid, cell);
  w.x = w.px = c.x;
  w.z = w.pz = c.z;
  w.path = [];
}
