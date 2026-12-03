import { appealSatisfaction, tableAppeal } from './appeal';
import { tableComfort, tableExtra } from './furnish';
import { ratingWeight } from './dishes';
import { cardAccepted, cashOnlyPenalty, PAYMENT } from './payment';
import { outdoorSatisfaction } from './outdoor';
import { orderable, seasonalTraffic, seasonalWeight } from './seasonal';
import { specialPrice, specialTraffic, specialWeight } from './special';
import { barOpen } from './staff';
import { TICKS_PER_SECOND } from './clock';
import { CONFIG } from './config';
import { cellIndex, cellOf } from './grid';
import { LOCATIONS, SEGMENTS, SEGMENT_IDS, type Course, type Segment } from './content';
import { discountFor, guestMix, marketingShares, marketingTraffic, promotionSatisfaction, tallyMarketing } from './marketing';
import { calendarTraffic, lastAdmissionTick, season, SEASON_INFO, TICKS_PER_HOUR } from './calendar';
import { isOutdoorZone, zoneAt } from './zones';
import { heldTables, markReservationSeated, stepReservations } from './reservations';
import { storySatisfaction, storyTraffic, storyUnavailable } from './story';
import { dealSatisfaction } from './deals';
import { ambienceScore, hasHost, recordAdmission, recordFeedback, recordMetrics } from './feedback';
import { dishWeight, itemsForCourse, priceScore, recipeOf } from './menu';
import { glideToward, moveWalker, pathTo, teleport } from './movement';
import { nextFloat, nextInt } from './rng';
import type { Group, GroupPhase, Guest, Metrics, SatisfactionScores, SimState } from './state';
import { cancelTasksFor, createTask } from './tasks';
import { computeSeating, objectById, pathBetween } from './world';
import { fameTraffic } from './cooks';

export function stepGuests(state: SimState): void {
  maybeSpawnGroup(state);
  stepReservations(state);
  updateQueue(state);
  assignTables(state);
  updatePatience(state);
  for (const g of state.guests) moveGuest(state, g);
  advancePhases(state);
}

// ------------------------------------------------------------------ Queue
// Waiting groups line up on the sidewalk in front of the door (off the grid).

/** Spot of member `i` (of `size`) of the group at queue position `k`. */
export function queueSpot(state: SimState, k: number, i: number, size: number): [number, number] {
  const door = cellOf(state.grid, state.entrance);
  return [door.x + (i - (size - 1) / 2) * 0.42, door.z + 1.35 + k * 1.1];
}

/** Where guests come from and go to along the street. */
export function streetEnd(state: SimState, side: 1 | -1): [number, number] {
  const door = cellOf(state.grid, state.entrance);
  return [door.x + side * 3, door.z + 1.35 + CONFIG.maxWaitingGroups * 1.1 + 0.6];
}

/** Groups waiting for a table, in arrival order (front of the line first). */
export function queuedGroups(state: SimState): Group[] {
  return state.groups.filter((g) => g.phase === 'arriving' || g.phase === 'waiting');
}

export function isOutside(state: SimState, g: Guest): boolean {
  return g.z > state.grid.depth - 1 + 1e-6;
}

/** Keeps every queued group walking to (or standing on) its spot in line. */
function updateQueue(state: SimState): void {
  queuedGroups(state).forEach((group, k) => {
    membersOf(state, group).forEach((m, i) => {
      if (m.path.length > 0 || m.seatId) return;
      const [tx, tz] = queueSpot(state, k, i, group.size);
      if (Math.abs(m.x - tx) + Math.abs(m.z - tz) > 1e-3) m.glide = [tx, tz];
    });
  });
}

function moveGuest(state: SimState, g: Guest): void {
  g.px = g.x;
  g.pz = g.z;
  let budget = CONFIG.guestSpeed;
  if (g.glide) {
    budget = glideToward(g, g.glide[0], g.glide[1], budget);
    if (budget < 0) return;
    g.glide = null;
  }
  moveWalker(state, g, budget, true);
}

