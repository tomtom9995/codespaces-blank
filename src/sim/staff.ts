import { kitchenQuality } from './furnish';
import { rateDish } from './dishes';
import { t } from '../i18n';
import { PAYMENT } from './payment';
import { CONFIG, type StaffRole } from './config';
import { FIRST_NAMES, LAST_NAMES } from './content';
import { foodServed, groupPaid, orderTaken, seatGroup } from './guests';
import { dishQuality, portionCost, recipeOf } from './menu';
import { nextFloat, nextInt } from './rng';
import type { Candidate } from './state';
import { approachCells, moveWalker, pathNextTo, pathTo, teleport } from './movement';
import type { Order, SimState, Staff, Task } from './state';
import { createTask, nextOpenTask, removeTask } from './tasks';
import { handOver } from './delivery';
import { inTraining, trainingQuality, trainingSpeed } from './training';
import { SHIFT_INFO, onDuty, shiftHours, todayPlan } from './shifts';
import { formatHour, hourOfDay } from './calendar';
import { tableNumberOf } from './tables';
import { computeSeating, objectById } from './world';
import { trackLoad } from './load';
import { cookFor, cookQuality, cookSpeed, newProfile, recordCooking, type CookProfile } from './cooks';

const WAITER_TASKS = ['serve', 'seat', 'collect', 'takeOrder', 'clean'] as const;
const COOK_TASKS = ['cook'] as const;
const HOST_TASKS = ['seat'] as const;
/** Waiters leave fresh guests to the host for a few seconds. */
const HOST_HEAD_START = 40;

export const ROLE_NAMES: Record<StaffRole, string> = { waiter: t('Kellner'), cook: t('Koch'), host: t('Empfang'), bartender: t('Barkeeper'), delivery: t('Liefer-Manager') };

export function fairWage(role: StaffRole, skill: number): number {
  const w = CONFIG.wages[role];
  return w.base + w.perSkill * skill;
}

function randomName(state: SimState): string {
  const f = FIRST_NAMES[nextInt(state.rng, 0, FIRST_NAMES.length - 1)] ?? t('Alex');
  const l = LAST_NAMES[nextInt(state.rng, 0, LAST_NAMES.length - 1)] ?? t('Meyer');
  return `${f} ${l}`;
}

function rollSkill(state: SimState): number {
  const r = nextFloat(state.rng);
  return r < 0.3 ? 1 : r < 0.65 ? 2 : r < 0.85 ? 3 : r < 0.96 ? 4 : 5;
}

/** Fresh applicants: two per role, regenerated every morning. */
export function generateCandidates(state: SimState): void {
  state.candidates = [];
  // Bartenders only apply once there is a bar.
  const roles: StaffRole[] = ['waiter', 'cook', 'host'];
  if (hasBar(state)) roles.push('bartender');
  if (state.delivery.signed) roles.push('delivery');
  for (const role of roles) {
    for (let i = 0; i < 2; i++) {
      const skill = rollSkill(state);
      const id = state.nextId++;
      const name = randomName(state);
      // Cooks come from the content pool with a name and a story (P5b).
      const c = role === 'cook' ? cookFor(state, id) : null;
      state.candidates.push({
        id,
        role,
        name: c?.name ?? name,
        skill,
        wage: Math.round(fairWage(role, skill) * (0.9 + nextFloat(state.rng) * 0.3)),
        ...(c ? { cook: c.profile } : {}),
      });
    }
  }
}

export function hireStaff(
  state: SimState,
  role: StaffRole,
  opts: { name?: string; skill?: number; wage?: number; cook?: Pick<CookProfile, 'cuisine' | 'trait' | 'bio'> | undefined } = {},
): Staff | null {
  if (state.staff.filter((s) => s.role === role).length >= CONFIG.maxStaffPerRole) return null;
  const skill = opts.skill ?? 2;
  const s: Staff = {
    id: state.nextId++,
    role,
    name: opts.name ?? randomName(state),
    skill,
    xp: 0,
    morale: 0.75,
    wage: opts.wage ?? fairWage(role, skill),
    busyTicks: 0,
    x: 0,
    z: 0,
    px: 0,
    pz: 0,
    path: [],
    taskId: 0,
    stage: 'go',
    timer: 0,
    targetId: 0,
    doneToday: 0,
    breakTicks: 0,
    breakUsed: false,
    trainings: [],
    trainingCourse: null,
    trainingDays: 0,
    trainingPending: false,
    shift: 'full',
    sick: false,
  };
  if (role === 'cook') {
    const c = opts.cook ? null : cookFor(state, s.id);
    s.cook = { ...newProfile(s.id, state.setup.cuisine), ...(opts.cook ?? c?.profile) };
    if (c?.name && !opts.name) s.name = c.name;
  }
  teleport(state, s, state.waitCell);
  state.staff.push(s);
  return s;
}

