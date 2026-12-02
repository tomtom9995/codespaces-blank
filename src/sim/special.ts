/**
 * Daily special: one dish of the menu at a discount. Guests order it much more
 * often, and while it is new it draws a few more people in – after a few days
 * the regulars know it, so changing it now and then pays off. A good way to
 * push a dish with cheap ingredients or to try out a new recipe.
 */
import { recipeOf } from './menu';
import type { SimState } from './state';

export const SPECIAL = {
  /** Price factor for the special. */
  price: 0.85,
  /** How much more often it is ordered than its price alone suggests. */
  weight: 2.5,
  /** Extra walk-ins while it is new … */
  traffic: 1.06,
  /** … for this many days, then it fades over the same time again. */
  freshDays: 3,
} as const;

export type SpecialError = 'notOnMenu' | 'noDrinkSpecial';

/** The current special if it is still on the menu. */
export function activeSpecial(state: SimState): string | null {
  const sp = state.special;
  if (!sp || !state.menu.some((m) => m.recipeId === sp.recipeId)) return null;
  return sp.recipeId;
}

export function setSpecial(state: SimState, recipeId: string | null): SpecialError | null {
  if (recipeId === null) {
    state.special = null;
    return null;
  }
  if (!state.menu.some((m) => m.recipeId === recipeId)) return 'notOnMenu';
  if (recipeOf(state, recipeId)?.course === 'drink') return 'noDrinkSpecial';
  if (state.special?.recipeId === recipeId) return null;
  state.special = { recipeId, since: state.day };
  return null;
}

/** Price factor of a dish (special or not). */
export function specialPrice(state: SimState, recipeId: string): number {
  return activeSpecial(state) === recipeId ? SPECIAL.price : 1;
}

/** Order weight factor of a dish. */
export function specialWeight(state: SimState, recipeId: string): number {
  return activeSpecial(state) === recipeId ? SPECIAL.weight : 1;
}

/** 0..1: how new the special still is (1 = fresh, 0 = everyone knows it). */
export function specialFreshness(state: SimState): number {
  if (!activeSpecial(state) || !state.special) return 0;
  const age = state.day - state.special.since;
  if (age < SPECIAL.freshDays) return 1;
  return Math.max(0, 1 - (age - SPECIAL.freshDays + 1) / SPECIAL.freshDays);
}

/** Traffic factor from the special. */
export function specialTraffic(state: SimState): number {
  return 1 + (SPECIAL.traffic - 1) * specialFreshness(state);
}
