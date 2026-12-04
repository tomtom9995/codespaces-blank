import { createChain, type ChainState } from './chain';
import { createContests, type ContestState } from './contests';
import type { DailyTask } from './dailies';
import { t } from '../i18n';
import { createRegulars, type Regular } from './regulars';
import { createDelivery, type DeliveryState } from './delivery';
import type { Branch } from './branches';
import { placeFixtures } from './fixtures';
import { levelFor } from './career';
import { createFinance, type FinanceState } from './deals';
import { CATALOG, footprint, type ObjectType, type Rotation } from './catalog';
import { CONFIG, type StaffRole } from './config';
import {
  CUISINES,
  LOCATIONS,
  type CampaignId,
  type CuisineId,
  type LayoutId,
  type LocationId,
  type PromotionId,
  type Segment,
  type ThemeId,
} from './content';
import { cellIndex, type GridSize } from './grid';
import { rollWeather, type Season, type Weather } from './calendar';
import type { Reservation } from './reservations';
import { createStory, type StoryState } from './story';
import { createRng, nextFloat, type RngState } from './rng';
import type { SupplyGroup } from './supply';
import { newProfile, type CookProfile } from './cooks';

/** Whole lot: main room 12×16, terrace rows in front, garden to the right. */
export const GRID_WIDTH = 20;
export const GRID_DEPTH = 19;
/** Main room footprint (x < MAIN_W, z < MAIN_D). */
export const MAIN_W = CONFIG.gridWidth;
export const MAIN_D = CONFIG.gridDepth;
export const DOOR_X = 6;

/** Foyer behind the door: carpet, kept free for arriving guests (not buildable). */
/** The starter shop: the front-left part of the main room. */
export const SMALL_ROOM = { x0: 0, x1: 10, z0: 4, z1: MAIN_D } as const;

export const FOYER = { x: DOOR_X - 1, z: MAIN_D - 3, w: 3, d: 3 } as const;
/** Fixed foyer furniture: the host's reception desk and the cloakroom. */
export const FOYER_FURNITURE = [
  { x: DOOR_X - 2, z: MAIN_D - 2, kind: 'reception' },
  { x: DOOR_X + 2, z: MAIN_D - 1, kind: 'cloakroom' },
] as const;

/** Cells of the foyer and its furniture (flat indices for a grid of this width). */
export function foyerCells(width: number): number[] {
  const cells: number[] = [];
  for (let z = FOYER.z; z < FOYER.z + FOYER.d; z++) for (let x = FOYER.x; x < FOYER.x + FOYER.w; x++) cells.push(z * width + x);
  for (const f of FOYER_FURNITURE) cells.push(f.z * width + f.x);
  return cells;
}
export const SAVE_VERSION = 33;