export function hireCandidate(state: SimState, candidateId: number): Staff | 'notFound' | 'staffLimit' {
  const c: Candidate | undefined = state.candidates.find((x) => x.id === candidateId);
  if (!c) return 'notFound';
  const s = hireStaff(state, c.role, { name: c.name, skill: c.skill, wage: c.wage, cook: c.cook });
  if (!s) return 'staffLimit';
  state.candidates = state.candidates.filter((x) => x.id !== candidateId);
  (state.dayStats.hired ??= []).push(s.name);
  return s;
}

/**
 * Quitting comes with a warning: below `warn` a person thinks about leaving
 * (visible in the list and above their head); after `nights` nights in a row
 * below `critical` they hand in their notice. A talk or a day off can turn it.
 */
export const QUIT = { warn: 0.3, critical: 0.15, nights: 3 } as const;

/** Thinking about quitting (shown as a warning). */
export function wantsToQuit(s: Staff): boolean {
  return s.morale < QUIT.warn;
}

/** How many more bad nights until they quit (null = not at risk). */
export function nightsLeft(s: Staff): number | null {
  if (s.morale >= QUIT.critical) return null;
  return Math.max(1, QUIT.nights - (s.unhappyNights ?? 0));
}

export type TalkAction = 'talk' | 'dayOff';
export type TalkResult = 'better' | 'noChange' | 'notFound' | 'talkedToday' | 'dayOffTaken';

/** Success chance of a talk: lower when the pay is the problem (talk does not pay rent). */
export function talkChance(s: Staff): number {
  const pay = s.wage / fairWage(s.role, s.skill) - 1;
  return pay < -0.05 ? 0.35 : 0.65;
}

export function talkTo(state: SimState, id: number, action: TalkAction): TalkResult {
  const s = state.staff.find((m) => m.id === id);
  if (!s) return 'notFound';
  if (action === 'dayOff') {
    if ((s.offDay ?? -1) >= state.day) return 'dayOffTaken';
    // Tomorrow off: a sure lift, but the person is missing for a day.
    s.offDay = state.day + 1;
    s.morale = Math.min(1, s.morale + 0.2);
    s.unhappyNights = 0;
    return 'better';
  }
  if (s.talkedDay === state.day) return 'talkedToday';
  s.talkedDay = state.day;
  if (nextFloat(state.rng) < talkChance(s)) {
    s.morale = Math.min(1, s.morale + 0.15);
    s.unhappyNights = 0;
    return 'better';
  }
  s.morale = Math.max(0, s.morale - 0.02);
  return 'noChange';
}

/** Severance when you let someone go: three days' wages. */
export function severance(s: Staff): number {
  return Math.round(s.wage * 3);
}

/** +12 % wage, noticeably better mood. */
export function raiseWage(state: SimState, id: number): boolean {
  const s = state.staff.find((m) => m.id === id);
  if (!s) return false;
  s.wage = Math.round(s.wage * 1.12);
  s.morale = Math.min(1, s.morale + 0.15);
  return true;
}

export function fireStaff(state: SimState, id: number, pay = true): boolean {
  const s = state.staff.find((m) => m.id === id);
  if (!s) return false;
  releaseTask(state, s);
  state.staff = state.staff.filter((m) => m.id !== id);
  if (pay) {
    // Severance, and the team notices.
    const cost = severance(s);
    state.cash -= cost;
    state.dayStats.story -= cost;
    for (const m of state.staff) m.morale = Math.max(0, m.morale - 0.03);
  }
  return true;
}

/** Sends a staff member on their daily break (current task goes back to the queue). */
export function sendOnBreak(state: SimState, id: number): 'ok' | 'notFound' | 'used' {
  const s = state.staff.find((m) => m.id === id);
  if (!s) return 'notFound';
  if (s.breakUsed || s.breakTicks > 0) return 'used';
  releaseTask(state, s);
  s.breakTicks = CONFIG.breakTicks;
  s.breakUsed = true;
  return 'ok';
}

/** Auto breaks: quiet phase after this many hours on shift; at the latest after `due`. */
export const AUTO_BREAK = { after: 3, due: 6, quiet: 0.35 } as const;

