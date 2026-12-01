export interface AppParams {
  debug: boolean;
  scenario: string | null;
  seed: number;
}

export function parseParams(search: string): AppParams {
  const q = new URLSearchParams(search);
  const seedRaw = Number(q.get('seed'));
  return {
    debug: q.get('debug') === '1',
    scenario: q.get('scenario'),
    seed: Number.isFinite(seedRaw) && seedRaw !== 0 ? Math.floor(seedRaw) : 12345,
  };
}