export interface PlacedObject {
  id: number;
  type: ObjectType;
  /** Top-left (min x, min z) cell of the footprint. */
  x: number;
  z: number;
  rot: Rotation;
  /** Pre-placed fixture not bought yet (greyed out, no effect). */
  locked?: boolean;
  /** Placed by a terrace / garden stage (not the player's own furniture). */
  auto?: boolean;
  /** Furnishing tier (AS-1): absent = basic, 1 upscale, 2 luxury. */
  tier?: number;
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
  /** Quality of each plate, parallel to `dishes` (set when served). */
  dishQ?: number[];
  bill: number;
  /** Left because patience ran out. */
  angry: boolean;
  /** Wants to pay by card. */
  wantsCard: boolean;
  /** Prefers a table outside when the weather allows. */
  likesOutdoor: boolean;
  /** Tip given when paying. */
  tip: number;
  /** Reservation this group came for (0 = walk-in). */
  reservationId: number;
  /** Phase in which the group lost its patience ('' if it did not). */
  lostIn: GroupPhase | '';
  /** 0..1, set when the group leaves. */
  satisfaction: number;
  /** Satisfaction components when the group left (for feedback). */
  scores: SatisfactionScores | null;
  /** Share of this visit owed to campaigns / running promotions (attribution for the report). */
  adShare?: number;
  promoShare?: number;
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

export type TaskKind = 'seat' | 'takeOrder' | 'cook' | 'serve' | 'collect' | 'clean';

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
  /** Tasks finished today. */
  doneToday: number;
  /** Ticks of break left (0 = working). */
  breakTicks: number;
  /** One break per day. */
  breakUsed: boolean;
  /** Finished courses (training pyramid) and a booked/ongoing one. */
  trainings: string[];
  trainingCourse: string | null;
  /** Days of training left; pending = starts next morning. */
  trainingDays: number;
  trainingPending: boolean;
  /** Work shift and today's sick note. */
  shift: 'full' | 'early' | 'late';
  sick: boolean;
  /** Nights in a row with very low morale (3 → quits). Optional: older saves. */
  unhappyNights?: number;
  /** Day the person has off (granted in a talk). */
  offDay?: number;
  /** Last day you talked to them (one talk per day). */
  talkedDay?: number;
  /** Smoothed live load 0..1 (see load.ts). Optional: older saves. */
  load?: number;
  /**
   * Weekly shift plan Mo..So ('off' = day off, unpaid). Repeats every week;
   * missing = `shift` on every day.
   */
  week?: ('full' | 'early' | 'late' | 'off')[];
  /** Cooks only: home cuisine, trait, practice, signature dish, fame (P3b). */
  cook?: CookProfile;
  /** Working days in a row (for the morale effect of days off). */
  streak?: number;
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
  /** Quality of each plate, parallel to `dishes`. */
  qs?: number[];
  /** Delivery order (no table): when it came in. */
  delivery?: { createdTick: number };
}

export interface Candidate {
  id: number;
  role: StaffRole;
  name: string;
  skill: number;
  wage: number;
  /** Cooks: home cuisine and trait, shown before hiring. */
  cook?: Pick<CookProfile, 'cuisine' | 'trait' | 'bio'>;
}