/**
 * Staff take their daily break on their own: when it is quiet (low load) and
 * no colleague of the same role is on break – at the latest after six hours,
 * at the next idle moment.
 */
function maybeTakeBreak(state: SimState, s: Staff): boolean {
  if (s.breakUsed || s.breakTicks > 0 || s.taskId) return false;
  const plan = todayPlan(state, s);
  if (plan === 'off') return false;
  const worked = hourOfDay(state) - shiftHours(state, plan)[0];
  if (worked < AUTO_BREAK.after) return false;
  const mates = state.staff.filter((m) => m !== s && m.role === s.role && onDuty(state, m));
  if (mates.some((m) => m.breakTicks > 0)) return false;
  const quiet = (s.load ?? 0) < AUTO_BREAK.quiet && (mates.length > 0 || state.groups.length <= 1);
  if (!quiet && worked < AUTO_BREAK.due) return false;
  s.breakTicks = CONFIG.breakTicks;
  s.breakUsed = true;
  return true;
}

/** The host waits beside the queue spot, just inside the door. */
function goToHostSpot(state: SimState, s: Staff): void {
  if (s.path.length > 0) return;
  const wait = state.waitCell;
  for (const spot of [wait + 1, wait - 1]) {
    if (state.occupancy[spot] !== 0) continue;
    if (Math.round(s.x) + Math.round(s.z) * state.grid.width === spot) return;
    const p = pathTo(state, s, spot);
    if (p) s.path = p;
    return;
  }
}

/**
 * Idle staff wait at their station instead of standing in the doorway:
 * cooks by a stove, waiters by the kitchen pass.
 */
function goToStation(state: SimState, s: Staff): void {
  if ((state.tick + s.id) % 10 !== 0) return; // no need to check every tick
  const type = s.role === 'cook' ? 'stove' : s.role === 'bartender' ? 'bar' : 'counter';
  const station = state.objects.find((o) => o.type === type && !o.locked) ?? state.objects.find((o) => o.type === 'stove');
  if (!station) return;
  const cells = approachCells(state, station.id);
  const x = Math.round(s.x);
  const z = Math.round(s.z);
  const w = state.grid.width;
  const adjacent = cells.some((c) => Math.abs((c % w) - x) + Math.abs(Math.floor(c / w) - z) === 1);
  if (adjacent) return;
  const path = pathNextTo(state, s, cells);
  if (path) s.path = path;
}

/** Duration multiplier: skilled, happy staff work faster. */
export function workFactor(s: Staff): number {
  return (1.3 - 0.08 * s.skill) * (1.2 - 0.4 * s.morale) * trainingSpeed(s) * cookSpeed(s);
}

function walkSpeed(s: Staff): number {
  return CONFIG.staffSpeed * (0.82 + 0.06 * s.skill) * (0.85 + 0.3 * s.morale);
}

function gainXp(state: SimState, s: Staff): void {
  s.xp += 1;
  if (s.skill < 5 && s.xp >= 25 * s.skill) {
    s.xp = 0;
    s.skill += 1;
    state.events.push({ type: 'skillUp', name: s.name, skill: s.skill });
  }
}

/** Puts the staff member's task back in the queue. */
function releaseTask(state: SimState, s: Staff): void {
  const tv = state.tasks.find((x) => x.id === s.taskId);
  if (tv) {
    tv.assignee = 0;
    // An interrupted cook starts over (ingredients already paid stay paid).
    const o = tv.kind === 'cook' ? orderById(state, tv.ref) : undefined;
    if (o && o.state === 'cooking') o.state = 'queued';
  }
  s.taskId = 0;
  s.timer = 0;
  s.path = [];
}

function orderById(state: SimState, id: number): Order | undefined {
  return state.orders.find((o) => o.id === id);
}

export function stepStaff(state: SimState): void {
  for (const s of state.staff) {
    // Off shift, sick or on a course: not in the restaurant (a running task goes back to the queue).
    if (!onDuty(state, s)) {
      if (s.taskId) releaseTask(state, s);
      continue;
    }
    if (maybeTakeBreak(state, s) || s.breakTicks > 0) {
      // On break: no new tasks, mood recovers.
      s.breakTicks -= 1;
      s.morale = Math.min(1, s.morale + CONFIG.breakMorale / CONFIG.breakTicks);
      moveWalker(state, s, walkSpeed(s));
      continue;
    }
    if (s.role === 'bartender' || s.role === 'delivery') {
      // Behind the bar; no table tasks.
      if (s.path.length === 0) goToStation(state, s);
      moveWalker(state, s, walkSpeed(s));
      continue;
    }
    if (s.role === 'host' && !s.taskId) {
      assign(state, s);
      if (!s.taskId) goToHostSpot(state, s);
    } else if (!s.taskId) assign(state, s);
    if (!s.taskId && s.path.length === 0 && s.role !== 'host') goToStation(state, s);
    moveWalker(state, s, walkSpeed(s));
    if (s.taskId) {
      s.busyTicks += 1;
      if (s.path.length === 0) work(state, s);
    }
    trackLoad(s, s.taskId !== 0);
  }
}

