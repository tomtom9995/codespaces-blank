import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/sim/commands';
import { CONFIG } from '../src/sim/config';
import { endDay } from '../src/sim/economy';
import { createNewGame } from '../src/sim/scenarios';
import { onDuty } from '../src/sim/shifts';
import { nightsLeft, severance, wantsToQuit } from '../src/sim/staff';

describe('quitting with warning, talks and the report', () => {
  it('the report names who quit and why, and who is close to quitting', () => {
    const s = createNewGame(4);
    const [a, b] = s.staff;
    a!.unhappyNights = 2;
    a!.morale = 0.05;
    a!.wage = 15; // far below fair → the reason
    b!.morale = 0.2; // thinking about it
    const report = endDay(s);
    expect(report.team?.quit).toHaveLength(1);
    expect(report.team?.quit[0]?.name).toBe(a!.name);
    expect(report.team?.quit[0]?.reason).toMatch(/Lohn .* unter fair/);
    expect(report.team?.warned).toContain(b!.name);
    expect(s.story.log[0]?.text).toContain('hat gekündigt');
  });

  it('warning shows days before quitting', () => {
    const s = createNewGame(4);
    const m = s.staff[0]!;
    m.morale = 0.1;
    expect(wantsToQuit(m)).toBe(true);
    expect(nightsLeft(m)).toBe(3);
  });

  it('a day off lifts the mood for sure, but the person is missing tomorrow', () => {
    const s = createNewGame(4);
    const m = s.staff[0]!;
    m.morale = 0.1;
    m.unhappyNights = 2;
    expect(applyCommand(s, { type: 'talkTo', id: m.id, action: 'dayOff' })).toEqual({ ok: true, id: 1 });
    expect(m.morale).toBeCloseTo(0.3);
    expect(m.unhappyNights).toBe(0);
    s.day += 1;
    expect(onDuty(s, m)).toBe(false);
    expect(applyCommand(s, { type: 'talkTo', id: m.id, action: 'dayOff' }).ok).toBe(false);
  });

  it('a talk works sometimes, once per day', () => {
    const s = createNewGame(4);
    let better = 0;
    for (let i = 0; i < 40; i++) {
      const m = s.staff[0]!;
      m.morale = 0.2;
      delete m.talkedDay;
      const r = applyCommand(s, { type: 'talkTo', id: m.id, action: 'talk' });
      if (r.ok && r.id === 1) better++;
    }
    expect(better).toBeGreaterThan(10);
    expect(better).toBeLessThan(40);
    expect(applyCommand(s, { type: 'talkTo', id: s.staff[0]!.id, action: 'talk' }).ok).toBe(false);
  });

  it('firing costs severance and dents the team mood', () => {
    const s = createNewGame(4);
    const [a, b] = s.staff;
    const cash = s.cash;
    const mood = b!.morale;
    applyCommand(s, { type: 'fire', id: a!.id });
    expect(s.cash).toBe(cash - severance(a!));
    expect(b!.morale).toBeLessThan(mood);
  });

  it('hires are listed in the report', () => {
    const s = createNewGame(4);
    const c = s.candidates[0]!;
    applyCommand(s, { type: 'hireCandidate', id: c.id });
    s.dayTick = CONFIG.dayTicks;
    expect(endDay(s).team?.hired).toContain(c.name);
  });
});
