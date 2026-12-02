import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { CLUB_CLOSED_COST, clubPopularity, runClub } from '../src/sim/business';
import { createDemoState } from '../src/sim/scenarios';
import { deserialize, serialize, type ClubConcept, type SimState } from '../src/sim/state';

function clubState(): SimState {
  const s = createDemoState(7);
  s.career.level = 4;
  s.cash = 1e5;
  applyCommand(s, { type: 'digCellar' });
  applyCommand(s, { type: 'buildClub' });
  return s;
}

/** 0 = Monday. */
function setWeekday(s: SimState, wd: number): void {
  s.calendar.startWeekday = (wd - (s.day - 1) + 70) % 7;
}

function avgProfit(s: SimState, concept: ClubConcept, wd: number): number {
  let sum = 0;
  for (let i = 0; i < 40; i++) {
    const t = structuredClone(s);
    t.rng = { s: (t.rng.s + i * 7919) >>> 0 };
    applyCommand(t, { type: 'setClub', nights: 'daily', concept });
    setWeekday(t, wd);
    sum += runClub(t).profit;
  }
  return sum / 40;
}

describe('club concepts (P0c-3)', () => {
  it('the pub night wins on a Tuesday, dance and events on Saturday', () => {
    const s = clubState();
    expect(avgProfit(s, 'pub', 1)).toBeGreaterThan(avgProfit(s, 'dance', 1));
    expect(avgProfit(s, 'pub', 1)).toBeGreaterThan(avgProfit(s, 'event', 1));
    expect(avgProfit(s, 'dance', 5)).toBeGreaterThan(avgProfit(s, 'pub', 5));
    expect(avgProfit(s, 'event', 5)).toBeGreaterThan(avgProfit(s, 'pub', 5));
    // An event on a weekday loses money.
    expect(avgProfit(s, 'event', 1)).toBeLessThan(0);
  });

  it('events draw more people than a pub night on Saturday', () => {
    const s = clubState();
    setWeekday(s, 5);
    applyCommand(s, { type: 'setClub', nights: 'sat', concept: 'pub' });
    const pub = clubPopularity(s);
    applyCommand(s, { type: 'setClub', nights: 'sat', concept: 'event' });
    expect(clubPopularity(s)).toBeGreaterThan(pub);
  });

  it('a half-empty event costs reputation', () => {
    const s = clubState();
    applyCommand(s, { type: 'setClub', nights: 'daily', concept: 'event' });
    setWeekday(s, 0);
    const before = s.story.reputation;
    const r = runClub(s);
    expect(r.note).toMatch(/Halbleer/);
    expect(s.story.reputation).toBeLessThan(before);
  });

  it('closed nights cost a little', () => {
    const s = clubState();
    applyCommand(s, { type: 'setClub', nights: 'sat', concept: 'dance' });
    setWeekday(s, 1);
    expect(runClub(s).profit).toBe(-CLUB_CLOSED_COST);
  });

  it('old saves get a concept from their settings', () => {
    const s = clubState();
    const raw = JSON.parse(serialize(s));
    raw.version = 23;
    delete raw.expansions.cellar.concept;
    Object.assign(raw.expansions.cellar, { entry: 15, barStaff: 2, security: 1, dj: 'booked' });
    expect(deserialize(JSON.stringify(raw)).expansions.cellar.concept).toBe('event');
    Object.assign(raw.expansions.cellar, { entry: 0, dj: 'none' });
    const l = deserialize(JSON.stringify(raw));
    expect(l.expansions.cellar.concept).toBe('pub');
    expect((l.expansions.cellar as Record<string, unknown>).dj).toBeUndefined();
  });
});