function assign(state: SimState, s: Staff): void {
  // Try open tasks in priority order until one is reachable.
  const kinds = s.role === 'cook' ? COOK_TASKS : s.role === 'host' ? HOST_TASKS : WAITER_TASKS;
  const skipped = new Set<number>();
  const hostAround = s.role === 'waiter' && state.staff.some((m) => m.role === 'host' && m.morale > 0.15);
  for (;;) {
    const tv = nextOpenTask(state, kinds);
    if (!tv || skipped.has(tv.id)) return;
    if (hostAround && tv.kind === 'seat' && state.tick - tv.since < HOST_HEAD_START) {
      skipped.add(tv.id);
      tv.assignee = -1;
      continue;
    }
    if (begin(state, s, tv)) return;
    // Unreachable right now: hide it from this staff member for this tick.
    skipped.add(tv.id);
    tv.assignee = -1;
  }
}

/** Starts walking toward the first target of a task; false if impossible now. */
function begin(state: SimState, s: Staff, tv: Task): boolean {
  let target = 0;
  if (tv.kind === 'cook') {
    target = freeStove(state, s);
  } else if (tv.kind === 'serve') {
    target = orderById(state, tv.ref)?.pickupId ?? 0;
  } else if (tv.kind === 'clean') {
    target = tv.ref;
  } else if (tv.kind === 'seat') {
    // Fetch the guests at the door.
    const p = pathTo(state, s, state.waitCell);
    if (!p) return false;
    s.path = p;
    tv.assignee = s.id;
    s.taskId = tv.id;
    s.stage = 'go';
    s.targetId = 0;
    s.timer = 0;
    return true;
  } else {
    target = state.groups.find((g) => g.id === tv.ref)?.tableId ?? 0;
  }
  if (!target || !goTo(state, s, target)) return false;
  tv.assignee = s.id;
  s.taskId = tv.id;
  s.stage = 'go';
  s.targetId = target;
  s.timer = 0;
  return true;
}

function goTo(state: SimState, s: Staff, objectId: number): boolean {
  const seats = computeSeating(state).find((x) => x.tableId === objectId)?.chairIds ?? [];
  const path = pathNextTo(state, s, approachCells(state, objectId, seats));
  if (!path) return false;
  s.path = path;
  return true;
}

function freeStove(state: SimState, cook: Staff): number {
  const busy = new Set(
    state.staff.filter((m) => m !== cook && m.role === 'cook' && m.taskId && m.stage !== 'goDeliver').map((m) => m.targetId),
  );
  const stove = state.objects.find((o) => o.type === 'stove' && !busy.has(o.id));
  return stove?.id ?? 0;
}

/** Counter closest to the given stove, or the stove itself. */
function pickupFor(state: SimState, stoveId: number): number {
  const stove = objectById(state, stoveId);
  if (!stove) return stoveId;
  let best = stoveId;
  let bestDist = Infinity;
  for (const o of state.objects) {
    if (o.type !== 'counter') continue;
    const d = Math.abs(o.x - stove.x) + Math.abs(o.z - stove.z);
    if (d < bestDist) {
      bestDist = d;
      best = o.id;
    }
  }
  return best;
}

function work(state: SimState, s: Staff): void {
  const tv = state.tasks.find((x) => x.id === s.taskId);
  if (!tv) {
    s.taskId = 0;
    return;
  }
  // Arrived somewhere: start the timer for the current stage once.
  if (s.stage === 'go' || s.stage === 'goDeliver') {
    s.stage = s.stage === 'go' ? 'work' : 'deliver';
    s.timer = stageDuration(state, tv, s.stage, s);
    if (tv.kind === 'cook' && s.stage === 'work') startCooking(state, tv);
  }
  if (s.timer > 0) {
    s.timer -= 1;
    return;
  }
  finishStage(state, s, tv);
  if (!state.tasks.some((x) => x.id === tv.id)) s.doneToday += 1;
}

