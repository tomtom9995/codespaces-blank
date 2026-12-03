import { describe, expect, it } from 'vitest';
import { RATE_MIN_SERVED, dishRating, rateDish, ratingWeight, stars } from '../src/sim/dishes';
import { createDemoState } from '../src/sim/scenarios';
import { recordFeedback } from '../src/sim/feedback';
import type { Group } from '../src/sim/state';

describe('dish ratings (P3c)', () => {
  it('maps quality to 1–5 stars', () => {
    expect(stars(0.2)).toBe(1);
    expect(stars(0.4)).toBe(2);
    expect(stars(0.55)).toBe(3);
    expect(stars(0.7)).toBe(4);
    expect(stars(0.9)).toBe(5);
  });

  it('expects a rating before the first plate, then follows the plates', () => {
    const s = createDemoState(1);
    const id = s.menu[0]!.recipeId;
    const before = dishRating(s, id);
    expect(before).toBeGreaterThan(0);
    for (let i = 0; i < 40; i++) rateDish(s, id, 0.2);
    expect(dishRating(s, id)).toBeLessThan(0.3);
    expect(s.menu[0]!.served).toBe(40);
  });

  it('announces a fall to two stars and back to five', () => {
    const s = createDemoState(1);
    const id = s.menu[0]!.recipeId;
    for (let i = 0; i < RATE_MIN_SERVED; i++) rateDish(s, id, 0.9);
    s.events = [];
    for (let i = 0; i < 30; i++) rateDish(s, id, 0.3);
    const down = s.events.filter((e) => e.type === 'dishStars');
    expect(down.some((e) => e.type === 'dishStars' && e.stars <= 2)).toBe(true);
    s.events = [];
    for (let i = 0; i < 40; i++) rateDish(s, id, 0.95);
    expect(s.events.some((e) => e.type === 'dishStars' && e.stars === 5)).toBe(true);
  });

  it('word of mouth: good dishes get ordered more, only once known', () => {
    expect(ratingWeight({ recipeId: 'x', price: 1, rating: 0.9, served: 2 })).toBe(1);
    const good = ratingWeight({ recipeId: 'x', price: 1, rating: 0.9, served: 20 });
    const bad = ratingWeight({ recipeId: 'x', price: 1, rating: 0.3, served: 20 });
    expect(good).toBeGreaterThan(1.3);
    expect(bad).toBeLessThan(0.8);
  });

  it('guests name a standout plate in their feedback', () => {
    const s = createDemoState(1);
    const id = s.menu.find((m) => m.recipeId === 'lasagne')?.recipeId ?? s.menu[0]!.recipeId;
    const group = { id: 2, segment: 'family', angry: false, satisfaction: 0.9, scores: { service: 1, food: 1, price: 1, ambience: 1, variety: 1 }, dishes: [id], dishQ: [0.95] } as unknown as Group;
    recordFeedback(s, group);
    expect(s.feedback[0]?.text).toContain('Gedicht');
  });
});
