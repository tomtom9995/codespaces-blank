import { euro, t } from '../i18n';
/**
 * Career levels: start small, grow step by step. Each level has a table limit,
 * unlocks some expansions and names three clear goals for the next level.
 * This slows down early over-expansion and always shows what to do next.
 */
import { dailyMarketing, dailyRent, dailyWages } from './economy';
import { outstanding } from './bank';
import { MAIN_D, MAIN_W, type SimState } from './state';

export type Feature = 'terrace' | 'annex' | 'garden' | 'cellar' | 'club' | 'bigLoan';

export interface CareerGoal {
  id: string;
  label: string;
  value(state: SimState): number;
  target: number;
  format(v: number): string;
}

export interface CareerLevel {
  level: number;
  icon: string;
  name: string;
  /** Short description of what the restaurant is at this level. */
  blurb: string;
  /** Tables allowed (Infinity = no limit). */
  maxTables: number;
  /** Unlocked from this level on. */
  unlocks: Feature[];
  /** Goals to reach the NEXT level (empty on the last level). */
  goals: CareerGoal[];
}


const stars = (v: number) => `${v.toFixed(1).replace('.', ',')} ★`;
const count = (v: number) => Math.round(v).toLocaleString('de-DE');

const rating = (target: number): CareerGoal => ({ id: `rating${target}`, label: t('Bewertung {target}', { target: stars(target) }), value: (s) => s.rating, target, format: stars });
const served = (target: number): CareerGoal => ({ id: `served${target}`, label: t('{target} Gäste bewirtet', { target: count(target) }), value: (s) => s.stats.guestsServed, target, format: count });
const profit = (target: number): CareerGoal => ({ id: `profit${target}`, label: t('{target} Gewinn seit Eröffnung', { target: euro(target) }), value: (s) => s.totals.profit, target, format: euro });

export const LEVELS: readonly CareerLevel[] = [
  {
    level: 1,
    icon: '🌱',
    name: t('Neueröffnung'),
    blurb: t('Ein kleines Lokal. Wenige Tische, jeder Gast zählt.'),
    maxTables: 5,
    unlocks: [],
    goals: [rating(3.3), served(150), profit(1000)],
  },
  {
    level: 2,
    icon: '💬',
    name: t('Geheimtipp'),
    blurb: t('Die Leute reden über dich. Mehr Tische, Terrasse und der Laden nebenan.'),
    maxTables: 8,
    unlocks: ['terrace', 'annex'],
    goals: [rating(3.5), served(400), profit(2000)],
  },
  {
    level: 3,
    icon: '🔥',
    name: t('Stadtgespräch'),
    blurb: t('Abends ist es voll. Biergarten, Keller und größere Kredite.'),
    maxTables: 12,
    unlocks: ['garden', 'cellar', 'bigLoan'],
    goals: [rating(3.9), served(1500), profit(8000)],
  },
  {
    level: 4,
    icon: '🏆',
    name: t('Institution'),
    blurb: t('Eine feste Größe in der Stadt. Keller-Club, keine Grenzen.'),
    maxTables: Infinity,
    unlocks: ['club'],
    goals: [],
  },
];

export const FEATURE_NAMES: Record<Feature, string> = {
  terrace: t('Terrasse'),
  annex: t('Ladenlokal nebenan'),
  garden: t('Biergarten'),
  cellar: t('Keller'),
  club: t('Keller-Club'),
  bigLoan: t('Großkredit'),
};

export function levelInfo(state: SimState): CareerLevel {
  return LEVELS[Math.min(LEVELS.length, Math.max(1, state.career.level)) - 1]!;
}

export function unlockLevel(feature: Feature): number {
  return LEVELS.find((l) => l.unlocks.includes(feature))?.level ?? 1;
}

export function isUnlocked(state: SimState, feature: Feature): boolean {
  return state.career.level >= unlockLevel(feature);
}

