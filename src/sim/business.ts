import { t } from '../i18n';
import { isWeekend, season, weekdayIndex, type Season } from './calendar';
import { nextFloat } from './rng';
import type { AnnexKind, ClubConcept, ClubNights, SimState, Staff } from './state';

export interface AnnexDef {
  kind: AnnexKind;
  name: string;
  icon: string;
  description: string;
  /** One-off conversion cost. */
  cost: number;
  /** Café: profit per day at level 1 before modifiers. Sublet: rent income per day. */
  base: number;
  seasons: Record<Season, number>;
}

/**
 * The shop next door becomes free (from level 2). Three ways to use it, each
 * with a real trade-off: more seats in the small shop, a safe income, or more
 * money that ties up one of your people.
 */
export const ANNEXES: Readonly<Record<AnnexKind, AnnexDef>> = {
  backroom: {
    kind: 'backroom',
    name: t('Hinterzimmer'),
    icon: '🚪',
    description: t('Durchbruch zum Lager hinter der Küche: ein ganzer Raum mehr für Tische. Nur im kleinen Ladenlokal, kostet etwas mehr Miete.'),
    cost: 2400,
    base: 0,
    seasons: { spring: 1, summer: 1, autumn: 1, winter: 1 },
  },
  sublet: {
    kind: 'sublet',
    name: t('Untervermieten'),
    icon: '🔑',
    description: t('Ein Friseur zieht ein und zahlt jeden Tag Miete an dich. Sicher, aber wenig.'),
    cost: 300,
    base: 42,
    seasons: { spring: 1, summer: 1, autumn: 1, winter: 1 },
  },
  cafe: {
    kind: 'cafe',
    name: t('Eigenes Café'),
    icon: '☕',
    description: t('Kaffee und Kuchen zum Mitnehmen – bringt am meisten, aber eine Person aus deinem Team steht dort statt im Restaurant.'),
    cost: 3000,
    base: 120,
    seasons: { spring: 1, summer: 0.85, autumn: 1.1, winter: 1.2 },
  },
};
export const ANNEX_KINDS: AnnexKind[] = ['backroom', 'sublet', 'cafe'];
export const MAX_ANNEX_LEVEL = 3;
const ANNEX_FACTOR = [0, 1, 1.6, 2.1];
/** Extra share of the full rent the back room costs per day. */
export const BACKROOM_RENT = 0.15;

export function annexUpgradeCost(state: SimState): number {
  const a = state.expansions.annex;
  return a.kind === 'cafe' ? Math.round(ANNEXES.cafe.cost * 0.6 * a.level) : 0;
}

/** The person running the café (null = nobody, it stays closed). */
export function cafeWorker(state: SimState): Staff | null {
  const a = state.expansions.annex;
  if (a.kind !== 'cafe' || !a.staffId) return null;
  return state.staff.find((m) => m.id === a.staffId) ?? null;
}

/** Why a use of the shop next door is not possible (text for the player), or null. */
export function annexBlocked(state: SimState, kind: AnnexKind): string | null {
  if (kind === 'backroom' && state.premises !== 'small') return t('Nur im kleinen Ladenlokal – hier hast du schon den ganzen Raum');
  return null;
}

/** Today's result of the shop next door (0 if none / back room). */
export function runAnnex(state: SimState): number {
  const a = state.expansions.annex;
  if (!a.kind || a.kind === 'backroom') return 0;
  const def = ANNEXES[a.kind];
  if (a.kind === 'sublet') return def.base;
  const f = ANNEX_FACTOR[a.level] ?? 1;
  const running = def.base * 0.3 * f;
  const worker = cafeWorker(state);
  // Nobody there: closed, the running costs stay.
  if (!worker || worker.sick) return -Math.round(running * 0.5);
  const skill = 0.75 + 0.07 * worker.skill;
  const demand =
    def.base * f * skill * (isWeekend(state) ? 1.25 : 0.95) * def.seasons[season(state)] * (0.75 + 0.08 * state.rating) * (0.8 + nextFloat(state.rng) * 0.4);
  return Math.round(demand - running);
}

// ------------------------------------------------------------------ Cellar club
export const CELLAR_DIG_COST = 3500;
export const CLUB_BUILD_COST = 5000;
export const MAX_CLUB_LEVEL = 3;
/**
 * Club concepts instead of five sliders (design audit P0c): each concept sets
 * entry, drinks, crew and DJ in one go and has a clear character.
 */
export interface ClubConceptInfo {
  icon: string;
  name: string;
  /** Pros and cons in plain words. */
  text: string;
  entry: number;
  /** Drinks per guest. */
  drinks: number;
  /** How strongly the concept pulls people in. */
  draw: number;
  /** Pull per weekday (Mo..So). */
  week: readonly number[];
  /** Crew, DJ and promo per open night (plus per club level). */
  nightCost: number;
  levelCost: number;
  /** Chance of trouble per crowded night (damage, reputation). */
  trouble: number;
}

