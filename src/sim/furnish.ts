import { num, t } from '../i18n';
import { CATALOG, isTable, type ObjectType } from './catalog';
import type { Group, PlacedObject, SimState } from './state';

/**
 * Furnishing tiers (AS-1/AS-2): basic, upscale, luxury. Everything is bought
 * basic; you upgrade what is standing and pay only the difference (the old
 * piece counts towards the new one). Each tier has a measurable effect:
 *
 * - tables: guests stay for another drink (+€ per guest) and sit more comfortably
 * - stoves: better plates
 * - plants and lamps: more ambience
 * - tableware (whole restaurant): plates look and taste better
 *
 * Upscale opens at level 2 or 4.0 ★, luxury at level 3 or after a contest win.
 */

export type Tier = 0 | 1 | 2;

export const TIER_NAMES: readonly string[] = [t('Einfach'), t('Gehoben'), t('Edel')];
export const TIER_MARK: readonly string[] = ['', '✦', '✦✦'];

/** Value of a piece relative to its basic price. */
const TIER_VALUE = [1, 1.15, 1.4] as const;
/** Extra spend per guest at an upgraded table (drinks, no food cost). */
const TABLE_EXTRA = [0, 5, 9] as const;
const TABLE_COMFORT = [0, 0.03, 0.06] as const;
const STOVE_QUALITY = [0, 0.04, 0.08] as const;
const DECOR_AMBIENCE = [1, 1.5, 2] as const;
/** Tableware for the whole restaurant: price per tier and quality bonus. */
export const TABLEWARE_COST = [0, 200, 600] as const;
const TABLEWARE_QUALITY = [0, 0.03, 0.06] as const;

export const TIERABLE: readonly ObjectType[] = ['table2', 'table4', 'stove', 'plant', 'lamp'];

export function tierOf(o: PlacedObject | undefined): Tier {
  return (o?.tier ?? 0) as Tier;
}

export function tierUnlocked(state: SimState, tier: Tier): boolean {
  if (tier === 0) return true;
  if (tier === 1) return state.career.level >= 2 || state.rating >= 4;
  return state.career.level >= 3 || state.contests.wins >= 1;
}

export function unlockHint(tier: Tier): string {
  return tier === 1 ? t('Ab Stufe 2 oder 4,0 ★') : t('Ab Stufe 3 oder nach einem Wettbewerbssieg');
}

/** Basic price of a piece; a table includes its chairs. */
export function baseValue(o: PlacedObject): number {
  const chairs = isTable(o.type) ? (CATALOG[o.type].seats ?? 0) * CATALOG.chair.cost : 0;
  return CATALOG[o.type].cost + chairs;
}

/** What the piece is worth now (for the sell refund). */
export function objectValue(o: PlacedObject): number {
  return Math.round(CATALOG[o.type].cost * TIER_VALUE[tierOf(o)]);
}

/** Price of the next tier minus what the current one is worth (null at the top or for other pieces). */
export function upgradeCost(o: PlacedObject): number | null {
  const cur = tierOf(o);
  if (!TIERABLE.includes(o.type) || cur >= 2 || o.locked || o.auto) return null;
  const next = (cur + 1) as Tier;
  return Math.round((baseValue(o) * (TIER_VALUE[next] - TIER_VALUE[cur])) / 5) * 5;
}

export type UpgradeError = 'notFound' | 'notUpgradable' | 'tierLocked' | 'noCash';

export function upgradeObject(state: SimState, id: number): { ok: true; id: number } | { ok: false; error: UpgradeError } {
  const o = state.objects.find((x) => x.id === id);
  if (!o) return { ok: false, error: 'notFound' };
  const cost = upgradeCost(o);
  if (cost === null) return { ok: false, error: 'notUpgradable' };
  const next = (tierOf(o) + 1) as Tier;
  if (!tierUnlocked(state, next)) return { ok: false, error: 'tierLocked' };
  if (state.cash < cost) return { ok: false, error: 'noCash' };
  state.cash -= cost;
  o.tier = next;
  return { ok: true, id };
}

export function upgradeTableware(state: SimState): { ok: true } | { ok: false; error: UpgradeError } {
  const cur = (state.tableware ?? 0) as Tier;
  if (cur >= 2) return { ok: false, error: 'notUpgradable' };
  const next = (cur + 1) as Tier;
  if (!tierUnlocked(state, next)) return { ok: false, error: 'tierLocked' };
  const cost = TABLEWARE_COST[next];
  if (state.cash < cost) return { ok: false, error: 'noCash' };
  state.cash -= cost;
  state.tableware = next;
  return { ok: true };
}

// ------------------------------------------------------------------ effects

function tableOf(state: SimState, group: Group): PlacedObject | undefined {
  return state.objects.find((o) => o.id === group.tableId);
}

/** Extra spend of a group at an upgraded table. */
export function tableExtra(state: SimState, group: Group): number {
  return TABLE_EXTRA[tierOf(tableOf(state, group))] * group.size;
}

export function tableComfort(state: SimState, group: Group): number {
  return TABLE_COMFORT[tierOf(tableOf(state, group))];
}

/** Quality bonus of the stove a cook works at, plus the tableware. */
export function kitchenQuality(state: SimState, stoveId: number): number {
  const stove = state.objects.find((o) => o.id === stoveId && o.type === 'stove');
  return STOVE_QUALITY[tierOf(stove)] + TABLEWARE_QUALITY[(state.tableware ?? 0) as Tier];
}

/** Ambience points of one piece (decor scales, upgraded tables add a point per tier). */
export function objectAmbience(o: PlacedObject): number {
  const base = CATALOG[o.type].ambience ?? 0;
  const tier = tierOf(o);
  if (isTable(o.type)) return tier;
  return o.type === 'plant' || o.type === 'lamp' ? base * DECOR_AMBIENCE[tier] : base;
}

/** For the info line: what an upgrade to `tier` does for this piece. */
export function tierEffect(type: ObjectType, tier: Tier): string {
  if (isTable(type)) return t('+{n} € je Gast, bequemer, Ambiente +{a}', { n: num(TABLE_EXTRA[tier]), a: tier });
  if (type === 'stove') return t('Essen +{n} % Qualität', { n: Math.round(STOVE_QUALITY[tier] * 100) });
  return t('Ambiente ×{n}', { n: num(DECOR_AMBIENCE[tier]) });
}

export function tablewareEffect(tier: Tier): string {
  return t('Alle Gerichte +{n} % Qualität', { n: Math.round(TABLEWARE_QUALITY[tier] * 100) });
}
