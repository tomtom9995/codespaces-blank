import { isWeekend, season, weekdayIndex, type Season } from './calendar';
import { nextFloat } from './rng';
import type { AnnexKind, ClubDj, ClubNights, SimState } from './state';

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

export const CLUB_NIGHTS: Record<ClubNights, { label: string; days: number[] }> = {
  sat: { label: 'Nur Samstag', days: [5] },
  weekend: { label: 'Fr + Sa', days: [4, 5] },
  thuSat: { label: 'Do – Sa', days: [3, 4, 5] },
  daily: { label: 'Täglich', days: [0, 1, 2, 3, 4, 5, 6] },
};

/** Crew costs: per club night (bar, security, booked DJ) or per day (resident DJ). */
export const CLUB_CREW = {
  barPerNight: 85,
  securityPerNight: 110,
  /** Guests one bar person can serve, and guests per security person. */
  guestsPerBar: 45,
  guestsPerSecurity: 70,
  djBooked: 260,
  djResidentPerDay: 70,
  maxBar: 4,
  maxSecurity: 3,
};

export const DJ_INFO: Record<ClubDj, { label: string; draw: number; hint: string }> = {
  none: { label: 'Kein DJ (Playlist)', draw: 0.55, hint: 'Kostet nichts, zieht wenig' },
  resident: { label: 'Resident-DJ (fest)', draw: 0.9, hint: `${CLUB_CREW.djResidentPerDay} € pro Tag, auch an geschlossenen Tagen` },
  booked: { label: 'Gast-DJ buchen', draw: 1.2, hint: `${CLUB_CREW.djBooked} € pro Club-Nacht, volles Haus` },
};

export function clubOpenTonight(state: SimState): boolean {
  const c = state.expansions.cellar;
  return c.club && (CLUB_NIGHTS[c.nights] ?? CLUB_NIGHTS.weekend).days.includes(weekdayIndex(state));
}

/** Weekday pull: Saturday is the big night, weekdays are quiet. */
const NIGHT_PULL = [0.3, 0.3, 0.35, 0.6, 0.9, 1, 0.45];

/** Expected share of capacity filled tonight (before the random factor). */
export function clubPopularity(state: SimState): number {
  const c = state.expansions.cellar;
  const night = NIGHT_PULL[weekdayIndex(state)] ?? 0.4;
  const ads = state.campaigns.includes('social') || state.campaigns.includes('radio') ? 1.25 : 1;
  const price = Math.exp(-(c.entry - CLUB_FAIR_ENTRY) / 10);
  const seasonF = { spring: 1, summer: 0.85, autumn: 1, winter: 1.1 }[season(state)];
  const dj = DJ_INFO[c.dj ?? 'booked'].draw;
  return Math.max(0, Math.min(1.1, (0.35 + 0.1 * state.rating) * night * ads * price * seasonF * dj));
}

/** Costs of one club night with the current crew (without the resident DJ's daily pay). */
export function clubNightCosts(state: SimState): number {
  const c = state.expansions.cellar;
  return (c.barStaff ?? 2) * CLUB_CREW.barPerNight + (c.security ?? 1) * CLUB_CREW.securityPerNight + (c.dj === 'booked' ? CLUB_CREW.djBooked : 0) + 40 * c.level;
}

/** Tonight's club result: profit, number of guests and what happened (German note or null). */
export function runClub(state: SimState): { profit: number; guests: number; note: string | null } {
  const c = state.expansions.cellar;
  if (!c.club) return { profit: 0, guests: 0, note: null };
  const resident = c.dj === 'resident' ? CLUB_CREW.djResidentPerDay : 0;
  if (!clubOpenTonight(state)) return { profit: -15 - resident, guests: 0, note: null };
  const guests = Math.round(clubCapacity(c.level) * clubPopularity(state) * (0.85 + nextFloat(state.rng) * 0.3));
  // Drinks only as far as the bar crew can serve.
  const served = Math.min(guests, (c.barStaff ?? 0) * CLUB_CREW.guestsPerBar);
  const drinks = served * CLUB_DRINK_SPEND;
  const revenue = guests * c.entry + drinks;
  let costs = drinks * 0.3 + clubNightCosts(state) + resident;
  // Too little security for the crowd: a fight is likely.
  let note: string | null = null;
  const needed = Math.ceil(guests / CLUB_CREW.guestsPerSecurity);
  const missing = Math.max(0, needed - (c.security ?? 0));
  if (missing > 0 && guests > 25 && nextFloat(state.rng) < Math.min(0.8, 0.25 * missing)) {
    costs += 400;
    state.story.reputation = Math.max(0, state.story.reputation - 5);
    note = '🥊 Schlägerei im Club – zu wenig Security: 400 € Schaden, der Ruf leidet';
  } else if (served < guests) {
    note = `🍸 Bar überlastet: ${guests - served} Club-Gäste kamen nicht an Getränke`;
  }
  return { profit: Math.round(revenue - costs), guests, note };
}
