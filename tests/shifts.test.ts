import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { dailyWages, endDay, startNextDay } from '../src/sim/economy';
import { createDemoState } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import { onDuty } from '../src/sim/shifts';
import { taskText } from '../src/sim/staff';

describe('shifts and sick days', () => {
  it('a late-shift waiter is off in the morning, works in the evening and costs less', () => {
    const s = createDemoState(7);
    const w = s.staff.find((m) => m.role === 'waiter')!;
    const wages = dailyWages(s);
    expect(applyCommand(s, { type: 'setShift', id: w.id, shift: 'late' }).ok).toBe(true);
    expect(dailyWages(s)).toBeLessThan(wages);
    runTicks(s, 100);
    expect(onDuty(s, w)).toBe(false);
    expect(taskText(s, w)).toContain('frei');
    runTicks(s, 1600); // evening
    expect(onDuty(s, w)).toBe(true);
  });

  it('now and then someone calls in sick for a day; unhappy staff more often', () => {
    const s = createDemoState(7);
    let sickDays = 0;
    for (let d = 0; d < 20; d++) {
      endDay(s);
      for (const m of s.staff) m.morale = 0.2; // unhappy, but not quitting
      startNextDay(s);
      sickDays += s.staff.filter((m) => m.sick).length;
      for (const m of s.staff) if (m.sick) expect(onDuty(s, m)).toBe(false);
    }
    expect(sickDays).toBeGreaterThan(0);
  });
});
