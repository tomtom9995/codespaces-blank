import { describe, expect, it } from 'vitest';
import { createDemoState } from '../src/sim/scenarios';
import { deserialize, SAVE_VERSION } from '../src/sim/state';
import { applyCommand } from '../src/sim/commands';
import { dishQuality, portionCost } from '../src/sim/menu';
import { CUISINES, SEASONAL_RECIPES } from '../src/sim/content';
import { recipeGroups, supplyMix, supplyTier, SUPPLY_GROUPS } from '../src/sim/supply';

describe('ingredients and suppliers (P3a)', () => {
  it('every recipe has ingredient groups', () => {
    const all = [...Object.values(CUISINES).flatMap((c) => c.recipes), ...SEASONAL_RECIPES];
    for (const r of all) {
      const g = recipeGroups(r.id);
      expect(g.length, r.id).toBeGreaterThan(0);
      if (r.course === 'drink') expect(g, r.id).toEqual(['drinks']);
    }
  });

  it('a better supplier raises quality and cost only for dishes using that group', () => {
    const s = createDemoState(3);
    const pasta = s.menu.find((m) => recipeGroups(m.recipeId)[0] === 'dry')!.recipeId;
    const drink = s.menu.find((m) => recipeGroups(m.recipeId)[0] === 'drinks')!.recipeId;
    const q0 = dishQuality(s, pasta, 3, 0.7);
    const c0 = portionCost(s, pasta);
    const d0 = portionCost(s, drink);
    expect(applyCommand(s, { type: 'setSupplier', group: 'dry', tier: 2 }).ok).toBe(true);
    expect(dishQuality(s, pasta, 3, 0.7)).toBeGreaterThan(q0 + 0.05);
    expect(portionCost(s, pasta)).toBeGreaterThan(c0);
    expect(portionCost(s, drink)).toBe(d0);
  });

  it('the main group counts most', () => {
    const s = createDemoState(3);
    s.supply.meat = 0;
    const meatMain = supplyMix(s, 'saltimbocca').quality;
    const meatSide = supplyMix(s, 'wok').quality;
    expect(meatMain).toBeLessThan(meatSide);
  });

  it('top suppliers need career level 3', () => {
    const s = createDemoState(3);
    s.career.level = 1;
    const r = applyCommand(s, { type: 'setSupplier', group: 'veg', tier: 3 });
    expect(r.ok).toBe(false);
    s.career.level = 3;
    expect(applyCommand(s, { type: 'setSupplier', group: 'veg', tier: 3 }).ok).toBe(true);
    expect(s.supply.veg).toBe(3);
  });

  it('quick choice sets every group', () => {
    const s = createDemoState(3);
    applyCommand(s, { type: 'setIngredients', level: 0 });
    expect(SUPPLY_GROUPS.every((g) => s.supply[g] === 0)).toBe(true);
    expect(supplyTier(s)).toBe(0);
  });

  it('old saves keep their ingredient level as suppliers', () => {
    const s = createDemoState(3) as unknown as Record<string, unknown>;
    delete s.supply;
    s.ingredientLevel = 2;
    s.version = 24;
    const loaded = deserialize(JSON.stringify(s));
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.supply).toEqual({ veg: 2, meat: 2, dairy: 2, dry: 2, drinks: 2 });
  });
});