export interface MenuItem {
  recipeId: string;
  price: number;
  /** Rolling rating of the plates served (0..1, P3c); unset until the first plate. */
  rating?: number;
  /** Plates cooked since the dish went on the menu. */
  served?: number;
  /** Stars last announced (1–5). */
  stars?: number;
  /** Day it went on the menu (unset: from the start). */
  since?: number;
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
  | { type: 'staffQuit'; name: string; role?: StaffRole; reason?: string }
  | { type: 'skillUp'; name: string; skill: number }
  | { type: 'signatureDish'; name: string; recipeId: string }
  | { type: 'cookFamous'; name: string; fame: number }
  | { type: 'dishStars'; recipeId: string; stars: number; before: number }
  | { type: 'goalReached'; goal: string }
  | { type: 'dailyDone'; title: string; reward: number }
  | { type: 'systemUnlocked'; icon: string; label: string; what: string }
  | { type: 'feedback'; text: string; good: boolean }
  | { type: 'story'; id: string }
  | { type: 'gameOver' }
  | { type: 'levelUp'; level: number; name: string }
  | { type: 'deliveryOut'; amount: number }
  | { type: 'trainingDone'; name: string; course: string }
  | { type: 'moved'; title: string }
  | { type: 'staffSick'; name: string }
  | { type: 'regularWish'; name: string; text: string };

export interface SimStats {
  guestsServed: number;
  guestsLost: number;
  groupsArrived: number;
  gourmetsDelighted: number;
}

export type PaymentMode = 'cash' | 'terminal' | 'pos';

export interface DayStats {
  /** Daily task rewards and how many were done (P6b, optional: older saves). */
  dailyBonus?: number;
  dailyDone?: number;
  /** Tip jar for a happy day on levels 1–2 (P6a). */
  tipJar?: number;
  /** Names hired today (optional: older saves). */
  hired?: string[];
  /** Terrace fee and energy outside (optional: older saves). */
  outdoor?: number;
  /** Half-hourly share of tables in use and average staff load (0..1). */
  loadCurve?: number[];
  staffCurve?: number[];
  /**
   * What marketing brought today (expected values from the arrival factors):
   * guests, their revenue, guests turned away or lost, discounts given.
   */
  ads?: { guests: number; revenue: number; lost: number };
  promos?: { guests: number; revenue: number; lost: number; discount: number };
  /** Opening hour of the first curve sample (samples every half hour). */
  curveStart?: number;
  revenue: number;
  foodCost: number;
  served: number;
  lost: number;
  satisfactionSum: number;
  satisfactionCount: number;
  /** Complaint counts by category id. */
  complaints: Record<string, number>;
  praise: number;
  tips: number;
  reservationsKept: number;
  noShows: number;
  /** Tips the house kept (policy 'house'). */
  tipsHouse: number;
  cardFees: number;
  /** Results of side businesses tonight (profit, may be negative). */
  annex: number;
  club: number;
  clubGuests: number;
  /** Story costs/income today (loans, festival stand …). */
  story: number;
  /** Portions sold per recipe id, and what they brought in. */
  dishes: Record<string, number>;
  dishRevenue: Record<string, number>;
  /** Bank: paid out today, interest (a cost) and repayment (not a cost). */
  loanIn: number;
  loanInterest: number;
  loanRepay: number;
  /** Supplier contracts: fees, compensation, fines, damage (a cost). */
  contracts: number;
  /** What happened with money tonight (contracts, overdraft), German lines with icon. */
  notes: string[];
  /** Drinks sold at the bar to waiting guests. */
  barRevenue: number;
  /** Delivery platform: orders, their value, commission + packaging + fee, late ones. */
  deliveryOrders: number;
  deliveryRevenue: number;
  deliveryFees: number;
  deliveryLate: number;
  /** Spent on staff training. */
  training: number;
}

export type LoanProductId = 'small' | 'invest' | 'big';

export interface Loan {
  id: number;
  product: LoanProductId;
  principal: number;
  /** Still owed. */
  balance: number;
  /** Interest per day. */
  rate: number;
  /** Fixed daily payment. */
  payment: number;
  days: number;
  daysLeft: number;
  takenDay: number;
}

/** Running totals since opening (reports only keep the last 30 days). */
export interface Totals {
  days: number;
  revenue: number;
  profit: number;
  served: number;
  lost: number;
  tips: number;
  interest: number;
}

export type TipPolicy = 'staff' | 'pool' | 'house';
/** Use of the shop next door: back room (more seats), sublet (rent income) or an own café. */
export type AnnexKind = 'backroom' | 'sublet' | 'cafe';
/** small = the starter shop (part of the room), full = the whole room. */
export type Premises = 'small' | 'full';
export type ClubNights = 'sat' | 'weekend' | 'thuSat' | 'daily';
export type ClubDj = 'none' | 'booked' | 'resident';
export type ClubConcept = 'pub' | 'dance' | 'event';

export interface Expansions {
  /** 0 = none, 1 = two rows, 2 = three rows. */
  terrace: { level: number; permitUntil: number };
  /** 0 = none, 1 = half, 2 = full garden. */
  garden: { level: number };
  annex: {
    kind: AnnexKind | null;
    level: number;
    /** Staff member working in the café (not in the restaurant). Optional: older saves. */
    staffId?: number;
  };
  cellar: {
    dug: boolean;
    club: boolean;
    level: number;
    nights: ClubNights;
    /** The club's concept (sets entry, crew, DJ). */
    concept: ClubConcept;
  };
}

export interface CalendarState {
  startSeason: Season;
  /** 0 = Monday. */
  startWeekday: number;
  weather: Weather;
  temperature: number;
}

export interface DayReport extends DayStats {
  /** Lines about tomorrow (P6c, optional: older saves). */
  outlook?: string[];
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
  /** Team news of the night: who quit (and why), who is close to quitting, mood. */
  team?: { quit: { name: string; role: StaffRole; reason: string }[]; warned: string[]; hired: string[]; morale: number; moraleBefore: number };
  /** Results of the branches tonight (only with branches). */
  branches?: { name: string; profit: number; served: number; cash: number }[];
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
  /** Room shape (structure blocks inside the main room). */
  layout: LayoutId;
  /** Heatmap of waiter walks and table use, fading daily (see heat.ts). Optional: older saves. */
  heat?: { walk: number[]; tables: Record<string, number> };
  /** Size of the premises: a small shop to start, the full room after moving. */
  premises: Premises;
  /** Move planned for tonight (relocation id) or null. */
  plannedMove: 'city' | 'harbor' | null;
  /** Tidy-up planned for tonight (guests were seated when asked). */
  plannedTidy?: boolean;
  tidyStyle?: 'compact' | 'spread';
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
  /** Chosen supplier per ingredient group: 0 discount … 3 delicatessen (P3a, see supply.ts). */
  supply: Record<SupplyGroup, number>;
  /** Cooking competitions (P3d, see contests.ts). */
  contests: ContestState;
  /** Today's small tasks with a bonus (P6b). */
  dailies: DailyTask[];
  /** Tableware tier for the whole restaurant (AS-1): 0 basic, 1 upscale, 2 luxury. */
  tableware: number;
  /** The rival chain (P4a, see chain.ts). */
  chain: ChainState;
  /** Active advertising channels. */
  campaigns: CampaignId[];
  /** Active special offers. */
  promotions: PromotionId[];
  candidates: Candidate[];
  reservations: Reservation[];
  metrics: Metrics;
  feedback: Feedback[];
  goals: string[];
  /** Opening hours today (close may exceed 24 = after midnight). */
  hours: { open: number; close: number };
  /** Hours that apply from the next day on. */
  nextHours: { open: number; close: number };
  calendar: CalendarState;
  tipPolicy: TipPolicy;
  /** How guests pay: cash only, card terminal or a leased till system. */
  payment: PaymentMode;
  expansions: Expansions;
  story: StoryState;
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
  loans: Loan[];
  totals: Totals;
  finance: FinanceState;
  /** Career level (1 = small new opening … 4 = institution) and when each was reached. */
  career: { level: number; history: { level: number; day: number }[] };
  delivery: DeliveryState;
  /** Regular guests with names, loyalty and wishes. */
  regulars: Regular[];
  /** Daily special: dish and the day it was set (optional, older saves have none). */
  special?: { recipeId: string; since: number } | null;
  /** Further restaurants of the company, run by managers. */
  branches: Branch[];
  /** Last branch id handed out. */
  branchSeq?: number;
  /** Why the game ended: three loss days, or the bank pulled the plug. */
  gameOverReason: 'loss' | 'insolvency' | null;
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
    tips: 0,
    reservationsKept: 0,
    noShows: 0,
    tipsHouse: 0,
    cardFees: 0,
    annex: 0,
    club: 0,
    clubGuests: 0,
    story: 0,
    dishes: {},
    dishRevenue: {},
    loanIn: 0,
    loanInterest: 0,
    loanRepay: 0,
    contracts: 0,
    notes: [],
    barRevenue: 0,
    deliveryOrders: 0,
    deliveryRevenue: 0,
    deliveryFees: 0,
    deliveryLate: 0,
    training: 0,
  };
}

