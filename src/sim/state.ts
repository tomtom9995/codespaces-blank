import { createRng, type RngState } from './rng';

export const GRID_WIDTH = 12;
export const GRID_DEPTH = 16;

/**
 * Complete simulation state. Must stay JSON-serialisable (no classes,
 * no Maps, no functions) so it can be saved and restored verbatim.
 */
export interface SimState {
  version: 1;
  seed: number;
  tick: number;
  rng: RngState;
  grid: { width: number; depth: number };
}

export function createSimState(seed: number): SimState {
  return {
    version: 1,
    seed,
    tick: 0,
    rng: createRng(seed),
    grid: { width: GRID_WIDTH, depth: GRID_DEPTH },
  };
}

/** Advances the simulation by exactly one fixed tick. */
export function stepSim(state: SimState): void {
  state.tick += 1;
}

export function serialize(state: SimState): string {
  return JSON.stringify(state);
}

export function deserialize(json: string): SimState {
  const parsed = JSON.parse(json) as SimState;
  if (parsed.version !== 1) throw new Error(`Unsupported save version: ${String(parsed.version)}`);
  return parsed;
}
