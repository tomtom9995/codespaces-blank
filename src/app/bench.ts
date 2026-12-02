/** Result of a ?bench=1 run. */
export interface BenchResult {
  seconds: number;
  frames: number;
  fps: number;
  /** 95th percentile frame time in ms (stutter). */
  p95: number;
  drawCalls: number;
  triangles: number;
  backend: string;
  quality: string;
  dpr: number;
  /** Bytes transferred for the page so far (Resource Timing), 0 if unknown. */
  bytes: number;
}

/** Collects frame times; `summary` turns them into a result. Pure, testable. */
export class BenchRecorder {
  private readonly times: number[] = [];
  private calls = 0;
  private tris = 0;

  frame(dtMs: number, drawCalls: number, triangles: number): void {
    this.times.push(dtMs);
    this.calls += drawCalls;
    this.tris += triangles;
  }

  get elapsed(): number {
    return this.times.reduce((a, b) => a + b, 0) / 1000;
  }

  summary(extra: Pick<BenchResult, 'backend' | 'quality' | 'dpr' | 'bytes'>): BenchResult {
    const n = this.times.length;
    const sorted = [...this.times].sort((a, b) => a - b);
    const seconds = this.elapsed;
    return {
      seconds,
      frames: n,
      fps: seconds > 0 ? n / seconds : 0,
      p95: sorted[Math.min(n - 1, Math.floor(n * 0.95))] ?? 0,
      drawCalls: n ? Math.round(this.calls / n) : 0,
      triangles: n ? Math.round(this.tris / n) : 0,
      ...extra,
    };
  }
}

/** Page weight from Resource Timing (transfer sizes, falls back to decoded size). */
export function pageBytes(): number {
  try {
    const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const size = (e: PerformanceResourceTiming) => e.transferSize || e.encodedBodySize || 0;
    return entries.reduce((s, e) => s + size(e), nav ? size(nav) : 0);
  } catch {
    return 0;
  }
}

/** Budget from PLAN.md G5: medium ≥ 45 fps, < 200 draw calls, < 15 MB first load. */
export function budgetLines(r: BenchResult): { text: string; ok: boolean }[] {
  const mb = r.bytes / 1024 / 1024;
  return [
    { text: `${r.fps.toFixed(0)} fps (Ziel ≥ 45 auf Mittel)`, ok: r.fps >= 45 },
    { text: `Ruckler: 95 % der Frames ≤ ${r.p95.toFixed(0)} ms`, ok: r.p95 <= 33 },
    { text: `${r.drawCalls} Draw Calls (Ziel < 200)`, ok: r.drawCalls < 200 },
    { text: `${(r.triangles / 1000).toFixed(0)}k Dreiecke`, ok: true },
    { text: r.bytes ? `${mb.toFixed(1)} MB geladen (Ziel < 15)` : 'Ladegröße unbekannt', ok: !r.bytes || mb < 15 },
  ];
}
