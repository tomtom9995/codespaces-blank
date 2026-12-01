import { describe, expect, it } from 'vitest';
import { createRng, nextFloat, nextInt } from '../src/sim/rng';

describe('rng', () => {
  it('is deterministic for a given seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 50 }, () => nextFloat(a));
    const seqB = Array.from({ length: 50 }, () => nextFloat(b));
    expect(seqA).toEqual(seqB);
  });

  it('differs between seeds and stays in [0, 1)', () => {
    const a = createRng(1);
    const b = createRng(2);
    const va = Array.from({ length: 1000 }, () => nextFloat(a));
    expect(va).not.toEqual(Array.from({ length: 1000 }, () => nextFloat(b)));
    expect(va.every((v) => v >= 0 && v < 1)).toBe(true);
  });

  it('resumes identically after a JSON round trip', () => {
    const a = createRng(7);
    for (let i = 0; i < 10; i++) nextFloat(a);
    const b = JSON.parse(JSON.stringify(a)) as typeof a;
    expect(nextInt(a, 1, 6)).toBe(nextInt(b, 1, 6));
  });

  it('nextInt covers the inclusive range', () => {
    const r = createRng(99);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(nextInt(r, 1, 4));
    expect([...seen].sort()).toEqual([1, 2, 3, 4]);
  });
});
