import { TICKS_PER_SECOND } from './clock';
import { CONFIG } from './config';
import { cellIndex, cellOf } from './grid';
import { findPath } from './pathfinding';
import { nextFloat, nextInt } from './rng';
import type { Group, Guest, SimState } from './state';
import { computeSeating, isWalkable, objectById } from './world';

const SPAWN_CHANCE_PER_TICK = CONFIG.arrivalsPerMinute / (60 * TICKS_PER_SECOND);

export function stepGuests(state: SimState): void {
  maybeSpawnGroup(state);
  assignTables(state);
  updateGroups(state);
  moveGuests(state);
  advancePhases(state);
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

function maybeSpawnGroup(state: SimState): void {
  if (nextFloat(state.rng) >= SPAWN_CHANCE_PER_TICK) return;
  spawnGroup(state, rollGroupSize(state));
}

/** Spawns a group at the entrance (exported for tests and scenarios). */
export function spawnGroup(state: SimState, size: number): Group | null {
  const queued = state.groups.filter((g) => g.phase === 'arriving' || g.phase === 'waiting').length;
  if (queued >= CONFIG.maxWaitingGroups) {
    state.stats.guestsLost += size;
    state.events.push({ type: 'groupTurnedAway', size });
    return null;
  }
  const group: Group = {
    id: state.nextId++,
    size,
    memberIds: [],
    phase: 'arriving',
    tableId: 0,
    patience: CONFIG.patienceTicks,
    timer: 0,
    angry: false,
  };
  const door = cellOf(state.grid, state.entrance);
  for (let i = 0; i < size; i++) {
    const guest: Guest = {
      id: state.nextId++,
      groupId: group.id,
      x: door.x,
      z: door.z,
      px: door.x,
      pz: door.z,
      path: [],
      seatId: 0,
    };
    guest.path = pathFor(state, guest, state.waitCell) ?? [];
    group.memberIds.push(guest.id);
    state.guests.push(guest);
  }
  state.groups.push(group);
  state.stats.groupsArrived += 1;
  state.events.push({ type: 'groupArrived', groupId: group.id, size });
  return group;
}

/** Cell the guest is standing on, or heading into next if mid-step. */
function anchorCell(state: SimState, guest: Guest): number {
  return guest.path[0] ?? cellIndex(state.grid, Math.round(guest.x), Math.round(guest.z));
}

/** Path from the guest's anchor cell to `goal`, keeping the current step. */
function pathFor(state: SimState, guest: Guest, goal: number): number[] | null {
  const start = anchorCell(state, guest);
  const rest = findPath(state.grid, start, goal, (i) => isWalkable(state, i));
  if (!rest) return null;
  return guest.path.length > 0 ? [start, ...rest] : rest;
}

function membersOf(state: SimState, group: Group): Guest[] {
  return state.guests.filter((g) => g.groupId === group.id);
}

function assignTables(state: SimState): void {
  const waiting = state.groups.filter((g) => g.phase === 'waiting');
  if (waiting.length === 0) return;
  const taken = new Set(state.groups.map((g) => g.tableId).filter((id) => id !== 0));
  const tables = computeSeating(state)
    .filter((t) => !taken.has(t.tableId))
    .sort((a, b) => a.chairIds.length - b.chairIds.length || a.tableId - b.tableId);

  for (const group of waiting) {
    const members = membersOf(state, group);
    for (const table of tables) {
      if (taken.has(table.tableId) || table.chairIds.length < group.size) continue;
      const paths = members.map((m, i) => {
        const chair = objectById(state, table.chairIds[i] ?? 0);
        return chair ? pathFor(state, m, cellIndex(state.grid, chair.x, chair.z)) : null;
      });
      if (paths.some((p) => p === null)) continue;
      members.forEach((m, i) => {
        m.seatId = table.chairIds[i] ?? 0;
        m.path = paths[i] ?? [];
      });
      group.tableId = table.tableId;
      group.phase = 'seating';
      taken.add(table.tableId);
      state.events.push({ type: 'groupSeated', groupId: group.id, tableId: table.tableId });
      break;
    }
  }
}

function startLeaving(state: SimState, group: Group, angry: boolean): void {
  group.phase = 'leaving';
  group.angry = angry;
  group.tableId = 0;
  if (angry) state.stats.guestsLost += group.size;
  else state.stats.guestsServed += group.size;
  for (const m of membersOf(state, group)) {
    m.seatId = 0;
    // If walled in, the guest simply vanishes at the next phase check.
    m.path = pathFor(state, m, state.entrance) ?? [];
    if (m.path.length === 0) {
      const door = cellOf(state.grid, state.entrance);
      m.x = door.x;
      m.z = door.z;
    }
  }
}

function updateGroups(state: SimState): void {
  for (const group of state.groups) {
    if (group.phase === 'arriving' || group.phase === 'waiting') {
      group.patience -= 1;
      if (group.patience <= 0) startLeaving(state, group, true);
    } else if (group.phase === 'dining') {
      group.timer -= 1;
      if (group.timer <= 0) startLeaving(state, group, false);
    }
  }
}

function moveGuests(state: SimState): void {
  for (const g of state.guests) {
    g.px = g.x;
    g.pz = g.z;
    let budget = CONFIG.walkSpeed;
    while (budget > 0 && g.path.length > 0) {
      const target = cellOf(state.grid, g.path[0] as number);
      const dx = target.x - g.x;
      const dz = target.z - g.z;
      const dist = Math.abs(dx) + Math.abs(dz);
      if (dist <= budget + 1e-9) {
        g.x = target.x;
        g.z = target.z;
        g.path.shift();
        budget -= dist;
      } else {
        g.x += (dx / dist) * budget;
        g.z += (dz / dist) * budget;
        budget = 0;
      }
    }
  }
}

function advancePhases(state: SimState): void {
  const gone = new Set<number>();
  for (const group of state.groups) {
    const members = membersOf(state, group);
    const arrived = members.every((m) => m.path.length === 0);
    if (!arrived) continue;
    if (group.phase === 'arriving') {
      group.phase = 'waiting';
    } else if (group.phase === 'seating') {
      group.phase = 'dining';
      group.timer = nextInt(state.rng, CONFIG.diningMinTicks, CONFIG.diningMaxTicks);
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
