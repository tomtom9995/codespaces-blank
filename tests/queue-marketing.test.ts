import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { CONFIG } from '../src/sim/config';
import { LOCATIONS } from '../src/sim/content';
import { isOutside, queueSpot, queuedGroups, spawnGroup } from '../src/sim/guests';
import { campaignTraffic, dailyMarketingCost, discountFor, guestMix, marketingTraffic } from '../src/sim/marketing';
import { createNewGame } from '../src/sim/scenarios';
import { stepSim } from '../src/sim/sim';
import { SAVE_VERSION, createSimState, deserialize, serialize, type SimState } from '../src/sim/state';
import { placeObject } from '../src/sim/world';

function step(s: SimState, n: number): void {
  for (let i = 0; i < n; i++) {
    s.nextArrival = Number.MAX_SAFE_INTEGER;
    stepSim(s);
  }
}

describe('queue on the sidewalk', () => {
  it('waiting groups line up outside the door in arrival order', () => {
    const s = createSimState(1);
    spawnGroup(s, 2);
    spawnGroup(s, 1);
    spawnGroup(s, 3);
    step(s, 120);
    const q = queuedGroups(s);
    expect(q.map((g) => g.phase)).toEqual(['waiting', 'waiting', 'waiting']);
    q.forEach((g, k) => {
      const members = s.guests.filter((m) => m.groupId === g.id);
      members.forEach((m, i) => {
        const [x, z] = queueSpot(s, k, i, g.size);
        expect(m.x).toBeCloseTo(x, 5);
        expect(m.z).toBeCloseTo(z, 5);
        expect(isOutside(s, m)).toBe(true);
      });
    });
  });

  it('the line moves up when the first group gets a table', () => {
    const s = createNewGame(2);
    s.staff = [];
    spawnGroup(s, 4);
    spawnGroup(s, 4);
    spawnGroup(s, 4);
    step(s, 120);
    // Two 4-tables: the first two groups go in, the third moves to the front.
    const q = queuedGroups(s);
    expect(q).toHaveLength(1);
    step(s, 60);
    const first = s.guests.filter((m) => m.groupId === q[0]?.id);
    first.forEach((m, i) => {
      const [x, z] = queueSpot(s, 0, i, 4);
      expect(m.x).toBeCloseTo(x, 5);
      expect(m.z).toBeCloseTo(z, 5);
    });
  });

  it('seated groups walk in through the door and sit down', () => {
    const s = createSimState(1);
    placeObject(s, 'table2', 5, 5);
    placeObject(s, 'chair', 4, 5);
    placeObject(s, 'chair', 6, 5);
    spawnGroup(s, 2);
    step(s, 400);
    expect(s.groups[0]?.phase).toBe('ordering');
    expect(s.guests.map((g) => `${g.x},${g.z}`).sort()).toEqual(['4,5', '6,5']);
  });

  it('impatient guests walk off down the street and disappear', () => {
    const s = createSimState(1);
    spawnGroup(s, 2);
    step(s, CONFIG.patience.waiting + 200);
    expect(s.groups).toHaveLength(0);
    expect(s.guests).toHaveLength(0);
    expect(s.stats.guestsLost).toBe(2);
  });

  it('a full line turns new groups away', () => {
    const s = createSimState(1);
    for (let i = 0; i < CONFIG.maxWaitingGroups; i++) spawnGroup(s, 1);
    expect(spawnGroup(s, 2)).toBeNull();
  });
});

describe('marketing', () => {
  it('campaigns combine with diminishing returns and add up their costs', () => {
    const s = createSimState(1);
    expect(campaignTraffic(s)).toBe(1);
    applyCommand(s, { type: 'toggleCampaign', id: 'flyer' });
    const one = campaignTraffic(s);
    applyCommand(s, { type: 'toggleCampaign', id: 'radio' });
    applyCommand(s, { type: 'toggleCampaign', id: 'newspaper' });
    const three = campaignTraffic(s);
    expect(one).toBeGreaterThan(1);
    expect(three).toBeGreaterThan(one);
    expect(three).toBeLessThan(1 + 0.14 + 0.42 + 0.26 + 0.01);
    expect(dailyMarketingCost(s)).toBe(25 + 150 + 75);
    applyCommand(s, { type: 'toggleCampaign', id: 'radio' });
    expect(s.campaigns).not.toContain('radio');
  });

  it('a gourmet magazine shifts the mix toward gourmets', () => {
    const s = createSimState(1);
    const base = guestMix(s).gourmet;
    applyCommand(s, { type: 'toggleCampaign', id: 'gourmetMag' });
    expect(guestMix(s).gourmet).toBeGreaterThan(base + 0.15);
    const mix = guestMix(s);
    expect(mix.budget + mix.normal + mix.gourmet).toBeCloseTo(1, 5);
    expect(LOCATIONS.hafen.mix.gourmet).toBe(base);
  });

  it('happy hour discounts drinks only between 17 and 19 and draws a crowd', () => {
    const s = createSimState(1);
    applyCommand(s, { type: 'togglePromotion', id: 'happyHour' });
    const at = (hour: number) => {
      s.dayTick = Math.round(((hour - 11) / 12) * CONFIG.dayTicks);
    };
    at(12);
    expect(discountFor(s, 'drink')).toBe(1);
    const normal = marketingTraffic(s);
    at(18);
    expect(discountFor(s, 'drink')).toBeCloseTo(0.7, 5);
    expect(discountFor(s, 'main')).toBe(1);
    expect(marketingTraffic(s)).toBeGreaterThan(normal * 1.4);
  });

  it('discounts lower the bill', () => {
    const s = createSimState(1);
    placeObject(s, 'stove', 0, 0);
    placeObject(s, 'table2', 5, 5);
    placeObject(s, 'chair', 4, 5);
    placeObject(s, 'chair', 6, 5);
    applyCommand(s, { type: 'hire', role: 'waiter' });
    applyCommand(s, { type: 'hire', role: 'cook' });
    applyCommand(s, { type: 'togglePromotion', id: 'loyalty' });
    const g = spawnGroup(s, 2);
    for (let i = 0; i < 2000 && (g?.dishes.length ?? 0) === 0; i++) step(s, 1);
    const full = g?.dishes.reduce((a, id) => a + (s.menu.find((m) => m.recipeId === id)?.price ?? 0), 0) ?? 0;
    expect(g?.bill).toBeCloseTo(full * 0.95, 1);
  });
});

describe('save migration', () => {
  it('upgrades a v4 save with a marketing level', () => {
    const s = createNewGame(3);
    const old = JSON.parse(serialize(s)) as Record<string, unknown>;
    old.version = 4;
    old.marketing = 2;
    delete old.campaigns;
    delete old.promotions;
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.campaigns).toEqual(['newspaper']);
    expect(loaded.promotions).toEqual([]);
  });
});
