import { SAVE_VERSION, deserialize, serialize, type SimState } from '../sim/state';

const keyFor = (version: number) => `restaurant-sim-save-v${version}`;
const KEY = keyFor(SAVE_VERSION);
/** Oldest format migrate() can still upgrade. */
const OLDEST = 4;

/** All storage access is guarded: private mode or blocked storage must not break the game. */
export function saveGame(state: SimState): boolean {
  try {
    localStorage.setItem(KEY, serialize(state));
    return true;
  } catch {
    return false;
  }
}

export function loadGame(): SimState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return deserialize(raw);
  } catch {
    /* fall through to older saves */
  }
  // Older versions were stored under their own key: upgrade the newest one found.
  for (let v = SAVE_VERSION - 1; v >= OLDEST; v--) {
    try {
      const raw = localStorage.getItem(keyFor(v));
      if (!raw) continue;
      const state = deserialize(raw);
      localStorage.setItem(KEY, serialize(state));
      localStorage.removeItem(keyFor(v));
      return state;
    } catch {
      /* try the next older one */
    }
  }
  return null;
}

export function clearSave(): void {
  try {
    for (let v = SAVE_VERSION; v >= OLDEST; v--) localStorage.removeItem(keyFor(v));
  } catch {
    /* ignore */
  }
}

export function getPref(key: string): string | null {
  try {
    return localStorage.getItem(`restaurant-sim-${key}`);
  } catch {
    return null;
  }
}

export function setPref(key: string, value: string): void {
  try {
    localStorage.setItem(`restaurant-sim-${key}`, value);
  } catch {
    /* ignore */
  }
}
