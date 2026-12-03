/**
 * A simple, sensible "bot player" for balancing runs (headless): furnishes up
 * to the table limit when there is money, keeps enough staff for the tables,
 * decides story events with the default option and moves when it can afford
 * it. Not used by the game UI – only by tests and the balancing script.
 */
import { tableCount, levelInfo } from './career';
import { applyCommand } from './commands';
import { CONFIG } from './config';
import { TICKS_PER_HOUR } from './calendar';
import { TICKS_PER_SECOND } from './clock';
import { moveBlocked } from './relocation';
import { runTicks } from './sim';
import { autoDecide } from './story';
import type { SimState } from './state';
import { canPlace, canPlaceSet, setParts, stoveSpot } from './world';
import { footprint } from './catalog';
import { ambienceScore } from './feedback';

const FULL_DAY = CONFIG.dayTicks + CONFIG.overtimeTicks + 10;

export interface DayLog {
  day: number;
  level: number;
  cash: number;
  profit: number;
  served: number;
  lost: number;
  rating: number;
  tables: number;
  staff: number;
}

/** A set right next to stove or pass would leave cooks and waiters no room. */
function nearKitchen(s: SimState, set: 'set2' | 'set4', x: number, z: number): boolean {
  const kitchen = s.objects.filter((o) => o.type === 'stove' || o.type === 'counter');
  return setParts(set, x, z, 0).some((p) =>
    kitchen.some((k) => {
      const { w, d } = footprint(k.type, k.rot);
      return p.x >= k.x - 1 && p.x <= k.x + w && p.z >= k.z - 1 && p.z <= k.z + d;
    }),
  );
}

/** Morning decisions of the bot (also used hourly by the pace measurement). */
export function morning(s: SimState): void {
  const reserve = 600;
  // More tables while there is money and room under the level limit.
  for (let tries = 0; tries < 3; tries++) {
    if (tableCount(s) >= levelInfo(s).maxTables || s.cash < reserve + 360) break;
    let placed = false;
    for (let z = 0; z < 16 && !placed; z++)
      for (let x = 0; x < 12 && !placed; x++)
        for (const set of ['set4', 'set2'] as const)
          if (!placed && !nearKitchen(s, set, x, z) && canPlaceSet(s, set, x, z, 0) === null && applyCommand(s, { type: 'placeSet', set, x, z, rot: 0 }).ok)
            placed = true;
    if (!placed) break;
  }
  // Staff for the tables: a waiter per 3 tables, a cook per 4.
  const tables = tableCount(s);
  const count = (r: string) => s.staff.filter((m) => m.role === r).length;
  const hire = (role: 'waiter' | 'cook') => {
    const c = s.candidates.filter((x) => x.role === role).sort((a, b) => b.skill - a.skill)[0];
    if (c && s.cash > reserve + c.wage * 5) applyCommand(s, { type: 'hireCandidate', id: c.id });
  };
  if (count('waiter') < Math.ceil(tables / 3)) hire('waiter');
  if (count('cook') < Math.ceil(tables / 3)) hire('cook');
  // One stove per cook (only one cook works at a stove), counters for the pass.
  const stoves = s.objects.filter((o) => o.type === 'stove').length;
  if (stoves < count('cook') && s.cash > reserve + 700) {
    const best = stoveSpot(s);
    if (best) applyCommand(s, { type: 'place', object: 'stove', x: best.x, z: best.z, rot: 0 });
  }
  // Card payment once guests ask for it.
  const last = s.reports.at(-1);
  if (s.payment === 'cash' && !s.story.flags.includes('paymentAsked') && last && (last.complaints.payment ?? 0) >= 2) applyCommand(s, { type: 'setPayment', mode: 'terminal' });
  // Ambience: unlock fixtures and add plants/lamps while it is low.
  if (ambienceScore(s) < 0.6) {
    for (const o of s.objects) if (o.locked && s.cash > reserve + 1500) applyCommand(s, { type: 'unlockFixture', id: o.id });
    for (let i = 0; i < 2 && ambienceScore(s) < 0.6 && s.cash > reserve + 200; i++) {
      let done = false;
      for (let z = 0; z < 16 && !done; z++)
        for (let x = 0; x < 12 && !done; x++)
          if (canPlace(s, i % 2 ? 'lamp' : 'plant', x, z, 0) === null) done = applyCommand(s, { type: 'place', object: i % 2 ? 'lamp' : 'plant', x, z, rot: 0 }).ok;
    }
  }
  // Unhappy staff get a raise.
  for (const m of s.staff) if (m.morale < 0.3 && s.cash > 2000) applyCommand(s, { type: 'raise', id: m.id });
  // Move when possible and affordable with a cushion.
  if (s.premises === 'small' && moveBlocked(s, 'city') === null && s.cash > 6000 + 3000) applyCommand(s, { type: 'relocate', to: 'city' });
}

/** Plays `days` full days and returns one log line per day. */
export function autoplay(s: SimState, days: number): DayLog[] {
  const log: DayLog[] = [];
  for (let d = 0; d < days && s.phase !== 'gameOver'; d++) {
    morning(s);
    for (let i = 0; i < FULL_DAY * 2 && s.phase === 'running'; i++) {
      if (s.story.pending) autoDecide(s);
      runTicks(s, 1);
    }
    const r = s.reports.at(-1);
    if (r)
      log.push({
        day: r.day,
        level: s.career.level,
        cash: Math.round(s.cash),
        profit: Math.round(r.profit),
        served: r.served,
        lost: r.lost,
        rating: s.rating,
        tables: tableCount(s),
        staff: s.staff.length,
      });
    if (s.phase === 'report') applyCommand(s, { type: 'startDay' });
  }
  return log;
}

/**
 * Pace measurement (P6a): a player who buys as soon as something sensible is
 * affordable. Checks every in-game hour and records the real time (seconds at
 * 1× speed) of every purchase in the first `days` days.
 */
export function purchaseTimes(s: SimState, days: number): number[] {
  const times: number[] = [];
  let elapsed = 0;
  const owned = () => s.objects.length + s.staff.length;
  const tryBuy = () => {
    const before = owned();
    const cash = s.cash;
    morning(s);
    if (owned() > before && s.cash < cash) times.push(Math.round(elapsed / TICKS_PER_SECOND));
  };
  for (let d = 0; d < days && s.phase !== 'gameOver'; d++) {
    tryBuy();
    for (let i = 0; i < FULL_DAY * 2 && s.phase === 'running'; i++) {
      if (s.story.pending) autoDecide(s);
      runTicks(s, 1);
      elapsed++;
      if (s.dayTick % TICKS_PER_HOUR === 0) tryBuy();
    }
    if (s.phase === 'report') applyCommand(s, { type: 'startDay' });
  }
  return times;
}