function settled(g: Guest): boolean {
  return g.path.length === 0 && g.glide === null;
}

/**
 * Arrival rate: base × location traffic × marketing × rating
 * (0 ★ → 0.4×, 3 ★ → 1×, 5 ★ → 1.4×).
 */
export function arrivalsPerMinute(state: SimState): number {
  const loc = LOCATIONS[state.setup.location];
  return (
    CONFIG.baseArrivalsPerMinute *
    loc.traffic *
    marketingTraffic(state) *
    fameTraffic(state) *
    calendarTraffic(state) *
    storyTraffic(state) *
    specialTraffic(state) *
    seasonalTraffic(state) *
    (0.4 + 0.2 * state.rating) *
    openingRamp(state)
  );
}

/**
 * A brand-new shop is still unknown: the small starter shop sees about 60 % of
 * the guests on day 1, rising to full demand by day 6.
 */
export function openingRamp(state: SimState): number {
  if (state.premises !== 'small') return 1;
  // Small shop: less visible (80 %), and unknown in the first days.
  return 0.8 * Math.min(1, 0.6 + 0.08 * (state.day - 1));
}

function rollSegment(state: SimState): Segment {
  const mix = guestMix(state);
  let r = nextFloat(state.rng);
  for (const id of SEGMENT_IDS) {
    r -= mix[id];
    if (r < 0) return id;
  }
  return 'normal';
}

export function doorsOpen(state: SimState): boolean {
  return state.phase === 'running' && state.dayTick < lastAdmissionTick(state);
}

function rollGroupSize(state: SimState): number {
  const weights = CONFIG.groupSizeWeights;
  const total = weights.reduce((a, b) => a + b, 0);
  let r = nextFloat(state.rng) * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i] ?? 0;
    if (r < 0) return i + 1;
  }
  return weights.length;
}

/**
 * Arrivals use a jittered interval (mean ± 50 %) instead of a Poisson process,
 * so busy and quiet days differ less and balancing stays predictable.
 */
function maybeSpawnGroup(state: SimState): void {
  if (!doorsOpen(state)) return;
  if (state.nextArrival <= 0) state.nextArrival = state.dayTick + nextInterval(state) / 2;
  if (state.dayTick < state.nextArrival) return;
  state.nextArrival = state.dayTick + nextInterval(state);
  spawnGroup(state, rollGroupSize(state));
}

function nextInterval(state: SimState): number {
  const mean = (60 * TICKS_PER_SECOND) / arrivalsPerMinute(state);
  // Never wait longer than an in-game hour, so peaks are not skipped.
  return Math.max(1, Math.min(TICKS_PER_HOUR, Math.round(mean * (0.5 + nextFloat(state.rng)))));
}

function setPhase(state: SimState, group: Group, phase: GroupPhase): void {
  // Record how much patience the finished waiting phase used.
  if (group.patienceMax > 0) {
    group.waitUsed += 1 - Math.max(0, group.patience) / group.patienceMax;
    group.waitPhases += 1;
  }
  group.phase = phase;
  let p = (CONFIG.patience as Partial<Record<GroupPhase, number>>)[phase] ?? 0;
  // A host keeps waiting guests calm; gourmets are less patient.
  if (p > 0 && hasHost(state)) p = Math.round(p * (phase === 'waiting' ? 1.35 : 1.12));
  if (p > 0 && group.segment === 'gourmet') p = Math.round(p * 0.88);
  group.patience = p;
  group.patienceMax = p;
}

