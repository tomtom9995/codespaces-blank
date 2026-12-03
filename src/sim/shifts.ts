import { t } from '../i18n';
/**
 * Shifts and sick days. Staff work the full day, an early or a late shift
 * (half shifts cost 60 % of the wage – good for covering the lunch or dinner
 * rush). Every morning someone may call in sick (more likely when unhappy).
 */
import { demandAt, hourOfDay, WEEKDAY_TRAFFIC, weekdayIndex } from './calendar';
import type { StaffRole } from './config';
import { nextFloat } from './rng';
import type { SimState, Staff } from './state';
import { inTraining } from './training';
import { computeSeating } from './world';

export type Shift = 'full' | 'early' | 'late';

export const SHIFT_INFO: Record<Shift, { label: string; icon: string; wage: number }> = {
  full: { label: t('Ganzer Tag'), icon: '🕘', wage: 1 },
  early: { label: t('Frühschicht'), icon: '🌅', wage: 0.6 },
  late: { label: t('Spätschicht'), icon: '🌙', wage: 0.6 },
};

/** One cell of the weekly plan. */
export type DayPlan = Shift | 'off';
export const OFF_INFO = { label: t('Frei'), icon: '🏠', wage: 0 } as const;
export function planInfo(p: DayPlan): { label: string; icon: string; wage: number } {
  return p === 'off' ? OFF_INFO : SHIFT_INFO[p];
}
/** Tap order of a plan cell. */
export const PLAN_CYCLE: readonly DayPlan[] = ['full', 'early', 'late', 'off'];

/** The shift on weekday `wd` (0 = Mo). */
export function planFor(s: Staff, wd: number): DayPlan {
  return s.week?.[wd] ?? s.shift ?? 'full';
}

/** Today's shift from the weekly plan. */
export function todayPlan(state: SimState, s: Staff): DayPlan {
  return planFor(s, weekdayIndex(state));
}

/** Works today at all (plan, sick note, granted day off, course, café). */
export function worksToday(state: SimState, s: Staff): boolean {
  if (s.sick || inTraining(s) || s.offDay === state.day || todayPlan(state, s) === 'off') return false;
  const a = state.expansions.annex;
  return !(a.kind === 'cafe' && a.staffId === s.id);
}

/** Working hours of a shift today. */
export function shiftHours(state: SimState, shift: Shift): [number, number] {
  const { open, close } = state.hours;
  const mid = (open + close) / 2;
  if (shift === 'early') return [open, mid + 1];
  if (shift === 'late') return [mid - 1, close + 2];
  return [open, close + 2];
}

/** In the restaurant right now: on shift, not sick, not on a course. */
export function onDuty(state: SimState, s: Staff): boolean {
  if (!worksToday(state, s)) return false;
  const plan = todayPlan(state, s);
  if (plan === 'off') return false;
  const [from, to] = shiftHours(state, plan);
  const h = hourOfDay(state);
  return h >= from && h < to;
}

/** Same shift on every day of the week. */
export function setShift(state: SimState, id: number, shift: Shift): boolean {
  const s = state.staff.find((m) => m.id === id);
  if (!s) return false;
  s.shift = shift;
  delete s.week;
  return true;
}

/** One cell of the weekly plan. */
export function setPlanDay(state: SimState, id: number, weekday: number, plan: DayPlan): boolean {
  const s = state.staff.find((m) => m.id === id);
  if (!s || weekday < 0 || weekday > 6 || !PLAN_CYCLE.includes(plan)) return false;
  const week = s.week ?? Array.from({ length: 7 }, () => s.shift ?? 'full');
  week[weekday] = plan;
  s.week = week;
  return true;
}

// ------------------------------------------------------------------ demand
/** Half of the opening hours a shift covers. */
export type Half = 'early' | 'late';
export const HALF_TEXT: Record<Half, string> = { early: t('früh'), late: t('spät') };

function covers(plan: DayPlan, half: Half): boolean {
  return plan === 'full' || plan === half;
}

/** Roles the plan checks (the others are nice to have). */
export const PLAN_ROLES = ['waiter', 'cook'] as const;
type PlanRole = (typeof PLAN_ROLES)[number];
/** Tables one person handles at the peak. */
// Measured with the bot (12 games, 25 days): at 4/5 the suggested plan loses
// no more guests than everyone working every day, and saves wages.
const PER_PERSON: Record<PlanRole, number> = { waiter: 4, cook: 5 };

/** Peak demand of a half day on weekday `wd` (hour curve × weekday). */
function peak(state: SimState, wd: number, half: Half): number {
  const { open, close } = state.hours;
  const mid = (open + close) / 2;
  const [a, b] = half === 'early' ? [open, mid] : [mid, close];
  let p = 0;
  for (let h = Math.floor(a); h < b; h++) p = Math.max(p, demandAt(h));
  return p * (WEEKDAY_TRAFFIC[wd] ?? 1);
}

