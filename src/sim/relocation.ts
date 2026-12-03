import { t } from '../i18n';
/**
 * Moving: from the small starter shop to a bigger place. Two offers – a
 * medium vaulted restaurant in the old town or a big warehouse at the harbour
 * with a courtyard. Staff, menu, money, loans, deals and career come along;
 * kitchen and tables are set up again in the new place, decor is sold.
 */
import { CATALOG, type ObjectType } from './catalog';
import { placeFixtures } from './fixtures';
import { furnishOutdoor } from './outdoor';
import type { LocationId } from './content';
import type { SimState } from './state';
import { placeObject, placeSet } from './world';

export type MoveId = 'city' | 'harbor';

export interface MoveOffer {
  id: MoveId;
  icon: string;
  title: string;
  location: LocationId;
  text: string;
  /** Deposit, transfer fee and moving costs. */
  cost: number;
  /** Courtyard (beer garden, first stage) comes with it. */
  garden: boolean;
}

export const MOVES: Record<MoveId, MoveOffer> = {
  city: {
    id: 'city',
    icon: '🏛️',
    title: t('Gewölbe am Marktplatz'),
    location: 'altstadt',
    text: t('Mittelgroß, mitten in der Altstadt: Touristen, Feinschmecker, Stadtfeste. Höhere Miete, gehobenes Publikum.'),
    cost: 6000,
    garden: false,
  },
  harbor: {
    id: 'harbor',
    icon: '⚓',
    title: t('Alte Lagerhalle am Hafen'),
    location: 'hafen',
    text: t('Groß, mit Säulen und eigenem Hof (Biergarten inklusive): Hafenarbeiter, Kreuzfahrtgäste, Fischmarkt. Viel Platz, viel Miete.'),
    cost: 10000,
    garden: true,
  },
};

export const MOVE_LEVEL = 3;

/** Why moving is not possible right now (text for the player), or null. */
export function moveBlocked(state: SimState, id: MoveId): string | null {
  if (state.premises !== 'small') return t('Schon umgezogen');
  if (state.career.level < MOVE_LEVEL) return t('Ab Stufe {mOVE_LEVEL} (Stadtgespräch)', { mOVE_LEVEL: MOVE_LEVEL });
  if (state.cash < MOVES[id].cost) return t('Zu wenig Geld – Kredit?');
  return null;
}

export type MoveError = 'invalid' | 'noCash' | 'levelLocked';

function moveError(state: SimState, id: MoveId): MoveError | null {
  if (state.premises !== 'small') return 'invalid';
  if (state.career.level < MOVE_LEVEL) return 'levelLocked';
  if (state.cash < MOVES[id].cost) return 'noCash';
  return null;
}

/** Plan the move for tonight (or cancel with null). It happens before the next day starts. */
export function planMove(state: SimState, id: MoveId | null): true | MoveError {
  if (id === null) {
    state.plannedMove = null;
    return true;
  }
  const err = moveError(state, id);
  if (err) return err;
  state.plannedMove = id;
  return true;
}

/** Overnight, before the next day: carry out a planned move if still possible. */
export function runPlannedMove(state: SimState): void {
  const id = state.plannedMove;
  if (!id) return;
  state.plannedMove = null;
  if (moveRestaurant(state, id) !== true) {
    state.story.log.unshift({ day: state.day, icon: '🚚', text: t('Umzug abgesagt – nicht genug Geld') });
  }
}

export function moveRestaurant(state: SimState, id: MoveId): true | MoveError {
  const err = moveError(state, id);
  if (err) return err;
  const offer = MOVES[id];
  // What comes along: number of stoves/counters/tables and unlocked fixtures.
  const count = (t: ObjectType) => state.objects.filter((o) => o.type === t && !o.locked && !o.auto).length;
  const stoves = Math.max(1, count('stove'));
  const counters = Math.max(1, count('counter'));
  const t4 = count('table4');
  const t2 = count('table2');
  const unlocked = new Set(state.objects.filter((o) => o.locked === false && ['bar', 'fountain', 'aquarium', 'shelf'].includes(o.type)).map((o) => o.type));
  // Decor is sold (half price); the building's extras stay behind.
  let refund = 0;
  for (const o of state.objects) if (!o.auto && ['plant', 'lamp', 'parasol', 'heater'].includes(o.type)) refund += Math.floor(CATALOG[o.type].cost * 0.5);

  state.cash -= offer.cost;
  state.objects = [];
  state.occupancy.fill(0);
  state.dirtyTables = [];
  state.tasks = [];
  state.orders = [];
  state.reservations = [];
  state.setup.location = offer.location;
  state.layout = offer.location;
  state.premises = 'full';
  const e = state.expansions;
  e.terrace = { level: 0, permitUntil: 0 };
  e.garden = { level: offer.garden ? 1 : 0 };
  e.annex = { kind: null, level: 0 };
  e.cellar = { ...e.cellar, dug: false, club: false, level: 1 };

  // Set up again (free – the movers bring the old furniture).
  const cash = state.cash;
  state.cash = Number.MAX_SAFE_INTEGER;
  const career = state.career.level;
  state.career.level = 4; // no table limit while re-furnishing what you owned
  let x = 0;
  for (let i = 0; i < stoves && x < 11; ) if (placeObject(state, 'stove', x, 0).ok) i++, (x += 2);
  else x++;
  for (let i = 0; i < counters && x < 11; ) if (placeObject(state, 'counter', x, 0).ok) i++, (x += 2);
  else x++;
  const want: ('set4' | 'set2')[] = [...Array<'set4'>(t4).fill('set4'), ...Array<'set2'>(t2).fill('set2')];
  outer: for (let z = 3; z < 13 && want.length; z += 3)
    for (let cx = 1; cx < 11 && want.length; cx += 3) {
      for (const dz of [0, 1]) {
        if (placeSet(state, want[0]!, cx, z + dz, 0).ok) {
          want.shift();
          continue outer;
        }
      }
    }
  // Tables that did not fit are sold too.
  refund += want.reduce((a, s) => a + Math.floor((s === 'set4' ? CATALOG.table4.cost + 4 * CATALOG.chair.cost : CATALOG.table2.cost + 2 * CATALOG.chair.cost) * 0.5), 0);
  placeFixtures(state);
  for (const o of state.objects) if (o.locked && unlocked.has(o.type)) o.locked = false;
  furnishOutdoor(state, 'garden');
  state.career.level = career;
  state.cash = cash + refund;

  // New neighbourhood: part of the reputation has to be earned again.
  state.story.reputation = Math.round(state.story.reputation * 0.8);
  state.story.flags.push(`moved_${offer.location}`);
  state.story.log.unshift({ day: state.day, icon: '🚚', text: t('Umzug: {title}', { title: offer.title }) });
  state.events.push({ type: 'moved', title: offer.title });
  return true;
}
