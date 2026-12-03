import { describe, expect, it } from 'vitest';
import { endDay, startNextDay } from '../src/sim/economy';
import { INTRO_SKIP, outlook, systemOpen, unlockedToday } from '../src/sim/intro';
import { createDemoState, createNewGame } from '../src/sim/scenarios';
import { drainEvents } from '../src/sim/state';

describe('guided start (P6c)', () => {
  it('opens marketing on day 2 and operations on day 3, with a note', () => {
    const s = createNewGame(1);
    expect(systemOpen(s, 'marketing')).toBe(false);
    expect(systemOpen(s, 'operations')).toBe(false);
    endDay(s);
    drainEvents(s);
    startNextDay(s);
    expect(systemOpen(s, 'marketing')).toBe(true);
    expect(systemOpen(s, 'operations')).toBe(false);
    expect(unlockedToday(s).map((u) => u.id)).toEqual(['marketing']);
    expect(drainEvents(s).some((e) => e.type === 'systemUnlocked')).toBe(true);
    endDay(s);
    startNextDay(s);
    expect(systemOpen(s, 'operations')).toBe(true);
  });

  it('the demo and higher levels show everything', () => {
    expect(createDemoState(2).story.flags).toContain(INTRO_SKIP);
    expect(systemOpen(createDemoState(2), 'operations')).toBe(true);
    const s = createNewGame(2);
    s.career.level = 2;
    expect(systemOpen(s, 'operations')).toBe(true);
    expect(unlockedToday(s)).toEqual([]);
  });

  it('every report ends with an outlook on tomorrow', () => {
    const s = createNewGame(3);
    const r = endDay(s);
    expect(r.outlook?.length).toBeGreaterThanOrEqual(2);
    expect(r.outlook!.some((l) => l.includes('Marketing'))).toBe(true);
    for (const l of outlook(s)) expect(l).not.toMatch(/undefined|NaN|\{/);
  });
});