export function emptyTotals(): Totals {
  return { days: 0, revenue: 0, profit: 0, served: 0, lost: 0, tips: 0, interest: 0 };
}

export const DEFAULT_SETUP: RestaurantSetup = {
  name: t('Mein Restaurant'),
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
  const rng = createRng(seed);
  // The dice decide whether we open in autumn or in winter, and on which weekday.
  const startSeason: Season = nextFloat(rng) < 0.5 ? 'autumn' : 'winter';
  const startWeekday = Math.floor(nextFloat(rng) * 7);
  const state: SimState = {
    version: SAVE_VERSION,
    seed,
    tick: 0,
    rng,
    grid,
    setup: { ...setup },
    layout: 'open',
    premises: 'full',
    plannedMove: null,
    entrance: cellIndex(grid, DOOR_X, grid.depth - 1),
    waitCell: cellIndex(grid, DOOR_X, MAIN_D - 2),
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
    supply: { veg: 1, meat: 1, dairy: 1, dry: 1, drinks: 1 },
    contests: createContests(),
    dailies: [],
    tableware: 0,
    chain: createChain(),
    campaigns: [],
    promotions: [],
    candidates: [],
    reservations: [],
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
    hours: { open: 11, close: 23 },
    nextHours: { open: 11, close: 23 },
    calendar: { startSeason, startWeekday, weather: 'clouds', temperature: 10 },
    tipPolicy: 'staff',
    payment: 'cash',
    expansions: {
      terrace: { level: 0, permitUntil: 0 },
      garden: { level: 0 },
      annex: { kind: null, level: 0 },
      cellar: { dug: false, club: false, level: 1, nights: 'weekend', concept: 'dance' },
    },
    story: createStory(),
    phase: 'running',
    day: 1,
    dayTick: 0,
    nextArrival: 0,
    dayStats: emptyDayStats(),
    reports: [],
    rating: CONFIG.startRating,
    lossStreak: 0,
    stats: { guestsServed: 0, guestsLost: 0, groupsArrived: 0, gourmetsDelighted: 0 },
    loans: [],
    totals: emptyTotals(),
    finance: createFinance(),
    career: { level: 1, history: [{ level: 1, day: 1 }] },
    delivery: createDelivery(),
    regulars: [],
    branches: [],
    gameOverReason: null,
    events: [],
  };
  rollWeather(state);
  return state;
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
  if (save.version === 5) {
    // v5 → v6: bigger lot (terrace in front, garden to the right), calendar, opening hours.
    const oldGrid = save.grid as GridSize;
    const grid = { width: GRID_WIDTH, depth: GRID_DEPTH };
    const remap = (i: number) => cellIndex(grid, i % oldGrid.width, Math.floor(i / oldGrid.width));
    const occ = new Array<number>(grid.width * grid.depth).fill(0);
    (save.occupancy as number[]).forEach((id, i) => {
      if (id) occ[remap(i)] = id;
    });
    save.occupancy = occ;
    save.grid = grid;
    // Existing restaurants keep their open room so no furniture ends up inside a wall.
    save.layout = 'open';
    save.entrance = cellIndex(grid, DOOR_X, grid.depth - 1);
    save.waitCell = cellIndex(grid, DOOR_X, MAIN_D - 2);
    for (const w of [...((save.guests as Walker[]) ?? []), ...((save.staff as Walker[]) ?? [])]) {
      w.path = w.path.map(remap);
    }
    // Waiting guests stood on the old sidewalk; keep them out of the new terrace rows.
    for (const g of (save.guests as Guest[]) ?? []) {
      if (g.z > MAIN_D - 1) {
        g.z += 3;
        g.pz += 3;
        if (g.glide) g.glide = [g.glide[0], g.glide[1] + 3];
      }
    }
    for (const g of (save.groups as Group[]) ?? []) {
      g.wantsCard = false;
      g.likesOutdoor = false;
      g.tip = 0;
    }
    save.dayStats = { ...emptyDayStats(), ...(save.dayStats as DayStats) };
    save.hours = { open: 11, close: 23 };
    save.nextHours = { open: 11, close: 23 };
    save.calendar = { startSeason: 'autumn', startWeekday: 0, weather: 'clouds', temperature: 12 };
    save.tipPolicy = 'staff';
    save.cardPayment = false; // becomes `payment` in v23
    save.expansions = {
      terrace: { level: 0, permitUntil: 0 },
      garden: { level: 0 },
      annex: { kind: null, level: 0 },
      cellar: { dug: false, club: false, level: 1, nights: 'weekend', concept: 'dance' },
    };
    save.version = 6;
  }
  if (save.version === 6) {
    // v6 → v7: reservations and seating by host/waiters.
    save.reservations = [];
    for (const g of (save.groups as Group[]) ?? []) g.reservationId = 0;
    save.dayStats = { ...emptyDayStats(), ...(save.dayStats as DayStats) };
    save.version = 7;
  }
  if (save.version === 7) {
    // v7 → v8: story layer.
    save.story = createStory();
    save.dayStats = { ...emptyDayStats(), ...(save.dayStats as DayStats) };
    save.version = 8;
  }
  if (save.version === 8) {
    // v8 → v9: staff detail card (tasks today, breaks).
    for (const m of (save.staff as Staff[]) ?? []) {
      m.doneToday = 0;
      m.breakTicks = 0;
      m.breakUsed = false;
    }
    save.version = 9;
  }
  if (save.version === 9) {
    // v9 → v10: bank loans, dish statistics, totals since opening.
    save.dayStats = { ...emptyDayStats(), ...(save.dayStats as DayStats) };
    const reports = ((save.reports as DayReport[]) ?? []).map((r) => ({ ...emptyDayStats(), ...r }));
    save.reports = reports;
    save.loans = [];
    save.finance = createFinance();
    save.gameOverReason = save.phase === 'gameOver' ? 'loss' : null;
    const t = emptyTotals();
    for (const r of reports) {
      t.days++;
      t.revenue += r.revenue;
      t.profit += r.profit;
      t.served += r.served;
      t.lost += r.lost;
      t.tips += r.tips;
    }
    save.totals = t;
    save.version = 10;
  }
  if (save.version === 10) {
    // v10 → v11: the foyer behind the door is kept free. Furniture standing there
    // goes back to the store for its full price.
    const grid = save.grid as GridSize;
    const blocked = new Set(foyerCells(grid.width));
    const objects = (save.objects as PlacedObject[]) ?? [];
    const occupancy = save.occupancy as number[];
    const keep: PlacedObject[] = [];
    for (const o of objects) {
      const { w, d } = footprint(o.type, o.rot);
      let hit = false;
      for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) if (blocked.has((o.z + dz) * grid.width + o.x + dx)) hit = true;
      if (!hit) {
        keep.push(o);
        continue;
      }
      save.cash = (save.cash as number) + CATALOG[o.type].cost;
      for (let i = 0; i < occupancy.length; i++) if (occupancy[i] === o.id) occupancy[i] = 0;
    }
    save.objects = keep;
    save.version = 11;
  }
  if (save.version === 11) {
    // v11 → v12: career levels. Existing restaurants get the level their build-up needs.
    save.career = { level: 1, history: [] };
    const lvl = levelFor(save as unknown as SimState);
    save.career = { level: lvl, history: [{ level: lvl, day: (save.day as number) ?? 1 }] };
    save.version = 12;
  }
  if (save.version === 12) {
    // v12 → v13: bar and pre-placed fixtures (added where there is room).
    save.dayStats = { ...emptyDayStats(), ...(save.dayStats as DayStats) };
    placeFixtures(save as unknown as SimState);
    save.version = 13;
  }
  if (save.version === 13) {
    // v13 → v14: delivery platform.
    save.dayStats = { ...emptyDayStats(), ...(save.dayStats as DayStats) };
    save.reports = ((save.reports as DayReport[]) ?? []).map((r) => ({ ...emptyDayStats(), ...r }));
    save.delivery = createDelivery();
    save.version = 14;
  }
  if (save.version === 14) {
    // v14 → v15: training pyramid.
    for (const m of (save.staff as Staff[]) ?? []) {
      m.trainings = [];
      m.trainingCourse = null;
      m.trainingDays = 0;
      m.trainingPending = false;
    }
    save.dayStats = { ...emptyDayStats(), ...(save.dayStats as DayStats) };
    save.version = 15;
  }
  if (save.version === 15) {
    // v15 → v16: club crew (the old flat costs matched 2 bar staff, 1 security, a booked DJ).
    const e = save.expansions as Expansions;
    e.cellar = { ...{ barStaff: 2, security: 1, dj: 'booked' as const }, ...(e.cellar as object) } as unknown as Expansions['cellar'];
    save.version = 16;
  }
  if (save.version === 16) {
    // v16 → v17: premises size. Existing restaurants keep their full room.
    save.premises = 'full';
    save.plannedMove = null;
    save.version = 17;
  }
  if (save.version === 17) {
    // v17 → v18: shifts and sick days.
    for (const m of (save.staff as Staff[]) ?? []) {
      m.shift = 'full';
      m.sick = false;
    }
    save.version = 18;
  }
  if (save.version === 18) {
    // v18 → v19: regular guests.
    save.regulars = createRegulars(save as unknown as SimState);
    save.version = 19;
  }
  if (save.version === 19) {
    // v19 → v20: branches.
    save.branches = [];
    save.version = 20;
  }
  if (save.version === 20) {
    // v20 → v21: the side business became "the shop next door"; kiosk and snack bar count as a café.
    const a = (save.expansions as Expansions | undefined)?.annex as { kind: string | null; level: number } | undefined;
    if (a && a.kind && a.kind !== 'cafe') a.kind = 'cafe';
    save.version = 21;
  }
  if (save.version === 21) {
    // v21 → v22: terrace and garden in stages. A heater already outside meant "cosy" (stage 2).
    const e = save.expansions as Expansions | undefined;
    const objs = (save.objects as PlacedObject[] | undefined) ?? [];
    const heaterIn = (outside: (o: PlacedObject) => boolean) => objs.some((o) => o.type === 'heater' && outside(o));
    if (e?.terrace.level === 1 && heaterIn((o) => o.z >= MAIN_D && o.x < MAIN_W)) e.terrace.level = 2;
    if (e?.garden.level === 1 && heaterIn((o) => o.x >= MAIN_W && o.z < MAIN_D)) e.garden.level = 2;
    save.version = 22;
  }
  if (save.version === 22) {
    // v22 → v23: card payment is a contract now (asked by guests, see story `card_question`).
    const on = save.cardPayment === true;
    save.payment = on ? 'terminal' : 'cash';
    delete save.cardPayment;
    const story = save.story as { flags?: string[] } | undefined;
    if (on && story?.flags && !story.flags.includes('paymentAsked')) story.flags.push('paymentAsked');
    save.version = 23;
  }
  if (save.version === 23) {
    // v23 → v24: club concepts replace entry, crew and DJ.
    const c = (save.expansions as { cellar?: Record<string, unknown> } | undefined)?.cellar;
    if (c) {
      c.concept = c.dj === 'none' || (c.entry as number) <= 3 ? 'pub' : c.dj === 'booked' && (c.entry as number) >= 12 ? 'event' : 'dance';
      for (const k of ['entry', 'barStaff', 'security', 'dj']) delete c[k];
    }
    save.version = 24;
  }
  if (save.version === 24) {
    // v24 → v25: one ingredient level became a supplier per ingredient group (P3a).
    const level = typeof save.ingredientLevel === 'number' ? save.ingredientLevel : 1;
    save.supply = { veg: level, meat: level, dairy: level, dry: level, drinks: level };
    delete save.ingredientLevel;
    save.version = 25;
  }
  if (save.version === 25) {
    // v25 → v26: cooks get a personality (P3b): home cuisine = your kitchen, trait from their id.
    const own = ((save.setup as { cuisine?: CuisineId } | undefined)?.cuisine ?? 'italian') as CuisineId;
    for (const s of (save.staff as Staff[] | undefined) ?? []) if (s.role === 'cook' && !s.cook) s.cook = { ...newProfile(s.id, own), cuisine: own };
    save.version = 26;
  }
  if (save.version === 26) {
    // v26 → v27: dishes collect a rating from served plates (P3c); old saves start without one.
    save.version = 27;
  }
  if (save.version === 27) {
    // v27 → v28: cooking competitions (P3d).
    save.contests = createContests();
    save.version = 28;
  }
  if (save.version === 28) {
    // v28 → v29: the rival chain (P4a).
    save.chain = createChain();
    save.version = 29;
  }
  if (save.version === 29) {
    // v29 → v30: new cooks come from the content pool with a story (P5b); existing cooks keep theirs.
    save.version = 30;
  }
  if (save.version === 30) {
    // v30 → v31: daily tasks (P6b), picked fresh the next morning.
    save.dailies = [];
    save.version = 31;
  }
  if (save.version === 31) {
    // v31 → v32: furnishing tiers (AS-1); everything standing is basic.
    save.tableware = 0;
    save.version = 32;
  }
  if (save.version === 32) {
    // v32 → v33: menu items remember the day they went on the menu (B17);
    // older dishes count as on the menu from the start.
    save.version = 33;
  }
  // Branches carry full game states of their own: upgrade them too.
  if (Array.isArray(save.branches))
    for (const b of save.branches as { state: { version: number } & Record<string, unknown> }[]) b.state = migrate(b.state) as typeof b.state;
  return save;
}

/** Returns and clears pending events. */
export function drainEvents(state: SimState): SimEvent[] {
  const ev = state.events;
  state.events = [];
  return ev;
}
