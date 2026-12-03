import { describe, expect, it } from 'vitest';
import { CRITICS, GOSSIP, REGULARS, RESTAURANT_NAMES } from '../src/content';
import { loc } from '../src/i18n';
import { todaysGossip } from '../src/sim/gossip';
import { createRegulars, regularStory } from '../src/sim/regulars';
import { createNewGame } from '../src/sim/scenarios';
import { EVENTS } from '../src/sim/story';

describe('names and life (P5c)', () => {
  it('30 restaurant names per cuisine', () => {
    for (const list of Object.values(RESTAURANT_NAMES)) expect(new Set(list).size).toBeGreaterThanOrEqual(30);
  });

  it('regulars come with a story and differ between games', () => {
    const a = createRegulars(createNewGame(1));
    expect(a).toHaveLength(3);
    for (const r of a) {
      expect(REGULARS.some((b) => b.name === r.name)).toBe(true);
      expect(regularStory(r).length).toBeGreaterThan(20);
    }
    expect(new Set(a.map((r) => r.name)).size).toBe(3);
    const names = new Set<string>();
    for (let seed = 1; seed < 8; seed++) for (const r of createRegulars(createNewGame(seed))) names.add(r.name);
    expect(names.size).toBeGreaterThan(5);
  });

  it('the town gossips about what is going on', () => {
    const s = createNewGame(2);
    s.day = 10;
    const plain = todaysGossip(s);
    expect(plain).toHaveLength(2);
    expect(todaysGossip(s)).toEqual(plain); // same day, same talk
    s.chain.stage = 1;
    const chainLines = GOSSIP.filter((g) => g.when === 'chain').map((g) => loc(g.text));
    expect(chainLines).toContain(todaysGossip(s)[0]);
    s.day = 11;
    expect(todaysGossip(s)).not.toEqual(plain);
  });

  it('critics have names and their own headlines', () => {
    const s = createNewGame(2);
    s.day = 9;
    const text = EVENTS.critic!.text(s);
    expect(CRITICS.some((c) => text.includes(c.name))).toBe(true);
  });
});
