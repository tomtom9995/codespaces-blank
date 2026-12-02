import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { endDay, startNextDay } from '../src/sim/economy';
import { createDemoState } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import { taskText, workFactor } from '../src/sim/staff';
import { coursesFor, courseBlocked, inTraining } from '../src/sim/training';

describe('training pyramid', () => {
  it('basis first, then the specialist course away for a day, +1 star and faster', () => {
    const s = createDemoState(7);
    const w = s.staff.find((m) => m.role === 'waiter')!;
    w.skill = 2;
    const [basis, fach, meister] = coursesFor('waiter');
    expect(courseBlocked(s, w, fach!)).toContain('Erst');
    expect(applyCommand(s, { type: 'bookCourse', staffId: w.id, course: 'basis' }).ok).toBe(true);
    expect(w.trainings).toContain('basis');
    const speed = workFactor(w);
    expect(applyCommand(s, { type: 'bookCourse', staffId: w.id, course: 'fach' }).ok).toBe(true);
    expect(inTraining(w)).toBe(false); // starts tomorrow
    endDay(s);
    startNextDay(s);
    expect(inTraining(w)).toBe(true);
    expect(taskText(s, w)).toContain('Schulung');
    runTicks(s, 50);
    expect(w.taskId).toBe(0);
    endDay(s);
    expect(w.trainings).toContain('fach');
    expect(w.skill).toBe(3);
    expect(workFactor(w)).toBeLessThan(speed);
    // Master needs 4 stars and restaurant level 3.
    expect(courseBlocked(s, w, meister!)).not.toBeNull();
    void basis;
  });
});
