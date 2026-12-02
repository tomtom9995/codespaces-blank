import { describe, expect, it } from 'vitest';
import { weekdayIndex } from '../src/sim/calendar';
import { applyCommand } from '../src/sim/commands';
import { dailyWages, endDay, moraleForecast, REST } from '../src/sim/economy';
import type { Staff } from '../src/sim/state';
import { createDemoState, createNewGame } from '../src/sim/scenarios';
import { MAX_STREAK, onDuty, planCoverage, planFor, planGaps, planTables, staffNeed, todayPlan, workDays } from '../src/sim/shifts';
import { runTicks } from '../src/sim/sim';

describe('weekly shift plan (P0b-7)', () => {
  it('a day off in the plan keeps the person home and costs no wage', () => {
    const s = createDemoState(5);
    runTicks(s, 300);
    const m = s.staff.find((x) => x.role === 'waiter')!;
    const before = dailyWages(s);
    expect(onDuty(s, m)).toBe(true);
    expect(applyCommand(s, { type: 'setPlanDay', id: m.id, weekday: weekdayIndex(s), plan: 'off' }).ok).toBe(true);
    expect(todayPlan(s, m)).toBe('off');
    expect(onDuty(s, m)).toBe(false);
    expect(dailyWages(s)).toBeLessThan(before);
    // Other days keep the old shift.
    expect(planFor(m, (weekdayIndex(s) + 1) % 7)).toBe('full');
    // Setting a shift for all days replaces the plan.
    applyCommand(s, { type: 'setShift', id: m.id, shift: 'late' });
    expect(m.week).toBeUndefined();
    expect(planFor(m, weekdayIndex(s))).toBe('late');
  });

  it('demand follows the weekday and the number of tables', () => {
    const s = createDemoState(5);
    expect(staffNeed(s, 'waiter', 5, 'late', 12)).toBeGreaterThanOrEqual(staffNeed(s, 'waiter', 0, 'late', 12));
    expect(staffNeed(s, 'waiter', 5, 'late', 24)).toBeGreaterThan(staffNeed(s, 'waiter', 5, 'late', 6));
    expect(staffNeed(s, 'cook', 0, 'early', 1)).toBe(1);
  });

  it('flags a day without a cook', () => {
    const s = createNewGame(5);
    const cook = s.staff.find((m) => m.role === 'cook')!;
    const key = (g: { weekday: number; half: string; role: string }) => `${g.weekday}${g.half}${g.role}`;
    const before = new Set(planGaps(s, planTables(s)).map(key));
    applyCommand(s, { type: 'setPlanDay', id: cook.id, weekday: 2, plan: 'off' });
    const added = planGaps(s, planTables(s)).filter((g) => !before.has(key(g)));
    expect(added.length).toBe(2);
    expect(added.every((g) => g.weekday === 2 && g.role === 'cook' && g.have === 0)).toBe(true);
  });

  it('suggests days off without opening gaps', () => {
    const s = createDemoState(5);
    const before = planGaps(s, planTables(s)).length;
    const r = applyCommand(s, { type: 'suggestPlan' });
    expect(r.ok).toBe(true);
    expect(planGaps(s, planTables(s)).length).toBeLessThanOrEqual(before);
    // Somebody got a day off, on a quiet day rather than Saturday.
    const off = s.staff.flatMap((m) => (m.week ?? []).map((p, wd) => (p === 'off' ? wd : -1)).filter((wd) => wd >= 0));
    expect(off.length).toBeGreaterThan(0);
    expect(off.filter((wd) => wd === 5).length).toBeLessThanOrEqual(off.filter((wd) => wd === 0).length);
    // The host is not needed for the rush and gets two days off.
    const host = s.staff.find((m) => m.role === 'host');
    if (host) expect(workDays(host)).toBe(5);
  });

  it('a tiny team cannot rest – the suggestion says who', () => {
    const s = createNewGame(5);
    const r = applyCommand(s, { type: 'suggestPlan' });
    expect(r.ok && r.ids?.length).toBe(2);
    expect(s.staff.every((m) => workDays(m) === 7)).toBe(true);
    expect(planCoverage(s, 'cook', 5, 'late')).toBe(1);
  });

  it('long stretches cost mood, a day off lifts it', () => {
    const s = createDemoState(5);
    const m = s.staff[0]!;
    m.streak = MAX_STREAK + 2;
    const tired = moraleForecast(s, m).find((r) => r.label.includes('am Stück'));
    expect(tired?.delta).toBeLessThan(0);
    applyCommand(s, { type: 'setPlanDay', id: m.id, weekday: weekdayIndex(s), plan: 'off' });
    const rest = moraleForecast(s, m);
    expect(rest.find((r) => r.label.includes('Freier Tag'))?.delta).toBe(REST.offDay);
    expect(rest.some((r) => r.label.includes('am Stück'))).toBe(false);
  });

  it('the streak counts working days and resets on a day off', () => {
    const s = createNewGame(5);
    const [a, b] = s.staff as [Staff, Staff];
    applyCommand(s, { type: 'setPlanDay', id: b.id, weekday: weekdayIndex(s), plan: 'off' });
    a.streak = 4;
    b.streak = 4;
    endDay(s);
    expect(a.streak).toBe(5);
    expect(b.streak).toBe(0);
  });
});