export const CLUB_CONCEPTS: Record<ClubConcept, ClubConceptInfo> = {
  pub: {
    icon: '🍺',
    name: t('Kneipenabend'),
    text: t('Kein Eintritt, Playlist und Zapfhahn. Kommt auch unter der Woche gut an, kaum Ärger – verdient aber pro Gast wenig.'),
    entry: 0,
    drinks: 9,
    draw: 0.85,
    week: [0.55, 0.55, 0.6, 0.75, 0.9, 0.95, 0.6],
    nightCost: 120,
    levelCost: 30,
    trouble: 0,
  },
  dance: {
    icon: '🪩',
    name: t('Tanznacht'),
    text: t('Resident-DJ, 10 € Eintritt, Security inklusive. Am Wochenende voll, unter der Woche eher leer. Ab und zu gibt es Ärger.'),
    entry: 10,
    drinks: 12,
    draw: 1,
    week: [0.25, 0.25, 0.3, 0.55, 0.9, 1, 0.4],
    nightCost: 380,
    levelCost: 40,
    trouble: 0.06,
  },
  event: {
    icon: '🎤',
    name: t('Event-Nacht'),
    text: t('Gast-DJs und Konzerte, 15 € Eintritt, viel Werbung. Ein volles Haus bringt viel Geld und Ruf – ein halbleerer Abend kostet beides.'),
    entry: 15,
    drinks: 14,
    draw: 1.2,
    week: [0.15, 0.15, 0.2, 0.45, 0.85, 1.05, 0.35],
    nightCost: 900,
    levelCost: 60,
    trouble: 0.03,
  },
};

export const CLUB_NIGHTS: Record<ClubNights, { label: string; days: number[] }> = {
  sat: { label: t('Nur Samstag'), days: [5] },
  weekend: { label: 'Fr + Sa', days: [4, 5] },
  thuSat: { label: 'Do – Sa', days: [3, 4, 5] },
  daily: { label: t('Täglich'), days: [0, 1, 2, 3, 4, 5, 6] },
};

export function clubCapacity(level: number): number {
  return 110 * level;
}

export function clubUpgradeCost(state: SimState): number {
  return 3000 * state.expansions.cellar.level;
}

/** Running cost of a closed club day. */
export const CLUB_CLOSED_COST = 15;

export function clubOpenTonight(state: SimState): boolean {
  const c = state.expansions.cellar;
  return c.club && (CLUB_NIGHTS[c.nights] ?? CLUB_NIGHTS.weekend).days.includes(weekdayIndex(state));
}


export function clubConcept(state: SimState): ClubConceptInfo {
  return CLUB_CONCEPTS[state.expansions.cellar.concept] ?? CLUB_CONCEPTS.dance;
}

/** Expected share of capacity filled tonight (before the random factor). */
export function clubPopularity(state: SimState): number {
  const k = clubConcept(state);
  const night = k.week[weekdayIndex(state)] ?? 0.4;
  const ads = state.campaigns.includes('social') || state.campaigns.includes('radio') ? 1.25 : 1;
  const seasonF = { spring: 1, summer: 0.85, autumn: 1, winter: 1.1 }[season(state)];
  return Math.max(0, Math.min(1.1, (0.35 + 0.1 * state.rating) * night * ads * seasonF * k.draw));
}

/** Costs of one open club night (crew, DJ, promo; drinks come on top). */
export function clubNightCosts(state: SimState): number {
  const k = clubConcept(state);
  return k.nightCost + k.levelCost * state.expansions.cellar.level;
}

/** Tonight's club result: profit, number of guests and what happened (German note or null). */
export function runClub(state: SimState): { profit: number; guests: number; note: string | null } {
  const c = state.expansions.cellar;
  if (!c.club) return { profit: 0, guests: 0, note: null };
  if (!clubOpenTonight(state)) return { profit: -CLUB_CLOSED_COST, guests: 0, note: null };
  const k = clubConcept(state);
  const cap = clubCapacity(c.level);
  const guests = Math.min(cap, Math.round(cap * clubPopularity(state) * (0.85 + nextFloat(state.rng) * 0.3)));
  const drinks = guests * k.drinks;
  const revenue = guests * k.entry + drinks;
  let costs = drinks * 0.3 + clubNightCosts(state);
  let note: string | null = null;
  const fill = guests / cap;
  if (k.trouble > 0 && guests > 40 && nextFloat(state.rng) < k.trouble) {
    costs += 250;
    state.story.reputation = Math.max(0, state.story.reputation - 3);
    note = t('🥊 Ärger im Club: 250 € Schaden, der Ruf leidet etwas');
  } else if (c.concept === 'event') {
    // Events live on a full house.
    if (fill >= 0.8) {
      state.story.reputation = Math.min(100, state.story.reputation + 1);
      note = t('🎤 Ausverkaufte Event-Nacht mit {guests} Gästen – die Stadt redet darüber', { guests });
    } else if (fill < 0.45) {
      state.story.reputation = Math.max(0, state.story.reputation - 1);
      note = t('🎤 Halbleeres Event ({guests} Gäste) – das spricht sich herum', { guests });
    }
  }
  return { profit: Math.round(revenue - costs), guests, note };
}
