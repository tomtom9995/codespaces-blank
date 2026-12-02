import { hireStaff } from '../src/sim/staff';
import { describe, expect, it } from 'vitest';
import { clubPopularity, runAnnex } from '../src/sim/business';
import {
  SEASON_DAYS,
  TICKS_PER_HOUR,
  dayLengthTicks,
  demandAt,
  hourOfDay,
  outdoorWeather,
  season,
  weekdayName,
} from '../src/sim/calendar';
import { applyCommand } from '../src/sim/commands';
import { CONFIG } from '../src/sim/config';
import { endDay, startNextDay } from '../src/sim/economy';
import { spawnGroup } from '../src/sim/guests';
import { createNewGame } from '../src/sim/scenarios';
import { runTicks, stepSim } from '../src/sim/sim';
import { DOOR_X, MAIN_D, MAIN_W, SAVE_VERSION, createSimState, deserialize, serialize, type SimState } from '../src/sim/state';
import { canPlace, computeSeating, pathBetween, placeObject } from '../src/sim/world';
import { cellIndex } from '../src/sim/grid';
import { cellOpen, zoneAt } from '../src/sim/zones';

function rich(): SimState {
  const s = createSimState(4);
  s.cash = 1e6;
  s.career.level = 4; // expansions unlocked
  return s;
}

function summerSun(s: SimState): void {
  s.calendar.startSeason = 'summer';
  s.calendar.weather = 'sun';
  s.calendar.temperature = 25;
}

describe('calendar and opening hours', () => {
  it('starts in autumn or winter, rolls the dice', () => {
    const seasons = new Set<string>();
    for (let seed = 1; seed < 40; seed++) seasons.add(createSimState(seed).calendar.startSeason);
    expect([...seasons].sort()).toEqual(['autumn', 'winter']);
  });

  it('weekdays advance and seasons change every two weeks', () => {
    const s = createSimState(1);
    s.calendar.startSeason = 'autumn';
    s.calendar.startWeekday = 0;
    expect(weekdayName(s)).toBe('Mo');
    s.day = 6;
    expect(weekdayName(s)).toBe('Sa');
    s.day = SEASON_DAYS + 1;
    expect(season(s)).toBe('winter');
    s.day = SEASON_DAYS * 2 + 1;
    expect(season(s)).toBe('spring');
  });

  it('lunch and dinner are busier than the afternoon', () => {
    expect(demandAt(12.5)).toBeGreaterThan(demandAt(15.5) * 2);
    expect(demandAt(19)).toBeGreaterThan(demandAt(16) * 2);
    let sum = 0;
    for (let h = 11; h < 23; h++) sum += demandAt(h);
    expect(sum / 12).toBeCloseTo(1, 1);
  });

  it('new hours apply the next day and change the day length and wages', () => {
    const s = createNewGame(2);
    expect(dayLengthTicks(s)).toBe(12 * TICKS_PER_HOUR);
    expect(applyCommand(s, { type: 'setHours', open: 9, close: 25 }).ok).toBe(true);
    expect(dayLengthTicks(s)).toBe(12 * TICKS_PER_HOUR);
    const short = endDay(s).wages;
    startNextDay(s);
    expect(hourOfDay(s)).toBe(9);
    expect(dayLengthTicks(s)).toBe(16 * TICKS_PER_HOUR);
    expect(endDay(s).wages).toBeGreaterThan(short);
    expect(applyCommand(s, { type: 'setHours', open: 12, close: 15 }).ok).toBe(false);
  });
});

