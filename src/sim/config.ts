import { TICKS_PER_SECOND } from './clock';

const S = TICKS_PER_SECOND;

/** Tunable gameplay constants (durations in ticks, money in euros). */
export const CONFIG = {
  gridWidth: 12,
  gridDepth: 16,
  /** Fraction of the purchase price refunded when selling. */
  sellRefund: 0.5,
  /** Tip jar on levels 1–2 (P6a): € per served guest on a day with this average satisfaction. */
  tipJarPerGuest: 2,
  tipJarMinSatisfaction: 0.7,
  /** Cells per tick. */
  guestSpeed: 2 / S,
  staffSpeed: 2.6 / S,

  // --- Day cycle ---
  /** One day ≈ 4 minutes at 1×. */
  dayTicks: 240 * S,
  /** Doors close for new guests at this fraction of the day. */
  closingFraction: 0.8,
  /** Extra time after the day ends for remaining guests before they are sent home. */
  overtimeTicks: 30 * S,
  /** In-game clock: 11:00 to 23:00. */
  openHour: 11,
  closeHour: 23,
  /** Fair daily wage = base + perSkill × skill. */
  wages: {
    waiter: { base: 22, perSkill: 7 },
    cook: { base: 26, perSkill: 9 },
    host: { base: 20, perSkill: 5 },
    bartender: { base: 20, perSkill: 6 },
    delivery: { base: 24, perSkill: 7 },
  } as const,
  maxStaffPerRole: 6,
  /** Consecutive loss days that end the game. */
  lossDaysForGameOver: 3,

  // --- Guests ---
  /** Group arrivals per minute at rating 3 ★. */
  baseArrivalsPerMinute: 4.5,
  maxWaitingGroups: 5,
  patience: {
    waiting: 45 * S,
    ordering: 40 * S,
    waitingFood: 100 * S,
    paying: 40 * S,
  } as const,
  eatMinTicks: 15 * S,
  eatMaxTicks: 25 * S,
  /** Relative weights for group sizes 1..4. */
  groupSizeWeights: [3, 4, 2, 1] as const,
  startRating: 3,

  // --- Staff work durations ---
  takeOrderTicks: 2 * S,
  pickupTicks: Math.round(0.5 * S),
  serveTicks: 1 * S,
  collectTicks: Math.round(1.5 * S),
  cleanTicks: 2 * S,
  /** A break: about half an hour of game time, lifts the mood. */
  breakTicks: 10 * S,
  breakMorale: 0.08,
  /** Bar: a waiting group orders a round every … ticks (price and cost per person). */
  barDrinkEvery: 20 * S,
  barDrinkPrice: 4,
  barDrinkCost: 1,
} as const;

export type StaffRole = keyof typeof CONFIG.wages;
