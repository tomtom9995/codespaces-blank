import { t } from '../i18n';
import { planGaps, planTables, workDays } from './shifts';
import { CUISINES } from './content';
import { ambienceScore } from './feedback';
import type { SimState } from './state';

export interface GoalDef {
  id: string;
  icon: string;
  title: string;
  check(state: SimState): boolean;
}

export const GOALS: readonly GoalDef[] = [
  { id: 'day1', icon: '🎉', title: t('Den ersten Tag überstehen'), check: (s) => s.reports.length >= 1 || s.day > 1 },
  { id: 'guests50', icon: '🍽️', title: t('50 Gäste bewirten'), check: (s) => s.stats.guestsServed >= 50 },
  {
    id: 'profit300',
    icon: '💰',
    title: t('300 € Gewinn an einem Tag'),
    check: (s) => s.reports.some((r) => r.profit >= 300),
  },
  {
    id: 'recipes3',
    icon: '📖',
    title: t('3 neue Rezepte lernen'),
    check: (s) => s.knownRecipes.length - CUISINES[s.setup.cuisine].recipes.filter((r) => r.learnCost === 0).length >= 3,
  },
  { id: 'ambience', icon: '✨', title: t('Ambiente auf 70 % bringen'), check: (s) => ambienceScore(s) >= 0.7 },
  { id: 'gourmet10', icon: '🎩', title: t('10 Feinschmecker begeistern'), check: (s) => s.stats.gourmetsDelighted >= 10 },
  { id: 'rating4', icon: '⭐', title: t('Bewertung 4,0 ★ erreichen'), check: (s) => s.rating >= 4 },
  { id: 'team6', icon: '👥', title: t('Team mit 6 Leuten'), check: (s) => s.staff.length >= 6 },
  { id: 'week', icon: '📅', title: t('Eine Woche durchhalten'), check: (s) => s.reports.length >= 7 || s.day > 7 },
  { id: 'cash10k', icon: '🏦', title: t('10.000 € in der Kasse'), check: (s) => s.cash >= 10000 },
  { id: 'level2', icon: '💬', title: t('Stufe „Geheimtipp“ erreichen'), check: (s) => s.career.level >= 2 },
  { id: 'regular5', icon: '❤️', title: t('Ein Stammgast mit voller Treue'), check: (s) => s.regulars.some((r) => r.loyalty >= 5) },
  { id: 'moved', icon: '🚚', title: t('In ein größeres Lokal umziehen'), check: (s) => s.story.flags.some((f) => f.startsWith('moved_')) },
  { id: 'delivery15', icon: '🛵', title: t('15 Lieferungen an einem Tag'), check: (s) => s.reports.some((r) => r.deliveryOrders >= 15) },
  { id: 'master', icon: '🎓', title: t('Jemand im Team besteht den Meisterkurs'), check: (s) => s.staff.some((m) => m.trainings.includes('meister')) },
  { id: 'clubNight', icon: '🪩', title: t('Die erste Club-Nacht im Keller'), check: (s) => s.reports.some((r) => r.clubGuests > 0) },
  {
    id: 'weekplan',
    icon: '🗓️',
    title: t('Wochenplan ohne Lücken – und jeder hat frei'),
    check: (s) => s.staff.length >= 4 && s.staff.every((m) => workDays(m) < 7) && planGaps(s, planTables(s)).length === 0,
  },
  { id: 'level4', icon: '🏛️', title: t('Stufe „Institution“ erreichen'), check: (s) => s.career.level >= 4 },
  { id: 'rating45', icon: '🏆', title: t('Bewertung 4,5 ★ erreichen'), check: (s) => s.rating >= 4.5 },
];

/** Marks newly reached goals and emits events. */
export function checkGoals(state: SimState): void {
  for (const g of GOALS) {
    if (state.goals.includes(g.id) || !g.check(state)) continue;
    state.goals.push(g.id);
    state.events.push({ type: 'goalReached', goal: g.title });
  }
}