/** Tables the plan staffs for: all seating, including outside. */
export function planTables(state: SimState): number {
  return computeSeating(state).length;
}

/** People of a role needed on weekday `wd` in that half (for `tables` tables). */
export function staffNeed(state: SimState, role: PlanRole, wd: number, half: Half, tables: number): number {
  return Math.max(1, Math.ceil((tables * peak(state, wd, half)) / PER_PERSON[role] - 0.15));
}

export function planCoverage(state: SimState, role: StaffRole, wd: number, half: Half): number {
  const a = state.expansions.annex;
  return state.staff.filter((m) => m.role === role && !(a.kind === 'cafe' && a.staffId === m.id) && covers(planFor(m, wd), half)).length;
}

export interface PlanGap {
  weekday: number;
  half: Half;
  role: PlanRole;
  have: number;
  need: number;
}

/** Where the plan has fewer people than the expected rush needs. */
export function planGaps(state: SimState, tables: number): PlanGap[] {
  const out: PlanGap[] = [];
  for (let wd = 0; wd < 7; wd++)
    for (const half of ['early', 'late'] as const)
      for (const role of PLAN_ROLES) {
        const need = staffNeed(state, role, wd, half, tables);
        const have = planCoverage(state, role, wd, half);
        if (have < need) out.push({ weekday: wd, half, role, have, need });
      }
  return out;
}

/** Days in a row without a day off before the mood suffers. */
export const MAX_STREAK = 10;
/** Working days per week in the plan. */
export function workDays(s: Staff): number {
  let n = 0;
  for (let wd = 0; wd < 7; wd++) if (planFor(s, wd) !== 'off') n++;
  return n;
}

/**
 * Suggests a plan: everybody gets up to two days off on the quietest days
 * where the rest of the team still covers the rush; spare people on a day
 * work the cheaper late shift. Returns the ids of those who could not get a day off.
 */
export function suggestPlan(state: SimState, tables: number): number[] {
  const a = state.expansions.annex;
  const team = state.staff.filter((m) => !(a.kind === 'cafe' && a.staffId === m.id));
  for (const m of team) m.week = Array.from({ length: 7 }, (): DayPlan => 'full');
  const quiet = [0, 1, 2, 3, 4, 5, 6].sort((x, y) => (WEEKDAY_TRAFFIC[x] ?? 1) - (WEEKDAY_TRAFFIC[y] ?? 1) || x - y);
  const need = (role: StaffRole, wd: number, half: Half) => ((PLAN_ROLES as readonly string[]).includes(role) ? staffNeed(state, role as PlanRole, wd, half, tables) : 0);
  const offCount = (role: StaffRole, wd: number) => team.filter((m) => m.role === role && m.week?.[wd] === 'off').length;
  const noRest: number[] = [];
  for (let round = 0; round < 2; round++) {
    for (const m of team) {
      const week = m.week!;
      // Spread days off: prefer days where nobody of the same role is off yet.
      const pick = quiet
        .filter((wd) => week[wd] !== 'off')
        .filter((wd) => (['early', 'late'] as const).every((h) => planCoverage(state, m.role, wd, h) - 1 >= need(m.role, wd, h)))
        .sort((x, y) => offCount(m.role, x) - offCount(m.role, y))[0];
      if (pick === undefined) {
        if (round === 0) noRest.push(m.id);
        continue;
      }
      week[pick] = 'off';
    }
  }
  // Spare people on a day: one of them works the cheaper late shift.
  for (let wd = 0; wd < 7; wd++) {
    for (const role of PLAN_ROLES) {
      const spare = team.filter((m) => m.role === role && m.week![wd] === 'full');
      if (spare.length === 0) continue;
      if (planCoverage(state, role, wd, 'early') - 1 >= need(role, wd, 'early')) spare[spare.length - 1]!.week![wd] = 'late';
    }
  }
  return noRest;
}

/** Morning: sick notes (about 3 % per person, more when unhappy). */
export function morningSickCalls(state: SimState): void {
  for (const s of state.staff) {
    s.sick = false;
    if (inTraining(s)) continue;
    const p = 0.015 + Math.max(0, 0.5 - s.morale) * 0.08;
    if (nextFloat(state.rng) < p) {
      s.sick = true;
      state.events.push({ type: 'staffSick', name: s.name });
      state.story.log.unshift({ day: state.day, icon: '🤒', text: t('{name} hat sich krankgemeldet', { name: s.name }) });
    }
  }
}
