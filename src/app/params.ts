export interface AppParams {
  debug: boolean;
  scenario: string | null;
  /** Explicit ?seed=, or null. */
  seed: number | null;
  /** ?bench=1: 10 s performance measurement (implies the demo scenario). */
  bench: boolean;
  /** ?menu=1: show the start screen also in the demo (layout check). */
  menu: boolean;
}

export function parseParams(search: string): AppParams {
  const q = new URLSearchParams(search);
  const seedRaw = Number(q.get('seed'));
  return {
    debug: q.get('debug') === '1',
    scenario: q.get('bench') === '1' ? 'demo' : q.get('scenario'),
    bench: q.get('bench') === '1',
    menu: q.get('menu') === '1',
    seed: Number.isFinite(seedRaw) && seedRaw !== 0 ? Math.floor(seedRaw) : null,
  };
}
