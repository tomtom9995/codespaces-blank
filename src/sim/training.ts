/**
 * Training pyramid for the staff: Basis → Fachkurs → Meisterkurs. Each tier
 * needs the one below. Higher tiers take the person out of the restaurant for
 * a day or two (they start the next morning), cost more and give more.
 */
import type { StaffRole } from './config';
import type { SimState, Staff } from './state';

export type Tier = 1 | 2 | 3;

export interface Course {
  id: string;
  tier: Tier;
  name: string;
  icon: string;
  cost: number;
  /** Days away (0 = evening course, done immediately). */
  days: number;
  /** Minimum skill (stars) to join. */
  minSkill: number;
  /** Minimum career level of the restaurant. */
  minLevel: number;
  effect: string;
}

const BASIS: Omit<Course, 'id'> = {
  tier: 1,
  name: 'Hygiene & Service-Grundlagen',
  icon: '🧱',
  cost: 150,
  days: 0,
  minSkill: 1,
  minLevel: 1,
  effect: 'Bessere Stimmung, bessere Hygiene bei Kontrollen',
};

const SPECIAL: Record<StaffRole, [string, string]> = {
  waiter: ['Weinkunde & Verkauf', 'Sommelier'],
  cook: ['Kochkurs regionale Küche', 'Küchenmeister'],
  host: ['Gastgeber-Seminar', "Maître d'"],
  bartender: ['Mixology', 'Bar-Chef'],
  delivery: ['Logistik & Online-Marketing', 'E-Commerce-Profi'],
};

/** The three courses of the pyramid for a role (bottom to top). */
export function coursesFor(role: StaffRole): Course[] {
  const [fach, meister] = SPECIAL[role];
  return [
    { ...BASIS, id: 'basis' },
    { id: 'fach', tier: 2, name: fach, icon: '🎯', cost: 450, days: 1, minSkill: 2, minLevel: 1, effect: '+1 Stern, 8 % schneller' },
    {
      id: 'meister',
      tier: 3,
      name: meister,
      icon: '👑',
      cost: 1200,
      days: 2,
      minSkill: 4,
      minLevel: 3,
      effect: role === 'cook' ? '+1 Stern, 15 % schneller, Gerichte deutlich besser' : '+1 Stern, 15 % schneller',
    },
  ];
}

export function hasCourse(s: Staff, id: string): boolean {
  return s.trainings.includes(id);
}

/** Away today (training started this morning or earlier). */
export function inTraining(s: Staff): boolean {
  return s.trainingDays > 0 && !s.trainingPending;
}

/** Why a course cannot be booked now (German), or null. */
export function courseBlocked(state: SimState, s: Staff, c: Course): string | null {
  if (hasCourse(s, c.id)) return 'Abgeschlossen';
  if (s.trainingDays > 0) return 'Gerade auf Schulung';
  const below = coursesFor(s.role).find((x) => x.tier === c.tier - 1);
  if (below && !hasCourse(s, below.id)) return `Erst „${below.name}“`;
  if (s.skill < c.minSkill) return `Ab ${c.minSkill} Sternen`;
  if (state.career.level < c.minLevel) return `Restaurant ab Stufe ${c.minLevel}`;
  if (state.cash < c.cost) return 'Zu wenig Geld';
  return null;
}

export type TrainingError = 'notFound' | 'invalid' | 'noCash';

export function bookCourse(state: SimState, staffId: number, courseId: string): true | TrainingError {
  const s = state.staff.find((m) => m.id === staffId);
  if (!s) return 'notFound';
  const c = coursesFor(s.role).find((x) => x.id === courseId);
  if (!c) return 'notFound';
  const why = courseBlocked(state, s, c);
  if (why === 'Zu wenig Geld') return 'noCash';
  if (why) return 'invalid';
  state.cash -= c.cost;
  state.dayStats.training += c.cost;
  if (c.days === 0) complete(state, s, c);
  else {
    s.trainingCourse = c.id;
    s.trainingDays = c.days;
    s.trainingPending = true;
  }
  return true;
}

function complete(state: SimState, s: Staff, c: Course): void {
  s.trainings.push(c.id);
  s.trainingCourse = null;
  s.trainingDays = 0;
  s.trainingPending = false;
  if (c.tier === 1) s.morale = Math.min(1, s.morale + 0.1);
  else {
    s.skill = Math.min(5, s.skill + 1);
    s.xp = 0;
    s.morale = Math.min(1, s.morale + 0.05);
  }
  state.events.push({ type: 'trainingDone', name: s.name, course: c.name });
}

/** Next morning: booked courses begin. */
export function startTrainings(state: SimState): void {
  for (const s of state.staff) if (s.trainingPending) s.trainingPending = false;
}

/** End of day: one training day less; finished courses take effect. */
export function advanceTrainings(state: SimState): void {
  for (const s of state.staff) {
    if (!inTraining(s)) continue;
    s.trainingDays -= 1;
    if (s.trainingDays > 0) continue;
    const c = coursesFor(s.role).find((x) => x.id === s.trainingCourse);
    if (c) complete(state, s, c);
  }
}

/** Work speed multiplier from courses (lower = faster). */
export function trainingSpeed(s: Staff): number {
  return hasCourse(s, 'meister') ? 0.85 : hasCourse(s, 'fach') ? 0.92 : 1;
}

/** Extra dish quality from a master cook. */
export function trainingQuality(s: Staff): number {
  return s.role === 'cook' && hasCourse(s, 'meister') ? 0.08 : s.role === 'cook' && hasCourse(s, 'fach') ? 0.03 : 0;
}

/** Share of staff with the basic hygiene course (0..1). */
export function hygieneTrained(state: SimState): number {
  return state.staff.length ? state.staff.filter((m) => hasCourse(m, 'basis')).length / state.staff.length : 0;
}
