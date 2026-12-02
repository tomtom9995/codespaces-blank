import { describe, expect, it } from 'vitest';
import { AutoQuality } from '../src/app/quality';

/** Feeds `seconds` of frames at `fps`. */
function run(q: AutoQuality, fps: number, seconds: number): void {
  for (let t = 0; t < seconds; t += 1 / fps) q.tick(1 / fps);
}

describe('auto quality', () => {
  it('keeps high quality on a fast device', () => {
    const applied: string[] = [];
    const q = new AutoQuality('high', (l) => applied.push(l));
    run(q, 60, 60);
    expect(q.level).toBe('high');
    expect(applied).toEqual([]);
  });

  it('steps down at start when slow', () => {
    const q = new AutoQuality('high', () => {});
    run(q, 20, 6);
    expect(q.level).not.toBe('high');
  });

  it('later steps down when a busy evening stays slow, but not for a short hiccup', () => {
    const q = new AutoQuality('high', () => {});
    run(q, 60, 6); // start check passes
    run(q, 18, 8); // one slow window: no change yet
    run(q, 60, 8);
    expect(q.level).toBe('high');
    run(q, 18, 30); // two full slow windows in a row
    expect(q.level).toBe('medium');
  });

  it('ignores huge frame gaps (hidden tab)', () => {
    const q = new AutoQuality('high', () => {});
    run(q, 60, 6);
    for (let i = 0; i < 50; i++) q.tick(2);
    run(q, 60, 20);
    expect(q.level).toBe('high');
  });
});
