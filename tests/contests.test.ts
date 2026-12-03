import { describe, expect, it } from 'vitest';
import { CONTEST_TIERS, bestEntry, contestPossible, deliUnlocked, judgeContest, placeFor, prizeFor } from '../src/sim/contests';
import { rateDish } from '../src/sim/dishes';
import { createDemoState } from '../src/sim/scenarios';
import { EVENTS, decide } from '../src/sim/story';
import { setSupplier } from '../src/sim/supply';
import { deserialize, serialize } from '../src/sim/state';

function invite(s: ReturnType<typeof createDemoState>): void {
  s.story.pending = 'contest_invite';
  EVENTS.contest_invite!.text(s);
}

describe('cooking competitions (P3d)', () => {
  it('places by score against the field', () => {
    expect(placeFor(0.9, 0.84)).toBe(1);
    expect(placeFor(0.8, 0.84)).toBe(2);
    expect(placeFor(0.74, 0.84)).toBe(3);
    expect(placeFor(0.6, 0.84)).toBe(0);
    expect(prizeFor(0, 1)).toBe(CONTEST_TIERS[0]!.prize);
    expect(prizeFor(0, 2)).toBeLessThan(prizeFor(0, 1));
    expect(prizeFor(0, 0)).toBe(0);
  });

  it('invites from day 5 with a cook and a food dish, then waits', () => {
    const s = createDemoState(3);
    s.day = 4;
    expect(contestPossible(s)).toBe(false);
    s.day = 10;
    expect(contestPossible(s)).toBe(true);
    expect(bestEntry(s)?.cook.role).toBe('cook');
    invite(s);
    decide(s, 1); // decline
    expect(contestPossible(s)).toBe(false);
    s.day += 9;
    expect(contestPossible(s)).toBe(true);
  });

  it('a strong dish wins: prize, reputation, fame, the next tier', () => {
    const s = createDemoState(3);
    s.day = 10;
    const top = s.menu.find((m) => m.recipeId === 'pomodoro')!.recipeId;
    for (let i = 0; i < 30; i++) rateDish(s, top, 1);
    invite(s);
    const cash = s.cash;
    expect(decide(s, 0)).toBe(true);
    expect(s.cash).toBe(cash - CONTEST_TIERS[0]!.fee);
    expect(s.contests.entry?.recipeId).toBe(top);
    s.story.pending = 'contest_result';
    EVENTS.contest_result!.text(s);
    expect(judgeContest(s)).toBe(1);
    const cook = s.staff.find((m) => m.id === s.contests.entry!.cookId)!;
    const fame = cook.cook!.fame;
    const rep = s.story.reputation;
    decide(s, 0);
    expect(s.contests.wins).toBe(1);
    expect(s.contests.entry).toBeNull();
    expect(s.cash).toBe(cash - CONTEST_TIERS[0]!.fee + CONTEST_TIERS[0]!.prize);
    expect(s.story.reputation).toBeGreaterThan(rep);
    expect(cook.cook!.fame).toBeGreaterThan(fame);
  });

  it('a regional title unlocks delicatessen before level 3', () => {
    const s = createDemoState(3);
    s.career.level = 1;
    expect(setSupplier(s, 'veg', 3)).toBe('levelLocked');
    s.contests.wins = 2;
    expect(deliUnlocked(s)).toBe(true);
    expect(setSupplier(s, 'veg', 3)).toBeNull();
  });

  it('the entry survives saving', () => {
    const s = createDemoState(3);
    s.day = 10;
    invite(s);
    decide(s, 0);
    const loaded = deserialize(serialize(s));
    expect(loaded.contests.entry?.recipeId).toBe(s.contests.entry?.recipeId);
  });
});
