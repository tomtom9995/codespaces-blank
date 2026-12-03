import { t } from '../i18n';
/**
 * Cooks as personalities (P3b). Every cook has a home cuisine, a trait, a
 * practice count per dish, maybe a signature dish and some fame.
 *
 * - Home cuisine = your kitchen: better dishes.
 * - Practice: each dish gets better the more often this cook makes it; after
 *   MASTER portions the first mastered main or dessert becomes the signature dish.
 * - Fame grows with excellent signature plates, fades slowly and draws guests.
 *
 * Profiles are derived from the person's id (no extra random draws), so
 * applicant lists and balancing stay the same for a seed.
 */
import { COOKS, type CookBio } from '../content';
import { CUISINES, type CuisineId } from './content';
import { recipeOf } from './menu';
import type { SimState, Staff } from './state';

export type CookTrait = 'perfectionist' | 'speedy' | 'creative' | 'steady';

export interface CookProfile {
  cuisine: CuisineId;
  trait: CookTrait;
  /** Id of the cook's life story in src/content/cooks.json (P5b). */
  bio?: string;
  /** Portions cooked per recipe. */
  dishes: Record<string, number>;
  signature: string | null;
  /** 0..100 */
  fame: number;
}

export const TRAITS: Readonly<Record<CookTrait, { icon: string; name: string; text: string }>> = {
  perfectionist: { icon: '🎯', name: t('Perfektionist'), text: t('Kocht besser, braucht aber länger') },
  speedy: { icon: '⚡', name: t('Schnellkoch'), text: t('Kocht schneller, dafür etwas weniger sorgfältig') },
  creative: { icon: '🎨', name: t('Kreativkopf'), text: t('Lernt Gerichte schneller und findet früher ein Signature-Gericht') },
  steady: { icon: '🧘', name: t('Ruhiger Typ'), text: t('Behält auch im Stress gute Laune') },
};
const TRAIT_IDS: CookTrait[] = ['perfectionist', 'speedy', 'creative', 'steady'];
const CUISINE_IDS = Object.keys(CUISINES) as CuisineId[];

/** Portions until a dish is mastered. */
export const MASTER = 40;
/** Fame at which the town talks about a cook (toast + reputation). */
export const FAME_STEPS = [25, 60, 90] as const;

function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Home cuisine and trait for a person id: half of them come from your own kitchen. */
export function profileFor(id: number, own: CuisineId): Pick<CookProfile, 'cuisine' | 'trait'> {
  const h = hash(id);
  const others = CUISINE_IDS.filter((c) => c !== own);
  const cuisine = h % 2 === 0 ? own : others[(h >>> 1) % others.length]!;
  return { cuisine, trait: TRAIT_IDS[(h >>> 4) % TRAIT_IDS.length]! };
}

/**
 * A cook from the content pool for a person id (P5b): same cuisine choice as
 * profileFor, without random draws; nobody appears twice (team and
 * applicants). Null once the pool is used up.
 */
export function bioFor(state: SimState, id: number): CookBio | null {
  const used = new Set<string>();
  for (const s of state.staff) if (s.cook?.bio) used.add(s.cook.bio);
  for (const c of state.candidates) if (c.cook?.bio) used.add(c.cook.bio);
  const free = COOKS.filter((b) => !used.has(b.id));
  if (free.length === 0) return null;
  const want = profileFor(id, state.setup.cuisine).cuisine;
  const pool = free.filter((b) => b.cuisine === want);
  const from = pool.length > 0 ? pool : free;
  return from[(hash(id) >>> 7) % from.length] ?? null;
}

/** Profile fields and name for a new cook (from the pool, or derived from the id). */
export function cookFor(state: SimState, id: number): { profile: Pick<CookProfile, 'cuisine' | 'trait' | 'bio'>; name: string | null } {
  const b = bioFor(state, id);
  if (!b) return { profile: profileFor(id, state.setup.cuisine), name: null };
  return { profile: { cuisine: b.cuisine, trait: b.trait, bio: b.id }, name: b.name };
}

