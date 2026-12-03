import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { endDay, startNextDay } from '../src/sim/economy';
import { imageTarget, regularsEvening } from '../src/sim/regulars';
import { createDemoState, createNewGame } from '../src/sim/scenarios';
import { CUISINES } from '../src/sim/content';

describe('regulars and image', () => {
  it('three named regulars; a fulfilled dish wish raises loyalty', () => {
    const s = createNewGame(5);
    expect(s.regulars).toHaveLength(3);
    const r = s.regulars[0]!;
    const missing = CUISINES[s.setup.cuisine].recipes.find((x) => x.course !== 'drink' && !s.menu.some((m) => m.recipeId === x.id))!;
    r.wish = { kind: 'dish', recipe: missing.id, since: s.day };
    s.cash = 1e5;
    applyCommand(s, { type: 'learnRecipe', id: missing.id });
    applyCommand(s, { type: 'addToMenu', id: missing.id });
    const before = r.loyalty;
    regularsEvening(s);
    expect(r.loyalty).toBe(before + 1);
    expect(r.wish).toBeNull();
  });

  it('an ignored wish disappoints after a week', () => {
    const s = createNewGame(5);
    const r = s.regulars[1]!;
    r.wish = { kind: 'ambience', since: s.day };
    s.day += 8;
    regularsEvening(s);
    expect(r.loyalty).toBe(0);
  });

  it('wishes appear over the days', () => {
    const s = createDemoState(7);
    let wishes = 0;
    for (let d = 0; d < 15; d++) {
      endDay(s);
      startNextDay(s);
      wishes += s.regulars.filter((r) => r.wish).length;
    }
    expect(wishes).toBeGreaterThan(0);
  });

  it('premium ingredients and higher prices pull the image up', () => {
    const s = createDemoState(7);
    const base = imageTarget(s);
    s.supply = { veg: 2, meat: 2, dairy: 2, dry: 2, drinks: 2 };
    for (const m of s.menu) m.price *= 1.3;
    expect(imageTarget(s)).toBeGreaterThan(base + 0.4);
    const img = s.story.image;
    regularsEvening(s);
    expect(s.story.image).toBeGreaterThan(img);
  });
});
