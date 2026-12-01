import { describe, expect, it } from 'vitest';
import { cellIndex } from '../src/sim/grid';
import { findPath } from '../src/sim/pathfinding';

const g = { width: 6, depth: 5 };
const idx = (x: number, z: number) => cellIndex(g, x, z);
const open = () => true;

describe('A* pathfinding', () => {
  it('finds a shortest path on an open grid', () => {
    const p = findPath(g, idx(0, 0), idx(4, 3), open);
    expect(p).not.toBeNull();
    expect(p).toHaveLength(7);
    expect(p?.at(-1)).toBe(idx(4, 3));
  });

  it('returns [] when start equals goal', () => {
    expect(findPath(g, idx(2, 2), idx(2, 2), open)).toEqual([]);
  });

  it('routes around a wall', () => {
    // Wall at x = 2 for z = 0..3, gap at z = 4.
    const blocked = new Set([idx(2, 0), idx(2, 1), idx(2, 2), idx(2, 3)]);
    const p = findPath(g, idx(0, 0), idx(4, 0), (i) => !blocked.has(i));
    expect(p).not.toBeNull();
    expect(p?.some((c) => blocked.has(c))).toBe(false);
    expect(p).toHaveLength(12);
  });

  it('returns null when the goal is unreachable', () => {
    const blocked = new Set([0, 1, 2, 3, 4].map((z) => idx(2, z)));
    expect(findPath(g, idx(0, 0), idx(4, 0), (i) => !blocked.has(i))).toBeNull();
  });

  it('may end on a blocked goal cell (sitting on a chair)', () => {
    const chair = idx(3, 3);
    const p = findPath(g, idx(0, 0), chair, (i) => i !== chair);
    expect(p?.at(-1)).toBe(chair);
  });

  it('only takes orthogonal unit steps', () => {
    const p = findPath(g, idx(5, 4), idx(0, 0), open) ?? [];
    let prev = idx(5, 4);
    for (const c of p) {
      const d = Math.abs((c % 6) - (prev % 6)) + Math.abs(Math.floor(c / 6) - Math.floor(prev / 6));
      expect(d).toBe(1);
      prev = c;
    }
  });

  it('is deterministic', () => {
    const a = findPath(g, idx(0, 4), idx(5, 0), open);
    const b = findPath(g, idx(0, 4), idx(5, 0), open);
    expect(a).toEqual(b);
  });
});