function stageDuration(state: SimState, tv: Task, stage: Staff['stage'], s: Staff): number {
  return Math.max(1, Math.round(baseDuration(state, tv, stage) * workFactor(s)));
}

function baseDuration(state: SimState, tv: Task, stage: Staff['stage']): number {
  switch (tv.kind) {
    case 'takeOrder':
      return CONFIG.takeOrderTicks;
    case 'collect':
      return Math.round(CONFIG.collectTicks * PAYMENT[state.payment].collect);
    case 'clean':
      return stage === 'work' ? CONFIG.cleanTicks : CONFIG.pickupTicks;
    case 'seat':
      return stage === 'work' ? CONFIG.serveTicks : CONFIG.pickupTicks;
    case 'serve':
      return stage === 'work' ? CONFIG.pickupTicks : CONFIG.serveTicks;
    case 'cook': {
      if (stage !== 'work') return CONFIG.pickupTicks;
      const o = orderById(state, tv.ref);
      const times = (o?.dishes ?? []).map((id) => recipeOf(state, id)?.cookTicks ?? 0).filter((x) => x > 0);
      // Longest dish plus a third of the others (prepared in parallel).
      const total = times.reduce((a, b) => a + b, 0);
      const max = Math.max(0, ...times);
      return Math.max(10, max + (total - max) * 0.35);
    }
  }
}

function startCooking(state: SimState, tv: Task): void {
  const o = orderById(state, tv.ref);
  if (!o) return;
  o.state = 'cooking';
  if (!o.costCharged) {
    const cost = o.dishes.reduce((sum, id) => sum + portionCost(state, id), 0);
    state.cash -= cost;
    state.dayStats.foodCost += cost;
    o.costCharged = true;
  }
}

function finishStage(state: SimState, s: Staff, tv: Task): void {
  if (s.stage === 'work' || s.stage === 'deliver') gainXp(state, s);
  const group = state.groups.find((g) => g.id === tv.ref);
  switch (tv.kind) {
    case 'takeOrder': {
      if (group && group.phase === 'ordering') {
        orderTaken(state, group);
        const order: Order = {
          id: state.nextId++,
          groupId: group.id,
          tableId: group.tableId,
          dishes: [...group.dishes],
          state: 'queued',
          pickupId: 0,
          costCharged: false,
          quality: 0,
        };
        state.orders.push(order);
        createTask(state, 'cook', order.id);
      }
      removeTask(state, tv.id);
      return;
    }
    case 'cook': {
      const o = orderById(state, tv.ref);
      if (!o) return removeTask(state, tv.id);
      if (s.stage === 'work') {
        const qs = o.dishes.map((id) => Math.min(1, dishQuality(state, id, s.skill, s.morale) + trainingQuality(s) + cookQuality(state, s, id) + kitchenQuality(state, s.targetId)));
        recordCooking(state, s, o.dishes, qs);
        o.dishes.forEach((id, i) => rateDish(state, id, qs[i] ?? 0.6));
        o.qs = qs;
        o.quality = qs.length > 0 ? qs.reduce((a, b) => a + b, 0) / qs.length : 0.6;
        o.pickupId = pickupFor(state, s.targetId);
        if (o.pickupId !== s.targetId && goTo(state, s, o.pickupId)) {
          s.stage = 'goDeliver';
          s.targetId = o.pickupId;
          return;
        }
        o.pickupId = s.targetId;
      }
      removeTask(state, tv.id);
      // Delivery orders go out with the rider instead of to a table.
      if (o.delivery) return handOver(state, o);
      o.state = 'ready';
      createTask(state, 'serve', o.id);
      return;
    }
    case 'serve': {
      const o = orderById(state, tv.ref);
      if (!o) return removeTask(state, tv.id);
      if (s.stage === 'work') {
        if (goTo(state, s, o.tableId)) {
          s.stage = 'goDeliver';
          s.targetId = o.tableId;
          return;
        }
        // Table unreachable: try again later.
        tv.assignee = 0;
        s.taskId = 0;
        return;
      }
      const g = state.groups.find((x) => x.id === o.groupId);
      if (g && g.phase === 'waitingFood') foodServed(state, g, o.quality, o.qs);
      state.orders = state.orders.filter((x) => x.id !== o.id);
      removeTask(state, tv.id);
      return;
    }
    case 'collect': {
      if (group && group.phase === 'paying') groupPaid(state, group);
      removeTask(state, tv.id);
      return;
    }
    case 'clean': {
      if (s.stage === 'work') {
        state.dirtyTables = state.dirtyTables.filter((id) => id !== tv.ref);
        // Carry the dishes back to the counter.
        const counter = state.objects.find((o) => o.type === 'counter');
        if (counter && goTo(state, s, counter.id)) {
          s.stage = 'goDeliver';
          s.targetId = counter.id;
          return;
        }
      }
      removeTask(state, tv.id);
      return;
    }
    case 'seat': {
      if (s.stage === 'work') {
        const g = state.groups.find((x) => x.id === tv.ref);
        if (g && g.phase === 'waiting' && g.tableId && seatGroup(state, g)) {
          // Lead the guests to their table.
          if (goTo(state, s, g.tableId)) {
            s.stage = 'goDeliver';
            s.targetId = g.tableId;
            return;
          }
        }
      }
      removeTask(state, tv.id);
      return;
    }
  }
}

