import { describe, expect, it } from 'vitest';
import { computeNeeds, topNeed } from '../src/sim/advisor';
import { applyCommand } from '../src/sim/commands';
import { CONFIG } from '../src/sim/config';
import { CUISINES, CUISINE_IDS, LOCATIONS, LOCATION_IDS, SEGMENT_IDS } from '../src/sim/content';
import { endDay } from '../src/sim/economy';
import { ambienceScore } from '../src/sim/feedback';
import { GOALS } from '../src/sim/goals';
import { spawnGroup } from '../src/sim/guests';
import { dishQuality, menuVariety, portionCost } from '../src/sim/menu';
import { createDemoState, createNewGame } from '../src/sim/scenarios';
import { runTicks, stepSim } from '../src/sim/sim';
import { fairWage } from '../src/sim/staff';
import { createSimState, type SimState } from '../src/sim/state';
import { placeObject } from '../src/sim/world';

describe('content', () => {
  it('every cuisine has starters, mains, desserts and drinks, some known from the start', () => {
    for (const id of CUISINE_IDS) {
      const recipes = CUISINES[id].recipes;
      for (const course of ['starter', 'main', 'dessert', 'drink'] as const) {
        expect(recipes.some((r) => r.course === course)).toBe(true);
      }
      expect(recipes.filter((r) => r.learnCost === 0 && r.course === 'main').length).toBeGreaterThanOrEqual(2);
      expect(new Set(recipes.map((r) => r.id)).size).toBe(recipes.length);
    }
  });

  it('location guest mixes sum to 1', () => {
    for (const id of LOCATION_IDS) {
      const mix = LOCATIONS[id].mix;
      expect(SEGMENT_IDS.reduce((a, k) => a + mix[k], 0)).toBeCloseTo(1, 5);
    }
  });
});

describe('onboarding setup', () => {
  it('location sets cash and rent, cuisine sets the menu', () => {
    const s = createNewGame(1, { name: 'Test', location: 'villen', cuisine: 'french', theme: 'nacht' });
    expect(s.cash).toBe(LOCATIONS.villen.startCash);
    expect(s.menu.every((m) => CUISINES.french.recipes.some((r) => r.id === m.recipeId))).toBe(true);
    const r = endDay(s);
    // The starter shop pays 60 % of the rent.
    expect(r.rent).toBe(Math.round(LOCATIONS.villen.rentPerDay * 0.6));
  });

  it('the location shapes the guest mix', () => {
    const count = (loc: 'uni' | 'villen') => {
      const s = createSimState(5, { name: 'x', location: loc, cuisine: 'italian', theme: 'modern' });
      let gourmets = 0;
      for (let i = 0; i < 200; i++) {
        s.groups = [];
        s.guests = [];
        if (spawnGroup(s, 1)?.segment === 'gourmet') gourmets++;
      }
      return gourmets;
    };
    expect(count('villen')).toBeGreaterThan(count('uni') * 3);
  });
});

describe('recipes and ingredients', () => {
  it('learning a recipe costs money and puts it on the menu', () => {
    const s = createSimState(1);
    const cash = s.cash;
    expect(applyCommand(s, { type: 'learnRecipe', id: 'lasagne' }).ok).toBe(true);
    expect(s.knownRecipes).toContain('lasagne');
    expect(s.menu.some((m) => m.recipeId === 'lasagne')).toBe(true);
    expect(s.cash).toBeLessThan(cash);
    expect(applyCommand(s, { type: 'learnRecipe', id: 'lasagne' })).toEqual({ ok: false, error: 'known' });
  });

  it('the last main course cannot be removed and the menu holds at most 8', () => {
    const s = createSimState(1);
    applyCommand(s, { type: 'removeFromMenu', id: 'pomodoro' });
    expect(applyCommand(s, { type: 'removeFromMenu', id: 'margherita' })).toEqual({ ok: false, error: 'lastMain' });
    s.cash = 1e6;
    for (const r of CUISINES.italian.recipes) applyCommand(s, { type: 'learnRecipe', id: r.id });
    expect(s.menu.length).toBeLessThanOrEqual(8);
  });

  it('premium ingredients and skilled cooks make better, pricier food', () => {
    const s = createSimState(1);
    const std = dishQuality(s, 'lasagne', 3, 0.7);
    const stdCost = portionCost(s, 'lasagne');
    applyCommand(s, { type: 'setIngredients', level: 2 });
    expect(dishQuality(s, 'lasagne', 3, 0.7)).toBeGreaterThan(std);
    expect(portionCost(s, 'lasagne')).toBeGreaterThan(stdCost);
    expect(dishQuality(s, 'lasagne', 5, 0.7)).toBeGreaterThan(dishQuality(s, 'lasagne', 1, 0.7));
    expect(dishQuality(s, 'lasagne', 3, 1)).toBeGreaterThan(dishQuality(s, 'lasagne', 3, 0.1));
  });

  it('guests order several courses and the bill covers them', () => {
    const s = createDemoState(4);
    runTicks(s, 2400);
    const multi = s.reports.length === 0 ? s.dayStats.revenue / Math.max(1, s.dayStats.served) : 0;
    expect(multi).toBeGreaterThan(12);
  });

  it('a menu without desserts loses variety', () => {
    const s = createSimState(1);
    const before = menuVariety(s);
    applyCommand(s, { type: 'removeFromMenu', id: 'tiramisu' });
    expect(menuVariety(s)).toBeLessThan(before);
  });
});

