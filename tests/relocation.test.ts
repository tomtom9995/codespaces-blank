import { describe, expect, it } from 'vitest';
import { tableCount } from '../src/sim/career';
import { applyCommand } from '../src/sim/commands';
import { endDay } from '../src/sim/economy';
import { MOVES, moveBlocked } from '../src/sim/relocation';
import { createNewGame } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import { blockedObjects, canPlace } from '../src/sim/world';

describe('small start and moving', () => {
  it('the starter shop is small: the back and right part is storage', () => {
    const s = createNewGame(4);
    expect(s.premises).toBe('small');
    expect(canPlace(s, 'plant', 10, 2, 0)).toBe('storage');
    expect(applyCommand(s, { type: 'buildGarden' }).ok).toBe(false);
  });

  it('moving needs level 3 and the evening, keeps staff and tables, sells decor', () => {
    const s = createNewGame(4);
    expect(moveBlocked(s, 'harbor')).not.toBeNull();
    s.career.level = 3;
    s.cash = 20000;
    runTicks(s, 200);
    expect(applyCommand(s, { type: 'relocate', to: 'harbor' }).ok).toBe(true);
    expect(s.premises).toBe('small'); // happens tonight
    endDay(s);
    const staff = s.staff.length;
    const tables = tableCount(s);
    const cash = s.cash;
    applyCommand(s, { type: 'startDay' });
    expect(s.premises).toBe('full');
    expect(s.setup.location).toBe('hafen');
    expect(s.expansions.garden.level).toBe(1);
    expect(s.staff.length).toBe(staff);
    expect(tableCount(s)).toBe(tables);
    expect(s.cash).toBeLessThan(cash);
    expect(s.cash).toBeGreaterThan(cash - MOVES.harbor.cost - 1);
    expect(blockedObjects(s)).toEqual([]);
    expect(s.objects.some((o) => o.type === 'stove')).toBe(true);
    // The day runs normally and guests get served (after the chapter decision that level 3 brings).
    for (let i = 0; i < 5 && s.story.pending; i++) applyCommand(s, { type: 'decide', option: 0 });
    runTicks(s, 1500);
    expect(s.dayStats.served).toBeGreaterThan(0);
  });
});
