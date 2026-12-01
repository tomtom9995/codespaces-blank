import { SAVE_VERSION, deserialize, serialize, type SimState } from '../sim/state';

const KEY = `restaurant-sim-save-v${SAVE_VERSION}`;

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
    return raw ? deserialize(raw) : null;
  } catch {
    return null;
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(KEY);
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
