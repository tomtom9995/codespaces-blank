import type { ObjectType, Rotation } from './catalog';
import { CONFIG } from './config';
import { cellIndex, type GridSize } from './grid';
import { createRng, type RngState } from './rng';

export const GRID_WIDTH = CONFIG.gridWidth;
export const GRID_DEPTH = CONFIG.gridDepth;
export const SAVE_VERSION = 2;

export interface PlacedObject {
  id: number;
  type: ObjectType;
  /** Top-left (min x, min z) cell of the footprint. */
  x: number;
  z: number;
  rot: Rotation;
}

export type GroupPhase = 'arriving' | 'waiting' | 'seating' | 'dining' | 'leaving';

export interface Group {
  id: number;
  size: number;
  memberIds: number[];
  phase: GroupPhase;
  /** Table the group is seated at (0 = none). */
  tableId: number;
  /** Ticks left before a waiting group gives up. */
  patience: number;
  /** Generic countdown for the current phase (e.g. dining time). */
  timer: number;
  /** Left because patience ran out. */
  angry: boolean;
}

export interface Guest {
  id: number;
  groupId: number;
  /** Position in cell coordinates (integer = cell centre). */
  x: number;
  z: number;
  /** Position at the previous tick, for render interpolation. */
  px: number;
  pz: number;
  /** Remaining cells to walk (flat indices). */
  path: number[];
  /** Chair this guest sits on / walks to (0 = none). */
  seatId: number;
}

export type SimEvent =
  | { type: 'groupArrived'; groupId: number; size: number }
  | { type: 'groupTurnedAway'; size: number }
  | { type: 'groupSeated'; groupId: number; tableId: number }
  | { type: 'groupLeft'; groupId: number; size: number; angry: boolean };

export interface SimStats {
  guestsServed: number;
  guestsLost: number;
  groupsArrived: number;
}

/**
 * Complete simulation state. Must stay JSON-serialisable (no classes,
 * no Maps, no functions) so it can be saved and restored verbatim.
 */
export interface SimState {
  version: typeof SAVE_VERSION;
  seed: number;
  tick: number;
  rng: RngState;
  grid: GridSize;
  /** Door cell on the front edge; guests spawn and despawn here. */
  entrance: number;
  /** Cell just inside the door where groups queue. */
  waitCell: number;
  cash: number;
  nextId: number;
  objects: PlacedObject[];
  /** Per-cell object id (0 = free). Derived from `objects`, kept for fast lookups. */
  occupancy: number[];
  groups: Group[];
  guests: Guest[];
  stats: SimStats;
  /** Events emitted since the last drain (consumed by UI/render). */
  events: SimEvent[];
}

export function createSimState(seed: number): SimState {
  const grid = { width: GRID_WIDTH, depth: GRID_DEPTH };
  const doorX = Math.floor(grid.width / 2);
  return {
    version: SAVE_VERSION,
    seed,
    tick: 0,
    rng: createRng(seed),
    grid,
    entrance: cellIndex(grid, doorX, grid.depth - 1),
    waitCell: cellIndex(grid, doorX, grid.depth - 2),
    cash: CONFIG.startCash,
    nextId: 1,
    objects: [],
    occupancy: new Array<number>(grid.width * grid.depth).fill(0),
    groups: [],
    guests: [],
    stats: { guestsServed: 0, guestsLost: 0, groupsArrived: 0 },
    events: [],
  };
}

export function serialize(state: SimState): string {
  return JSON.stringify(state);
}

export function deserialize(json: string): SimState {
  const parsed = JSON.parse(json) as SimState;
  if (parsed.version !== SAVE_VERSION) {
    throw new Error(`Unsupported save version: ${String(parsed.version)}`);
  }
  return parsed;
}

/** Returns and clears pending events. */
export function drainEvents(state: SimState): SimEvent[] {
  const ev = state.events;
  state.events = [];
  return ev;
}