/** Spawns a group at the entrance (exported for tests and scenarios). */
export function spawnGroup(
  state: SimState,
  size: number,
  opts: { segment?: Segment; reservationId?: number; force?: boolean } = {},
): Group | null {
  const queued = state.groups.filter((g) => g.phase === 'arriving' || g.phase === 'waiting').length;
  // Booked tables came anyway; walk-ins are partly owed to marketing.
  const share = opts.reservationId ? { ad: 0, promo: 0 } : marketingShares(state);
  if (queued >= CONFIG.maxWaitingGroups && !opts.force) {
    tallyMarketing(state, 'lost', size, share.ad, share.promo);
    state.stats.guestsLost += size;
    state.dayStats.lost += size;
    // Passers-by who see a full queue walk on: lost, but they never ate here – no rating.
    state.dayStats.complaints.seats = (state.dayStats.complaints.seats ?? 0) + 1;
    recordAdmission(state, false);
    state.events.push({ type: 'groupTurnedAway', size });
    return null;
  }
  recordAdmission(state, true);
  tallyMarketing(state, 'guests', size, share.ad, share.promo);
  const group: Group = {
    id: state.nextId++,
    size,
    memberIds: [],
    phase: 'arriving',
    tableId: 0,
    patience: CONFIG.patience.waiting,
    patienceMax: 0,
    waitUsed: 0,
    waitPhases: 0,
    timer: 0,
    segment: opts.segment ?? rollSegment(state),
    wantsCard: false,
    likesOutdoor: false,
    tip: 0,
    dishes: [],
    paid: [],
    missingCourses: 0,
    foodQuality: 0,
    bill: 0,
    angry: false,
    lostIn: '',
    reservationId: opts.reservationId ?? 0,
    satisfaction: 0,
    scores: null,
    ...(share.ad > 0 ? { adShare: share.ad } : {}),
    ...(share.promo > 0 ? { promoShare: share.promo } : {}),
  };
  group.wantsCard = nextFloat(state.rng) < { budget: 0.4, normal: 0.6, gourmet: 0.8 }[group.segment];
  group.likesOutdoor = nextFloat(state.rng) < SEASON_INFO[season(state)].outdoorShare;
  for (let i = 0; i < size; i++) {
    const [sx, sz] = streetEnd(state, 1);
    const guest: Guest = {
      id: state.nextId++,
      groupId: group.id,
      x: sx + i * 0.3,
      z: sz,
      px: sx + i * 0.3,
      pz: sz,
      path: [],
      glide: null,
      seatId: 0,
    };
    group.memberIds.push(guest.id);
    state.guests.push(guest);
  }
  state.groups.push(group);
  state.stats.groupsArrived += 1;
  state.events.push({ type: 'groupArrived', groupId: group.id, size });
  return group;
}

export function membersOf(state: SimState, group: Group): Guest[] {
  return state.guests.filter((g) => g.groupId === group.id);
}

/**
 * Finds a table for waiting groups (reservations first) and asks a host or
 * waiter to fetch them at the door. Without any front-of-house staff the
 * guests seat themselves.
 */
function assignTables(state: SimState): void {
  const waiting = state.groups
    .filter((g) => g.phase === 'waiting' && g.tableId === 0)
    .sort((a, b) => (b.reservationId ? 1 : 0) - (a.reservationId ? 1 : 0));
  if (waiting.length === 0) return;
  const taken = new Set(state.groups.map((g) => g.tableId).filter((id) => id !== 0));
  for (const id of state.dirtyTables) taken.add(id);
  const held = heldTables(state);
  const tables = computeSeating(state)
    .filter((t) => !taken.has(t.tableId))
    .sort((a, b) => a.chairIds.length - b.chairIds.length || a.tableId - b.tableId);

  const outside = (tableId: number) => {
    const t = objectById(state, tableId);
    return !!t && isOutdoorZone(zoneAt(t.x, t.z));
  };
  const canSeat = state.staff.some((m) => m.role === 'host' || m.role === 'waiter');
  // PL-3: the best spots (by the glass, cosy) fill first, the ones by the kitchen last.
  const appeal = new Map(tables.map((t) => [t.tableId, tableAppeal(state, objectById(state, t.tableId)).value]));
  for (const group of waiting) {
    const mine = group.reservationId ? held.get(group.reservationId) : undefined;
    const ordered = [...tables]
      .filter((t) => t.tableId === mine || ![...held.values()].includes(t.tableId))
      .sort((a, b) => {
        if (a.tableId === mine) return -1;
        if (b.tableId === mine) return 1;
        // Fans of fresh air try outdoor tables first, everyone else indoor first.
        const pa = outside(a.tableId) === group.likesOutdoor ? 0 : 1;
        const pb = outside(b.tableId) === group.likesOutdoor ? 0 : 1;
        return pa - pb || (appeal.get(b.tableId) ?? 0) - (appeal.get(a.tableId) ?? 0);
      });
    for (const table of ordered) {
      if (taken.has(table.tableId) || table.chairIds.length < group.size) continue;
      if (!planSeats(state, group, table.tableId, table.chairIds)) continue;
      group.tableId = table.tableId;
      taken.add(table.tableId);
      if (canSeat) createTask(state, 'seat', group.id);
      else seatGroup(state, group);
      break;
    }
  }
}

