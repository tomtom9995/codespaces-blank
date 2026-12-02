import { describe, expect, it } from 'vitest';
import { stepSim } from '../src/sim/sim';
import { createSimState, deserialize, serialize } from '../src/sim/state';

describe('sim state', () => {
  it('has a lot with the 12×16 main room, terrace rows and garden', () => {
    const s = createSimState(1);
    expect(s.grid).toEqual({ width: 20, depth: 19 });
  });

  it('round-trips through JSON', () => {
    const s = createSimState(5);
    for (let i = 0; i < 25; i++) stepSim(s);
    expect(deserialize(serialize(s))).toEqual(s);
  });
});
