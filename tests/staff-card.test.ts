import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { moraleForecast } from '../src/sim/economy';
import { createDemoState } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import { deserialize, serialize } from '../src/sim/state';
import { taskText } from '../src/sim/staff';

describe('staff detail card', () => {
  it('counts finished tasks and describes the current one', () => {
    const s = createDemoState(7);
    runTicks(s, 1500);
    const done = s.staff.reduce((a, m) => a + m.doneToday, 0);
    expect(done).toBeGreaterThan(5);
    for (const m of s.staff) expect(taskText(s, m).length).toBeGreaterThan(3);
  });

  it('a break pauses work once a day and lifts the mood', () => {
    const s = createDemoState(7);
    runTicks(s, 300);
    const w = s.staff.find((m) => m.role === 'waiter')!;
    w.morale = 0.5;
    expect(applyCommand(s, { type: 'sendBreak', id: w.id }).ok).toBe(true);
    expect(taskText(s, w)).toContain('Pause');
    expect(applyCommand(s, { type: 'sendBreak', id: w.id }).ok).toBe(false);
    runTicks(s, 50);
    expect(w.taskId).toBe(0);
    runTicks(s, 60);
    expect(w.breakTicks).toBe(0);
    expect(w.morale).toBeGreaterThan(0.55);
  });

  it('explains the mood with the overnight numbers', () => {
    const s = createDemoState(7);
    const m = s.staff[0]!;
    m.wage = Math.round(m.wage * 0.8);
    const reasons = moraleForecast(s, m);
    expect(reasons.some((r) => r.label.includes('unter fair') && r.delta < 0)).toBe(true);
  });

  it('old saves get the new staff fields', () => {
    const s = createDemoState(7);
    const raw = JSON.parse(serialize(s));
    raw.version = 8;
    for (const m of raw.staff) {
      delete m.doneToday;
      delete m.breakTicks;
      delete m.breakUsed;
    }
    const loaded = deserialize(JSON.stringify(raw));
    expect(loaded.staff[0]!.breakUsed).toBe(false);
    expect(loaded.staff[0]!.doneToday).toBe(0);
  });
});
