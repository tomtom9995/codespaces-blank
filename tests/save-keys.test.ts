import { afterEach, describe, expect, it } from 'vitest';
import { clearSave, loadGame } from '../src/app/save';
import { createDemoState } from '../src/sim/scenarios';
import { SAVE_VERSION, serialize } from '../src/sim/state';

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};

describe('save keys', () => {
  afterEach(() => store.clear());

  it('finds a save stored under an older version key and moves it', () => {
    const s = createDemoState(9);
    s.cash = 4321;
    // Stored by an older build (same content is fine: migrate() leaves current saves alone).
    store.set(`restaurant-sim-save-v${SAVE_VERSION - 1}`, serialize(s));
    const loaded = loadGame();
    expect(loaded?.cash).toBe(4321);
    expect(store.has(`restaurant-sim-save-v${SAVE_VERSION}`)).toBe(true);
    expect(store.has(`restaurant-sim-save-v${SAVE_VERSION - 1}`)).toBe(false);
  });

  it('new game clears old keys too', () => {
    store.set(`restaurant-sim-save-v${SAVE_VERSION - 2}`, '{}');
    clearSave();
    expect(loadGame()).toBeNull();
  });
});
