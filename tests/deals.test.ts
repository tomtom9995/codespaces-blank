import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { DEALS, dealDrinkCost, exitCost, overdraftLimit, refreshOffers } from '../src/sim/deals';
import { endDay, startNextDay } from '../src/sim/economy';
import { portionCost } from '../src/sim/menu';
import { createDemoState } from '../src/sim/scenarios';
import type { SimState } from '../src/sim/state';

function offer(s: SimState, deal: keyof typeof DEALS): number {
  const id = s.nextId++;
  s.finance.offers.push({ id, deal, until: s.day + 5 });
  return id;
}

describe('supplier deals', () => {
  it('brewery loan: cash now, dearer drinks, compensation for missing drinks', () => {
    const s = createDemoState(7);
    const drink = s.menu.map((m) => m.recipeId).find((id) => id === 'vino' || id === 'limo' || id === 'bier')!;
    const before = portionCost(s, drink);
    const cash = s.cash;
    expect(applyCommand(s, { type: 'acceptDeal', id: offer(s, 'breweryLoan') }).ok).toBe(true);
    expect(s.cash).toBe(cash + 5000);
    expect(dealDrinkCost(s)).toBeCloseTo(1.15);
    expect(portionCost(s, drink)).toBeGreaterThan(before);
    // No drinks sold today → full compensation.
    const r = endDay(s);
    expect(r.contracts).toBe(30 * 3);
    expect(r.notes.join()).toContain('Mindestabnahme');
  });

  it('leaving early costs the unpaid money plus the penalty', () => {
    const s = createDemoState(7);
    applyCommand(s, { type: 'acceptDeal', id: offer(s, 'breweryLoan') });
    const c = s.finance.contracts[0]!;
    expect(exitCost(c)).toBe(5000 + 1500);
    c.daysLeft = 15;
    expect(exitCost(c)).toBe(2500 + 1500);
    expect(applyCommand(s, { type: 'cancelDeal', id: c.id }).ok).toBe(true);
    expect(s.finance.contracts.length).toBe(0);
  });

  it('Toni: instalments, and trouble when one is missed', () => {
    const s = createDemoState(7);
    applyCommand(s, { type: 'acceptDeal', id: offer(s, 'toni') });
    const c = s.finance.contracts[0]!;
    endDay(s);
    expect(c.owed).toBeCloseTo(4200 - 350, 1);
    s.phase = 'report';
    startNextDay(s);
    s.cash = 10; // cannot pay
    const rep = s.story.reputation;
    endDay(s);
    expect(c.missed).toBe(1);
    expect(s.story.reputation).toBeLessThan(rep);
  });

  it('the loan shark only shows up when money is tight', () => {
    const s = createDemoState(7);
    s.cash = 5000;
    refreshOffers(s);
    expect(s.finance.offers.some((o) => o.deal === 'shark')).toBe(false);
    s.cash = 300;
    refreshOffers(s);
    expect(s.finance.offers.some((o) => o.deal === 'shark')).toBe(true);
  });

  it('overdraft costs interest; two nights far below the limit end the game', () => {
    const s = createDemoState(7);
    s.cash = -(overdraftLimit(s) + 3000);
    const r = endDay(s);
    expect(r.loanInterest).toBeGreaterThan(0);
    expect(s.phase).toBe('report');
    startNextDay(s);
    s.cash = -(overdraftLimit(s) + 3000);
    endDay(s);
    expect(s.phase).toBe('gameOver');
    expect(s.gameOverReason).toBe('insolvency');
  });
});
