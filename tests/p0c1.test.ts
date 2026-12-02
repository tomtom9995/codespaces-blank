import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { createDemoState, createNewGame } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import { cooksWithoutStove } from '../src/sim/world';

describe('audit odds and ends (P0c-1)', () => {
  it('staff take their break on their own once it is quiet', () => {
    const s = createDemoState(5);
    runTicks(s, 1700); // a bit over eight hours
    const took = s.staff.filter((m) => m.breakUsed && (m.role === 'waiter' || m.role === 'cook'));
    expect(took.length).toBe(s.staff.filter((m) => m.role === 'waiter' || m.role === 'cook').length);
  });

  it('never two of the same role on break at once', () => {
    const s = createDemoState(7);
    for (let i = 0; i < 4000; i++) {
      runTicks(s, 1);
      for (const role of ['waiter', 'cook'] as const) {
        expect(s.staff.filter((m) => m.role === role && m.breakTicks > 0).length).toBeLessThanOrEqual(1);
      }
    }
  });

  it('hiring a cook can bring the stove along', () => {
    const s = createNewGame(5);
    s.cash = 10000;
    const stoves = () => s.objects.filter((o) => o.type === 'stove').length;
    const before = stoves();
    const c = s.candidates.find((x) => x.role === 'cook')!;
    expect(applyCommand(s, { type: 'hireCandidate', id: c.id, withStove: true }).ok).toBe(true);
    expect(stoves()).toBe(before + 1);
    expect(cooksWithoutStove(s)).toBe(0);
  });

  it('without the money no hire happens', () => {
    const s = createNewGame(5);
    s.cash = 100;
    const c = s.candidates.find((x) => x.role === 'cook')!;
    const r = applyCommand(s, { type: 'hireCandidate', id: c.id, withStove: true });
    expect(r.ok).toBe(false);
    expect(s.staff.some((m) => m.name === c.name)).toBe(false);
  });
});
