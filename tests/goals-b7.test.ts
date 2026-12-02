import { describe, expect, it } from 'vitest';
import { checkGoals } from '../src/sim/goals';
import { createNewGame } from '../src/sim/scenarios';
import type { DayReport, SimState } from '../src/sim/state';

function fresh(): SimState {
  const s = createNewGame(5);
  s.goals = [];
  s.events = [];
  return s;
}

const report = (s: SimState, patch: Partial<DayReport>): DayReport => ({ ...structuredClone(s.dayStats), day: 1, wages: 0, rent: 0, ...patch }) as DayReport;

describe('goals for the newer systems', () => {
  it('none of the new goals is reached at the start', () => {
    const s = fresh();
    checkGoals(s);
    for (const id of ['level2', 'regular5', 'moved', 'delivery15', 'master', 'clubNight', 'level4']) expect(s.goals).not.toContain(id);
  });

  it('each new goal triggers on its condition', () => {
    const s = fresh();
    s.career.level = 4;
    s.story.flags.push('moved_hafen');
    s.reports.push(report(s, { deliveryOrders: 15, clubGuests: 40 }));
    s.regulars.push({ id: 1, name: 'Erna', icon: '🧓', loyalty: 5, wish: null });
    s.staff[0]!.trainings.push('meister');
    checkGoals(s);
    for (const id of ['level2', 'regular5', 'moved', 'delivery15', 'master', 'clubNight', 'level4']) expect(s.goals).toContain(id);
    expect(s.events.filter((e) => e.type === 'goalReached').length).toBeGreaterThanOrEqual(7);
  });
});
