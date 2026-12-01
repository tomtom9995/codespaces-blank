import type { ObjectType, Rotation } from './catalog';
import { CONFIG, type StaffRole } from './config';
import {
  CUISINES,
  LOCATIONS,
  type CampaignId,
  type CuisineId,
  type LocationId,
  type PromotionId,
  type Segment,
  type ThemeId,
} from './content';
import { cellIndex, type GridSize } from './grid';
import { createRng, type RngState } from './rng';

export const GRID_WIDTH = CONFIG.gridWidth;
export const GRID_DEPTH = CONFIG.gridDepth;
export const SAVE_VERSION = 5;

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
  segment: Segment;
  /** Recipe ids ordered once the order was taken (all courses of all members). */
  dishes: string[];
  /** Unit prices actually charged, parallel to `dishes` (after promotions). */
  paid: number[];
  /** Number of courses guests wanted but the menu did not offer. */
  missingCourses: number;
  /** Average quality of the food served (0..1, set when served). */
  foodQuality: number;
  bill: number;
  /** Left because patience ran out. */
  angry: boolean;
  /** Phase in which the group lost its patience ('' if it did not). */
  lostIn: GroupPhase | '';
  /** 0..1, set when the group leaves. */
  satisfaction: number;
  /** Satisfaction components when the group left (for feedback). */
  scores: SatisfactionScores | null;
}

export interface SatisfactionScores {
  service: number;
  food: number;
  price: number;
  ambience: number;
  variety: number;
}

export interface Guest extends Walker {
  groupId: number;
  /** Off-grid target (queue on the sidewalk / street), walked before `path`. */
  glide: [number, number] | null;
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
  name: string;
  /** 1..5 */
  skill: number;
  xp: number;
  /** 0..1 */
  morale: number;
  /** Daily wage. */
  wage: number;
  /** Ticks spent working today (utilisation). */
  busyTicks: number;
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
  /** Average dish quality, set when cooking finishes. */
  quality: number;
}

export interface Candidate {
  id: number;
  role: StaffRole;
  name: string;
  skill: number;
  wage: number;
}

export interface MenuItem {
  recipeId: string;
  price: number;
}

export interface Feedback {
  day: number;
  text: string;
  good: boolean;
  segment: Segment;
}

/** Rolling averages (0..1, 1 = good) that feed the restaurant check. */
export interface Metrics {
  tableWait: number;
  orderWait: number;
  foodWait: number;
  payWait: number;
  food: number;
  price: number;
  ambience: number;
  variety: number;
  /** Share of arriving groups admitted (not turned away). */
  admitted: number;
}

