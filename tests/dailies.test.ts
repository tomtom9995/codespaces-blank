import { describe, expect, it } from 'vitest';
import { checkDailies, dailyProgress, dailyTitle, pickDailies } from '../src/sim/dailies';
import { endDay, startNextDay } from '../src/sim/economy';
import { createDemoState, createNewGame } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import { deserialize, drainEvents, serialize } from '../src/sim/state';
import { EVENTS, activeModifiers, cateringPay } from '../src/sim/story';

describe('daily tasks (P6b)', () => {
  it('a new game starts with two tasks, level 2 gets three', () => {
    const s = createNewGame(3);
    expect(s.dailies).toHaveLength(2);
    expect(s.dailies.every((d) => d.reward > 0 && d.target > 0 && !d.done)).toBe(true);
    s.career.level = 2;
    pickDailies(s);
    expect(s.dailies).toHaveLength(3);
    for (const d of s.dailies) expect(dailyTitle(s, d)).not.toMatch(/undefined|NaN/);
  });

  it('pays the reward once the moment a task is reached', () => {
    const s = createNewGame(4);
    s.dailies = [{ kind: 'served', target: 3, reward: 50, done: false }];
    const cash = s.cash;
    s.dayStats.served = 3;
    checkDailies(s);
    expect(s.dailies[0]!.done).toBe(true);
    expect(s.cash).toBe(cash + 50);
    expect(drainEvents(s).some((e) => e.type === 'dailyDone')).toBe(true);
    checkDailies(s);
    expect(s.cash).toBe(cash + 50);
  });

  it('judges satisfaction only at closing time', () => {
    const s = createNewGame(5);
    s.dailies = [{ kind: 'happy', target: 80, reward: 60, done: false }];
    s.dayStats.satisfactionSum = 9;
    s.dayStats.satisfactionCount = 10;
    expect(dailyProgress(s, s.dailies[0]!)).toBe(90);
    checkDailies(s);
    expect(s.dailies[0]!.done).toBe(false);
    checkDailies(s, true);
    expect(s.dailies[0]!.done).toBe(true);
  });

  it('targets grow with yesterday and the tasks are new each morning', () => {
    const s = createDemoState(6);
    runTicks(s, 100000);
    expect(s.phase).toBe('report');
    const served = s.reports.at(-1)!.served;
    startNextDay(s);
    const t = s.dailies.find((d) => d.kind === 'served');
    if (t) expect(t.target).toBe(Math.max(8, Math.round(served * 1.1)));
    expect(s.dailies.every((d) => !d.done)).toBe(true);
  });

  it('a played day completes some tasks and books them as income', () => {
    const s = createDemoState(8);
    s.dailies = [{ kind: 'served', target: 5, reward: 40, done: false }];
    runTicks(s, 100000);
    expect(s.dailies[0]!.done).toBe(true);
    expect(s.reports.at(-1)!.story).toBeGreaterThanOrEqual(40);
    expect(s.reports.at(-1)!.notes.some((n) => n.includes('✅'))).toBe(true);
  });

  it('upgrades v30 saves', () => {
    const s = createNewGame(9);
    endDay(s);
    const raw = JSON.parse(serialize(s));
    raw.version = 30;
    delete raw.dailies;
    const l = deserialize(JSON.stringify(raw));
    expect(l.dailies).toEqual([]);
  });
});

describe('catering (P6b bridging)', () => {
  it('only when money is short, pays now and costs quality today', () => {
    const s = createNewGame(10);
    s.day = 5;
    s.cash = 3000;
    expect(EVENTS.catering!.when!(s)).toBe(false);
    s.cash = 400;
    expect(EVENTS.catering!.when!(s)).toBe(true);
    const pay = cateringPay(s);
    expect(pay).toBeGreaterThan(300);
    EVENTS.catering!.options(s)[0]!.apply(s);
    expect(s.cash).toBe(400 + pay);
    expect(activeModifiers(s).some((m) => m.id === 'catering' && (m.quality ?? 0) < 0)).toBe(true);
    expect(EVENTS.catering!.when!(s)).toBe(false);
  });
});
