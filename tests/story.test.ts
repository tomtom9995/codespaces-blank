import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { endDay, startNextDay } from '../src/sim/economy';
import { portionCost } from '../src/sim/menu';
import { createNewGame } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import { EVENTS, activeModifiers, pendingText, storyMorning, storyTraffic } from '../src/sim/story';
import type { SimState } from '../src/sim/state';

function game(): SimState {
  const s = createNewGame(21);
  s.cash = 10000;
  return s;
}

function force(s: SimState, id: string): void {
  s.story.pending = id;
}

describe('story layer', () => {
  it('the UNESCO storyline starts on day 3 and pauses the day until a decision', () => {
    const s = game();
    endDay(s);
    startNextDay(s);
    // Day 2 opens the campaign (P4b): answer Erna's postcard first.
    expect(s.story.pending).toBe('ch1_postcard');
    expect(applyCommand(s, { type: 'decide', option: 0 }).ok).toBe(true);
    endDay(s);
    startNextDay(s);
    expect(s.day).toBe(3);
    expect(s.story.pending).toBe('unesco_start');
    const tick = s.tick;
    runTicks(s, 50);
    expect(s.tick).toBe(tick);
    expect(applyCommand(s, { type: 'decide', option: 0 }).ok).toBe(true);
    expect(s.story.pending).toBeNull();
    expect(s.story.flags).toContain('unescoSupport');
    expect(s.story.scheduled.some((x) => x.event === 'unesco_visit')).toBe(true);
    runTicks(s, 50);
    expect(s.tick).toBeGreaterThan(tick);
  });

  it('winning the UNESCO title brings tourists for good', () => {
    const s = game();
    s.story.flags.push('unescoWon');
    force(s, 'unesco_result');
    pendingText(s);
    const before = storyTraffic(s);
    applyCommand(s, { type: 'decide', option: 0 });
    expect(storyTraffic(s)).toBeGreaterThan(before * 1.15);
    s.day += 100;
    expect(activeModifiers(s).some((m) => m.id === 'unesco')).toBe(true);
  });

  it('the cheap supplier lowers food cost and schedules a scandal', () => {
    const s = game();
    const cost = portionCost(s, 'pomodoro');
    force(s, 'cheap_supplier');
    applyCommand(s, { type: 'decide', option: 0 });
    expect(portionCost(s, 'pomodoro')).toBeLessThan(cost * 0.7);
    expect(s.story.scheduled.some((x) => x.event === 'food_scandal')).toBe(true);
    // Modifiers expire.
    s.day += 20;
    expect(activeModifiers(s).some((m) => m.id === 'supplier')).toBe(false);
  });

  it('a failed health inspection costs money, reputation and guests', () => {
    const s = game();
    s.story.flags.push('healthFail');
    force(s, 'health_inspection');
    pendingText(s);
    const cash = s.cash;
    const rep = s.story.reputation;
    applyCommand(s, { type: 'decide', option: 0 });
    expect(s.cash).toBe(cash - 800);
    expect(s.story.reputation).toBeLessThan(rep);
    expect(activeModifiers(s).some((m) => m.id === 'badPress')).toBe(true);
  });

  it('a professional deep clean always passes the inspection', () => {
    const s = game();
    force(s, 'health_report');
    applyCommand(s, { type: 'decide', option: 0 });
    force(s, 'health_inspection');
    expect(pendingText(s)).toContain('Vorbildlich');
  });

  it('options that cost money need the money', () => {
    const s = game();
    s.cash = 10;
    force(s, 'health_report');
    expect(applyCommand(s, { type: 'decide', option: 0 }).ok).toBe(false);
    expect(s.story.pending).toBe('health_report');
  });

  it('the critic judges the day by guest satisfaction', () => {
    const s = game();
    force(s, 'critic');
    applyCommand(s, { type: 'decide', option: 1 });
    s.dayStats.satisfactionSum = 9;
    s.dayStats.satisfactionCount = 10;
    const rep = s.story.reputation;
    endDay(s);
    expect(s.story.reputation).toBeGreaterThan(rep + 10);
    expect(s.story.log[0]?.text).toContain('Juwel');
  });

  it('when money is tight the bank event can come up, and a loan costs daily', () => {
    const s = game();
    s.cash = 100;
    s.lossStreak = 2;
    expect(EVENTS.bank?.when?.(s)).toBe(true);
    force(s, 'bank');
    applyCommand(s, { type: 'decide', option: 1 });
    expect(s.cash).toBe(2600);
    const r = endDay(s);
    expect(r.story).toBe(-190);
  });

  it('random events come up regularly over a few weeks', () => {
    const s = game();
    let events = 0;
    for (let d = 0; d < 20; d++) {
      s.day += 1;
      s.story.pending = null;
      storyMorning(s);
      if (s.story.pending) events++;
    }
    expect(events).toBeGreaterThan(3);
  });
});
