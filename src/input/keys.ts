/**
 * Keyboard and input-mode logic, DOM-free so it is unit-testable (P2e).
 * keyboard.ts binds it to the page.
 *
 * - WASD / arrows: move the view (held keys, see panVector)
 * - Q / E: rotate, + / −: zoom
 * - Space: pause / continue, 1 / 2 / 3: speed 1× / 2× / 4×
 * - B Bauen, P Personal, K Speisekarte, M Marketing, O Betrieb, C Check,
 *   F Finanzen, H Hilfe, Esc: close / leave build mode
 */
export type Panel = 'build' | 'staff' | 'menu' | 'marketing' | 'operations' | 'check' | 'finance' | 'help' | 'options';

export type KeyAction =
  | { type: 'pause' }
  | { type: 'speed'; speed: 1 | 2 | 4 }
  | { type: 'zoom'; dir: 1 | -1 }
  | { type: 'rotate'; dir: 1 | -1 }
  | { type: 'escape' }
  | { type: 'open'; panel: Panel };

export interface KeyInput {
  key: string;
  code: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}

/** Shortcut letters (physical keys, so they work on QWERTZ and QWERTY alike). */
export const PANEL_KEYS: Readonly<Record<string, Panel>> = {
  KeyB: 'build',
  KeyP: 'staff',
  KeyK: 'menu',
  KeyM: 'marketing',
  KeyO: 'operations',
  KeyC: 'check',
  KeyF: 'finance',
  KeyH: 'help',
};

/** The shortcut letter of a panel (for tooltips and the help page). */
export function panelKey(panel: Panel): string | null {
  const code = Object.keys(PANEL_KEYS).find((c) => PANEL_KEYS[c] === panel);
  return code ? code.slice(3) : null;
}

const PAN: Readonly<Record<string, [number, number]>> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function isPanKey(code: string): boolean {
  return code in PAN;
}

/** Screen direction (length 0 or 1) of the held movement keys. */
export function panVector(held: Iterable<string>): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (const code of new Set(held)) {
    const d = PAN[code];
    if (d) {
      x += d[0];
      y += d[1];
    }
  }
  const len = Math.hypot(x, y);
  return len ? { x: x / len, y: y / len } : { x: 0, y: 0 };
}

/** What a single key press does (movement keys are handled as held keys instead). */
export function keyAction(e: KeyInput): KeyAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null; // browser and system shortcuts stay untouched
  if (e.code === 'Space') return { type: 'pause' };
  if (e.key === 'Escape') return { type: 'escape' };
  if (e.code === 'Digit1' || e.code === 'Numpad1') return { type: 'speed', speed: 1 };
  if (e.code === 'Digit2' || e.code === 'Numpad2') return { type: 'speed', speed: 2 };
  if (e.code === 'Digit3' || e.code === 'Numpad3' || e.code === 'Digit4' || e.code === 'Numpad4') return { type: 'speed', speed: 4 };
  if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') return { type: 'zoom', dir: 1 };
  if (e.key === '-' || e.code === 'NumpadSubtract') return { type: 'zoom', dir: -1 };
  if (e.code === 'KeyQ') return { type: 'rotate', dir: -1 };
  if (e.code === 'KeyE') return { type: 'rotate', dir: 1 };
  const panel = PANEL_KEYS[e.code];
  return panel ? { type: 'open', panel } : null;
}

/** Touch or mouse/keyboard – decides tooltips, cursor and which controls the help page shows. */
export type InputMode = 'touch' | 'mouse';

/** Start: a device with a fine pointer and hover is used with a mouse. */
export function initialMode(finePointer: boolean, hover: boolean): InputMode {
  return finePointer && hover ? 'mouse' : 'touch';
}

/** Switch at run time: the last thing used wins (iPad with keyboard, touch laptop). */
export function modeAfter(current: InputMode, event: { pointerType?: string; key?: boolean }): InputMode {
  if (event.key) return 'mouse';
  if (event.pointerType === 'mouse') return 'mouse';
  if (event.pointerType === 'touch' || event.pointerType === 'pen') return 'touch';
  return current;
}
