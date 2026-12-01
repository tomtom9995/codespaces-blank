import { stepGuests } from './guests';
import type { SimState } from './state';

/** Advances the simulation by exactly one fixed tick. */
export function stepSim(state: SimState): void {
  state.tick += 1;
  stepGuests(state);
}

export function runTicks(state: SimState, ticks: number): void {
  for (let i = 0; i < ticks; i++) stepSim(state);
}
