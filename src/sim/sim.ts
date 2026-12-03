import { trackHeat } from './heat';
import { checkDayEnd } from './economy';
import { checkGoals } from './goals';
import { checkDailies } from './dailies';
import { TICKS_PER_HOUR } from './calendar';
import { storyHourly } from './story';
import { stepGuests } from './guests';
import { stepDelivery } from './delivery';
import { reopenSkippedTasks, stepStaff } from './staff';
import type { SimState } from './state';

/** Advances the simulation by exactly one fixed tick (no-op outside of a running day). */
export function stepSim(state: SimState): void {
  if (state.phase !== 'running') return;
  // A story decision pauses the day until the player chooses.
  if (state.story.pending) return;
  state.tick += 1;
  state.dayTick += 1;
  if (state.dayTick % TICKS_PER_HOUR === 0) storyHourly(state);
  stepGuests(state);
  stepDelivery(state);
  stepStaff(state);
  trackHeat(state);
  reopenSkippedTasks(state);
  if (state.tick % 50 === 0) checkGoals(state);
  if (state.tick % 10 === 0) checkDailies(state);
  checkDayEnd(state);
}

export function runTicks(state: SimState, ticks: number): void {
  for (let i = 0; i < ticks; i++) stepSim(state);
}
