import { REGULARS } from '../content';
import { loc, t } from '../i18n';
/**
 * Regular guests with names. Now and then one wishes for a dish on the menu or
 * a cosier room. Fulfilled wishes make them more loyal; loyal regulars bring
 * friends (more guests) and talk you up. Unfulfilled wishes disappoint them.
 *
 * Also the image coupling: cheap ingredients and low prices slowly pull the
 * restaurant's image towards "snack bar", premium and higher prices towards
 * "gourmet".
 */
import { CUISINES, FIRST_NAMES, LAST_NAMES } from './content';
import { ambienceScore } from './feedback';
import { recipeOf } from './menu';
import { activeSpecial } from './special';
import type { SimState } from './state';
import { addStoryModifier } from './story';
import { supplyTier } from './supply';

export type Wish =
  | { kind: 'dish'; recipe: string; since: number }
  | { kind: 'ambience'; since: number }
  /** A dish already on the menu as the daily special (B13). */
  | { kind: 'special'; recipe: string; since: number };

export interface Regular {
  id: number;
  name: string;
  icon: string;
  /** 0..5 – how attached they are to your place. */
  loyalty: number;
  wish: Wish | null;
  /** Id of their story in src/content/regulars.json (P5c). */
  story?: string;
}

const ICONS = ['🧓', '🧑‍🦰', '🧑‍🦱', '🧑‍🎓', '🧑‍💼', '🧑‍🎨'];

/**
 * Own deterministic randomness (seed, day, id) so regulars do not shift the
 * main random sequence – the rest of the simulation stays exactly as before.
 */
