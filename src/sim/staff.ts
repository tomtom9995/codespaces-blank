import { CONFIG, type StaffRole } from './config';
import { foodServed, groupPaid, orderTaken } from './guests';
import { approachCells, moveWalker, pathNextTo, teleport } from './movement';
import type { Order, SimState, Staff, Task } from './state';
import { createTask, nextOpenTask, removeTask } from './tasks';
import { computeSeating, objectById } from './world';

const WAITER_TASKS = ['serve', 'collect', 'takeOrder', 'clean'] as const;
const COOK_TASKS = ['cook'] as const;

export function hireStaff(state: SimState, role: StaffRole): Staff | null {
  if (state.staff.filter((s) => s.role === role).length >= CONFIG.maxStaffPerRole) return null;
  const s: Staff = {
    id: state.nextId++,
    role,
    x: 0,
    z: 0,
    px: 0,
    pz: 0,
    path: [],
    taskId: 0,
    stage: 'go',
    timer: 0,
    targetId: 0,
  };
  teleport(state, s, state.waitCell);
  state.staff.push(s);
  return s;
}

export function fireStaff(state: SimState, id: number): boolean {
  const s = state.staff.find((m) => m.id === id);
  if (!s) return false;
  releaseTask(state, s);
  state.staff = state.staff.filter((m) => m.id !== id);
  return true;
}

/** Puts the staff member's task back in the queue. */
function releaseTask(state: SimState, s: Staff): void {
  const t = state.tasks.find((x) => x.id === s.taskId);
  if (t) {
    t.assignee = 0;
    // An interrupted cook starts over (ingredients already paid stay paid).
    const o = t.kind === 'cook' ? orderById(state, t.ref) : undefined;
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
    if (!s.taskId) assign(state, s);
    moveWalker(state, s, CONFIG.staffSpeed);
    if (s.taskId && s.path.length === 0) work(state, s);
  }
}

function assign(state: SimState, s: Staff): void {
  // Try open tasks in priority order until one is reachable.
  const kinds = s.role === 'cook' ? COOK_TASKS : WAITER_TASKS;
  const skipped = new Set<number>();
  for (;;) {
    const t = nextOpenTask(state, kinds);
    if (!t || skipped.has(t.id)) return;
    if (begin(state, s, t)) return;
    // Unreachable right now: hide it from this staff member for this tick.
    skipped.add(t.id);
    t.assignee = -1;
  }
}

/** Starts walking toward the first target of a task; false if impossible now. */
function begin(state: SimState, s: Staff, t: Task): boolean {
  let target = 0;
  if (t.kind === 'cook') {
    target = freeStove(state, s);
  } else if (t.kind === 'serve') {
    target = orderById(state, t.ref)?.pickupId ?? 0;
  } else if (t.kind === 'clean') {
    target = t.ref;
  } else {
    target = state.groups.find((g) => g.id === t.ref)?.tableId ?? 0;
  }
  if (!target || !goTo(state, s, target)) return false;
  t.assignee = s.id;
  s.taskId = t.id;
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
  const t = state.tasks.find((x) => x.id === s.taskId);
  if (!t) {
    s.taskId = 0;
    return;
  }
  // Arrived somewhere: start the timer for the current stage once.
  if (s.stage === 'go' || s.stage === 'goDeliver') {
    s.stage = s.stage === 'go' ? 'work' : 'deliver';
    s.timer = stageDuration(state, t, s.stage);
    if (t.kind === 'cook' && s.stage === 'work') startCooking(state, t);
  }
  if (s.timer > 0) {
    s.timer -= 1;
    return;
  }
  finishStage(state, s, t);
}

function stageDuration(state: SimState, t: Task, stage: Staff['stage']): number {
  switch (t.kind) {
    case 'takeOrder':
      return CONFIG.takeOrderTicks;
    case 'collect':
      return CONFIG.collectTicks;
    case 'clean':
      return CONFIG.cleanTicks;
    case 'serve':
      return stage === 'work' ? CONFIG.pickupTicks : CONFIG.serveTicks;
    case 'cook': {
      if (stage !== 'work') return CONFIG.pickupTicks;
      const o = orderById(state, t.ref);
      const times = (o?.dishes ?? []).map((id) => state.menu.find((d) => d.id === id)?.cookTicks ?? 0);
      // Longest dish plus a little per extra plate.
      return Math.max(0, ...times) + Math.max(0, times.length - 1) * 10;
    }
  }
}

function startCooking(state: SimState, t: Task): void {
  const o = orderById(state, t.ref);
  if (!o) return;
  o.state = 'cooking';
  if (!o.costCharged) {
    const cost = o.dishes.reduce((sum, id) => sum + (state.menu.find((d) => d.id === id)?.cost ?? 0), 0);
    state.cash -= cost;
    state.dayStats.foodCost += cost;
    o.costCharged = true;
  }
}

function finishStage(state: SimState, s: Staff, t: Task): void {
  const group = state.groups.find((g) => g.id === t.ref);
  switch (t.kind) {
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
        };
        state.orders.push(order);
        createTask(state, 'cook', order.id);
      }
      removeTask(state, t.id);
      return;
    }
    case 'cook': {
      const o = orderById(state, t.ref);
      if (!o) return removeTask(state, t.id);
      if (s.stage === 'work') {
        o.pickupId = pickupFor(state, s.targetId);
        if (o.pickupId !== s.targetId && goTo(state, s, o.pickupId)) {
          s.stage = 'goDeliver';
          s.targetId = o.pickupId;
          return;
        }
        o.pickupId = s.targetId;
      }
      o.state = 'ready';
      removeTask(state, t.id);
      createTask(state, 'serve', o.id);
      return;
    }
    case 'serve': {
      const o = orderById(state, t.ref);
      if (!o) return removeTask(state, t.id);
      if (s.stage === 'work') {
        if (goTo(state, s, o.tableId)) {
          s.stage = 'goDeliver';
          s.targetId = o.tableId;
          return;
        }
        // Table unreachable: try again later.
        t.assignee = 0;
        s.taskId = 0;
        return;
      }
      const g = state.groups.find((x) => x.id === o.groupId);
      if (g && g.phase === 'waitingFood') foodServed(state, g);
      state.orders = state.orders.filter((x) => x.id !== o.id);
      removeTask(state, t.id);
      return;
    }
    case 'collect': {
      if (group && group.phase === 'paying') groupPaid(state, group);
      removeTask(state, t.id);
      return;
    }
    case 'clean': {
      state.dirtyTables = state.dirtyTables.filter((id) => id !== t.ref);
      removeTask(state, t.id);
      return;
    }
  }
}

/** Re-opens tasks that were hidden as unreachable during this tick. */
export function reopenSkippedTasks(state: SimState): void {
  for (const t of state.tasks) if (t.assignee === -1) t.assignee = 0;
}

/** Whether the staff member is carrying plates (for rendering). */
export function isCarrying(state: SimState, s: Staff): boolean {
  const t = state.tasks.find((x) => x.id === s.taskId);
  return !!t && ((t.kind === 'serve' && s.stage !== 'go') || (t.kind === 'cook' && s.stage === 'goDeliver'));
}
