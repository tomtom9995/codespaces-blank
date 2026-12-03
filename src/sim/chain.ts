import { t } from '../i18n';
import type { SimState, Staff } from './state';

/**
 * The rival chain (P4a): "Tellerwerk" expands into your town once you are
 * noticed. It has a strength (0..100) and moves every few days – the more
 * successful you are, the sooner and harder. Moves: open an outlet nearby
 * (each takes guests), poach your best cook, outbid your landlord, buy fake
 * reviews. Fighting back costs money but weakens it; at 0 it pulls out of
 * town and its guests come to you. Ignoring it makes it stronger.
 */

export const CHAIN_NAME = t('Tellerwerk');

export type ChainMove = 'outlet' | 'poach' | 'lease' | 'reviews';

export interface ChainState {
  /** 0 not here yet, 1 active, 2 pulled out (beaten). */
  stage: 0 | 1 | 2;
  strength: number;
  /** Outlets in your district (each −3 % guests). */
  outlets: number;
  lastMove: number;
  moves: number;
}

export function createChain(): ChainState {
  return { stage: 0, strength: 60, outlets: 0, lastMove: 0, moves: 0 };
}

/** How visible you are to the chain, 0..1: rating, reputation, level, contest wins. */
export function successScore(state: SimState): number {
  const rating = Math.max(0, Math.min(1, (state.rating - 3.5) / 1.3));
  const rep = state.story.reputation / 100;
  const level = Math.min(1, (state.career.level - 1) / 3);
  const wins = Math.min(1, state.contests.wins / 3);
  return Math.max(0, Math.min(1, rating * 0.35 + rep * 0.3 + level * 0.2 + wins * 0.15));
}

/** The chain arrives once you are noticed (from day 15). */
export function chainArrives(state: SimState): boolean {
  return state.chain.stage === 0 && state.day >= 15 && successScore(state) >= 0.45;
}

/** Days between moves: 8 when you are unknown, 4 at the top. */
export function moveGap(state: SimState): number {
  return 8 - Math.round(successScore(state) * 4);
}

/** Which move comes next (deterministic: cycles, skipping moves that make no sense now). */
export function nextMove(state: SimState): ChainMove {
  const order: ChainMove[] = ['outlet', 'poach', 'reviews', 'lease'];
  for (let i = 0; i < order.length; i++) {
    const m = order[(state.chain.moves + i) % order.length] as ChainMove;
    if (m === 'poach' && !poachCook(state)) continue;
    if (m === 'outlet' && state.chain.outlets >= 4) continue;
    return m;
  }
  return 'reviews';
}

/** Is a move of this kind due today? */
export function chainMoveDue(state: SimState, move: ChainMove): boolean {
  const c = state.chain;
  return c.stage === 1 && state.day - c.lastMove >= moveGap(state) && c.strength > 0 && nextMove(state) === move;
}

/** The chain's target: your best cook (with fame or a signature dish first). */
export function poachCook(state: SimState): Staff | null {
  const cooks = state.staff.filter((s) => s.role === 'cook');
  if (cooks.length < 2) return null;
  return [...cooks].sort((a, b) => (b.cook?.fame ?? 0) + b.skill * 10 - ((a.cook?.fame ?? 0) + a.skill * 10) || a.id - b.id)[0] ?? null;
}

/** Book a move: strength changes by `delta` (negative = you hit back). */
export function chainMoved(state: SimState, delta: number): void {
  const c = state.chain;
  c.lastMove = state.day;
  c.moves += 1;
  c.strength = Math.max(0, Math.min(100, c.strength + delta));
}

/** Guests lost to the chain's outlets (1 = none). */
export function chainTraffic(state: SimState): number {
  return state.chain.stage === 1 ? 1 - Math.min(4, state.chain.outlets) * 0.03 : 1;
}

/** Beaten: strength at 0 after a move. */
export function chainBeaten(state: SimState): boolean {
  return state.chain.stage === 1 && state.chain.strength <= 0;
}