/** Chair paths for every member, or null if someone cannot reach a chair. */
function planSeats(state: SimState, group: Group, _tableId: number, chairIds: number[]): number[][] | null {
  const paths: number[][] = [];
  const members = membersOf(state, group);
  for (let i = 0; i < members.length; i++) {
    const m = members[i] as Guest;
    const chair = objectById(state, chairIds[i] ?? 0);
    if (!chair) return null;
    const goal = cellIndex(state.grid, chair.x, chair.z);
    // From the sidewalk: walk to the door, then path inside from there.
    const p = isOutside(state, m) ? pathBetween(state, state.entrance, goal) : pathTo(state, m, goal);
    if (!p) return null;
    paths.push(p);
  }
  return paths;
}

/** The group follows the host/waiter from the door to its table. */
export function seatGroup(state: SimState, group: Group): boolean {
  const seating = computeSeating(state).find((t) => t.tableId === group.tableId);
  const paths = seating ? planSeats(state, group, group.tableId, seating.chairIds) : null;
  if (!seating || !paths) {
    group.tableId = 0; // table vanished or unreachable: back in line
    return false;
  }
  const door = cellOf(state.grid, state.entrance);
  membersOf(state, group).forEach((m, i) => {
    m.seatId = seating.chairIds[i] ?? 0;
    m.path = paths[i] ?? [];
    m.glide = isOutside(state, m) ? [door.x, door.z] : null;
  });
  recordMetrics(state, group, { tableWait: 1 - usedFraction(group) });
  setPhase(state, group, 'seating');
  if (group.reservationId) markReservationSeated(state, group.reservationId);
  state.events.push({ type: 'groupSeated', groupId: group.id, tableId: group.tableId });
  return true;
}

function pickItem(state: SimState, course: Course, sensitivity: number): string | null {
  // Dishes out of stock (supplier shortage) cannot be ordered.
  const out = storyUnavailable(state);
  const items = itemsForCourse(state, course).filter((m) => !out.has(m.recipeId) && orderable(state, recipeOf(state, m.recipeId)));
  if (items.length === 0) return null;
  const weights = items.map((m) => dishWeight(state, m, sensitivity) * ratingWeight(m) * specialWeight(state, m.recipeId) * seasonalWeight(state, m.recipeId));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = nextFloat(state.rng) * total;
  for (let k = 0; k < items.length; k++) {
    r -= weights[k] ?? 0;
    if (r < 0) return items[k]?.recipeId ?? null;
  }
  return items[items.length - 1]?.recipeId ?? null;
}

/** Each guest orders a main, maybe a starter/dessert and a drink, by segment. */
export function chooseOrder(state: SimState, group: Group): { dishes: string[]; missing: number } {
  const seg = SEGMENTS[group.segment];
  const dishes: string[] = [];
  let missing = 0;
  for (let i = 0; i < group.size; i++) {
    const wants: Course[] = ['main'];
    if (nextFloat(state.rng) < seg.extraCourseChance * 0.6) wants.push('starter');
    if (nextFloat(state.rng) < seg.extraCourseChance * 0.75) wants.push('dessert');
    if (nextFloat(state.rng) < seg.drinkChance) wants.push('drink');
    for (const c of wants) {
      const id = pickItem(state, c, seg.priceSensitivity);
      if (id) dishes.push(id);
      else missing += 1;
    }
  }
  return { dishes, missing };
}

