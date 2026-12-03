import { t } from '../i18n';
import { onDuty } from './shifts';
/**
 * Delivery via a platform ("FoodFlitzer", a stand-in for the real apps):
 * sign up (from career level 2), hire a delivery manager, and orders come in
 * during opening hours. They are cooked by your own kitchen – competing with
 * the guests in the room – and picked up by the platform's riders.
 * The platform keeps a commission; packaging costs extra; slow orders hurt
 * the rating.
 */
import { TICKS_PER_HOUR, demandAt, hourOfDay, lastAdmissionTick } from './calendar';
import { recipeOf } from './menu';
import { orderable } from './seasonal';
import { nextFloat, nextInt } from './rng';
import type { Order, SimState } from './state';
import { createTask } from './tasks';

export const DELIVERY = {
  platform: t('FoodFlitzer'),
  /** Share of the order value the platform keeps. */
  commission: 0.3,
  /** Packaging per dish. */
  packaging: 0.6,
  /** Fixed platform fee per day while signed up. */
  dailyFee: 15,
  /** Career level needed. */
  level: 2,
  /** Orders per hour at full demand, rating 3.5, average manager. */
  baseRate: 4,
  /** Late after this many ticks (≈ 75 game minutes). */
  lateAfter: Math.round(TICKS_PER_HOUR * 1.25),
} as const;

export interface DeliveryState {
  signed: boolean;
  /** Paused by the player (no new orders, no daily fee). */
  paused: boolean;
}

export function createDelivery(): DeliveryState {
  return { signed: false, paused: false };
}

export function deliveryManager(state: SimState) {
  return state.staff.find((m) => m.role === 'delivery' && m.morale > 0.15 && m.breakTicks === 0 && onDuty(state, m)) ?? null;
}

export function deliveryRunning(state: SimState): boolean {
  return state.delivery.signed && !state.delivery.paused && deliveryManager(state) !== null;
}

export type DeliveryError = 'levelLocked' | 'invalid';

export function signDelivery(state: SimState): true | DeliveryError {
  if (state.career.level < DELIVERY.level) return 'levelLocked';
  if (state.delivery.signed) return 'invalid';
  state.delivery.signed = true;
  state.delivery.paused = false;
  return true;
}

export function setDeliveryPaused(state: SimState, paused: boolean): true | DeliveryError {
  if (!state.delivery.signed) return 'invalid';
  state.delivery.paused = paused;
  return true;
}

/** Cancel the platform contract (no penalty, but the manager has nothing to do). */
export function cancelDelivery(state: SimState): true | DeliveryError {
  if (!state.delivery.signed) return 'invalid';
  state.delivery.signed = false;
  return true;
}

/** Open delivery orders the kitchen still has to do. */
export function openDeliveries(state: SimState): number {
  return state.orders.filter((o) => o.delivery).length;
}

/** Orders per hour right now (for the UI and spawning). */
export function deliveryRate(state: SimState): number {
  const m = deliveryManager(state);
  if (!m || !state.delivery.signed || state.delivery.paused) return 0;
  const hour = hourOfDay(state);
  return DELIVERY.baseRate * demandAt(hour) * Math.max(0.3, state.rating / 3.5) * (0.75 + 0.1 * m.skill);
}

/** New orders come in during opening hours; the manager handles a few at a time. */
export function stepDelivery(state: SimState): void {
  if (!deliveryRunning(state)) return;
  if (state.dayTick >= lastAdmissionTick(state)) return;
  const m = deliveryManager(state)!;
  if (openDeliveries(state) >= 2 + m.skill) return;
  if (nextFloat(state.rng) >= deliveryRate(state) / TICKS_PER_HOUR) return;
  const mains = state.menu.map((x) => x.recipeId).filter((id) => recipeOf(state, id)?.course === 'main' && orderable(state, recipeOf(state, id)));
  if (mains.length === 0) return;
  const dishes: string[] = [];
  const n = nextInt(state.rng, 1, 3);
  for (let i = 0; i < n; i++) dishes.push(mains[nextInt(state.rng, 0, mains.length - 1)]!);
  const order: Order = {
    id: state.nextId++,
    groupId: 0,
    tableId: 0,
    dishes,
    state: 'queued',
    pickupId: 0,
    costCharged: false,
    quality: 0,
    delivery: { createdTick: state.tick },
  };
  state.orders.push(order);
  createTask(state, 'cook', order.id);
  state.dayStats.deliveryOrders += 1;
}

/** Called when the kitchen finished a delivery order: the rider picks it up. */
export function handOver(state: SimState, o: Order): void {
  const gross = o.dishes.reduce((a, id) => a + (state.menu.find((x) => x.recipeId === id)?.price ?? 0), 0);
  const fees = gross * DELIVERY.commission + o.dishes.length * DELIVERY.packaging;
  const ds = state.dayStats;
  state.cash += gross - fees;
  ds.revenue += gross;
  ds.deliveryRevenue += gross;
  ds.deliveryFees += Math.round(fees * 100) / 100;
  // Online reviews: fast and good = happy, late = annoyed.
  const late = o.delivery && state.tick - o.delivery.createdTick > DELIVERY.lateAfter;
  const happy = late ? 0.3 : Math.min(1, 0.55 + o.quality * 0.4);
  ds.satisfactionSum += happy;
  ds.satisfactionCount += 1;
  if (late) {
    ds.deliveryLate += 1;
    ds.complaints.delivery = (ds.complaints.delivery ?? 0) + 1;
  }
  state.orders = state.orders.filter((x) => x.id !== o.id);
  state.events.push({ type: 'deliveryOut', amount: gross });
}

/** End of day: platform fee; unfinished delivery orders are cancelled. */
export function settleDelivery(state: SimState): void {
  if (state.delivery.signed && !state.delivery.paused) {
    state.cash -= DELIVERY.dailyFee;
    state.dayStats.deliveryFees += DELIVERY.dailyFee;
  }
  const open = new Set(state.orders.filter((o) => o.delivery).map((o) => o.id));
  if (open.size > 0) {
    state.orders = state.orders.filter((o) => !open.has(o.id));
    state.tasks = state.tasks.filter((t) => !(t.kind === 'cook' && open.has(t.ref)));
  }
}
