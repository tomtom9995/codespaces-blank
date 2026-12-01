import type { Group, SimState, Task, TaskKind } from './state';

export function createTask(state: SimState, kind: TaskKind, ref: number): Task {
  const task: Task = { id: state.nextId++, kind, ref, since: state.tick, assignee: 0 };
  state.tasks.push(task);
  return task;
}

export function removeTask(state: SimState, id: number): void {
  state.tasks = state.tasks.filter((t) => t.id !== id);
  for (const s of state.staff) {
    if (s.taskId === id) {
      s.taskId = 0;
      s.timer = 0;
    }
  }
}

/** Drops every task and order belonging to a group (it left early or finished). */
export function cancelTasksFor(state: SimState, group: Group): void {
  const orderIds = new Set(state.orders.filter((o) => o.groupId === group.id).map((o) => o.id));
  const doomed = state.tasks.filter(
    (t) =>
      ((t.kind === 'takeOrder' || t.kind === 'collect' || t.kind === 'seat') && t.ref === group.id) ||
      ((t.kind === 'cook' || t.kind === 'serve') && orderIds.has(t.ref)),
  );
  for (const t of doomed) removeTask(state, t.id);
  state.orders = state.orders.filter((o) => !orderIds.has(o.id));
}

/** Waiter priorities: food first, then seating guests, bills, orders, cleaning last. */
const PRIORITY: Record<TaskKind, number> = { serve: 0, seat: 1, collect: 2, takeOrder: 3, clean: 4, cook: 0 };

export function nextOpenTask(state: SimState, kinds: readonly TaskKind[]): Task | undefined {
  let best: Task | undefined;
  for (const t of state.tasks) {
    if (t.assignee !== 0 || !kinds.includes(t.kind)) continue;
    if (
      !best ||
      PRIORITY[t.kind] < PRIORITY[best.kind] ||
      (PRIORITY[t.kind] === PRIORITY[best.kind] && t.since < best.since)
    ) {
      best = t;
    }
  }
  return best;
}
