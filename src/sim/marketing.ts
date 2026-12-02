import { hourOfDay } from './calendar';
import {
  CAMPAIGNS,
  LOCATIONS,
  PROMOTIONS,
  SEGMENT_IDS,
  type CampaignDef,
  type Course,
  type PromotionDef,
  type Segment,
} from './content';
import type { SimState } from './state';
import { storyMixShift } from './story';

export function activeCampaigns(state: SimState): CampaignDef[] {
  return CAMPAIGNS.filter((c) => state.campaigns.includes(c.id));
}

export function activePromotions(state: SimState): PromotionDef[] {
  return PROMOTIONS.filter((p) => state.promotions.includes(p.id));
}


export function promotionRunning(state: SimState, p: PromotionDef): boolean {
  if (!state.promotions.includes(p.id)) return false;
  if (!p.hours) return true;
  const h = hourOfDay(state);
  return h >= p.hours[0] && h < p.hours[1];
}

/** Campaign traffic with diminishing returns: many channels help, but less and less. */
export function campaignTraffic(state: SimState): number {
  const sum = activeCampaigns(state).reduce((a, c) => a + c.traffic, 0);
  return 1 + (1 - Math.exp(-sum * 1.25)) * 0.9;
}

/** Total arrival multiplier from campaigns and currently running promotions. */
export function marketingTraffic(state: SimState): number {
  let m = campaignTraffic(state);
  for (const p of PROMOTIONS) if (promotionRunning(state, p)) m *= p.traffic;
  return m;
}

/** Guest mix after location, campaigns and running promotions. */
export function guestMix(state: SimState): Record<Segment, number> {
  const mix = { ...LOCATIONS[state.setup.location].mix };
  const shifts = [
    ...activeCampaigns(state).map((c) => c.mixShift),
    ...PROMOTIONS.filter((p) => promotionRunning(state, p)).map((p) => p.mixShift),
  ];
  const story = storyMixShift(state);
  shifts.push({ budget: story.budget, gourmet: story.gourmet });
  for (const sh of shifts) for (const k of SEGMENT_IDS) mix[k] = Math.max(0.02, mix[k] + (sh[k] ?? 0));
  const total = SEGMENT_IDS.reduce((a, k) => a + mix[k], 0);
  for (const k of SEGMENT_IDS) mix[k] /= total;
  return mix;
}

/** Price factor (≤ 1) for a course right now. */
export function discountFor(state: SimState, course: Course): number {
  let f = 1;
  for (const p of PROMOTIONS) {
    if (!promotionRunning(state, p)) continue;
    if (p.courses === 'all' || p.courses.includes(course)) f *= p.discount;
  }
  return f;
}

export function promotionSatisfaction(state: SimState): number {
  return activePromotions(state).reduce((a, p) => a + p.satisfaction, 0);
}

export function dailyMarketingCost(state: SimState): number {
  return activeCampaigns(state).reduce((a, c) => a + c.costPerDay, 0);
}

/**
 * How much of an arrival right now is owed to marketing: the campaign share
 * (1 − 1/factor) and the extra share of running promotions on top.
 */
export function marketingShares(state: SimState): { ad: number; promo: number } {
  const c = campaignTraffic(state);
  const m = marketingTraffic(state);
  return { ad: 1 - 1 / c, promo: Math.max(0, 1 - c / m) };
}

type Tally = 'guests' | 'revenue' | 'lost';

/** Adds to today's marketing attribution. */
export function tallyMarketing(state: SimState, key: Tally, amount: number, ad: number, promo: number): void {
  const ds = state.dayStats;
  if (ad > 0) {
    ds.ads ??= { guests: 0, revenue: 0, lost: 0 };
    ds.ads[key] = Math.round((ds.ads[key] + amount * ad) * 100) / 100;
  }
  if (promo > 0) {
    ds.promos ??= { guests: 0, revenue: 0, lost: 0, discount: 0 };
    ds.promos[key] = Math.round((ds.promos[key] + amount * promo) * 100) / 100;
  }
}