/** Called by the waiter once the order is taken. */
export function orderTaken(state: SimState, group: Group): void {
  const { dishes, missing } = chooseOrder(state, group);
  group.dishes = dishes;
  group.missingCourses = missing;
  // Promotions running at the moment of ordering apply to the whole order.
  group.paid = dishes.map((id) => {
    const price = state.menu.find((m) => m.recipeId === id)?.price ?? 0;
    const course = recipeOf(state, id)?.course ?? 'main';
    return Math.round(price * discountFor(state, course) * specialPrice(state, id) * 100) / 100;
  });
  // An upgraded table: guests stay for another drink (AS-1).
  group.bill = Math.round((group.paid.reduce((a, b) => a + b, 0) + tableExtra(state, group)) * 100) / 100;
  // What the promotions gave away on this order.
  const given = dishes.reduce((a, id) => {
    const price = state.menu.find((m) => m.recipeId === id)?.price ?? 0;
    return a + price * specialPrice(state, id) * (1 - discountFor(state, recipeOf(state, id)?.course ?? 'main'));
  }, 0);
  if (given > 0) {
    const ds = state.dayStats;
    ds.promos ??= { guests: 0, revenue: 0, lost: 0, discount: 0 };
    ds.promos.discount = Math.round((ds.promos.discount + given) * 100) / 100;
  }
  recordMetrics(state, group, { orderWait: 1 - usedFraction(group) });
  setPhase(state, group, 'waitingFood');
  state.events.push({ type: 'orderTaken', groupId: group.id });
}

function usedFraction(group: Group): number {
  return group.patienceMax > 0 ? 1 - Math.max(0, group.patience) / group.patienceMax : 0;
}

/** Called by the waiter once the food is on the table. */
export function foodServed(state: SimState, group: Group, quality: number, qs?: number[]): void {
  group.foodQuality = quality;
  if (qs) group.dishQ = qs;
  recordMetrics(state, group, { foodWait: 1 - usedFraction(group) });
  setPhase(state, group, 'eating');
  group.timer = nextInt(state.rng, CONFIG.eatMinTicks, CONFIG.eatMaxTicks);
  state.events.push({ type: 'foodServed', groupId: group.id });
}

/** Satisfaction components for a group (each 0..1). */
export function computeScores(state: SimState, group: Group): SatisfactionScores {
  const seg = SEGMENTS[group.segment];
  const service = 1 - (group.waitPhases > 0 ? group.waitUsed / group.waitPhases : 0);
  const food = Math.max(0, Math.min(1, 0.75 + (group.foodQuality - seg.qualityExpectation) * 1.6));
  let price = 1;
  if (group.dishes.length > 0) {
    let sum = 0;
    group.dishes.forEach((id, i) => {
      sum += priceScore(state, id, group.paid[i] ?? 0, seg.priceSensitivity);
    });
    price = sum / group.dishes.length;
  }
  const ambience = Math.max(0, Math.min(1, 0.75 + (ambienceScore(state) - seg.ambienceExpectation) * 1.2));
  const wanted = group.dishes.length + group.missingCourses;
  const variety = wanted > 0 ? 1 - (group.missingCourses / wanted) * 1.5 : 1;
  return { service, food, price, ambience, variety: Math.max(0, variety) };
}

