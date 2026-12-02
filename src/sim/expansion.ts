import { ANNEXES, CLUB_CREW, CELLAR_DIG_COST, CLUB_BUILD_COST, MAX_ANNEX_LEVEL, MAX_CLUB_LEVEL, annexUpgradeCost, clubUpgradeCost } from './business';
import { MAX_CLOSE, MIN_OPEN, season } from './calendar';
import type { AnnexKind, ClubDj, ClubNights, SimState, TipPolicy } from './state';
import { isUnlocked } from './career';

export type ExpansionError = 'noCash' | 'maxLevel' | 'winter' | 'needsTerrace' | 'needsCellar' | 'invalid' | 'hours' | 'levelLocked' | 'needsMove';

export const TERRACE_COSTS = [900, 700];
export const GARDEN_COSTS = [2800, 2200];
/** Weekly street-use permit per terrace level. */
export const PERMIT_PER_WEEK = 110;

function pay(state: SimState, amount: number): ExpansionError | null {
  if (state.cash < amount) return 'noCash';
  state.cash -= amount;
  return null;
}

export function terraceCost(state: SimState): number | null {
  return TERRACE_COSTS[state.expansions.terrace.level] ?? null;
}

export function buildTerrace(state: SimState): ExpansionError | null {
  if (!isUnlocked(state, 'terrace')) return 'levelLocked';
  const cost = terraceCost(state);
  if (cost === null) return 'maxLevel';
  const err = pay(state, cost);
  if (err) return err;
  state.expansions.terrace.level += 1;
  return null;
}

export function permitCost(state: SimState, weeks: number): number {
  return PERMIT_PER_WEEK * Math.max(1, state.expansions.terrace.level) * weeks;
}

/** Books the terrace permit for whole weeks, starting today (or after the current permit). */
export function bookPermit(state: SimState, weeks: number): ExpansionError | null {
  const t = state.expansions.terrace;
  if (t.level === 0) return 'needsTerrace';
  if (season(state) === 'winter') return 'winter';
  if (weeks < 1 || weeks > 4) return 'invalid';
  const err = pay(state, permitCost(state, weeks));
  if (err) return err;
  t.permitUntil = Math.max(t.permitUntil, state.day - 1) + 7 * weeks;
  return null;
}

export function gardenCost(state: SimState): number | null {
  return GARDEN_COSTS[state.expansions.garden.level] ?? null;
}

export function buildGarden(state: SimState): ExpansionError | null {
  if (!isUnlocked(state, 'garden')) return 'levelLocked';
  if (state.premises === 'small') return 'needsMove';
  const cost = gardenCost(state);
  if (cost === null) return 'maxLevel';
  const err = pay(state, cost);
  if (err) return err;
  state.expansions.garden.level += 1;
  return null;
}

export function openAnnex(state: SimState, kind: AnnexKind): ExpansionError | null {
  const a = state.expansions.annex;
  if (!isUnlocked(state, 'annex')) return 'levelLocked';
  if (a.kind) return 'invalid';
  const err = pay(state, ANNEXES[kind].cost);
  if (err) return err;
  a.kind = kind;
  a.level = 1;
  return null;
}

export function upgradeAnnex(state: SimState): ExpansionError | null {
  const a = state.expansions.annex;
  if (!a.kind) return 'invalid';
  if (a.level >= MAX_ANNEX_LEVEL) return 'maxLevel';
  const err = pay(state, annexUpgradeCost(state));
  if (err) return err;
  a.level += 1;
  return null;
}

export function digCellar(state: SimState): ExpansionError | null {
  const c = state.expansions.cellar;
  if (!isUnlocked(state, 'cellar')) return 'levelLocked';
  if (state.premises === 'small') return 'needsMove';
  if (c.dug) return 'maxLevel';
  const err = pay(state, CELLAR_DIG_COST);
  if (err) return err;
  c.dug = true;
  return null;
}

export function buildClub(state: SimState): ExpansionError | null {
  const c = state.expansions.cellar;
  if (!c.dug) return 'needsCellar';
  if (!c.club && !isUnlocked(state, 'club')) return 'levelLocked';
  if (c.club) {
    if (c.level >= MAX_CLUB_LEVEL) return 'maxLevel';
    const err = pay(state, clubUpgradeCost(state));
    if (err) return err;
    c.level += 1;
    return null;
  }
  const err = pay(state, CLUB_BUILD_COST);
  if (err) return err;
  c.club = true;
  c.level = 1;
  return null;
}

export function setClub(
  state: SimState,
  nights: ClubNights,
  entry: number,
  crew: { barStaff?: number | undefined; security?: number | undefined; dj?: ClubDj | undefined } = {},
): ExpansionError | null {
  const c = state.expansions.cellar;
  if (!c.club) return 'invalid';
  c.nights = nights;
  c.entry = Math.max(0, Math.min(25, Math.round(entry)));
  if (crew.barStaff !== undefined) c.barStaff = Math.max(0, Math.min(CLUB_CREW.maxBar, Math.round(crew.barStaff)));
  if (crew.security !== undefined) c.security = Math.max(0, Math.min(CLUB_CREW.maxSecurity, Math.round(crew.security)));
  if (crew.dj) c.dj = crew.dj;
  return null;
}

/** New opening hours apply from the next day. */
export function setHours(state: SimState, open: number, close: number): ExpansionError | null {
  if (open < MIN_OPEN || open > 14 || close < 18 || close > MAX_CLOSE || close - open < 6) return 'hours';
  state.nextHours = { open, close };
  return null;
}

export function setTipPolicy(state: SimState, policy: TipPolicy): void {
  state.tipPolicy = policy;
}
