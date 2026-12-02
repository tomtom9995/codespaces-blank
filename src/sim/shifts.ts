/**
 * Shifts and sick days. Staff work the full day, an early or a late shift
 * (half shifts cost 60 % of the wage – good for covering the lunch or dinner
 * rush). Every morning someone may call in sick (more likely when unhappy).
 */
import { hourOfDay } from './calendar';
import { nextFloat } from './rng';
import type { SimState, Staff } from './state';
import { inTraining } from './training';

export type Shift = 'full' | 'early' | 'late';

export const SHIFT_INFO: Record<Shift, { label: string; icon: string; wage: number }> = {
  full: { label: 'Ganzer Tag', icon: '🕘', wage: 1 },
  early: { label: 'Frühschicht', icon: '🌅', wage: 0.6 },
  late: { label: 'Spätschicht', icon: '🌙', wage: 0.6 },
};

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
  if (s.sick || inTraining(s) || s.offDay === state.day) return false;
  // Working in the café next door today.
  const a = state.expansions.annex;
  if (a.kind === 'cafe' && a.staffId === s.id) return false;
  const [from, to] = shiftHours(state, s.shift ?? 'full');
  const h = hourOfDay(state);
  return h >= from && h < to;
}

export function setShift(state: SimState, id: number, shift: Shift): boolean {
  const s = state.staff.find((m) => m.id === id);
  if (!s) return false;
  s.shift = shift;
  return true;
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
      state.story.log.unshift({ day: state.day, icon: '🤒', text: `${s.name} hat sich krankgemeldet` });
    }
  }
}