/** Re-opens tasks that were hidden as unreachable during this tick. */
export function reopenSkippedTasks(state: SimState): void {
  for (const tv of state.tasks) if (tv.assignee === -1) tv.assignee = 0;
}

/** Whether the staff member is carrying plates (for rendering). */
export function isCarrying(state: SimState, s: Staff): boolean {
  const tv = state.tasks.find((x) => x.id === s.taskId);
  return !!tv && ((tv.kind === 'serve' && s.stage !== 'go') || (tv.kind === 'cook' && s.stage === 'goDeliver'));
}

/** "Tisch 3": tables numbered in placement order. */
export const tableNumber = tableNumberOf;

/** What the staff member is doing right now, in German. */
export function taskText(state: SimState, s: Staff): string {
  if (inTraining(s)) return t('🎓 auf Schulung');
  if (s.sick) return '🤒 krankgemeldet';
  if (!onDuty(state, s)) {
    const plan = todayPlan(state, s);
    if (plan === 'off' || s.offDay === state.day) return t('🏠 hat heute frei');
    const [from, to] = shiftHours(state, plan);
    return t('🏠 hat frei ({shift} {from}–{to})', { shift: SHIFT_INFO[plan].label, from: formatHour(from), to: formatHour(Math.min(to, state.hours.close)) });
  }
  if (s.breakTicks > 0) return t('☕ macht Pause');
  const tv = state.tasks.find((x) => x.id === s.taskId);
  if (!tv) {
    if (s.role === 'host') return t('💁 wartet an der Tür auf Gäste');
    return s.role === 'cook' ? t('🍳 wartet am Herd auf Bestellungen') : t('🧍 wartet am Küchenpass');
  }
  const group = state.groups.find((g) => g.id === tv.ref);
  const order = state.orders.find((o) => o.id === tv.ref);
  const table = (id: number | undefined) => {
    const n = id ? tableNumber(state, id) : 0;
    return n > 0 ? t('Tisch {n}', { n }) : t('den Tisch');
  };
  const out = s.stage === 'goDeliver' || s.stage === 'deliver';
  switch (tv.kind) {
    case 'takeOrder':
      return t('📝 nimmt die Bestellung an {group} auf', { group: table(group?.tableId) });
    case 'collect':
      return t('💶 kassiert an {table}', { table: table(group?.tableId) });
    case 'clean':
      return out ? t('🍽 bringt das Geschirr zum Pass') : t('🧽 räumt {ref} ab', { ref: table(tv.ref) });
    case 'seat':
      return out ? t('🚶 führt Gäste zu {group}', { group: table(group?.tableId) }) : t('👋 holt Gäste an der Tür ab');
    case 'serve':
      return out ? t('🍲 serviert an {table}', { table: table(order?.tableId) }) : t('🍲 holt das Essen am Pass');
    case 'cook': {
      if (out) return t('🍽 bringt die Teller zum Pass');
      const names = (order?.dishes ?? []).map((id) => recipeOf(state, id)?.name ?? id);
      return names.length ? `🍳 kocht ${[...new Set(names)].join(', ')}` : '🍳 kocht';
    }
  }
}

/** An unlocked bar exists. */
export function hasBar(state: SimState): boolean {
  return state.objects.some((o) => o.type === 'bar' && !o.locked);
}

/** The bar is open: unlocked and a bartender in a working mood. */
export function barOpen(state: SimState): boolean {
  return hasBar(state) && state.staff.some((m) => m.role === 'bartender' && m.morale > 0.15 && m.breakTicks === 0 && onDuty(state, m));
}
