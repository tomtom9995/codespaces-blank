import { ANNEXES, annexBlocked, CLUB_CREW, CELLAR_DIG_COST, CLUB_BUILD_COST, MAX_ANNEX_LEVEL, MAX_CLUB_LEVEL, annexUpgradeCost, clubUpgradeCost } from './business';
import { MAX_CLOSE, MIN_OPEN } from './calendar';
import { OUTDOOR_COSTS, OUTDOOR_LEVELS, furnishOutdoor, outdoorBusy, type OutdoorZone } from './outdoor';
import { SMALL_ROOM, type AnnexKind, type ClubDj, type ClubNights, type SimState, type TipPolicy } from './state';
import { isUnlocked } from './career';
import { placeFixtures } from './fixtures';

export type ExpansionError =
  | 'noCash'
  | 'maxLevel'
  | 'winter'
  | 'needsTerrace'
  | 'needsCellar'
  | 'invalid'
  | 'hours'
  | 'levelLocked'
  | 'needsMove'
  | 'backroomInUse'
  | 'outdoorBusy';

function pay(state: SimState, amount: number): ExpansionError | null {
  if (state.cash < amount) return 'noCash';
  state.cash -= amount;
  return null;
}

/** Price of the next stage (null = fully built). */
export function outdoorCost(state: SimState, zone: OutdoorZone): number | null {
  return OUTDOOR_COSTS[zone][state.expansions[zone].level] ?? null;
}
export const terraceCost = (state: SimState) => outdoorCost(state, 'terrace');
export const gardenCost = (state: SimState) => outdoorCost(state, 'garden');

/** Career level the next stage needs (null = fully built). */
export function nextStageLevel(state: SimState, zone: OutdoorZone): number | null {
  return OUTDOOR_LEVELS[zone][state.expansions[zone].level] ?? null;
}

/** Builds the next stage of terrace or garden; it furnishes itself right away. */
export function buildOutdoor(state: SimState, zone: OutdoorZone): ExpansionError | null {
  const need = nextStageLevel(state, zone);
  if (need === null) return 'maxLevel';
  if (state.career.level < need) return 'levelLocked';
  if (zone === 'garden' && state.premises === 'small') return 'needsMove';
  if (outdoorBusy(state, zone)) return 'outdoorBusy';
  const err = pay(state, outdoorCost(state, zone)!);
  if (err) return err;
  state.expansions[zone].level += 1;
  furnishOutdoor(state, zone);
  return null;
}

export const buildTerrace = (state: SimState) => buildOutdoor(state, 'terrace');
export const buildGarden = (state: SimState) => buildOutdoor(state, 'garden');

/** Use the shop next door – or convert it to another use (pays the new use's cost). */
export function openAnnex(state: SimState, kind: AnnexKind): ExpansionError | null {
  const a = state.expansions.annex;
  if (!isUnlocked(state, 'annex')) return 'levelLocked';
  if (a.kind === kind || annexBlocked(state, kind)) return 'invalid';
  // Closing the back room: only once it is empty again.
  if (a.kind === 'backroom' && backroomObjects(state) > 0) return 'backroomInUse';
  const err = pay(state, ANNEXES[kind].cost);
  if (err) return err;
  if (a.kind === 'backroom') removeBackroomFixtures(state);
  a.kind = kind;
  a.level = 1;
  delete a.staffId;
  // New room: the fixtures that did not fit before get their spots.
  if (kind === 'backroom') placeFixtures(state);
  return null;
}

const inBackroom = (o: { x: number; z: number }) => o.z < SMALL_ROOM.z0 && o.x < SMALL_ROOM.x1;

/** Own objects standing in the back room (it can only be given up when empty). */
export function backroomObjects(state: SimState): number {
  return state.objects.filter((o) => inBackroom(o) && !o.locked).length;
}

/** Greyed-out fixtures go back to storage with the room. */
function removeBackroomFixtures(state: SimState): void {
  const gone = new Set(state.objects.filter((o) => inBackroom(o) && o.locked).map((o) => o.id));
  state.objects = state.objects.filter((o) => !gone.has(o.id));
  for (let i = 0; i < state.occupancy.length; i++) if (gone.has(state.occupancy[i]!)) state.occupancy[i] = 0;
}

/** Who works in the café (null = nobody). */
export function setCafeWorker(state: SimState, id: number | null): ExpansionError | null {
  const a = state.expansions.annex;
  if (a.kind !== 'cafe') return 'invalid';
  if (id === null) {
    delete a.staffId;
    return null;
  }
  if (!state.staff.some((m) => m.id === id)) return 'invalid';
  a.staffId = id;
  return null;
}

export function upgradeAnnex(state: SimState): ExpansionError | null {
  const a = state.expansions.annex;
  if (a.kind !== 'cafe') return 'invalid';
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