/** Tables inside (terrace and garden seats come with their stage and do not count). */
export function tableCount(state: SimState): number {
  return state.objects.filter((o) => (o.type === 'table2' || o.type === 'table4') && !o.auto && o.x < MAIN_W && o.z < MAIN_D).length;
}

/** Progress 0..1 per goal of the current level. */
export function goalProgress(state: SimState): { goal: CareerGoal; value: number; done: boolean; share: number }[] {
  return levelInfo(state).goals.map((goal) => {
    const value = goal.value(state);
    return { goal, value, done: value >= goal.target, share: Math.max(0, Math.min(1, value / goal.target)) };
  });
}

/** What is still missing for the next level, e.g. "noch 0,3 ★ · 80 Gäste" ('' on the last level). */
export function remainingPath(state: SimState): string {
  const open = goalProgress(state).filter((g) => !g.done);
  if (open.length === 0) return '';
  return t('noch {rest}', { rest: open.map((g) => (g.goal.id.startsWith('served') ? t('{value} Gäste', { value: g.goal.format(g.goal.target - g.value) }) : g.goal.id.startsWith('profit') ? t('{value} Gewinn', { value: g.goal.format(g.goal.target - g.value) }) : g.goal.format(g.goal.target - g.value))).join(' · ') });
}

/** How to get to a level: "Stufe 2 (noch 0,3 ★ · 80 Gäste)" or with a hint that it is further away. */
export function pathToLevel(state: SimState, level: number): string {
  const cur = state.career.level;
  if (level <= cur) return '';
  const name = t('Stufe {level} ({n})', { level, n: LEVELS[level - 1]?.name ?? '' });
  const rest = remainingPath(state);
  return level === cur + 1 ? `${name} – ${rest}` : t('{name}, erst Stufe {n} – {rest}', { name, n: cur + 1, rest });
}

/** At the end of a day: all goals met → next level. */
export function checkCareer(state: SimState): void {
  const info = levelInfo(state);
  if (info.goals.length === 0) return;
  if (!goalProgress(state).every((g) => g.done)) return;
  state.career.level += 1;
  state.career.history.push({ level: state.career.level, day: state.day });
  const next = levelInfo(state);
  state.events.push({ type: 'levelUp', level: next.level, name: next.name });
  state.story.log.unshift({ day: state.day, icon: next.icon, text: t('Neue Stufe: {name}', { name: next.name }) });
}

/** A fitting level for an existing restaurant (old saves, demo): nothing built gets taken away. */
export function levelFor(state: SimState): number {
  const e = state.expansions;
  let lvl = 1;
  const tables = tableCount(state);
  if (tables > 5 || e.terrace.level > 0 || e.annex.kind) lvl = 2;
  if (tables > 8 || e.garden.level > 0 || e.cellar.dug) lvl = 3;
  if (tables > 12 || e.cellar.club) lvl = 4;
  return lvl;
}

/** Daily fixed costs (what you pay even with no guests) and the break-even point. */
export function fixedCosts(state: SimState): { label: string; amount: number }[] {
  const out = [
    { label: t('Löhne'), amount: dailyWages(state) },
    { label: t('Miete'), amount: dailyRent(state) },
    { label: t('Werbung'), amount: dailyMarketing(state) },
  ];
  const loans = state.loans.reduce((a, l) => a + l.payment, 0);
  if (loans > 0) out.push({ label: t('Kreditraten (Rest {state})', { state: euro(outstanding(state)) }), amount: Math.round(loans) });
  return out.filter((x) => x.amount > 0);
}

/** Guests per day needed to cover the fixed costs (from recent margin per guest). */
export function breakEvenGuests(state: SimState): number | null {
  const r = state.reports.slice(-7);
  const guests = r.reduce((a, x) => a + x.served, 0);
  if (guests === 0) return null;
  const margin = r.reduce((a, x) => a + x.revenue - x.foodCost, 0) / guests;
  if (margin <= 0) return null;
  const fixed = fixedCosts(state).reduce((a, x) => a + x.amount, 0);
  return Math.ceil(fixed / margin);
}
