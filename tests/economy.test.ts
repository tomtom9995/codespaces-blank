import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { dayLengthTicks, lastAdmissionTick } from '../src/sim/calendar';
import { CONFIG } from '../src/sim/config';
import { LOCATIONS } from '../src/sim/content';
import { clockText, endDay } from '../src/sim/economy';
import { createDemoState, createNewGame } from '../src/sim/scenarios';
import { autoDecide } from '../src/sim/story';
import { runTicks } from '../src/sim/sim';
import { fireStaff } from '../src/sim/staff';
import { createSimState, type SimPhase, type SimState } from '../src/sim/state';

const FULL_DAY = CONFIG.dayTicks + CONFIG.overtimeTicks + 10;

/** Runs a full day, deciding story events with the cheapest option. */
function runDay(s: SimState): void {
  for (let i = 0; i < FULL_DAY * 2 && s.phase === 'running'; i++) {
    if (s.story.pending) autoDecide(s);
    runTicks(s, 1);
  }
}

function playDays(s: SimState, days: number): void {
  for (let d = 0; d < days && s.phase !== 'gameOver'; d++) {
    runDay(s);
    const phase: SimPhase = s.phase as SimPhase;
    expect(['report', 'gameOver']).toContain(phase);
    if (phase === 'report') expect(applyCommand(s, { type: 'startDay' }).ok).toBe(true);
  }
}

describe('day cycle', () => {
  it('ends the day with a report, charges wages and rent and pauses', () => {
    const s = createDemoState(1);
    runTicks(s, FULL_DAY);
    expect(s.phase).toBe('report');
    const r = s.reports[0];
    expect(r?.day).toBe(1);
    expect(r?.wages).toBe(s.staff.reduce((sum, m) => sum + m.wage, 0));
    expect(r?.rent).toBe(LOCATIONS[s.setup.location].rentPerDay);
    expect(r?.profit).toBeCloseTo(
      (r?.revenue ?? 0) + (r?.story ?? 0) - (r?.foodCost ?? 0) - (r?.wages ?? 0) - (r?.rent ?? 0) - (r?.marketing ?? 0),
      5,
    );
    expect(s.groups).toHaveLength(0);
    // Paused until the player starts the next day.
    const tick = s.tick;
    runTicks(s, 100);
    expect(s.tick).toBe(tick);
    expect(applyCommand(s, { type: 'startDay' }).ok).toBe(true);
    expect(s.day).toBe(2);
    expect(s.dayTick).toBe(0);
  });

  it('closes the doors for new guests late in the day', () => {
    const s = createDemoState(2);
    runTicks(s, lastAdmissionTick(s) + 1);
    const arrived = s.stats.groupsArrived;
    runTicks(s, dayLengthTicks(s) - lastAdmissionTick(s) - 20);
    expect(s.stats.groupsArrived).toBe(arrived);
  });

  it('shows the in-game clock', () => {
    const s = createSimState(1);
    expect(clockText(s)).toBe('11:00');
    s.dayTick = CONFIG.dayTicks / 2;
    expect(clockText(s)).toBe('17:00');
  });

  it('three loss days in a row with an empty till end the game', () => {
    const s = createSimState(1);
    s.cash = 50; // a few days of rent drive it below zero
    for (let i = 0; i < 3; i++) {
      endDay(s); // no guests → only rent → loss
      if (s.phase === 'report') applyCommand(s, { type: 'startDay' });
    }
    expect(s.phase).toBe('gameOver');
    expect(applyCommand(s, { type: 'startDay' }).ok).toBe(false);
  });

  it('rating follows guest satisfaction', () => {
    const s = createDemoState(3);
    playDays(s, 2);
    expect(s.rating).toBeGreaterThan(CONFIG.startRating);
  });
});

describe('commands', () => {
  it('hires and fires staff', () => {
    const s = createSimState(1);
    const r = applyCommand(s, { type: 'hire', role: 'waiter' });
    expect(r.ok).toBe(true);
    expect(s.staff).toHaveLength(1);
    expect(applyCommand(s, { type: 'fire', id: s.staff[0]?.id ?? 0 }).ok).toBe(true);
    expect(s.staff).toHaveLength(0);
    for (let i = 0; i < CONFIG.maxStaffPerRole; i++) applyCommand(s, { type: 'hire', role: 'cook' });
    expect(applyCommand(s, { type: 'hire', role: 'cook' })).toEqual({ ok: false, error: 'staffLimit' });
  });

  it('sets menu prices within bounds', () => {
    const s = createSimState(1);
    applyCommand(s, { type: 'setPrice', dish: 'pomodoro', price: 999 });
    expect(s.menu.find((d) => d.recipeId === 'pomodoro')?.price).toBe(80);
    applyCommand(s, { type: 'setPrice', dish: 'pomodoro', price: 0 });
    expect(s.menu.find((d) => d.recipeId === 'pomodoro')?.price).toBe(1);
  });
});

describe('balancing (7 days headless, fixed seeds)', () => {
  for (const seed of [11, 22, 33]) {
    it(`standard setup makes a profit (seed ${seed})`, () => {
      const s = createDemoState(seed);
      playDays(s, 7);
      expect(s.phase).not.toBe('gameOver');
      expect(s.reports).toHaveLength(7);
      const total = s.reports.reduce((sum, r) => sum + r.profit, 0);
      expect(total).toBeGreaterThan(0);
      expect(s.rating).toBeGreaterThanOrEqual(3.5);
    });
  }

  it('a new game with a second waiter makes a profit over a week', () => {
    const s = createNewGame(44);
    applyCommand(s, { type: 'hire', role: 'waiter' });
    playDays(s, 7);
    expect(s.phase).not.toBe('gameOver');
    expect(s.reports.reduce((sum, r) => sum + r.profit, 0)).toBeGreaterThan(0);
  });

  it('without waiters guests are lost and the restaurant loses money', () => {
    const s = createDemoState(11);
    for (const w of s.staff.filter((m) => m.role === 'waiter')) fireStaff(s, w.id);
    playDays(s, 3);
    const served = s.reports.reduce((sum, r) => sum + r.served, 0);
    const lost = s.reports.reduce((sum, r) => sum + r.lost, 0);
    expect(served).toBe(0);
    expect(lost).toBeGreaterThan(20);
    // Loss days in a row (bankrupt only once the till is empty as well).
    expect(s.lossStreak).toBeGreaterThanOrEqual(3);
  });

  it('loss days alone do not end the game while there is money', () => {
    const s = createSimState(1);
    s.cash = 50000;
    for (let i = 0; i < 4; i++) {
      endDay(s);
      if (s.phase === 'report') applyCommand(s, { type: 'startDay' });
    }
    expect(s.phase).not.toBe('gameOver');
  });
});