function rand(state: SimState, salt: number): number {
  let h = (state.seed ^ Math.imul(state.day + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const WISH_DAYS = 7;

export function createRegulars(state: SimState): Regular[] {
  const out: Regular[] = [];
  // Three regulars with a story from the content pool (P5c), different ones per game.
  const pool = REGULARS.slice();
  for (let i = 0; i < 3; i++) {
    const k = Math.floor(rand(state, 100 + i) * pool.length);
    const bio = pool.splice(k, 1)[0];
    if (bio) {
      out.push({ id: 900000 + i, name: bio.name, icon: bio.icon, loyalty: 1, wish: null, story: bio.id });
      continue;
    }
    const first = FIRST_NAMES[Math.floor(rand(state, 100 + i) * FIRST_NAMES.length)] ?? t('Erika');
    const last = LAST_NAMES[Math.floor(rand(state, 200 + i) * LAST_NAMES.length)] ?? t('Krause');
    out.push({ id: 900000 + i, name: `${first} ${last}`, icon: ICONS[(i * 2 + state.seed) % ICONS.length]!, loyalty: 1, wish: null });
  }
  return out;
}

/** Dishes of the cuisine that are not on the menu yet (a regular may wish for one). */
function missingDishes(state: SimState): string[] {
  const onMenu = new Set(state.menu.map((m) => m.recipeId));
  return CUISINES[state.setup.cuisine].recipes.filter((r) => r.course !== 'drink' && !onMenu.has(r.id)).map((r) => r.id);
}

/** Dishes on the menu that could become the daily special (not drinks, not the current one). */
function specialCandidates(state: SimState): string[] {
  const current = activeSpecial(state);
  return state.menu.map((m) => m.recipeId).filter((id) => id !== current && recipeOf(state, id)?.course !== 'drink');
}

/** The regular's story (P5c), or empty. */
export function regularStory(r: Regular): string {
  const bio = r.story ? REGULARS.find((b) => b.id === r.story) : undefined;
  return bio ? loc(bio.story) : '';
}

export function wishText(state: SimState, r: Regular): string {
  if (!r.wish) return t('Zufrieden – kommt gern wieder');
  const w = r.wish;
  if (w.kind === 'ambience') return t('Wünscht sich ein gemütlicheres Lokal (Ambiente 60 %)');
  if (w.kind === 'special') {
    const sp = recipeOf(state, w.recipe);
    return t('Hätte gern {n} als ⭐ Tagesgericht', { n: sp ? `${sp.icon} ${sp.name}` : t('ein bestimmtes Gericht') });
  }
  const rec = recipeOf(state, w.recipe) ?? CUISINES[state.setup.cuisine].recipes.find((x) => x.id === w.recipe);
  return t('Wünscht sich {n} auf der Karte', { n: rec ? `${rec.icon} ${rec.name}` : t('ein neues Gericht') });
}

function fulfilled(state: SimState, w: Wish): boolean {
  if (w.kind === 'ambience') return ambienceScore(state) >= 0.6;
  if (w.kind === 'special') return activeSpecial(state) === w.recipe;
  return state.menu.some((m) => m.recipeId === w.recipe);
}

function note(state: SimState, icon: string, text: string): void {
  state.dayStats.notes.push(`${icon} ${text}`);
  state.story.log.unshift({ day: state.day, icon, text });
}

/** Morning: new wishes. */
export function regularsMorning(state: SimState): void {
  for (const r of state.regulars) {
    if (r.wish || rand(state, r.id) > 0.25) continue;
    const dishes = missingDishes(state);
    const specials = specialCandidates(state);
    if (specials.length > 0 && rand(state, r.id + 3) < 0.3) {
      r.wish = { kind: 'special', recipe: specials[Math.floor(rand(state, r.id + 4) * specials.length)]!, since: state.day };
    } else if (dishes.length > 0 && rand(state, r.id + 1) < 0.7) {
      r.wish = { kind: 'dish', recipe: dishes[Math.floor(rand(state, r.id + 2) * dishes.length)]!, since: state.day };
    } else if (ambienceScore(state) < 0.6) {
      r.wish = { kind: 'ambience', since: state.day };
    }
    if (r.wish) state.events.push({ type: 'regularWish', name: r.name, text: wishText(state, r) });
  }
}

/** Evening: fulfilled wishes raise loyalty, old ones disappoint; loyal regulars bring friends. */
export function regularsEvening(state: SimState): void {
  for (const r of state.regulars) {
    if (!r.wish) continue;
    if (fulfilled(state, r.wish)) {
      r.loyalty = Math.min(5, r.loyalty + 1);
      state.story.reputation = Math.min(100, state.story.reputation + 2);
      note(state, r.icon, t('{name} ist begeistert – Wunsch erfüllt (Treue {loyalty}/5)', { name: r.name, loyalty: r.loyalty }));
      r.wish = null;
    } else if (state.day - r.wish.since >= WISH_DAYS) {
      r.loyalty = Math.max(0, r.loyalty - 1);
      note(state, '😕', t('{name} ist enttäuscht – der Wunsch blieb offen', { name: r.name }));
      r.wish = null;
    }
  }
  const total = state.regulars.reduce((a, r) => a + r.loyalty, 0);
  // Only loyalty above the starting level brings extra guests.
  const extra = Math.max(0, total - state.regulars.length);
  if (extra > 0) addStoryModifier(state, { id: 'regulars', label: t('Stammgäste bringen Freunde (Treue +{extra})', { extra }), icon: '🫶', traffic: 1 + extra * 0.015 }, 99999);
  updateImage(state);
}

/** Image drifts towards what you offer: ingredient level and price level. */
export function imageTarget(state: SimState): number {
  const ingredient = (Math.min(2, supplyTier(state)) - 1) * 0.5;
  const ratios = state.menu
    .map((m) => {
      const r = recipeOf(state, m.recipeId);
      return r && r.basePrice > 0 ? m.price / r.basePrice : 1;
    })
    .filter((x) => Number.isFinite(x));
  const avg = ratios.length ? ratios.reduce((a, b) => a + b, 0) / ratios.length : 1;
  const price = Math.max(-0.5, Math.min(0.5, (avg - 1) * 1.5));
  return Math.max(-1, Math.min(1, ingredient + price));
}

function updateImage(state: SimState): void {
  const t = imageTarget(state);
  state.story.image = Math.round((state.story.image + (t - state.story.image) * 0.06) * 1000) / 1000;
}
