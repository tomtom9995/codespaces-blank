import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { TICKS_PER_HOUR } from '../src/sim/calendar';
import { spawnGroup } from '../src/sim/guests';
import { generateReservations, heldTables } from '../src/sim/reservations';
import { stepSim } from '../src/sim/sim';
import { createSimState, type SimState } from '../src/sim/state';
import { placeObject, placeSet } from '../src/sim/world';

function restaurant(): SimState {
  const s = createSimState(2);
  s.cash = 1e6;
  placeObject(s, 'stove', 0, 0);
  placeObject(s, 'counter', 2, 0);
  placeSet(s, 'set2', 4, 6, 0);
  placeSet(s, 'set4', 8, 6, 0);
  placeSet(s, 'set2', 4, 10, 0);
  return s;
}

function step(s: SimState, n: number, spawn = false): void {
  for (let i = 0; i < n; i++) {
    if (!spawn) s.nextArrival = Number.MAX_SAFE_INTEGER;
    stepSim(s);
  }
}

describe('seating by host or waiter', () => {
  it('a host fetches waiting guests at the door and leads them to the table', () => {
    const s = restaurant();
    applyCommand(s, { type: 'hire', role: 'host' });
    applyCommand(s, { type: 'hire', role: 'waiter' });
    applyCommand(s, { type: 'hire', role: 'cook' });
    const host = s.staff.find((m) => m.role === 'host');
    const g = spawnGroup(s, 2);
    let hostSeated = false;
    for (let i = 0; i < 600 && g?.phase !== 'ordering'; i++) {
      step(s, 1);
      const t = s.tasks.find((x) => x.kind === 'seat');
      if (t && t.assignee === host?.id) hostSeated = true;
    }
    expect(hostSeated).toBe(true);
    expect(g?.phase).toBe('ordering');
  });

  it('without a host a waiter seats the guests', () => {
    const s = restaurant();
    applyCommand(s, { type: 'hire', role: 'waiter' });
    const waiter = s.staff[0];
    const g = spawnGroup(s, 2);
    let byWaiter = false;
    for (let i = 0; i < 600 && g?.phase !== 'ordering'; i++) {
      step(s, 1);
      if (s.tasks.some((x) => x.kind === 'seat' && x.assignee === waiter?.id)) byWaiter = true;
    }
    expect(byWaiter).toBe(true);
    expect(g?.phase).toBe('ordering');
  });

  it('without any front-of-house staff guests seat themselves', () => {
    const s = restaurant();
    const g = spawnGroup(s, 2);
    step(s, 300);
    expect(g?.phase).toBe('ordering');
  });

  it('after cleaning, the waiter carries the dishes to the counter', () => {
    const s = restaurant();
    applyCommand(s, { type: 'hire', role: 'waiter' });
    applyCommand(s, { type: 'hire', role: 'cook' });
    spawnGroup(s, 2);
    let carried = false;
    for (let i = 0; i < 4000 && !carried; i++) {
      step(s, 1);
      const w = s.staff.find((m) => m.role === 'waiter');
      const t = s.tasks.find((x) => x.id === w?.taskId);
      if (t?.kind === 'clean' && w?.stage === 'goDeliver') carried = true;
    }
    expect(carried).toBe(true);
  });
});

describe('reservations', () => {
  it('bookings hold a table half an hour ahead and the party gets it', () => {
    const s = restaurant();
    s.rating = 5;
    applyCommand(s, { type: 'hire', role: 'waiter' });
    generateReservations(s);
    if (s.reservations.length === 0) {
      s.reservations.push({ id: 999, name: 'Familie Test', size: 2, hour: 13, segment: 'normal', tableId: 0, status: 'booked', noShow: false });
    }
    const r = s.reservations[0]!;
    r.noShow = false;
    // Jump to 40 minutes before the booking.
    s.dayTick = Math.round((r.hour - s.hours.open - 0.67) * TICKS_PER_HOUR);
    step(s, Math.round(0.25 * TICKS_PER_HOUR));
    expect(r.status).toBe('held');
    const table = r.tableId;
    expect(heldTables(s).get(r.id)).toBe(table);
    // A walk-in now must not take the held table.
    const walkIn = spawnGroup(s, 2);
    step(s, 200);
    expect(walkIn?.tableId).not.toBe(table);
    step(s, Math.round(0.5 * TICKS_PER_HOUR));
    const party = s.groups.find((g) => g.reservationId === r.id);
    expect(party?.tableId).toBe(table);
  });

  it('no-shows release their table', () => {
    const s = restaurant();
    s.reservations = [{ id: 998, name: 'Herr X', size: 2, hour: 12.5, segment: 'normal', tableId: 0, status: 'booked', noShow: true }];
    s.dayTick = Math.round((12.5 - s.hours.open - 0.6) * TICKS_PER_HOUR);
    step(s, Math.round(1.2 * TICKS_PER_HOUR));
    expect(s.reservations[0]?.status).toBe('noShow');
    expect(heldTables(s).size).toBe(0);
    expect(s.dayStats.noShows).toBe(1);
  });
});