export function bioOf(p: Pick<CookProfile, 'bio'> | undefined): CookBio | null {
  return (p?.bio && COOKS.find((b) => b.id === p.bio)) || null;
}

export function newProfile(id: number, own: CuisineId): CookProfile {
  return { ...profileFor(id, own), dishes: {}, signature: null, fame: 0 };
}

/** The cook's profile (created on first use for cooks from older saves). */
export function cookProfile(state: SimState, s: Staff): CookProfile | null {
  if (s.role !== 'cook') return null;
  return (s.cook ??= newProfile(s.id, state.setup.cuisine));
}

/** 0..1: how well this cook knows the dish. */
export function mastery(p: CookProfile, recipeId: string): number {
  return Math.min(1, (p.dishes[recipeId] ?? 0) / MASTER);
}

/** Extra dish quality from the cook's personality. */
export function cookQuality(state: SimState, s: Staff, recipeId: string): number {
  const p = cookProfile(state, s);
  if (!p) return 0;
  let q = 0.05 * mastery(p, recipeId);
  if (p.cuisine === state.setup.cuisine) q += 0.05;
  if (p.signature === recipeId) q += 0.06;
  if (p.trait === 'perfectionist') q += 0.04;
  if (p.trait === 'speedy') q -= 0.03;
  // Everyone has a weak spot (P5b).
  const weak = bioOf(p)?.weakCourse;
  if (weak && weak !== 'none' && recipeOf(state, recipeId)?.course === weak) q -= 0.04;
  return q;
}

/** Work time multiplier (lower = faster). */
export function cookSpeed(s: Staff): number {
  const tr = s.cook?.trait;
  return tr === 'perfectionist' ? 1.1 : tr === 'speedy' ? 0.88 : 1;
}

/** Morale loss multiplier under stress. */
export function cookCalm(s: Staff): number {
  return s.cook?.trait === 'steady' ? 0.5 : 1;
}

/** After cooking an order: practice, signature dish, fame. */
export function recordCooking(state: SimState, s: Staff, dishes: readonly string[], qualities: readonly number[]): void {
  const p = cookProfile(state, s);
  if (!p) return;
  dishes.forEach((id, i) => {
    p.dishes[id] = (p.dishes[id] ?? 0) + (p.trait === 'creative' ? 1.5 : 1);
    const course = state.menu.some((m) => m.recipeId === id) ? recipeCourse(state, id) : null;
    if (!p.signature && (course === 'main' || course === 'dessert') && mastery(p, id) >= 1) {
      p.signature = id;
      state.events.push({ type: 'signatureDish', name: s.name, recipeId: id });
    }
    const q = qualities[i] ?? 0;
    if (p.signature === id && q >= 0.75) {
      const before = p.fame;
      p.fame = Math.min(100, p.fame + 0.6);
      const step = FAME_STEPS.find((f) => before < f && p.fame >= f);
      if (step) {
        state.events.push({ type: 'cookFamous', name: s.name, fame: step });
        state.story.reputation = Math.min(100, state.story.reputation + (step >= 60 ? 3 : 1));
      }
    }
  });
}

function recipeCourse(state: SimState, id: string): string | null {
  const r = CUISINES[state.setup.cuisine].recipes.find((x) => x.id === id);
  return r?.course ?? null;
}

/** Each night fame fades a little (stays if the signature keeps coming out well). */
export function fadeFame(state: SimState): void {
  for (const s of state.staff) if (s.cook) s.cook.fame = Math.max(0, s.cook.fame * 0.985);
}

/** Arrival multiplier from famous cooks: up to +15 %. */
export function fameTraffic(state: SimState): number {
  const best = Math.max(0, ...state.staff.map((s) => s.cook?.fame ?? 0));
  return 1 + (best / 100) * 0.15;
}

/** Fame as 0–3 stars for the UI. */
export function fameStars(fame: number): number {
  return FAME_STEPS.filter((f) => fame >= f).length;
}
