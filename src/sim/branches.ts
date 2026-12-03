import { t } from '../i18n';
/**
 * Branches: from career level 3 on you can open further restaurants in other
 * districts. You run one of them yourself (the active state); the others are
 * run by a branch manager – each night they play their day headlessly with
 * the same simple "bot" used for balancing. Switching makes a branch the
 * active restaurant; the old one becomes a branch. Money can be moved between
 * the company's restaurants.
 */
import { autoplay } from './autoplay';
import { LOCATIONS, type LocationId } from './content';
import { createNewGame } from './scenarios';
import type { SimState } from './state';
import { addStoryModifier } from './story';

export const BRANCH = {
  minLevel: 3,
  /** Paid once: fit-out, deposit, licence. */
  cost: 12000,
  /** Of which the new branch gets as starting cash. */
  startCash: 5000,
  /** Branch manager per day (only while you are not there yourself). */
  managerWage: 110,
  /** Branches besides the active restaurant. */
  max: 2,
} as const;

export type ManagerLevel = 'basic' | 'pro';

/** Branch managers: a solid one or an experienced one who draws more guests. */
export const MANAGERS: Record<ManagerLevel, { icon: string; name: string; wage: number; traffic: number; satisfaction: number; desc: string }> = {
  basic: { icon: '👔', name: t('Solide Leitung'), wage: BRANCH.managerWage, traffic: 1, satisfaction: 0, desc: t('Hält den Laden am Laufen.') },
  pro: { icon: '🎩', name: t('Erfahrene Leitung'), wage: 230, traffic: 1.1, satisfaction: 0.03, desc: t('+10 % Gäste, zufriedenere Gäste.') },
};

export function managerOf(b: Branch): ManagerLevel {
  return b.manager ?? 'basic';
}

/** The manager's effect lives as a permanent modifier in the branch's own state. */
function applyManager(sub: SimState, level: ManagerLevel | null): void {
  sub.story.modifiers = sub.story.modifiers.filter((m) => m.id !== 'manager');
  const m = level ? MANAGERS[level] : null;
  if (m && (m.traffic !== 1 || m.satisfaction !== 0))
    addStoryModifier(sub, { id: 'manager', label: m.name, icon: m.icon, traffic: m.traffic, satisfaction: m.satisfaction }, 99999);
}

export function setManager(state: SimState, id: number, level: ManagerLevel): BranchError | null {
  const b = state.branches.find((x) => x.id === id);
  if (!b) return 'branchUnknown';
  b.manager = level;
  applyManager(b.state, level);
  return null;
}

export interface Branch {
  id: number;
  name: string;
  location: LocationId;
  /** The branch's full game state (its own `branches` list stays empty). */
  state: SimState;
  /** Results of its last day (after the manager's wage). */
  lastProfit: number;
  lastServed: number;
  /** Who runs it (older saves: basic). */
  manager?: ManagerLevel;
}

export type BranchError = 'branchLevel' | 'branchMax' | 'branchPlace' | 'noCash' | 'branchUnknown' | 'branchClosed';

/** Districts still free for a new branch. */
export function freeLocations(state: SimState): LocationId[] {
  const used = new Set<LocationId>([state.setup.location, ...state.branches.map((b) => b.location)]);
  return (Object.keys(LOCATIONS) as LocationId[]).filter((l) => !used.has(l));
}

export function canOpenBranch(state: SimState, location: LocationId): BranchError | null {
  if (state.career.level < BRANCH.minLevel) return 'branchLevel';
  if (state.branches.length >= BRANCH.max) return 'branchMax';
  if (!freeLocations(state).includes(location)) return 'branchPlace';
  if (state.cash < BRANCH.cost) return 'noCash';
  return null;
}

export function openBranch(state: SimState, location: LocationId): BranchError | Branch {
  const err = canOpenBranch(state, location);
  if (err) return err;
  const name = `${state.setup.name} ${LOCATIONS[location].name}`;
  // Deterministic seed from the company's state.
  const seed = (state.seed * 31 + state.day * 977 + state.branches.length * 7919 + 1) >>> 0;
  const sub = createNewGame(seed, { ...state.setup, location, name });
  sub.cash = BRANCH.startCash;
  state.cash -= BRANCH.cost;
  state.dayStats.story -= BRANCH.cost;
  const id = Math.max(0, ...state.branches.map((b) => b.id), state.branchSeq ?? 0) + 1;
  state.branchSeq = id;
  const b: Branch = { id, name, location, state: sub, lastProfit: 0, lastServed: 0 };
  state.branches.push(b);
  state.story.log.unshift({ day: state.day, icon: '🏬', text: t('Neue Filiale eröffnet: {name}', { name }) });
  return b;
}

/** Each night: the managers run their branches for one day. Closed when bankrupt. */
export function runBranches(state: SimState): void {
  for (const b of [...state.branches]) {
    const wage = MANAGERS[managerOf(b)].wage;
    b.state.cash -= wage;
    const log = autoplay(b.state, 1).at(-1);
    b.lastProfit = (log?.profit ?? 0) - wage;
    b.lastServed = log?.served ?? 0;
    if (b.state.phase === 'gameOver') {
      state.branches = state.branches.filter((x) => x !== b);
      state.story.log.unshift({ day: state.day, icon: '🪦', text: t('Filiale {name} musste schließen', { name: b.name }) });
      state.events.push({ type: 'feedback', text: t('🪦 Filiale {name} ist pleite und schließt', { name: b.name }), good: false });
    }
  }
}

/** Moves money: positive = to the branch, negative = back to you. */
export function transfer(state: SimState, id: number, amount: number): BranchError | null {
  const b = state.branches.find((x) => x.id === id);
  if (!b) return 'branchUnknown';
  if (amount > 0 && state.cash < amount) return 'noCash';
  if (amount < 0 && b.state.cash < -amount) return 'noCash';
  state.cash -= amount;
  b.state.cash += amount;
  return null;
}

/**
 * Takes over a branch yourself: its state becomes the active one (in place, so
 * the caller's reference stays valid) and the current restaurant becomes a branch.
 */
export function switchBranch(state: SimState, id: number): BranchError | null {
  const b = state.branches.find((x) => x.id === id);
  if (!b) return 'branchUnknown';
  if (b.state.phase === 'gameOver') return 'branchClosed';
  const others = state.branches.filter((x) => x !== b);
  // The manager moves over to the restaurant you leave.
  const level = managerOf(b);
  applyManager(b.state, null);
  const old: SimState = { ...state, branches: [] };
  applyManager(old, level);
  const last = state.reports.at(-1);
  const back: Branch = {
    id: b.id,
    name: state.setup.name,
    location: state.setup.location,
    state: old,
    lastProfit: last?.profit ?? 0,
    lastServed: last?.served ?? 0,
    manager: level,
  };
  const seq = state.branchSeq;
  const target = state as unknown as Record<string, unknown>;
  for (const k of Object.keys(target)) delete target[k];
  Object.assign(state, b.state, { branches: [...others, back], branchSeq: seq });
  return null;
}

/** Cash of the whole company. */
export function companyCash(state: SimState): number {
  return state.cash + state.branches.reduce((a, b) => a + b.state.cash, 0);
}
