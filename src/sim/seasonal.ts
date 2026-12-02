/**
 * Seasonal dishes (B15): orderable only in their season, then guests love
 * them; a seasonal dish on the menu in season draws a few more people in.
 */
import { season } from './calendar';
import type { Recipe } from './content';
import { recipeOf } from './menu';
import type { SimState } from './state';

export const SEASONAL = {
  /** Order weight of an in-season dish. */
  weight: 1.8,
  /** Walk-in factor while at least one in-season dish is on the menu. */
  traffic: 1.04,
} as const;

/** Can guests order it today? (Non-seasonal dishes always.) */
export function orderable(state: SimState, r: Recipe | undefined): boolean {
  return !r?.season || r.season === season(state);
}

export function seasonalWeight(state: SimState, recipeId: string): number {
  const r = recipeOf(state, recipeId);
  return r?.season && r.season === season(state) ? SEASONAL.weight : 1;
}

export function seasonalOnMenu(state: SimState): Recipe[] {
  const now = season(state);
  return state.menu.map((m) => recipeOf(state, m.recipeId)).filter((r): r is Recipe => !!r && r.season === now);
}

export function seasonalTraffic(state: SimState): number {
  return seasonalOnMenu(state).length > 0 ? SEASONAL.traffic : 1;
}
