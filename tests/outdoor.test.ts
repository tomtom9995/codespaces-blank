import { describe, expect, it } from 'vitest';
import { tableCount } from '../src/sim/career';
import { applyCommand } from '../src/sim/commands';
import { endDay } from '../src/sim/economy';
import { stageWeatherOk, TERRACE_FEE, OUTDOOR_STAGES } from '../src/sim/outdoor';
import { moveRestaurant } from '../src/sim/relocation';
import { createNewGame } from '../src/sim/scenarios';
import { MAIN_D, deserialize, type SimState } from '../src/sim/state';

function game(level = 3): SimState {
  const s = createNewGame(11);
  s.career.level = level;
  s.cash = 1e5;
  return s;
}
function weather(s: SimState, season: 'summer' | 'autumn' | 'winter', w: 'sun' | 'rain' | 'snow', t: number): void {
  s.calendar.startSeason = season;
  s.day = 1;
  s.calendar.weather = w;
  s.calendar.temperature = t;
}

describe('terrace and garden stages (P0b-3)', () => {
  it('each stage opens on more days', () => {
    const s = game();
    const days: [string, 'summer' | 'autumn' | 'winter', 'sun' | 'rain' | 'snow', number, boolean[]][] = [
      ['warm sun', 'summer', 'sun', 22, [true, true, true, true]],
      ['chilly dry', 'autumn', 'sun', 6, [false, true, true, true]],
      ['rain', 'summer', 'rain', 15, [false, false, true, true]],
      ['winter sun', 'winter', 'sun', 2, [false, false, false, true]],
      ['snow', 'winter', 'snow', -2, [false, false, false, false]],
    ];
    for (const [name, season, w, t, open] of days) {
      weather(s, season, w, t);
      expect(OUTDOOR_STAGES.map((st) => stageWeatherOk(s, st.stage)), name).toEqual(open);
    }
  });

  it('stages need career levels; the garden needs the move', () => {
    const s = game(1);
    expect(applyCommand(s, { type: 'buildTerrace' })).toEqual({ ok: false, error: 'levelLocked' });
    s.career.level = 2;
    expect(applyCommand(s, { type: 'buildTerrace' }).ok).toBe(true);
    expect(applyCommand(s, { type: 'buildTerrace' }).ok).toBe(true);
    expect(applyCommand(s, { type: 'buildTerrace' })).toEqual({ ok: false, error: 'levelLocked' });
    s.career.level = 3;
    expect(applyCommand(s, { type: 'buildGarden' })).toEqual({ ok: false, error: 'needsMove' });
  });

  it('outside tables do not count against the table limit', () => {
    const s = game(2);
    const before = tableCount(s);
    applyCommand(s, { type: 'buildTerrace' });
    expect(tableCount(s)).toBe(before);
  });

  it('fee and energy are paid on open days only', () => {
    const s = game(3);
    applyCommand(s, { type: 'buildTerrace' });
    applyCommand(s, { type: 'buildTerrace' });
    weather(s, 'summer', 'sun', 20);
    endDay(s);
    expect(s.reports.at(-1)!.outdoor).toBe(TERRACE_FEE + OUTDOOR_STAGES[1]!.energy);
    s.phase = 'running';
    weather(s, 'summer', 'rain', 15);
    s.dayStats.outdoor = 0;
    endDay(s);
    expect(s.reports.at(-1)!.outdoor).toBe(0);
  });

  it('cannot rebuild while guests sit outside', () => {
    const s = game(2);
    applyCommand(s, { type: 'buildTerrace' });
    const table = s.objects.find((o) => o.auto && o.type === 'table2')!;
    s.dirtyTables.push(table.id);
    expect(applyCommand(s, { type: 'buildTerrace' })).toEqual({ ok: false, error: 'outdoorBusy' });
  });

  it('own furniture outside from old saves is refunded when a stage is built', () => {
    const s = game(2);
    s.expansions.terrace.level = 1;
    s.objects.push({ id: s.nextId++, type: 'parasol', x: 0, z: MAIN_D + 1, rot: 0 });
    s.occupancy[(MAIN_D + 1) * s.grid.width] = s.nextId - 1;
    const cash = s.cash;
    applyCommand(s, { type: 'buildTerrace' });
    expect(s.cash).toBe(cash - 800 + 90);
    expect(s.objects.every((o) => o.z < MAIN_D || o.auto)).toBe(true);
  });

  it('moving to the harbour brings a furnished courtyard', () => {
    const s = game(3);
    expect(moveRestaurant(s, 'harbor')).toBe(true);
    expect(s.expansions.garden.level).toBe(1);
    expect(s.objects.filter((o) => o.auto && o.type === 'table4').length).toBe(3);
  });

  it('old saves: a heater outside means stage 2', () => {
    const s = game(2) as unknown as Record<string, unknown> & SimState;
    s.expansions.terrace.level = 1;
    s.objects.push({ id: 999, type: 'heater', x: 1, z: MAIN_D, rot: 0 });
    (s as { version: number }).version = 21;
    expect(deserialize(JSON.stringify(s)).expansions.terrace.level).toBe(2);
  });
});
