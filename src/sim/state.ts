import type { ObjectType, Rotation } from './catalog';
import { CONFIG, type StaffRole } from './config';
import { cellIndex, type GridSize } from './grid';
import { defaultMenu, type Dish } from './menu';
import { createRng, type RngState } from './rng';

export const GRID_WIDTH = CONFIG.gridWidth;
export const GRID_DEPTH = CONFIG.gridDepth;
export const SAVE_VERSION = 3;

export interface PlacedObject {
  id: number;
  type: ObjectType;
  /** Top-left (min x, min z) cell of the footprint. */
  x: number;
  z: number;
  rot: Rotation;
}

/** Anything that walks the grid. Positions in cell coordinates (integer = cell centre). */
export interface Walker {
  id: number;
  x: number;
  z: number;
  /** Position at the previous tick, for render interpolation. */
  px: number;
  pz: number;
  /** Remaining cells to walk (flat indices). */
  path: number[];
}

export type GroupPhase =
  | 'arriving'
  | 'waiting'
  | 'seating'
  | 'ordering'
  | 'waitingFood'
  | 'eating'
  | 'paying'
  | 'leaving';

export interface Group {
  id: number;
  size: number;
  memberIds: number[];
  phase: GroupPhase;
  /** Table the group is seated at (0 = none). */
  tableId: number;
  /** Ticks left in the current waiting phase before the group gives up. */
  patience: number;
  /** Patience the current phase started with. */
  patienceMax: number;
  /** Sum of the used-patience fractions of completed waiting phases. */
  waitUsed: number;
  waitPhases: number;
  /** Generic countdown (eating). */
  timer: number;
  /** Dish ids ordered (one per member) once the order was taken. */
  dishes: string[];
  bill: number;
  /** Left because patience ran out. */
  angry: boolean;
  /** 0..1, set when the group leaves. */
  satisfaction: number;
}

export interface Guest extends Walker {
  groupId: number;
  /** Chair this guest sits on / walks to (0 = none). */
  seatId: number;
}

export type TaskKind = 'takeOrder' | 'cook' | 'serve' | 'collect' | 'clean';

export interface Task {
  id: number;
  kind: TaskKind;
  /** groupId (takeOrder/collect), orderId (cook/serve) or tableId (clean). */
  ref: number;
  since: number;
  /** Staff id working on it (0 = open). */
  assignee: number;
}

export type JobStage = 'go' | 'work' | 'goDeliver' | 'deliver';

export interface Staff extends Walker {
  role: StaffRole;
  /** Current task id (0 = idle). */
  taskId: number;
  stage: JobStage;
  timer: number;
  /** Object the staff member is heading to / working at (stove, counter, table). */
  targetId: number;
}

export interface Order {
  id: number;
  groupId: number;
  tableId: number;
  dishes: string[];
  state: 'queued' | 'cooking' | 'ready';
  /** Where the finished plates wait (counter or stove id). */
  pickupId: number;
  costCharged: boolean;
}

export type SimEvent =
  | { type: 'groupArrived'; groupId: number; size: number }
  | { type: 'groupTurnedAway'; size: number }
  | { type: 'groupSeated'; groupId: number; tableId: number }
  | { type: 'orderTaken'; groupId: number }
  | { type: 'foodServed'; groupId: number }
  | { type: 'payment'; amount: number; x: number; z: number }
  | { type: 'groupLeft'; groupId: number; size: number; angry: boolean }
  | { type: 'dayEnded'; day: number }
  | { type: 'gameOver' };

export interface SimStats {
  guestsServed: number;
  guestsLost: number;
  groupsArrived: number;
}

export interface DayStats {
  revenue: number;
  foodCost: number;
  served: number;
  lost: number;
  satisfactionSum: number;
  satisfactionCount: number;
}

export interface DayReport extends DayStats {
  day: number;
  wages: number;
  rent: number;
  profit: number;
  /** Day rating from guest satisfaction, 0..5. */
  dayRating: number;
  /** Overall rating after this day, 0..5. */
  rating: number;
  cash: number;
}

export type SimPhase = 'running' | 'report' | 'gameOver';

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
  staff: Staff[];
  orders: Order[];
  tasks: Task[];
  /** Tables that need cleaning before the next group. */
  dirtyTables: number[];
  menu: Dish[];
  phase: SimPhase;
  day: number;
  dayTick: number;
  /** dayTick of the next group arrival (0 = not scheduled yet). */
  nextArrival: number;
  dayStats: DayStats;
  reports: DayReport[];
  rating: number;
  lossStreak: number;
  stats: SimStats;
  /** Events emitted since the last drain (consumed by UI/render). */
  events: SimEvent[];
}

export function emptyDayStats(): DayStats {
  return { revenue: 0, foodCost: 0, served: 0, lost: 0, satisfactionSum: 0, satisfactionCount: 0 };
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
    staff: [],
    orders: [],
    tasks: [],
    dirtyTables: [],
    menu: defaultMenu(),
    phase: 'running',
    day: 1,
    dayTick: 0,
    nextArrival: 0,
    dayStats: emptyDayStats(),
    reports: [],
    rating: CONFIG.startRating,
    lossStreak: 0,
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
