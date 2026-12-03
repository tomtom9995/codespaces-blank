import { t } from '../i18n';
import { cookQuality } from './cooks';
import { dishRating } from './dishes';
import { recipeOf } from './menu';
import { nextFloat } from './rng';
import type { SimState, Staff } from './state';

/**
 * Cooking competitions (P3d): every few days an invitation. You send your
 * best dish with your best cook for it; the dish rating, the cook's
 * signature and fame and a bit of luck decide the place. Wins climb the
 * ladder (city cup → regional championship → golden toque), pay prize money,
 * make the cook famous and unlock things (delicatessen suppliers early,
 * gourmet guests for good).
 */

export interface ContestTier {
  name: string;
  /** Score the winner of the field reaches (0..1 scale like dish quality). */
  field: number;
  fee: number;
  prize: number;
  rep: number;
}

export const CONTEST_TIERS: readonly ContestTier[] = [
  { name: t('Stadtpokal'), field: 0.74, fee: 150, prize: 700, rep: 8 },
  { name: t('Regionalmeisterschaft'), field: 0.84, fee: 400, prize: 1800, rep: 12 },
  { name: t('Goldene Kochmütze'), field: 0.92, fee: 900, prize: 5000, rep: 18 },
];

/** Days between two invitations. */
export const CONTEST_GAP = 9;

export interface ContestState {
  /** Contests won (the ladder step is min(wins, 2)). */
  wins: number;
  /** Day of the last invitation. */
  lastDay: number;
  /** Current entry, until the result is in. */
  entry: { tier: number; recipeId: string; cookId: number; place?: number; score?: number } | null;
}

export function createContests(): ContestState {
  return { wins: 0, lastDay: 0, entry: null };
}

export function contestTier(state: SimState): number {
  return Math.min(state.contests.wins, CONTEST_TIERS.length - 1);
}

/** Regional title won: the delicatessen suppliers deliver before level 3. */
export function deliUnlocked(state: SimState): boolean {
  return state.contests.wins >= 2;
}

/** May an invitation come today? */
export function contestPossible(state: SimState): boolean {
  return state.day >= 5 && state.day - state.contests.lastDay >= CONTEST_GAP && !state.contests.entry && bestEntry(state) !== null;
}

/** Best food dish on the menu and the cook who makes it best. */
export function bestEntry(state: SimState): { recipeId: string; cook: Staff } | null {
  const cooks = state.staff.filter((s) => s.role === 'cook');
  if (cooks.length === 0) return null;
  let recipeId = '';
  let best = -1;
  for (const m of state.menu) {
    const r = recipeOf(state, m.recipeId);
    if (!r || r.course === 'drink') continue;
    const q = dishRating(state, m.recipeId);
    if (q > best) {
      best = q;
      recipeId = m.recipeId;
    }
  }
  if (!recipeId) return null;
  const cook = [...cooks].sort((a, b) => b.skill + cookQuality(state, b, recipeId) * 10 - (a.skill + cookQuality(state, a, recipeId) * 10) || a.id - b.id)[0] as Staff;
  return { recipeId, cook };
}

/** Score of an entry without luck: dish rating, signature bonus, fame. */
export function entryStrength(state: SimState, recipeId: string, cook: Staff | undefined): number {
  const signature = cook?.cook?.signature === recipeId ? 0.06 : 0;
  const fame = ((cook?.cook?.fame ?? 0) / 100) * 0.05;
  return dishRating(state, recipeId) + signature + fame;
}

/** 1–3 for a podium place, 0 for none. */
export function placeFor(score: number, field: number): number {
  if (score >= field) return 1;
  if (score >= field - 0.06) return 2;
  if (score >= field - 0.12) return 3;
  return 0;
}

/** Enters the current invitation (fee is paid by the caller). */
export function enterContest(state: SimState): boolean {
  const e = bestEntry(state);
  if (!e) return false;
  state.contests.entry = { tier: contestTier(state), recipeId: e.recipeId, cookId: e.cook.id };
  return true;
}

/** Rolls the jury once (luck ±0.08); repeated calls return the same place. */
export function judgeContest(state: SimState): number {
  const en = state.contests.entry;
  if (!en) return 0;
  if (en.place !== undefined) return en.place;
  const cook = state.staff.find((s) => s.id === en.cookId);
  const score = entryStrength(state, en.recipeId, cook) + (nextFloat(state.rng) - 0.5) * 0.16;
  en.score = Math.round(score * 1000) / 1000;
  en.place = placeFor(score, CONTEST_TIERS[en.tier]?.field ?? 1);
  return en.place;
}

/** Prize money for a place (2nd and 3rd get a share). */
export function prizeFor(tier: number, place: number): number {
  const p = CONTEST_TIERS[tier]?.prize ?? 0;
  return place === 1 ? p : place === 2 ? Math.round(p * 0.35) : place === 3 ? Math.round(p * 0.15) : 0;
}

/** Books the result: wins, the cook's fame. Returns the cook (if still on the team). */
export function settleContest(state: SimState): Staff | undefined {
  const en = state.contests.entry;
  if (!en) return undefined;
  const place = judgeContest(state);
  const cook = state.staff.find((s) => s.id === en.cookId);
  if (cook?.cook) cook.cook.fame = Math.min(100, cook.cook.fame + (place === 1 ? 18 : place > 0 ? 6 : 0));
  if (place === 1) state.contests.wins += 1;
  // The rival chain notices your wins (P4a).
  if (place === 1 && state.chain.stage === 1) state.chain.strength = Math.min(100, state.chain.strength + 5);
  state.contests.entry = null;
  return cook;
}
