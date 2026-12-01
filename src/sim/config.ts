import { TICKS_PER_SECOND } from './clock';

/** Tunable gameplay constants (all durations in ticks). */
export const CONFIG = {
  gridWidth: 12,
  gridDepth: 16,
  startCash: 5000,
  /** Fraction of the purchase price refunded when selling. */
  sellRefund: 0.5,
  /** Cells per tick (2 cells per second). */
  walkSpeed: 2 / TICKS_PER_SECOND,
  /** Average group arrivals per minute of game time. */
  arrivalsPerMinute: 2,
  /** Max groups waiting at the entrance before new arrivals turn away. */
  maxWaitingGroups: 4,
  patienceTicks: 45 * TICKS_PER_SECOND,
  /** Placeholder stay time until the service loop (M3) exists. */
  diningMinTicks: 20 * TICKS_PER_SECOND,
  diningMaxTicks: 35 * TICKS_PER_SECOND,
  /** Relative weights for group sizes 1..4. */
  groupSizeWeights: [3, 4, 2, 1] as const,
} as const;
