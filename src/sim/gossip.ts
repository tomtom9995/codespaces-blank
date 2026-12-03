import { GOSSIP, type Gossip } from '../content';
import { loc } from '../i18n';
import { season } from './calendar';
import type { SimState } from './state';

/**
 * Town gossip (P5c): a couple of lines a day about you, the chain, Erna, the
 * weather – picked from src/content/gossip.json by what is going on, without
 * touching the main random sequence.
 */

function fits(state: SimState, g: Gossip): boolean {
  switch (g.when) {
    case 'any':
      return true;
    case 'highRating':
      return state.rating >= 4.2;
    case 'lowRating':
      return state.reports.length >= 2 && state.rating < 3.2;
    case 'chain':
      return state.chain.stage === 1;
    case 'chainGone':
      return state.chain.stage === 2;
    case 'contestWin':
      return state.contests.wins > 0;
    case 'erna':
      return state.story.seen.includes('ch2_visit');
    case 'summer':
      return season(state) === 'summer';
    case 'winter':
      return season(state) === 'winter';
    case 'famousCook':
      return state.staff.some((s) => (s.cook?.fame ?? 0) >= 25);
    case 'rival':
      return state.story.flags.includes('rival');
  }
}

function mix(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35);
  h ^= h >>> 15;
  return Math.imul(h, 0x2c1b3c6d) >>> 0;
}

/** Today's gossip, `n` lines; situational lines first. */
export function todaysGossip(state: SimState, n = 2): string[] {
  const pool = GOSSIP.map((g, i) => ({ g, i })).filter(({ g }) => fits(state, g));
  const special = pool.filter(({ g }) => g.when !== 'any');
  const any = pool.filter(({ g }) => g.when === 'any');
  const pick = (list: typeof pool, salt: number) => list.slice().sort((a, b) => mix(state.seed + salt, state.day * 97 + a.i) - mix(state.seed + salt, state.day * 97 + b.i));
  const out = [...pick(special, 1).slice(0, 1), ...pick(any, 2)].slice(0, n);
  return out.map(({ g }) => loc(g.text));
}
