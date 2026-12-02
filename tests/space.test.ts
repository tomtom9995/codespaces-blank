import { describe, expect, it } from 'vitest';
import { LEVELS, tableCount } from '../src/sim/career';
import { applyCommand, errorText } from '../src/sim/commands';
import { LOCATION_IDS } from '../src/sim/content';
import { endDay } from '../src/sim/economy';
import { createNewGame } from '../src/sim/scenarios';
import { onDuty } from '../src/sim/shifts';
import { DEFAULT_SETUP, deserialize, type SimState } from '../src/sim/state';
import { canPlace, placeObject, placeSet } from '../src/sim/world';

/** Packs the room greedily: 4-person sets first, then 2-person sets. */
function fill(s: SimState): number {
  s.career.level = 4;
  s.cash = 1e6;
  for (const set of ['set4', 'set2'] as const)
    for (let z = 0; z < 16; z++) for (let x = 0; x < 12; x++) for (const r of [0, 1] as const) placeSet(s, set, x, z, r);
  return tableCount(s);
}

describe('space in the starter shop (P0b-2)', () => {
  it('every location fits the level-1 limit with room to spare, incl. kitchen and decor', () => {
    for (const location of LOCATION_IDS) {
      const s = createNewGame(7, { ...DEFAULT_SETUP, location });
      // Some decor first, as a player would.
      let plants = 0;
      for (let z = 4; z < 16 && plants < 2; z++) for (let x = 0; x < 10 && plants < 2; x++) if (placeObject(s, 'plant', x, z, 0).ok) plants++;
      expect(fill(s), location).toBeGreaterThanOrEqual(LEVELS[0]!.maxTables + 2);
    }
  });

  it('the back room makes room for the level-2 limit and more', () => {
    for (const location of LOCATION_IDS) {
      const s = createNewGame(7, { ...DEFAULT_SETUP, location });
      s.career.level = 2;
      s.cash = 1e5;
      expect(applyCommand(s, { type: 'openAnnex', kind: 'backroom' }).ok).toBe(true);
      expect(fill(s), location).toBeGreaterThanOrEqual(LEVELS[1]!.maxTables + 3);
    }
  });

  it('messages name the way forward instead of a bare "too small"', () => {
    const s = createNewGame(7);
    expect(canPlace(s, 'plant', 5, 1, 0)).toBe('storage');
    expect(errorText(s, 'storage')).toMatch(/Hinterzimmer gibt es ab Stufe 2 .*noch/);
    expect(errorText(s, 'tableLimit')).toMatch(/5 Tische erlaubt.*noch .*★.*Gäste/);
    expect(errorText(s, 'needsMove')).toMatch(/ab Stufe 3 .*erst Stufe 2/);
    s.career.level = 2;
    expect(errorText(s, 'storage')).toMatch(/Ladenlokal nebenan/);
  });
});

describe('the shop next door', () => {
  function level2(): SimState {
    const s = createNewGame(9);
    s.career.level = 2;
    s.cash = 1e5;
    return s;
  }

  it('the back room exists only in the small shop, costs rent and can be given up only when empty', () => {
    const s = level2();
    expect(applyCommand(s, { type: 'openAnnex', kind: 'backroom' }).ok).toBe(true);
    expect(canPlace(s, 'plant', 5, 1, 0)).toBeNull();
    expect(placeObject(s, 'plant', 5, 1, 0).ok).toBe(true);
    const r = applyCommand(s, { type: 'openAnnex', kind: 'sublet' });
    expect(r.ok === false && r.error).toBe('backroomInUse');
    const plant = s.objects.find((o) => o.type === 'plant' && o.z === 1)!;
    expect(applyCommand(s, { type: 'sell', id: plant.id }).ok).toBe(true);
    expect(applyCommand(s, { type: 'openAnnex', kind: 'sublet' }).ok).toBe(true);
    expect(canPlace(s, 'plant', 5, 1, 0)).toBe('storage');
    s.premises = 'full';
    const r2 = applyCommand(s, { type: 'openAnnex', kind: 'backroom' });
    expect(r2.ok).toBe(false);
  });

  it('subletting pays a fixed amount every day', () => {
    const s = level2();
    applyCommand(s, { type: 'openAnnex', kind: 'sublet' });
    endDay(s);
    expect(s.reports.at(-1)!.annex).toBe(42);
  });

  it('the café earns more but needs one of your people, who then misses in the restaurant', () => {
    const s = level2();
    applyCommand(s, { type: 'openAnnex', kind: 'cafe' });
    endDay(s);
    expect(s.reports.at(-1)!.annex).toBeLessThan(0);
    const waiter = s.staff.find((m) => m.role === 'waiter')!;
    expect(applyCommand(s, { type: 'cafeWorker', id: waiter.id }).ok).toBe(true);
    expect(onDuty(s, waiter)).toBe(false);
    let total = 0;
    for (let i = 0; i < 5; i++) {
      endDay(s);
      total += s.reports.at(-1)!.annex;
    }
    expect(total / 5).toBeGreaterThan(60);
  });

  it('old saves: kiosk and snack bar become a café', () => {
    const s = createNewGame(3) as unknown as Record<string, unknown>;
    s.version = 20;
    (s.expansions as { annex: { kind: string; level: number } }).annex = { kind: 'imbiss', level: 2 };
    const m = deserialize(JSON.stringify(s));
    expect(m.expansions.annex).toEqual({ kind: 'cafe', level: 2 });
  });
});
