import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { endDay } from '../src/sim/economy';
import { CASH_PENALTY, cashOnlyPenalty, PAYMENT } from '../src/sim/payment';
import { createDemoState, createNewGame } from '../src/sim/scenarios';
import { runTicks } from '../src/sim/sim';
import { deserialize, serialize } from '../src/sim/state';
import { decide, EVENTS } from '../src/sim/story';

describe('cash desk and marketing feedback (P0c-2)', () => {
  it('old saves: card payment on becomes a terminal contract', () => {
    const s = createNewGame(5);
    const raw = JSON.parse(serialize(s));
    raw.version = 22;
    delete raw.payment;
    raw.cardPayment = true;
    const l = deserialize(JSON.stringify(raw));
    expect(l.payment).toBe('terminal');
    expect((l as unknown as Record<string, unknown>).cardPayment).toBeUndefined();
    raw.cardPayment = false;
    expect(deserialize(JSON.stringify(raw)).payment).toBe('cash');
  });

  it('the till system costs its setup once and speeds up paying', () => {
    const s = createNewGame(5);
    s.cash = 1000;
    expect(applyCommand(s, { type: 'setPayment', mode: 'pos' }).ok).toBe(true);
    expect(s.cash).toBe(1000 - PAYMENT.pos.setup);
    applyCommand(s, { type: 'setPayment', mode: 'terminal' });
    applyCommand(s, { type: 'setPayment', mode: 'pos' });
    expect(s.cash).toBe(1000 - PAYMENT.pos.setup);
    expect(PAYMENT.pos.collect).toBeLessThan(1);
    s.cash = 0;
    const t = createNewGame(5);
    t.cash = 10;
    expect(applyCommand(t, { type: 'setPayment', mode: 'pos' }).ok).toBe(false);
  });

  it('guests asking for cards bring the decision the next morning', () => {
    const s = createNewGame(5);
    s.dayStats.complaints.payment = 3;
    endDay(s);
    expect(s.story.flags).toContain('paymentAsked');
    expect(s.story.scheduled.some((x) => x.event === 'card_question')).toBe(true);
    // Announced cash-only annoys less than a surprise.
    expect(cashOnlyPenalty(s)).toBe(CASH_PENALTY.announced);
    s.story.pending = 'card_question';
    expect(EVENTS.card_question!.options(s)).toHaveLength(3);
    expect(decide(s, 0)).toBe(true);
    expect(s.payment).toBe('terminal');
  });

  it('the tip question comes once there is tip money', () => {
    const s = createNewGame(5);
    s.day = 4;
    s.dayStats.tips = 30;
    endDay(s);
    expect(s.story.scheduled.some((x) => x.event === 'tip_question')).toBe(true);
    s.story.pending = 'tip_question';
    decide(s, 1);
    expect(s.tipPolicy).toBe('pool');
  });

  it('reports what campaigns and promotions brought', () => {
    const s = createDemoState(5);
    runTicks(s, 1500);
    expect(s.dayStats.ads).toBeUndefined();
    const t = createDemoState(5);
    applyCommand(t, { type: 'toggleCampaign', id: 'flyer' });
    expect(t.campaigns).toContain('flyer');
    runTicks(t, 1500);
    expect(t.dayStats.ads!.guests).toBeGreaterThan(0);
    expect(t.dayStats.ads!.revenue).toBeGreaterThan(0);
  });
});
