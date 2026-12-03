/** Small settings in localStorage. No imports: lang.ts reads them before any other module runs. */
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
