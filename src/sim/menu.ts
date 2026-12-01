import { TICKS_PER_SECOND } from './clock';

export interface Dish {
  id: string;
  name: string;
  icon: string;
  /** Fair price guests expect. */
  basePrice: number;
  /** Current menu price set by the player. */
  price: number;
  /** Ingredient cost (Wareneinsatz) per portion. */
  cost: number;
  cookTicks: number;
}

const S = TICKS_PER_SECOND;

export function defaultMenu(): Dish[] {
  return [
    { id: 'soup', name: 'Tomatensuppe', icon: '🍅', basePrice: 8, price: 8, cost: 1.5, cookTicks: 6 * S },
    { id: 'pasta', name: 'Pasta', icon: '🍝', basePrice: 14, price: 14, cost: 3.5, cookTicks: 10 * S },
    { id: 'schnitzel', name: 'Schnitzel', icon: '🍖', basePrice: 19, price: 19, cost: 5, cookTicks: 14 * S },
    { id: 'tiramisu', name: 'Tiramisu', icon: '🍰', basePrice: 7, price: 7, cost: 1.5, cookTicks: 5 * S },
  ];
}

export const MIN_PRICE = 1;
export const MAX_PRICE = 60;

/** price / basePrice. */
export function priceFactor(d: Dish): number {
  return d.price / d.basePrice;
}

/** Satisfaction penalty (0..1) for a dish at its current price. */
export function pricePenalty(d: Dish): number {
  const f = priceFactor(d);
  if (f <= 1) return -(1 - f) * 0.15; // cheap = slight bonus
  return Math.min(1, (f - 1) * 1.1);
}

/** Relative likelihood that a guest picks this dish (expensive dishes are avoided). */
export function dishWeight(d: Dish): number {
  const f = priceFactor(d);
  return 1 / (f * f);
}