export interface RestaurantSetup {
  name: string;
  location: LocationId;
  cuisine: CuisineId;
  theme: ThemeId;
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
  | { type: 'staffQuit'; name: string }
  | { type: 'skillUp'; name: string; skill: number }
  | { type: 'goalReached'; goal: string }
  | { type: 'feedback'; text: string; good: boolean }
  | { type: 'gameOver' };

export interface SimStats {
  guestsServed: number;
  guestsLost: number;
  groupsArrived: number;
  gourmetsDelighted: number;
}

export interface DayStats {
  revenue: number;
  foodCost: number;
  served: number;
  lost: number;
  satisfactionSum: number;
  satisfactionCount: number;
  /** Complaint counts by category id. */
  complaints: Record<string, number>;
  praise: number;
}

export interface DayReport extends DayStats {
  day: number;
  wages: number;
  rent: number;
  marketing: number;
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
  setup: RestaurantSetup;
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
  menu: MenuItem[];
  knownRecipes: string[];
  /** 0 = Einfach, 1 = Standard, 2 = Premium. */
  ingredientLevel: number;
  /** Active advertising channels. */
  campaigns: CampaignId[];
  /** Active special offers. */
  promotions: PromotionId[];
  candidates: Candidate[];
  metrics: Metrics;
  feedback: Feedback[];
  goals: string[];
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
  return {
    revenue: 0,
    foodCost: 0,
    served: 0,
    lost: 0,
    satisfactionSum: 0,
    satisfactionCount: 0,
    complaints: {},
    praise: 0,
  };
}

export const DEFAULT_SETUP: RestaurantSetup = {
  name: 'Mein Restaurant',
  location: 'hafen',
  cuisine: 'italian',
  theme: 'landhaus',
};

/**
 * Bare state (empty room, no staff, starting recipes on the menu).
 * Use scenarios.createNewGame for a playable start.
 */
export function createSimState(seed: number, setup: RestaurantSetup = DEFAULT_SETUP): SimState {
  const recipes = CUISINES[setup.cuisine].recipes.filter((x) => x.learnCost === 0);
  const grid = { width: GRID_WIDTH, depth: GRID_DEPTH };
  const doorX = Math.floor(grid.width / 2);
  return {
    version: SAVE_VERSION,
    seed,
    tick: 0,
    rng: createRng(seed),
    grid,
    setup: { ...setup },
    entrance: cellIndex(grid, doorX, grid.depth - 1),
    waitCell: cellIndex(grid, doorX, grid.depth - 2),
    cash: LOCATIONS[setup.location].startCash,
    nextId: 1,
    objects: [],
    occupancy: new Array<number>(grid.width * grid.depth).fill(0),
    groups: [],
    guests: [],
    staff: [],
    orders: [],
    tasks: [],
    dirtyTables: [],
    menu: recipes.map((x) => ({ recipeId: x.id, price: x.basePrice })),
    knownRecipes: recipes.map((x) => x.id),
    ingredientLevel: 1,
    campaigns: [],
    promotions: [],
    candidates: [],
    metrics: {
      tableWait: 1,
      orderWait: 1,
      foodWait: 1,
      payWait: 1,
      food: 0.7,
      price: 0.8,
      ambience: 0.6,
      variety: 1,
      admitted: 1,
    },
    feedback: [],
    goals: [],
    phase: 'running',
    day: 1,
    dayTick: 0,
    nextArrival: 0,
    dayStats: emptyDayStats(),
    reports: [],
    rating: CONFIG.startRating,
    lossStreak: 0,
    stats: { guestsServed: 0, guestsLost: 0, groupsArrived: 0, gourmetsDelighted: 0 },
    events: [],
  };
}

export function serialize(state: SimState): string {
  return JSON.stringify(state);
}

export function deserialize(json: string): SimState {
  const parsed = migrate(JSON.parse(json) as { version: number } & Record<string, unknown>) as unknown as SimState;
  if (parsed.version !== SAVE_VERSION) {
    throw new Error(`Unsupported save version: ${String(parsed.version)}`);
  }
  return parsed;
}

/** Upgrades older saves in place so players keep their restaurant. */
function migrate(save: { version: number } & Record<string, unknown>): { version: number } {
  if (save.version === 4) {
    // v4 → v5: single marketing level became combinable campaigns; queue on the sidewalk.
    const level = typeof save.marketing === 'number' ? save.marketing : 0;
    const map: CampaignId[][] = [[], ['flyer'], ['newspaper'], ['radio']];
    save.campaigns = map[level] ?? [];
    save.promotions = [];
    delete save.marketing;
    for (const g of (save.guests as Guest[] | undefined) ?? []) g.glide = null;
    const menu = (save.menu as MenuItem[] | undefined) ?? [];
    for (const g of (save.groups as Group[] | undefined) ?? []) {
      g.paid = g.dishes.map((id) => menu.find((m) => m.recipeId === id)?.price ?? 0);
    }
    save.version = 5;
  }
  return save;
}

/** Returns and clears pending events. */
export function drainEvents(state: SimState): SimEvent[] {
  const ev = state.events;
  state.events = [];
  return ev;
}
