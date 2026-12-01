import { CONFIG } from './config';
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

export function activeCampaigns(state: SimState): CampaignDef[] {
  return CAMPAIGNS.filter((c) => state.campaigns.includes(c.id));
}

export function activePromotions(state: SimState): PromotionDef[] {
  return PROMOTIONS.filter((p) => state.promotions.includes(p.id));
}

/** In-game hour (fractional), 11.0 .. 23.0. */
export function hourOfDay(state: SimState): number {
  return CONFIG.openHour + (state.dayTick / CONFIG.dayTicks) * (CONFIG.closeHour - CONFIG.openHour);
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
  for (const sh of shifts) for (const k of SEGMENT_IDS) mix[k] += sh[k] ?? 0;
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
