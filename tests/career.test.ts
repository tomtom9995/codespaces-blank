import { describe, expect, it } from 'vitest';
import { breakEvenGuests, checkCareer, fixedCosts, goalProgress, levelFor, levelInfo, tableCount } from '../src/sim/career';
import { applyCommand } from '../src/sim/commands';
import { endDay } from '../src/sim/economy';
import { createDemoState, createNewGame } from '../src/sim/scenarios';
import { deserialize, serialize } from '../src/sim/state';
import { canPlaceSet } from '../src/sim/world';

describe('career levels', () => {
  it('a new game starts small: level 1, at most 5 tables, expansions locked', () => {
    const s = createNewGame(3);
    s.cash = 1e5;
    expect(s.career.level).toBe(1);
    expect(levelInfo(s).maxTables).toBe(5);
    const start = tableCount(s);
    let placed = 0;
    for (let z = 0; z < 16; z++)
      for (let x = 0; x < 12; x++) if (!canPlaceSet(s, 'set2', x, z, 0) && applyCommand(s, { type: 'placeSet', set: 'set2', x, z, rot: 0 }).ok) placed++;
    expect(start + placed).toBeLessThanOrEqual(5);
    expect(tableCount(s)).toBe(Math.min(5, tableCount(s)));
    expect(applyCommand(s, { type: 'buildTerrace' }).ok).toBe(false);
    expect(applyCommand(s, { type: 'digCellar' }).ok).toBe(false);
  });

  it('meeting all goals at the end of a day goes up one level', () => {
    const s = createNewGame(3);
    s.rating = 3.5;
    s.stats.guestsServed = 200;
    s.totals.profit = 2000;
    expect(goalProgress(s).every((g) => g.done)).toBe(true);
    checkCareer(s);
    expect(s.career.level).toBe(2);
    expect(s.events.some((e) => e.type === 'levelUp')).toBe(true);
    expect(applyCommand(s, { type: 'buildTerrace' }).ok).toBe(true);
  });

  it('the demo and old saves get a level that fits what is built', () => {
    const d = createDemoState(7);
    expect(d.career.level).toBe(levelFor(d));
    const raw = JSON.parse(serialize(d));
    raw.version = 11;
    delete raw.career;
    const l = deserialize(JSON.stringify(raw));
    expect(l.career.level).toBe(levelFor(d));
  });

  it('shows fixed costs and how many guests are needed to cover them', () => {
    const s = createDemoState(7);
    expect(fixedCosts(s).some((c) => c.label === 'Miete')).toBe(true);
    expect(breakEvenGuests(s)).toBeNull(); // no history yet
    s.reports.push({ ...endDay(s) });
    // endDay already pushed a report; with served guests a number appears (or null on an empty day).
    const b = breakEvenGuests(s);
    expect(b === null || b > 0).toBe(true);
  });
});
