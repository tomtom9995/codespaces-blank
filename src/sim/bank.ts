import { t } from '../i18n';
import type { Loan, LoanProductId, SimState } from './state';
import { isUnlocked, unlockLevel } from './career';

/** Bank products: fixed amount and term, daily interest depends on the rating. */
export const LOAN_PRODUCTS: Record<LoanProductId, { name: string; icon: string; amount: number; days: number; baseRate: number; hint: string }> = {
  small: { name: t('Kleinkredit'), icon: '💶', amount: 2000, days: 10, baseRate: 0.004, hint: t('Für einen Engpass oder ein paar Möbel') },
  invest: { name: t('Investitionskredit'), icon: '🏗️', amount: 6000, days: 20, baseRate: 0.0035, hint: t('Für Terrasse, Küche oder Personal') },
  big: { name: t('Großkredit'), icon: '🏦', amount: 15000, days: 40, baseRate: 0.003, hint: t('Für Biergarten, Keller-Club, große Pläne') },
};

export const MAX_LOANS = 3;
/** Fee on the remaining balance when paying back early. */
export const EARLY_REPAY_FEE = 0.01;

/** Daily interest: good ratings get better terms, heavy debt costs extra. */
export function dailyRate(state: SimState, product: LoanProductId): number {
  const base = LOAN_PRODUCTS[product].baseRate;
  const risk = 1 + (3.5 - state.rating) * 0.35;
  const debtLoad = 1 + Math.min(0.5, outstanding(state) / 20000);
  return Math.max(base * 0.6, base * risk * debtLoad);
}

/** Fixed daily payment (annuity) for amount, rate per day and term in days. */
export function annuity(amount: number, rate: number, days: number): number {
  if (rate <= 0) return amount / days;
  return (amount * rate) / (1 - (1 + rate) ** -days);
}

export function outstanding(state: SimState): number {
  return state.loans.reduce((a, l) => a + l.balance, 0);
}

/** Average profit of the last 7 days (0 without history). */
function recentProfit(state: SimState): number {
  const r = state.reports.slice(-7);
  return r.length ? r.reduce((a, x) => a + x.profit, 0) / r.length : 0;
}

/** How much the bank lends in total: rating and recent profits count. */
export function creditLimit(state: SimState): number {
  return Math.round((3000 + state.rating * 1500 + Math.max(0, recentProfit(state)) * 10) / 100) * 100;
}

export interface LoanOffer {
  product: LoanProductId;
  amount: number;
  days: number;
  rate: number;
  payment: number;
  /** Interest over the whole term. */
  totalInterest: number;
  /** null = available, otherwise the German reason. */
  blocked: string | null;
}

export function loanOffers(state: SimState): LoanOffer[] {
  const room = creditLimit(state) - outstanding(state);
  return (Object.keys(LOAN_PRODUCTS) as LoanProductId[]).map((product) => {
    const p = LOAN_PRODUCTS[product];
    const rate = dailyRate(state, product);
    const payment = round2(annuity(p.amount, rate, p.days));
    const blocked =
      product === 'big' && !isUnlocked(state, 'bigLoan')
        ? t('Erst ab Stufe {n}', { n: unlockLevel('bigLoan') })
        : state.loans.length >= MAX_LOANS
        ? t('Höchstens {mAX_LOANS} Kredite gleichzeitig', { mAX_LOANS: MAX_LOANS })
        : p.amount > room
          ? t('Über deinem Kreditrahmen')
          : null;
    return { product, amount: p.amount, days: p.days, rate, payment, totalInterest: round2(payment * p.days - p.amount), blocked };
  });
}

export type LoanError = 'creditLimit' | 'maxLoans' | 'noCash' | 'notFound';

export function takeLoan(state: SimState, product: LoanProductId): Loan | LoanError {
  const offer = loanOffers(state).find((o) => o.product === product);
  if (!offer) return 'notFound';
  if (state.loans.length >= MAX_LOANS) return 'maxLoans';
  if (offer.blocked) return 'creditLimit';
  const loan: Loan = {
    id: state.nextId++,
    product,
    principal: offer.amount,
    balance: offer.amount,
    rate: offer.rate,
    payment: offer.payment,
    days: offer.days,
    daysLeft: offer.days,
    takenDay: state.day,
  };
  state.loans.push(loan);
  state.cash += offer.amount;
  state.dayStats.loanIn += offer.amount;
  return loan;
}

/** Remaining balance plus the early repayment fee. */
export function payoffAmount(loan: Loan): number {
  return round2(loan.balance * (1 + EARLY_REPAY_FEE));
}

export function repayLoan(state: SimState, id: number): true | LoanError {
  const loan = state.loans.find((l) => l.id === id);
  if (!loan) return 'notFound';
  const cost = payoffAmount(loan);
  if (state.cash < cost) return 'noCash';
  state.cash -= cost;
  state.dayStats.loanRepay += loan.balance;
  state.dayStats.loanInterest += round2(cost - loan.balance);
  state.loans = state.loans.filter((l) => l.id !== id);
  return true;
}

/** Overnight: every loan takes its daily payment (interest first, the rest pays it down). */
export function payLoans(state: SimState): void {
  for (const l of state.loans) {
    const interest = round2(l.balance * l.rate);
    const pay = l.daysLeft <= 1 ? round2(l.balance + interest) : Math.min(l.payment, round2(l.balance + interest));
    const principal = round2(pay - interest);
    l.balance = round2(Math.max(0, l.balance - principal));
    l.daysLeft -= 1;
    state.cash -= pay;
    state.dayStats.loanInterest += interest;
    state.dayStats.loanRepay += principal;
  }
  state.loans = state.loans.filter((l) => l.daysLeft > 0 && l.balance > 0.01);
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
