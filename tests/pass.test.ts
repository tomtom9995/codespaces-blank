import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { endDay } from '../src/sim/economy';
import { createNewGame } from '../src/sim/scenarios';
import { ensurePass } from '../src/sim/world';

describe('kitchen pass instead of a counter to buy (P0b-4)', () => {
  it('a new game has its pass next to the stove', () => {
    const s = createNewGame(5);
    const pass = s.objects.filter((o) => o.type === 'counter');
    const stove = s.objects.find((o) => o.type === 'stove')!;
    expect(pass).toHaveLength(1);
    expect(Math.abs(pass[0]!.x - stove.x) + Math.abs(pass[0]!.z - stove.z)).toBeLessThanOrEqual(2);
  });

  it('cannot be bought or sold, but moved', () => {
    const s = createNewGame(5);
    s.cash = 1e5;
    const r = applyCommand(s, { type: 'place', object: 'counter', x: 5, z: 12, rot: 0 });
    expect(r.ok).toBe(false);
    const pass = s.objects.find((o) => o.type === 'counter')!;
    expect(applyCommand(s, { type: 'sell', id: pass.id })).toEqual({ ok: false, error: 'passFixed' });
    expect(applyCommand(s, { type: 'move', id: pass.id, x: 7, z: 12, rot: 0 }).ok).toBe(true);
  });

  it('a kitchen without a pass gets one back (old saves, first stove)', () => {
    const s = createNewGame(5);
    s.objects = s.objects.filter((o) => o.type !== 'counter');
    for (let i = 0; i < s.occupancy.length; i++) if (!s.objects.some((o) => o.id === s.occupancy[i])) s.occupancy[i] = 0;
    const cash = s.cash;
    endDay(s);
    applyCommand(s, { type: 'startDay' });
    expect(s.objects.filter((o) => o.type === 'counter')).toHaveLength(1);
    // Free of charge (only the day's costs changed the cash).
    expect(s.cash).toBe(s.reports.at(-1)!.cash);
    expect(cash).not.toBeNaN();
    ensurePass(s);
    expect(s.objects.filter((o) => o.type === 'counter')).toHaveLength(1);
  });
});