/** Weighted satisfaction 0..1 (plus a small bonus for a friendly host). */
export function computeSatisfaction(state: SimState, group: Group): number {
  const seg = SEGMENTS[group.segment];
  const sc = computeScores(state, group);
  group.scores = sc;
  const w = seg.weights;
  const sum = sc.service * w.service + sc.food * w.food + sc.price * w.price + sc.ambience * w.ambience + sc.variety * w.variety;
  const host = hasHost(state) ? 0.04 : 0;
  const card = group.wantsCard && !cardAccepted(state) ? cashOnlyPenalty(state) : 0;
  const table = objectById(state, group.tableId);
  const zone = table ? zoneAt(table.x, table.z) : 'main';
  const outside = zone === 'terrace' || zone === 'garden';
  const fresh = (outside && group.likesOutdoor ? 0.05 : 0) + (outside ? outdoorSatisfaction(state, zone) : 0);
  return Math.max(0, Math.min(1, sum + host + card + fresh + tableComfort(state, group) + appealSatisfaction(state, table) + promotionSatisfaction(state) + storySatisfaction(state) + dealSatisfaction(state)));
}

function recordGroupMetrics(state: SimState, group: Group): void {
  const sc = group.scores;
  if (!sc) return;
  const m: Partial<Metrics> = { food: sc.food, price: sc.price, ambience: sc.ambience, variety: sc.variety };
  recordMetrics(state, group, m);
}

/** Called by the waiter once the bill is paid. */
export function groupPaid(state: SimState, group: Group): void {
  recordMetrics(state, group, { payWait: 1 - usedFraction(group) });
  setPhase(state, group, 'paying');
  group.satisfaction = computeSatisfaction(state, group);
  recordGroupMetrics(state, group);
  if (group.segment === 'gourmet' && group.satisfaction >= 0.8) state.stats.gourmetsDelighted += group.size;
  state.cash += group.bill;
  state.dayStats.revenue += group.bill;
  tallyMarketing(state, 'revenue', group.bill, group.adShare ?? 0, group.promoShare ?? 0);
  group.dishes.forEach((id, i) => {
    const ds = state.dayStats;
    ds.dishes[id] = (ds.dishes[id] ?? 0) + 1;
    ds.dishRevenue[id] = Math.round(((ds.dishRevenue[id] ?? 0) + (group.paid[i] ?? 0)) * 100) / 100;
  });
  // Card payments cost a fee; cash-only annoys card payers.
  if (group.wantsCard && cardAccepted(state)) {
    const fee = Math.round(group.bill * PAYMENT[state.payment].fee * 100) / 100;
    state.cash -= fee;
    state.dayStats.cardFees += fee;
  } else if (group.wantsCard) {
    state.dayStats.complaints.payment = (state.dayStats.complaints.payment ?? 0) + 1;
  }
  // Happy guests tip up to 12 %.
  group.tip = Math.round(group.bill * Math.max(0, group.satisfaction - 0.4) * 0.2 * 100) / 100;
  state.dayStats.tips += group.tip;
  if (state.tipPolicy === 'house') {
    state.cash += group.tip;
    state.dayStats.tipsHouse += group.tip;
  }
  const table = objectById(state, group.tableId);
  if (table) state.events.push({ type: 'payment', amount: group.bill, x: table.x, z: table.z });
  if (table) {
    state.dirtyTables.push(table.id);
    createTask(state, 'clean', table.id);
  }
  startLeaving(state, group, false);
}

export function startLeaving(state: SimState, group: Group, angry: boolean): void {
  const prev = group.phase;
  if (angry) group.lostIn = prev;
  if (group.phase !== 'paying') setPhase(state, group, 'leaving');
  group.phase = 'leaving';
  group.angry = angry;
  cancelTasksFor(state, group);
  if (angry) {
    // Note which wait broke the guests' patience.
    const key: keyof Metrics | null =
      prev === 'waiting' || prev === 'arriving'
        ? 'tableWait'
        : prev === 'ordering'
          ? 'orderWait'
          : prev === 'waitingFood'
            ? 'foodWait'
            : prev === 'paying'
              ? 'payWait'
              : null;
    if (key) recordMetrics(state, group, { [key]: 0 });
    group.satisfaction = 0;
    state.stats.guestsLost += group.size;
    state.dayStats.lost += group.size;
    tallyMarketing(state, 'lost', group.size, group.adShare ?? 0, group.promoShare ?? 0);
    // An abandoned table still needs to be cleared if food was served.
    if (group.tableId && group.dishes.length > 0) {
      state.dirtyTables.push(group.tableId);
      createTask(state, 'clean', group.tableId);
    }
  } else {
    state.stats.guestsServed += group.size;
    state.dayStats.served += group.size;
  }
  state.dayStats.satisfactionSum += group.satisfaction;
  state.dayStats.satisfactionCount += 1;
  recordFeedback(state, group);
  group.tableId = 0;
  const exit = streetEnd(state, -1);
  for (const m of membersOf(state, group)) {
    m.seatId = 0;
    if (isOutside(state, m)) {
      // Still on the sidewalk: just walk off down the street.
      m.path = [];
      m.glide = exit;
      continue;
    }
    m.glide = null;
    m.path = pathTo(state, m, state.entrance) ?? [];
    if (m.path.length === 0) teleport(state, m, state.entrance);
  }
}

