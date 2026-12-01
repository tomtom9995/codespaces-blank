export interface AppParams {
  debug: boolean;
  scenario: string | null;
  /** Explicit ?seed=, or null. */
  seed: number | null;
}

export function parseParams(search: string): AppParams {
  const q = new URLSearchParams(search);
  const seedRaw = Number(q.get('seed'));
  return {
    debug: q.get('debug') === '1',
    scenario: q.get('scenario'),
    seed: Number.isFinite(seedRaw) && seedRaw !== 0 ? Math.floor(seedRaw) : null,
  };
}
