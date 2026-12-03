import { t } from '../i18n';
/**
 * How guests pay. Card payment used to be a switch that was always right once
 * guests asked; now it is a decision with a contract (design audit P0c):
 * a rented terminal, a leased till system that also speeds up paying, or
 * consciously cash only (fewer annoyed guests than an unannounced "no cards").
 */
import type { PaymentMode, SimState } from './state';

export interface PaymentInfo {
  icon: string;
  name: string;
  text: string;
  /** Rent per day. */
  daily: number;
  /** Share of each card bill. */
  fee: number;
  /** One-off installation. */
  setup: number;
  /** Factor on the time a waiter needs to collect the bill. */
  collect: number;
}

export const PAYMENT: Record<PaymentMode, PaymentInfo> = {
  cash: {
    icon: '💶',
    name: t('Nur Bargeld'),
    text: t('Keine Gebühren. Ein Schild „Nur Barzahlung“ an der Tür – Kartenzahler ärgern sich trotzdem ein wenig.'),
    daily: 0,
    fee: 0,
    setup: 0,
    collect: 1,
  },
  terminal: {
    icon: '💳',
    name: t('Kartenterminal'),
    text: t('Gemietetes Terminal: 4 € am Tag plus 1,5 % je Kartenzahlung.'),
    daily: 4,
    fee: 0.015,
    setup: 0,
    collect: 1,
  },
  pos: {
    icon: '🖥️',
    name: t('Kassensystem (Leasing)'),
    text: t('Kasse mit Kartenleser und Tablet am Tisch: 12 € am Tag plus 1 % je Kartenzahlung, einmalig 250 € Einrichtung. Kassieren geht deutlich schneller.'),
    daily: 12,
    fee: 0.01,
    setup: 250,
    collect: 0.55,
  },
};

/** Satisfaction minus for a card payer who cannot pay by card. */
export const CASH_PENALTY = { announced: -0.04, surprise: -0.08 } as const;

export const cardAccepted = (state: SimState) => state.payment !== 'cash';

export function cashOnlyPenalty(state: SimState): number {
  return state.story.flags.includes('paymentAsked') ? CASH_PENALTY.announced : CASH_PENALTY.surprise;
}

export type PaymentError = 'noCash';

/** Switches the payment contract (the till system costs its setup once). */
export function setPayment(state: SimState, mode: PaymentMode): true | PaymentError {
  const flags = state.story.flags;
  if (mode === 'pos' && !flags.includes('posInstalled')) {
    if (state.cash < PAYMENT.pos.setup) return 'noCash';
    state.cash -= PAYMENT.pos.setup;
    state.dayStats.story -= PAYMENT.pos.setup;
    flags.push('posInstalled');
  }
  if (!flags.includes('paymentAsked')) flags.push('paymentAsked');
  state.payment = mode;
  return true;
}