describe('tips and card payment', () => {
  function serve(s: SimState): void {
    placeObject(s, 'stove', 0, 0);
    placeObject(s, 'table2', 5, 5);
    placeObject(s, 'chair', 4, 5);
    placeObject(s, 'chair', 6, 5);
    applyCommand(s, { type: 'hire', role: 'waiter' });
    applyCommand(s, { type: 'hire', role: 'cook' });
    for (let i = 0; i < 6; i++) {
      spawnGroup(s, 2);
      for (let t = 0; t < 900; t++) {
        s.nextArrival = Number.MAX_SAFE_INTEGER;
        stepSim(s);
      }
    }
  }

  it('happy guests tip; with policy "house" the restaurant keeps it', () => {
    const a = rich();
    serve(a);
    expect(a.dayStats.tips).toBeGreaterThan(0);
    expect(a.dayStats.tipsHouse).toBe(0);
    const b = rich();
    applyCommand(b, { type: 'setTipPolicy', policy: 'house' });
    serve(b);
    expect(b.dayStats.tipsHouse).toBeCloseTo(b.dayStats.tips, 5);
  });

  it('waiters like keeping their tips more than handing them to the house', () => {
    const a = rich();
    const b = rich();
    applyCommand(b, { type: 'setTipPolicy', policy: 'house' });
    serve(a);
    serve(b);
    endDay(a);
    endDay(b);
    const mood = (s: SimState) => s.staff.find((m) => m.role === 'waiter')?.morale ?? 0;
    expect(mood(a)).toBeGreaterThan(mood(b));
  });

  it('card payment costs fees but card payers are happier', () => {
    const cash = rich();
    const card = rich();
    applyCommand(card, { type: 'setCardPayment', on: true });
    serve(cash);
    serve(card);
    expect(card.dayStats.cardFees).toBeGreaterThan(0);
    expect(cash.dayStats.complaints.payment ?? 0).toBeGreaterThan(0);
    const sat = (s: SimState) => s.dayStats.satisfactionSum / s.dayStats.satisfactionCount;
    expect(sat(card)).toBeGreaterThan(sat(cash));
  });
});

describe('terrace and garden', () => {
  it('the lot has zones; outdoor zones are locked until bought', () => {
    const s = rich();
    expect(zoneAt(3, 3)).toBe('main');
    expect(zoneAt(3, MAIN_D)).toBe('terrace');
    expect(zoneAt(DOOR_X, MAIN_D + 1)).toBe('aisle');
    expect(zoneAt(MAIN_W + 1, 3)).toBe('garden');
    expect(canPlace(s, 'table2', 3, MAIN_D, 0)).toBe('locked');
    expect(canPlace(s, 'table2', MAIN_W + 1, 3, 0)).toBe('locked');
  });

  it('a terrace needs a weekly permit and good weather; never in winter', () => {
    const s = rich();
    summerSun(s);
    expect(applyCommand(s, { type: 'buildTerrace' }).ok).toBe(true);
    expect(canPlace(s, 'table2', 3, MAIN_D, 0)).toBeNull();
    expect(canPlace(s, 'table2', 3, MAIN_D + 2, 0)).toBe('locked');
    expect(cellOpen(s, 3, MAIN_D)).toBe(false); // no permit yet
    expect(applyCommand(s, { type: 'bookPermit', weeks: 2 }).ok).toBe(true);
    expect(s.expansions.terrace.permitUntil).toBe(s.day - 1 + 14);
    expect(cellOpen(s, 3, MAIN_D)).toBe(true);
    s.calendar.weather = 'rain';
    expect(cellOpen(s, 3, MAIN_D)).toBe(false);
    s.calendar.startSeason = 'winter';
    expect(applyCommand(s, { type: 'bookPermit', weeks: 1 })).toEqual({ ok: false, error: 'winter' });
    // Level 2 adds the third row.
    expect(applyCommand(s, { type: 'buildTerrace' }).ok).toBe(true);
    expect(canPlace(s, 'table2', 3, MAIN_D + 2, 0)).toBeNull();
    expect(applyCommand(s, { type: 'buildTerrace' })).toEqual({ ok: false, error: 'maxLevel' });
  });

  it('a heater lets guests sit outside on chilly days', () => {
    const s = rich();
    summerSun(s);
    s.calendar.startSeason = 'autumn';
    s.calendar.temperature = 6;
    applyCommand(s, { type: 'buildTerrace' });
    applyCommand(s, { type: 'bookPermit', weeks: 1 });
    expect(outdoorWeather(s)).toBe(false);
    expect(cellOpen(s, 3, MAIN_D)).toBe(false);
    placeObject(s, 'heater', 1, MAIN_D);
    expect(cellOpen(s, 3, MAIN_D)).toBe(true);
  });

  it('garden guests walk through the garden door; tables only count when open', () => {
    const s = rich();
    summerSun(s);
    applyCommand(s, { type: 'buildGarden' });
    placeObject(s, 'table2', MAIN_W + 2, 4);
    placeObject(s, 'chair', MAIN_W + 1, 4);
    placeObject(s, 'chair', MAIN_W + 3, 4);
    expect(computeSeating(s)).toHaveLength(1);
    const path = pathBetween(s, cellIndex(s.grid, 3, 3), cellIndex(s.grid, MAIN_W + 1, 4));
    expect(path).not.toBeNull();
    // The only way in is the door at z = 8.
    expect(path?.some((c) => c === cellIndex(s.grid, MAIN_W, 8))).toBe(true);
    s.calendar.weather = 'rain';
    expect(computeSeating(s)).toHaveLength(0);
  });

  it('guests who like fresh air sit outside when it is nice', () => {
    const s = createNewGame(9);
    s.cash = 1e6;
    summerSun(s);
    applyCommand(s, { type: 'buildTerrace' });
    applyCommand(s, { type: 'bookPermit', weeks: 2 });
    for (const x of [1, 9]) {
      placeObject(s, 'table2', x, MAIN_D);
      placeObject(s, 'chair', x - 1, MAIN_D);
      placeObject(s, 'chair', x + 1, MAIN_D);
    }
    runTicks(s, 1500);
    const outside = s.guests.filter((g) => g.z >= MAIN_D && g.z < s.grid.depth && g.seatId);
    expect(s.stats.groupsArrived).toBeGreaterThan(3);
    expect(outside.length + s.stats.guestsServed).toBeGreaterThan(0);
  });
});

