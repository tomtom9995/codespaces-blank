import { isWeekend, season, type Season } from './calendar';
import { nextFloat } from './rng';
import type { AnnexKind, SimState } from './state';

export interface AnnexDef {
  kind: AnnexKind;
  name: string;
  icon: string;
  description: string;
  cost: number;
  /** Profit per day at level 1 before modifiers. */
  base: number;
  seasons: Record<Season, number>;
}

export const ANNEXES: Readonly<Record<AnnexKind, AnnexDef>> = {
  kiosk: {
    kind: 'kiosk',
    name: 'Kiosk',
    icon: '🗞️',
    description: 'Zeitungen, Snacks, Getränke – klein, aber verlässlich.',
    cost: 1500,
    base: 55,
    seasons: { spring: 1, summer: 1.1, autumn: 1, winter: 0.9 },
  },
  cafe: {
    kind: 'cafe',
    name: 'Café to go',
    icon: '☕',
    description: 'Kaffee und Kuchen zum Mitnehmen – läuft im Winter am besten.',
    cost: 3000,
    base: 110,
    seasons: { spring: 1, summer: 0.85, autumn: 1.1, winter: 1.2 },
  },
  imbiss: {
    kind: 'imbiss',
    name: 'Imbiss',
    icon: '🌭',
    description: 'Schnelles Essen auf die Hand – im Sommer ein Renner.',
    cost: 4500,
    base: 170,
    seasons: { spring: 1, summer: 1.25, autumn: 0.95, winter: 0.75 },
  },
};
export const ANNEX_KINDS: AnnexKind[] = ['kiosk', 'cafe', 'imbiss'];
export const MAX_ANNEX_LEVEL = 3;
const ANNEX_FACTOR = [0, 1, 1.6, 2.1];

export function annexUpgradeCost(state: SimState): number {
  const a = state.expansions.annex;
  return a.kind ? Math.round(ANNEXES[a.kind].cost * 0.6 * a.level) : 0;
}

/** Today's profit of the side business (0 if none). */
export function runAnnex(state: SimState): number {
  const a = state.expansions.annex;
  if (!a.kind) return 0;
  const def = ANNEXES[a.kind];
  const f = ANNEX_FACTOR[a.level] ?? 1;
  const demand =
    def.base * f * (isWeekend(state) ? 1.25 : 0.95) * def.seasons[season(state)] * (0.75 + 0.08 * state.rating) * (0.8 + nextFloat(state.rng) * 0.4);
  const running = def.base * 0.3 * f;
  return Math.round(demand - running);
}

// ------------------------------------------------------------------ Cellar club
export const CELLAR_DIG_COST = 3500;
export const CLUB_BUILD_COST = 5000;
export const MAX_CLUB_LEVEL = 3;
export const CLUB_FAIR_ENTRY = 8;
export const CLUB_DRINK_SPEND = 11;

export function clubCapacity(level: number): number {
  return 110 * level;
}

export function clubUpgradeCost(state: SimState): number {
  return 3000 * state.expansions.cellar.level;
}

export function clubOpenTonight(state: SimState): boolean {
  const c = state.expansions.cellar;
  return c.club && (c.nights === 'daily' || isWeekend(state));
}

/** Expected share of capacity filled tonight (before the random factor). */
export function clubPopularity(state: SimState): number {
  const c = state.expansions.cellar;
  const night = isWeekend(state) ? 1 : 0.35;
  const ads = state.campaigns.includes('social') || state.campaigns.includes('radio') ? 1.25 : 1;
  const price = Math.exp(-(c.entry - CLUB_FAIR_ENTRY) / 10);
  const seasonF = { spring: 1, summer: 0.85, autumn: 1, winter: 1.1 }[season(state)];
  return Math.max(0, Math.min(1.1, (0.35 + 0.1 * state.rating) * night * ads * price * seasonF));
}

/** Tonight's club result: profit and number of guests. */
export function runClub(state: SimState): { profit: number; guests: number } {
  const c = state.expansions.cellar;
  if (!c.club) return { profit: 0, guests: 0 };
  if (!clubOpenTonight(state)) return { profit: -15, guests: 0 };
  const guests = Math.round(clubCapacity(c.level) * clubPopularity(state) * (0.85 + nextFloat(state.rng) * 0.3));
  const drinks = guests * CLUB_DRINK_SPEND;
  const revenue = guests * c.entry + drinks;
  const costs = drinks * 0.3 + 140 + 60 * c.level;
  return { profit: Math.round(revenue - costs), guests };
}
