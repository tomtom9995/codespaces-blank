import { describe, expect, it } from 'vitest';
import { createDemoState } from '../src/sim/scenarios';
import { activeModifiers, decide } from '../src/sim/story';

function pend(s: ReturnType<typeof createDemoState>, id: string) {
  s.story.pending = id;
}

describe('S2a story strands', () => {
  it('football: buying the TV schedules match days and the final', () => {
    const s = createDemoState(7);
    const cash = s.cash;
    pend(s, 'em_start');
    expect(decide(s, 0)).toBe(true);
    expect(s.cash).toBe(cash - 400);
    expect(s.story.scheduled.filter((e) => e.event === 'em_match').length).toBe(3);
    expect(s.story.scheduled.some((e) => e.event === 'em_final')).toBe(true);
    pend(s, 'em_match');
    decide(s, 0);
    expect(activeModifiers(s).some((m) => m.id === 'emMatch')).toBe(true);
    pend(s, 'em_final');
    decide(s, 0);
    expect(activeModifiers(s).some((m) => m.id === 'emWin' || m.id === 'emLoss')).toBe(true);
  });

  it('wedding: money now, the room is closed for regular guests, the team is stressed', () => {
    const s = createDemoState(7);
    const cash = s.cash;
    const mood = s.staff[0]!.morale;
    pend(s, 'wedding');
    decide(s, 0);
    expect(s.cash).toBe(cash + 3200);
    expect(activeModifiers(s).find((m) => m.id === 'wedding')?.traffic).toBeLessThan(0.2);
    expect(s.staff[0]!.morale).toBeLessThan(mood);
  });

  it('strike: giving in raises all wages by 10 %; sitting it out means a strike', () => {
    const s = createDemoState(7);
    const wage = s.staff[0]!.wage;
    pend(s, 'strike');
    decide(s, 0);
    expect(s.staff[0]!.wage).toBe(Math.round(wage * 1.1));
    const t = createDemoState(7);
    pend(t, 'strike');
    decide(t, 2);
    expect(activeModifiers(t).some((m) => m.id === 'strike')).toBe(true);
  });
});
