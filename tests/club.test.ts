import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { clubPopularity, runClub } from '../src/sim/business';
import { createDemoState } from '../src/sim/scenarios';
import type { SimState } from '../src/sim/state';

function clubState(): SimState {
  const s = createDemoState(7);
  s.career.level = 4;
  s.cash = 1e5;
  applyCommand(s, { type: 'digCellar' });
  applyCommand(s, { type: 'buildClub' });
  // Saturday.
  s.calendar.startWeekday = (5 - (s.day - 1) + 70) % 7;
  return s;
}

describe('club crew and nights', () => {
  it('a booked DJ fills the club more than none', () => {
    const s = clubState();
    applyCommand(s, { type: 'setClub', nights: 'weekend', entry: 8, dj: 'booked' });
    const booked = clubPopularity(s);
    applyCommand(s, { type: 'setClub', nights: 'weekend', entry: 8, dj: 'none' });
    expect(clubPopularity(s)).toBeLessThan(booked);
  });

  it('without bar staff no drinks are sold; without security fights happen', () => {
    const s = clubState();
    applyCommand(s, { type: 'setClub', nights: 'sat', entry: 8, barStaff: 0, security: 0, dj: 'booked' });
    let fights = 0;
    let lowBar = 0;
    for (let i = 0; i < 20; i++) {
      const r = runClub(s);
      if (r.note?.includes('Schlägerei')) fights++;
      if (r.note?.includes('Bar überlastet')) lowBar++;
    }
    expect(fights).toBeGreaterThan(0);
    expect(fights + lowBar).toBe(20);
  });

  it('closed nights cost little, a resident DJ is paid every day', () => {
    const s = clubState();
    applyCommand(s, { type: 'setClub', nights: 'sat', entry: 8, dj: 'resident' });
    s.calendar.startWeekday = (1 - (s.day - 1) + 70) % 7; // Tuesday
    expect(runClub(s).profit).toBe(-15 - 70);
  });
});
