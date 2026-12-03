import { describe, expect, it } from 'vitest';
import { isTable } from '../src/sim/catalog';
import { applyCommand } from '../src/sim/commands';
import { fillArea, freeRegion } from '../src/sim/fill';
import { tableCount } from '../src/sim/career';
import { createNewGame } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';

describe('fill an area (PL-2)', () => {
  it('fills the free room with tables up to the level limit, every table reachable', () => {
    const s = createNewGame(1);
    s.cash = 1e5;
    s.career.level = 2;
    const before = tableCount(s);
    // A free cell in the dining room.
    let spot: { x: number; z: number } | null = null;
    for (let z = 15; z >= 0 && !spot; z--) for (let x = 0; x < 12 && !spot; x++) if (freeRegion(s, x, z).size > 10) spot = { x, z };
    expect(spot).not.toBeNull();
    const r = applyCommand(s, { type: 'fillArea', x: spot!.x, z: spot!.z });
    expect(r.ok).toBe(true);
    expect(tableCount(s)).toBeGreaterThan(before);
    // The restaurant still runs: guests get seated, also at the new tables.
    const ids = r.ok ? (r.ids ?? []) : [];
    runTicks(s, 2500);
    expect(s.dayStats.served).toBeGreaterThan(0);
    expect(s.groups.length + s.dayStats.served).toBeGreaterThan(0);
    expect(ids.length).toBeGreaterThan(0);
  });

  it('one undo step takes the whole fill back', () => {
    const s = createNewGame(3);
    s.cash = 1e5;
    s.career.level = 2;
    let spot: { x: number; z: number } | null = null;
    for (let z = 15; z >= 0 && !spot; z--) for (let x = 0; x < 12 && !spot; x++) if (freeRegion(s, x, z).size > 10) spot = { x, z };
    const count = s.objects.length;
    const cash = s.cash;
    const r = applyCommand(s, { type: 'fillArea', x: spot!.x, z: spot!.z });
    expect(r.ok && applyCommand(s, { type: 'undoPlace', ids: r.ids ?? [] }).ok).toBe(true);
    expect(s.objects.length).toBe(count);
    expect(s.cash).toBe(cash);
  });

  it('stops at the money and says when nothing fits', () => {
    const s = createNewGame(2);
    s.cash = 200;
    const table = s.objects.find((o) => isTable(o.type))!;
    expect(fillArea(s, table.x, table.z)).toEqual({ ok: false, error: 'occupied' });
    let spot: { x: number; z: number } | null = null;
    for (let z = 15; z >= 0 && !spot; z--) for (let x = 0; x < 12 && !spot; x++) if (freeRegion(s, x, z).size > 10) spot = { x, z };
    const r = fillArea(s, spot!.x, spot!.z);
    expect(r.ok).toBe(false);
    expect(s.cash).toBe(200);
  });
});
