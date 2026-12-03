import { cookQuality } from './cooks';
import { dishQuality, recipeOf } from './menu';
import type { MenuItem, SimState } from './state';
import { supplyMix } from './supply';
import { trainingQuality } from './training';

/**
 * Dish ratings (P3c): every plate that leaves the kitchen updates a rolling
 * rating of that dish. Guests see it (stars on the card, faces at the table,
 * word of mouth) and order good dishes more often.
 */

/** Weight of the newest plate in the rolling rating. */
const RATE_ALPHA = 0.12;
/** Plates before a dish's star count is announced. */
export const RATE_MIN_SERVED = 8;

/** 1–5 stars for a quality 0..1. */
export function stars(q: number): number {
  if (q >= 0.8) return 5;
  if (q >= 0.65) return 4;
  if (q >= 0.5) return 3;
  if (q >= 0.35) return 2;
  return 1;
}

/** What the best cook on the team would make of this dish right now (calm mood). */
export function expectedQuality(state: SimState, recipeId: string): number {
  const cooks = state.staff.filter((s) => s.role === 'cook');
  if (cooks.length === 0) return dishQuality(state, recipeId, 1, 0.6);
  let best = 0;
  for (const c of cooks) best = Math.max(best, Math.min(1, dishQuality(state, recipeId, c.skill, 0.6) + trainingQuality(c) + cookQuality(state, c, recipeId)));
  return best;
}

/** Rating 0..1 from served plates, or the expected quality before the first plate. */
export function dishRating(state: SimState, recipeId: string): number {
  const item = state.menu.find((m) => m.recipeId === recipeId);
  return item?.rating ?? expectedQuality(state, recipeId);
}

/** How much of the expected quality comes from the ingredients and how much from the kitchen. */
export function qualityParts(state: SimState, recipeId: string): { ingredients: number; kitchen: number } {
  const r = recipeOf(state, recipeId);
  const ingredients = r ? supplyMix(state, r.id, r.course).quality : 0.6;
  return { ingredients, kitchen: expectedQuality(state, recipeId) - ingredients };
}

/** Word of mouth: well-rated dishes get ordered more (×0.8 for one star … ×1.4 for five, within a course). */
export function ratingWeight(item: MenuItem): number {
  if (item.rating === undefined || (item.served ?? 0) < RATE_MIN_SERVED) return 1;
  return 0.4 + 1.1 * item.rating;
}

/** A cooked plate updates its dish's rating; announces star changes once known. */
export function rateDish(state: SimState, recipeId: string, quality: number): void {
  const item = state.menu.find((m) => m.recipeId === recipeId);
  if (!item) return;
  item.rating = item.rating === undefined ? quality : item.rating + (quality - item.rating) * RATE_ALPHA;
  item.rating = Math.round(item.rating * 1000) / 1000;
  item.served = (item.served ?? 0) + 1;
  if (item.served < RATE_MIN_SERVED) return;
  const now = stars(item.rating);
  const before = item.stars;
  item.stars = now;
  if (before !== undefined && before !== now && (now === 5 || now <= 2 || before === 5)) state.events.push({ type: 'dishStars', recipeId, stars: now, before });
}
