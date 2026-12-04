import type { Course } from './content';
import { portionCost, recipeOf } from './menu';
import type { SimState } from './state';

/**
 * Bestsellers and slow movers (B17): what each dish on the menu sold over the
 * last days, what it earns per plate, and a verdict per course in the style
 * of classic menu engineering – popular × profitable.
 */

export type SalesVerdict = 'star' | 'workhorse' | 'puzzle' | 'dog' | 'new';

export interface DishSales {
  recipeId: string;
  course: Course;
  /** Portions sold in the span. */
  sold: number;
  revenue: number;
  /** Full days on the menu inside the span. */
  days: number;
  perDay: number;
  /** Price minus ingredient cost of one plate (today's suppliers). */
  margin: number;
  verdict: SalesVerdict;
}

export const SALES_SPAN = 7;
/** Full days a dish needs on the menu before it gets a verdict. */
export const SALES_MIN_DAYS = 3;
/** Below this share of the course average a dish counts as rarely ordered. */
const POPULAR_SHARE = 0.7;

export function menuSales(state: SimState, span = SALES_SPAN): DishSales[] {
  const reports = state.reports.slice(-span);
  const rows: DishSales[] = [];
  for (const m of state.menu) {
    const r = recipeOf(state, m.recipeId);
    if (!r) continue;
    // The day it went on the menu only counts partly, so it is left out.
    const counted = reports.filter((rep) => m.since === undefined || rep.day > m.since);
    const sold = counted.reduce((a, rep) => a + (rep.dishes[m.recipeId] ?? 0), 0);
    const revenue = Math.round(counted.reduce((a, rep) => a + (rep.dishRevenue[m.recipeId] ?? 0), 0) * 100) / 100;
    const days = counted.length;
    rows.push({
      recipeId: m.recipeId,
      course: r.course,
      sold,
      revenue,
      days,
      perDay: days > 0 ? sold / days : 0,
      margin: Math.round((m.price - portionCost(state, m.recipeId)) * 100) / 100,
      verdict: 'new',
    });
  }
  for (const row of rows) {
    if (row.days < SALES_MIN_DAYS) continue;
    const peers = rows.filter((x) => x.course === row.course && x.days >= SALES_MIN_DAYS);
    const avgPerDay = peers.reduce((a, x) => a + x.perDay, 0) / peers.length;
    const avgMargin = peers.reduce((a, x) => a + x.margin, 0) / peers.length;
    const popular = row.perDay >= avgPerDay * POPULAR_SHARE;
    const profitable = row.margin >= avgMargin - 0.005;
    row.verdict = popular ? (profitable ? 'star' : 'workhorse') : profitable ? 'puzzle' : 'dog';
  }
  return rows;
}

export function dishSales(state: SimState, recipeId: string): DishSales | undefined {
  return menuSales(state).find((x) => x.recipeId === recipeId);
}

/** Best and worst seller over all courses (by profit per day), once there is data. */
export function salesExtremes(state: SimState): { best?: DishSales; worst?: DishSales } {
  const rated = menuSales(state).filter((x) => x.verdict !== 'new');
  if (rated.length < 2) return {};
  const score = (x: DishSales) => x.perDay * Math.max(0, x.margin);
  const best = [...rated].sort((a, b) => score(b) - score(a) || a.recipeId.localeCompare(b.recipeId))[0] as DishSales;
  const worst = [...rated].filter((x) => x.verdict === 'dog').sort((a, b) => score(a) - score(b))[0];
  return worst ? { best, worst } : { best };
}
