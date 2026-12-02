import { describe, expect, it } from 'vitest';
import { BenchRecorder, budgetLines } from '../src/app/bench';
import { parseParams } from '../src/app/params';

describe('bench', () => {
  it('summarises frame times', () => {
    const b = new BenchRecorder();
    for (let i = 0; i < 95; i++) b.frame(16, 150, 40000);
    for (let i = 0; i < 5; i++) b.frame(50, 150, 40000);
    const r = b.summary({ backend: 'WebGL2', quality: 'Mittel', dpr: 1.5, bytes: 5 * 1024 * 1024 });
    expect(r.frames).toBe(100);
    expect(r.seconds).toBeCloseTo(1.77, 2);
    expect(r.fps).toBeCloseTo(56.5, 0);
    expect(r.p95).toBe(50);
    expect(r.drawCalls).toBe(150);
    const lines = budgetLines(r);
    expect(lines[0]!.ok).toBe(true);
    expect(lines[2]!.ok).toBe(true);
    expect(lines[4]!.text).toContain('5.0 MB');
  });

  it('?bench=1 starts the demo', () => {
    const p = parseParams('?bench=1');
    expect(p.bench).toBe(true);
    expect(p.scenario).toBe('demo');
  });
});