function updatePatience(state: SimState): void {
  const bar = barOpen(state);
  for (const group of state.groups) {
    if (group.phase === 'eating') {
      group.timer -= 1;
      if (group.timer <= 0) {
        setPhase(state, group, 'paying');
        createTask(state, 'collect', group.id);
      }
      continue;
    }
    if (group.patienceMax <= 0 && group.phase !== 'arriving') continue;
    if (group.phase === 'seating' || group.phase === 'leaving') continue;
    if (group.phase === 'waiting' && bar) {
      // Waiting guests have a drink at the bar: more patience, extra revenue.
      if ((state.tick + group.id) % CONFIG.barDrinkEvery === 0) {
        const amount = group.size * CONFIG.barDrinkPrice;
        state.cash += amount - group.size * CONFIG.barDrinkCost;
        state.dayStats.revenue += amount;
        state.dayStats.barRevenue += amount;
        state.dayStats.foodCost += group.size * CONFIG.barDrinkCost;
      }
      if (state.tick % 2 === 0) continue;
    }
    group.patience -= 1;
    if (group.patience <= 0) startLeaving(state, group, true);
  }
}

function advancePhases(state: SimState): void {
  const gone = new Set<number>();
  for (const group of state.groups) {
    const members = membersOf(state, group);
    if (group.phase === 'leaving') {
      // Inside guests reach the door, then stroll off down the street.
      const exit = streetEnd(state, -1);
      for (const m of members) if (settled(m) && (m.x !== exit[0] || m.z !== exit[1])) m.glide = exit;
    }
    if (!members.every(settled)) continue;
    if (group.phase === 'arriving') {
      const left = group.patience;
      setPhase(state, group, 'waiting');
      group.patience = Math.min(group.patience, left);
    } else if (group.phase === 'seating') {
      setPhase(state, group, 'ordering');
      createTask(state, 'takeOrder', group.id);
    } else if (group.phase === 'leaving') {
      gone.add(group.id);
      state.events.push({ type: 'groupLeft', groupId: group.id, size: group.size, angry: group.angry });
    }
  }
  if (gone.size > 0) {
    state.groups = state.groups.filter((g) => !gone.has(g.id));
    state.guests = state.guests.filter((g) => !gone.has(g.groupId));
  }
}

/** Removes every guest immediately (end of day). Guests who already ate pay. */
export function sendEveryoneHome(state: SimState): void {
  for (const group of [...state.groups]) {
    if (group.phase === 'leaving') continue;
    if (group.phase === 'eating' || group.phase === 'paying') {
      group.satisfaction = computeSatisfaction(state, group);
      state.cash += group.bill;
      state.dayStats.revenue += group.bill;
      startLeaving(state, group, false);
    } else {
      startLeaving(state, group, true);
    }
  }
  state.groups = [];
  state.guests = [];
  state.orders = [];
  state.tasks = state.tasks.filter((t) => t.kind === 'clean');
  for (const s of state.staff) {
    if (s.taskId && !state.tasks.some((t) => t.id === s.taskId)) s.taskId = 0;
  }
  void cellOf;
}