describe('staff depth', () => {
  it('applicants come with names, skills and wage demands; hiring removes them', () => {
    const s = createNewGame(2);
    expect(s.candidates.length).toBe(6);
    const c = s.candidates[0];
    expect(c?.name).toMatch(/\w+ \w+/);
    const r = applyCommand(s, { type: 'hireCandidate', id: c?.id ?? 0 });
    expect(r.ok).toBe(true);
    expect(s.staff.some((m) => m.name === c?.name && m.wage === c?.wage)).toBe(true);
    expect(s.candidates.some((x) => x.id === c?.id)).toBe(false);
  });

  it('overworked, underpaid staff lose morale; a raise helps', () => {
    const s = createNewGame(3);
    const waiter = s.staff.find((m) => m.role === 'waiter');
    if (!waiter) throw new Error('no waiter');
    waiter.wage = Math.round(fairWage('waiter', waiter.skill) * 0.7);
    waiter.busyTicks = CONFIG.dayTicks;
    const before = waiter.morale;
    endDay(s);
    expect(waiter.morale).toBeLessThan(before);
    const m = waiter.morale;
    applyCommand(s, { type: 'raise', id: waiter.id });
    expect(waiter.morale).toBeGreaterThan(m);
    expect(waiter.wage).toBeGreaterThan(fairWage('waiter', waiter.skill) * 0.7);
  });

  it('very unhappy staff quit', () => {
    const s = createNewGame(3);
    const cook = s.staff.find((m) => m.role === 'cook');
    if (!cook) throw new Error('no cook');
    // Quitting comes with a warning: three bad nights in a row.
    for (let night = 1; night <= 3; night++) {
      cook.morale = 0.05;
      cook.busyTicks = CONFIG.dayTicks;
      endDay(s);
      if (night < 3) expect(s.staff.some((m) => m.id === cook.id)).toBe(true);
      s.phase = 'running';
    }
    expect(s.staff.some((m) => m.id === cook.id)).toBe(false);
    expect(s.events.some((e) => e.type === 'staffQuit')).toBe(true);
  });

  it('staff gain experience and skill up', () => {
    const s = createDemoState(5);
    const before = s.staff.reduce((a, m) => a + m.skill * 100 + m.xp, 0);
    runTicks(s, 2400);
    expect(s.staff.reduce((a, m) => a + m.skill * 100 + m.xp, 0)).toBeGreaterThan(before);
  });

  it('a host makes waiting guests more patient', () => {
    const plain = createSimState(1);
    const hosted = createSimState(1);
    applyCommand(hosted, { type: 'hire', role: 'host' });
    for (const s of [plain, hosted]) {
      spawnGroup(s, 2);
      for (let i = 0; i < 40; i++) {
        s.nextArrival = Number.MAX_SAFE_INTEGER;
        stepSim(s);
      }
    }
    expect(hosted.groups[0]?.patienceMax).toBeGreaterThan(plain.groups[0]?.patienceMax ?? 0);
  });
});

describe('ambience and marketing', () => {
  it('decor raises ambience', () => {
    const s = createSimState(1);
    const a0 = ambienceScore(s);
    placeObject(s, 'aquarium', 2, 2);
    placeObject(s, 'lamp', 5, 5);
    expect(ambienceScore(s)).toBeGreaterThan(a0 + 0.2);
  });

  it('marketing brings more guests and costs money', () => {
    const quiet = createDemoState(8);
    const loud = createDemoState(8);
    applyCommand(loud, { type: 'toggleCampaign', id: 'radio' });
    applyCommand(loud, { type: 'toggleCampaign', id: 'social' });
    runTicks(quiet, 2400);
    runTicks(loud, 2400);
    expect(loud.stats.groupsArrived).toBeGreaterThan(quiet.stats.groupsArrived);
    const r = endDay(loud);
    expect(r.marketing).toBeGreaterThan(0);
  });
});

describe('restaurant check and feedback', () => {
  function bare(): SimState {
    return createSimState(1);
  }

  it('flags missing staff and kitchen as the top problems', () => {
    const s = bare();
    placeObject(s, 'table2', 5, 5);
    placeObject(s, 'chair', 4, 5);
    const needs = computeNeeds(s);
    expect(needs.find((n) => n.id === 'service')?.value).toBe(0);
    expect(needs.find((n) => n.id === 'kitchen')?.value).toBe(0);
    expect(topNeed(s)).not.toBeNull();
  });

  it('a healthy demo restaurant has no critical need', () => {
    const s = createDemoState(3);
    runTicks(s, 1500);
    for (const n of computeNeeds(s)) expect(n.value).toBeGreaterThan(0.3);
  });

  it('guests leave feedback and the report counts complaints', () => {
    const s = createNewGame(6);
    runTicks(s, CONFIG.dayTicks + CONFIG.overtimeTicks + 10);
    expect(s.feedback.length).toBeGreaterThan(0);
    const r = s.reports[0];
    const total = Object.values(r?.complaints ?? {}).reduce((a, b) => a + b, 0) + (r?.praise ?? 0);
    expect(total).toBeGreaterThan(0);
  });

  it('goals are reached and reported', () => {
    const s = createDemoState(2);
    runTicks(s, CONFIG.dayTicks + CONFIG.overtimeTicks + 10);
    expect(s.goals).toContain('day1');
    expect(GOALS.length).toBeGreaterThan(8);
  });
});
