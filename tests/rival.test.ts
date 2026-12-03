import { describe, expect, it } from 'vitest';
import { createDemoState } from '../src/sim/scenarios';
import { activeModifiers, decide, storyMorning } from '../src/sim/story';
import type { SimState } from '../src/sim/state';

function withEvent(id: string): SimState {
  const s = createDemoState(21);
  s.day = 14;
  s.story.pending = id;
  return s;
}

describe('rival storyline', () => {
  it('opening schedules poaching, price war and the showdown', () => {
    const s = withEvent('rival_opens');
    decide(s, 0);
    expect(activeModifiers(s).some((m) => m.id === 'rival' && (m.traffic ?? 1) < 1)).toBe(true);
    expect(s.story.scheduled.map((x) => x.event).sort()).toEqual(['rival_end', 'rival_poach', 'rival_pricewar']);
  });

  it('letting someone go removes the best waiter or cook', () => {
    const s = withEvent('rival_poach');
    const before = s.staff.length;
    decide(s, 2);
    expect(s.staff.length).toBe(before - 1);
  });

  it('joining the price war cuts menu prices', () => {
    const s = withEvent('rival_pricewar');
    const sum = s.menu.reduce((a, m) => a + m.price, 0);
    decide(s, 0);
    expect(s.menu.reduce((a, m) => a + m.price, 0)).toBeLessThan(sum);
  });

  it('a good rating wins the showdown, a weak one prolongs it', () => {
    const win = withEvent('rival_end');
    win.rating = 4;
    decide(win, 0);
    expect(activeModifiers(win).some((m) => m.id === 'rivalGone')).toBe(true);
    const lose = withEvent('rival_end');
    lose.rating = 3.2;
    decide(lose, 0);
    expect(lose.story.scheduled.some((x) => x.event === 'rival_end')).toBe(true);
  });

  it('the storyline does start by itself at some point', () => {
    const s = createDemoState(5);
    s.rating = 3.6;
    let seen = false;
    for (let d = 12; d < 200 && !seen; d++) {
      s.day = d;
      storyMorning(s);
      if (s.story.pending === 'rival_opens') seen = true;
      if (s.story.pending) decide(s, 0);
    }
    expect(seen).toBe(true);
  });
});