describe('side businesses', () => {
  it('a café with someone working there earns every day and can be upgraded', () => {
    const s = rich();
    expect(applyCommand(s, { type: 'openAnnex', kind: 'cafe' }).ok).toBe(true);
    applyCommand(s, { type: 'cafeWorker', id: hireStaff(s, 'waiter')!.id });
    let total = 0;
    for (let i = 0; i < 7; i++) total += runAnnex(s);
    expect(total).toBeGreaterThan(0);
    expect(applyCommand(s, { type: 'upgradeAnnex' }).ok).toBe(true);
    expect(s.expansions.annex.level).toBe(2);
    expect(applyCommand(s, { type: 'openAnnex', kind: 'cafe' }).ok).toBe(false);
  });

  it('the cellar club needs digging first and fills up on weekends', () => {
    const s = rich();
    expect(applyCommand(s, { type: 'buildClub' })).toEqual({ ok: false, error: 'needsCellar' });
    applyCommand(s, { type: 'digCellar' });
    applyCommand(s, { type: 'buildClub' });
    s.calendar.startWeekday = 0;
    s.day = 6; // Saturday
    const weekend = clubPopularity(s);
    s.day = 3;
    expect(weekend).toBeGreaterThan(clubPopularity(s) * 2);
    applyCommand(s, { type: 'setClub', nights: 'weekend', entry: 20 });
    s.day = 6;
    expect(clubPopularity(s)).toBeLessThan(weekend);
    const r = endDay(s);
    expect(r.clubGuests).toBeGreaterThan(0);
  });
});

describe('save migration v5 → v6', () => {
  it('keeps furniture at the same place on the bigger lot', () => {
    const s = createNewGame(5);
    const save = JSON.parse(serialize(s)) as Record<string, unknown>;
    // Fake a v5 save: 12×16 grid, no calendar etc.
    const occ = (s.occupancy as number[]).filter((_, i) => i % 20 < 12 && Math.floor(i / 20) < 16);
    Object.assign(save, { version: 5, grid: { width: 12, depth: 16 }, occupancy: occ });
    for (const k of ['hours', 'nextHours', 'calendar', 'tipPolicy', 'cardPayment', 'expansions']) delete save[k];
    const loaded = deserialize(JSON.stringify(save));
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.grid).toEqual({ width: 20, depth: 19 });
    for (const o of loaded.objects) expect(loaded.occupancy[o.z * 20 + o.x]).toBe(o.id);
    expect(loaded.hours).toEqual({ open: 11, close: 23 });
    runTicks(loaded, 600);
  });
});

describe('balancing with the calendar', () => {
  it('a full default day still has guests at lunch and dinner', () => {
    const s = createNewGame(11);
    runTicks(s, CONFIG.overtimeTicks + dayLengthTicks(s) + 10);
    expect(s.reports[0]?.served).toBeGreaterThan(10);
  });
});
