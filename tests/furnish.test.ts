import { describe, expect, it } from 'vitest';
import { isTable } from '../src/sim/catalog';
import { applyCommand } from '../src/sim/commands';
import { startNextDay } from '../src/sim/economy';
import { ambienceScore } from '../src/sim/feedback';
import { kitchenQuality, objectValue, tierUnlocked, upgradeCost } from '../src/sim/furnish';
import { createDemoState, createNewGame } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import { deserialize, serialize, type SimState } from '../src/sim/state';
import { autoDecide } from '../src/sim/story';

function play(s: SimState, days: number): number {
  let profit = 0;
  for (let d = 0; d < days; d++) {
    for (let i = 0; i < 40 && s.phase === 'running'; i++) {
      runTicks(s, 2000);
      autoDecide(s);
    }
    profit += s.reports.at(-1)!.profit;
    startNextDay(s);
    autoDecide(s);
  }
  return profit;
}

describe('furnishing tiers (AS-1)', () => {
  it('upscale opens at level 2 or 4.0 ★, luxury at level 3 or a contest win', () => {
    const s = createNewGame(1);
    expect(tierUnlocked(s, 1)).toBe(false);
    s.rating = 4;
    expect(tierUnlocked(s, 1)).toBe(true);
    expect(tierUnlocked(s, 2)).toBe(false);
    s.contests.wins = 1;
    expect(tierUnlocked(s, 2)).toBe(true);
    const table = s.objects.find((o) => isTable(o.type))!;
    s.rating = 3;
    expect(applyCommand(s, { type: 'upgrade', id: table.id })).toEqual({ ok: false, error: 'tierLocked' });
  });

  it('an upgrade costs only the difference and raises the value', () => {
    const s = createDemoState(2);
    s.career.level = 3;
    const t = s.objects.find((o) => o.type === 'table4')!;
    const before = objectValue(t);
    const cost = upgradeCost(t)!;
    const cash = s.cash;
    expect(applyCommand(s, { type: 'upgrade', id: t.id }).ok).toBe(true);
    expect(s.cash).toBe(cash - cost);
    expect(t.tier).toBe(1);
    expect(objectValue(t)).toBeGreaterThan(before);
    expect(cost).toBeLessThan(objectValue(t));
    expect(applyCommand(s, { type: 'upgrade', id: t.id }).ok).toBe(true);
    expect(upgradeCost(t)).toBeNull();
  });

  it('stoves, decor and tableware have a measurable effect', () => {
    const s = createDemoState(3);
    s.career.level = 3;
    const stove = s.objects.find((o) => o.type === 'stove')!;
    const q = kitchenQuality(s, stove.id);
    applyCommand(s, { type: 'upgrade', id: stove.id });
    expect(kitchenQuality(s, stove.id)).toBeGreaterThan(q);
    applyCommand(s, { type: 'upgradeTableware' });
    expect(s.tableware).toBe(1);
    expect(kitchenQuality(s, stove.id)).toBeGreaterThan(q + 0.04);
    const amb = ambienceScore(s);
    for (const o of s.objects) if (o.type === 'plant' || o.type === 'lamp' || isTable(o.type)) applyCommand(s, { type: 'upgrade', id: o.id });
    expect(ambienceScore(s)).toBeGreaterThan(amb);
  });

  it('upgraded tables pay for themselves within two days (AS-2)', () => {
    let cost = 0;
    let gain = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const a = createDemoState(seed);
      const b = createDemoState(seed);
      a.career.level = b.career.level = 3;
      const cash = b.cash;
      for (const o of b.objects) if (isTable(o.type)) applyCommand(b, { type: 'upgrade', id: o.id });
      cost += cash - b.cash;
      b.cash = cash;
      gain += play(b, 2) - play(a, 2);
    }
    expect(cost).toBeGreaterThan(0);
    expect(gain).toBeGreaterThanOrEqual(cost);
  });

  it('upgrades v31 saves and keeps tiers in the save', () => {
    const s = createDemoState(5);
    s.career.level = 3;
    const t = s.objects.find((o) => isTable(o.type))!;
    applyCommand(s, { type: 'upgrade', id: t.id });
    const raw = JSON.parse(serialize(s));
    expect(deserialize(JSON.stringify(raw)).objects.find((o) => o.id === t.id)?.tier).toBe(1);
    raw.version = 31;
    delete raw.tableware;
    expect(deserialize(JSON.stringify(raw)).tableware).toBe(0);
  });
});
