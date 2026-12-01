import { checkDayEnd } from './economy';
import { stepGuests } from './guests';
import { reopenSkippedTasks, stepStaff } from './staff';
import type { SimState } from './state';

/** Advances the simulation by exactly one fixed tick (no-op outside of a running day). */
export function stepSim(state: SimState): void {
  if (state.phase !== 'running') return;
  state.tick += 1;
  state.dayTick += 1;
  stepGuests(state);
  stepStaff(state);
  reopenSkippedTasks(state);
  checkDayEnd(state);
}

export function runTicks(state: SimState, ticks: number): void {
  for (let i = 0; i < ticks; i++) stepSim(state);
}
