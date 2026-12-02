import { describe, expect, it } from 'vitest';
import { annuity, creditLimit, loanOffers, payoffAmount } from '../src/sim/bank';
import { applyCommand } from '../src/sim/commands';
import { endDay } from '../src/sim/economy';
import { createDemoState } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import { deserialize, serialize } from '../src/sim/state';

describe('bank', () => {
  it('annuity pays the loan off exactly', () => {
    const r = 0.004;
    const pay = annuity(2000, r, 10);
    let balance = 2000;
    for (let d = 0; d < 10; d++) balance = balance * (1 + r) - pay;
    expect(Math.abs(balance)).toBeLessThan(0.01);
  });

  it('a better rating gives better terms', () => {
    const s = createDemoState(7);
    s.rating = 4.5;
    const good = loanOffers(s)[0]!.rate;
    s.rating = 1.5;
    const bad = loanOffers(s)[0]!.rate;
    expect(bad).toBeGreaterThan(good);
  });

  it('takes a loan, pays it down every night, only interest lowers the profit', () => {
    const s = createDemoState(7);
    const cash0 = s.cash;
    expect(applyCommand(s, { type: 'takeLoan', product: 'small' }).ok).toBe(true);
    expect(s.cash).toBe(cash0 + 2000);
    expect(s.dayStats.loanIn).toBe(2000);
    const loan = s.loans[0]!;
    const r = endDay(s);
    expect(loan.daysLeft).toBe(9);
    expect(r.loanInterest).toBeCloseTo(2000 * loan.rate, 1);
    expect(r.loanRepay).toBeGreaterThan(100);
    expect(r.loanRepay + r.loanInterest).toBeCloseTo(loan.payment, 1);
    expect(s.totals.days).toBe(1);
    expect(s.totals.interest).toBeCloseTo(r.loanInterest, 2);
  });

  it('runs out after its term', () => {
    const s = createDemoState(7);
    applyCommand(s, { type: 'takeLoan', product: 'small' });
    for (let d = 0; d < 10; d++) {
      endDay(s);
      s.phase = 'report';
      applyCommand(s, { type: 'startDay' });
    }
    expect(s.loans.length).toBe(0);
  });

  it('respects the credit limit and allows early repayment', () => {
    const s = createDemoState(7);
    s.rating = 1;
    expect(creditLimit(s)).toBeLessThan(15000);
    expect(applyCommand(s, { type: 'takeLoan', product: 'big' }).ok).toBe(false);
    applyCommand(s, { type: 'takeLoan', product: 'small' });
    const loan = s.loans[0]!;
    const cash = s.cash;
    expect(applyCommand(s, { type: 'repayLoan', id: loan.id }).ok).toBe(true);
    expect(s.cash).toBeCloseTo(cash - payoffAmount(loan), 2);
    expect(s.loans.length).toBe(0);
  });

  it('counts bestsellers per dish', () => {
    const s = createDemoState(7);
    runTicks(s, 2000);
    const sold = Object.values(s.dayStats.dishes).reduce((a, b) => a + b, 0);
    expect(sold).toBeGreaterThan(5);
    const rev = Object.values(s.dayStats.dishRevenue).reduce((a, b) => a + b, 0);
    expect(rev).toBeCloseTo(s.dayStats.revenue, 0);
  });

  it('upgrades v9 saves', () => {
    const s = createDemoState(7);
    endDay(s);
    const raw = JSON.parse(serialize(s));
    raw.version = 9;
    delete raw.loans;
    delete raw.totals;
    for (const r of raw.reports) delete r.dishes;
    delete raw.dayStats.dishes;
    const l = deserialize(JSON.stringify(raw));
    expect(l.loans).toEqual([]);
    expect(l.totals.days).toBe(1);
    expect(l.reports[0]!.dishes).toEqual({});
  });
});
