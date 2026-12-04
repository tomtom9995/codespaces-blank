import { CUISINES, type Course, type Recipe } from './content';
import type { MenuItem, SimState } from './state';
import { storyFoodCost, storyQuality } from './story';
import { dealDrinkCost, dealDrinkQuality } from './deals';
import { supplyMix } from './supply';

export const MIN_PRICE = 1;
export const MAX_PRICE = 80;
export const MAX_MENU_ITEMS = 8;

export function recipeOf(state: SimState, id: string): Recipe | undefined {
  return CUISINES[state.setup.cuisine].recipes.find((r) => r.id === id);
}

export function menuItem(state: SimState, id: string): MenuItem | undefined {
  return state.menu.find((m) => m.recipeId === id);
}

/** price / fair price. */
export function priceFactor(state: SimState, item: MenuItem): number {
  const r = recipeOf(state, item.recipeId);
  return r ? item.price / r.basePrice : 1;
}

/** Price satisfaction 0..1 for a dish bought at `paid`, given the guest's price sensitivity. */
export function priceScore(state: SimState, recipeId: string, paid: number, sensitivity: number): number {
  const r = recipeOf(state, recipeId);
  const f = r ? paid / r.basePrice : 1;
  if (f <= 1) return Math.min(1, 0.85 + (1 - f) * 0.5);
  return Math.max(0, 0.85 - (f - 1) * 1.1 * sensitivity);
}

/** Relative likelihood that a guest picks this item (expensive ones are avoided). */
export function dishWeight(state: SimState, item: MenuItem, sensitivity: number): number {
  const f = priceFactor(state, item);
  return 1 / Math.pow(f, 1 + sensitivity);
}

export function itemsForCourse(state: SimState, course: Course): MenuItem[] {
  return state.menu.filter((m) => recipeOf(state, m.recipeId)?.course === course);
}

/** Ingredient cost of one portion with the chosen suppliers. */
export function portionCost(state: SimState, recipeId: string): number {
  const r = recipeOf(state, recipeId);
  if (!r) return 0;
  const deal = r.course === 'drink' ? dealDrinkCost(state) : 1;
  return Math.round(r.cost * supplyMix(state, r.id, r.course).costFactor * storyFoodCost(state) * deal * 100) / 100;
}

/**
 * Dish quality 0..1 from ingredients, the cook's skill vs. the recipe's
 * difficulty, and the cook's mood. Drinks only depend on ingredients.
 */
export function dishQuality(state: SimState, recipeId: string, cookSkill: number, cookMorale: number): number {
  const r = recipeOf(state, recipeId);
  const base = r ? supplyMix(state, r.id, r.course).quality : 0.6;
  if (!r || r.course === 'drink') return Math.max(0, Math.min(1, base + storyQuality(state) + dealDrinkQuality(state)));
  const q = base + 0.09 * (cookSkill - r.difficulty) + 0.12 * (cookMorale - 0.5) + storyQuality(state);
  return Math.max(0, Math.min(1, q));
}

export type MenuError = 'notFound' | 'menuFull' | 'noCash' | 'known' | 'lastMain';

export function learnRecipe(state: SimState, id: string): MenuError | null {
  const r = recipeOf(state, id);
  if (!r) return 'notFound';
  if (state.knownRecipes.includes(id)) return 'known';
  if (state.cash < r.learnCost) return 'noCash';
  state.cash -= r.learnCost;
  state.knownRecipes.push(id);
  if (state.menu.length < MAX_MENU_ITEMS) state.menu.push({ recipeId: id, price: r.basePrice, ...(state.day > 1 ? { since: state.day } : {}) });
  return null;
}

export function addToMenu(state: SimState, id: string): MenuError | null {
  const r = recipeOf(state, id);
  if (!r || !state.knownRecipes.includes(id)) return 'notFound';
  if (menuItem(state, id)) return null;
  if (state.menu.length >= MAX_MENU_ITEMS) return 'menuFull';
  state.menu.push({ recipeId: id, price: r.basePrice, ...(state.day > 1 ? { since: state.day } : {}) });
  return null;
}

export function removeFromMenu(state: SimState, id: string): MenuError | null {
  const r = recipeOf(state, id);
  if (!menuItem(state, id)) return 'notFound';
  if (r?.course === 'main' && itemsForCourse(state, 'main').length <= 1) return 'lastMain';
  state.menu = state.menu.filter((m) => m.recipeId !== id);
  return null;
}

/** Menu coverage 0..1: mains count most, then the other courses. */
export function menuVariety(state: SimState): number {
  const mains = itemsForCourse(state, 'main').length;
  const other = (['starter', 'dessert', 'drink'] as const).filter((c) => itemsForCourse(state, c).length > 0).length;
  return Math.min(1, Math.min(mains, 3) / 3) * 0.6 + (other / 3) * 0.4;
}
