import { describe, expect, it } from 'vitest';
import { chainArrives, chainMoveDue, chainTraffic, moveGap, nextMove, successScore } from '../src/sim/chain';
import { createDemoState } from '../src/sim/scenarios';
import { EVENTS, decide, storyTraffic } from '../src/sim/story';
import { deserialize, serialize } from '../src/sim/state';

type S = ReturnType<typeof createDemoState>;
function run(s: S, id: string, option: number): boolean {
  s.story.pending = id;
  EVENTS[id]!.text(s);
  return decide(s, option);
}
function famous(): S {
  const s = createDemoState(4);
  s.day = 20;
  s.rating = 4.5;
  s.story.reputation = 80;
  s.cash = 20000;
  return s;
}

describe('rival chain (P4a)', () => {
  it('arrives only once you are noticed', () => {
    const s = createDemoState(4);
    s.day = 20;
    s.rating = 3.2;
    s.story.reputation = 40;
    expect(chainArrives(s)).toBe(false);
    s.rating = 4.5;
    s.story.reputation = 80;
    expect(successScore(s)).toBeGreaterThan(0.45);
    expect(chainArrives(s)).toBe(true);
  });

  it('moves sooner the more successful you are', () => {
    const s = famous();
    const fast = moveGap(s);
    s.rating = 3.6;
    s.story.reputation = 50;
    expect(moveGap(s)).toBeGreaterThan(fast);
  });

  it('outlets cost guests; ignoring makes it stronger, fighting back weaker', () => {
    const s = famous();
    run(s, 'chain_arrives', 1);
    expect(s.chain.stage).toBe(1);
    const base = storyTraffic(s);
    s.day += 10;
    expect(nextMove(s)).toBe('outlet');
    expect(chainMoveDue(s, 'outlet')).toBe(true);
    const before = s.chain.strength;
    run(s, 'chain_outlet', 2); // accept
    expect(s.chain.outlets).toBe(1);
    expect(s.chain.strength).toBe(before + 5);
    expect(chainTraffic(s)).toBeCloseTo(0.97);
    expect(storyTraffic(s)).toBeLessThan(base);
    expect(chainMoveDue(s, nextMove(s))).toBe(false); // just moved
    s.day += 10;
    const st = s.chain.strength;
    const move = nextMove(s);
    run(s, `chain_${move}`, 0); // fight back
    expect(s.chain.strength).toBeLessThan(st);
  });

  it('pulls out at strength 0 and sends its guests to you', () => {
    const s = famous();
    run(s, 'chain_arrives', 0);
    s.chain.outlets = 2;
    s.chain.strength = 0;
    expect(EVENTS.chain_retreat!.when!(s)).toBe(true);
    run(s, 'chain_retreat', 0);
    expect(s.chain.stage).toBe(2);
    expect(s.chain.outlets).toBe(0);
    expect(chainTraffic(s)).toBe(1);
    expect(EVENTS.chain_outlet!.when!(s)).toBe(false);
  });

  it('a cook with a signature dish can be kept for free', () => {
    const s = famous();
    run(s, 'chain_arrives', 1);
    const cooks = s.staff.filter((m) => m.role === 'cook');
    expect(cooks.length).toBeGreaterThanOrEqual(2);
    cooks[0]!.cook!.signature = s.menu[0]!.recipeId;
    cooks[0]!.cook!.fame = 90;
    const n = s.staff.length;
    const opts = EVENTS.chain_poach!.options(s);
    expect(opts).toHaveLength(3);
    run(s, 'chain_poach', 0);
    expect(s.staff).toHaveLength(n);
  });

  it('survives saving', () => {
    const s = famous();
    run(s, 'chain_arrives', 0);
    s.chain.outlets = 2;
    const loaded = deserialize(serialize(s));
    expect(loaded.chain).toEqual(s.chain);
  });
});
