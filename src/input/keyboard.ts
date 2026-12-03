import { initialMode, isPanKey, keyAction, modeAfter, panVector, type InputMode, type KeyAction } from './keys';

/** Keyboard and input mode bound to the page (logic in keys.ts). */
export interface KeyboardBinding {
  /** Direction of the held movement keys, for the frame loop. */
  pan(): { x: number; y: number };
  readonly mode: InputMode;
}

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));

export function bindKeyboard(onAction: (a: KeyAction) => void, onMode: (m: InputMode) => void): KeyboardBinding {
  const held = new Set<string>();
  let mode = initialMode(matchMedia('(pointer: fine)').matches, matchMedia('(hover: hover)').matches);
  const setMode = (m: InputMode) => {
    if (m === mode && document.documentElement.dataset.input === m) return;
    mode = m;
    document.documentElement.dataset.input = m;
    onMode(m);
  };
  setMode(mode);

  addEventListener(
    'pointerdown',
    (e) => setMode(modeAfter(mode, { pointerType: e.pointerType })),
    { capture: true, passive: true },
  );
  addEventListener('keydown', (e) => {
    if (typing(e.target)) return;
    setMode(modeAfter(mode, { key: true }));
    if (isPanKey(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      held.add(e.code);
      e.preventDefault(); // no page scrolling with the arrow keys
      return;
    }
    if (e.repeat && e.code === 'Space') return;
    const action = keyAction(e);
    if (!action) return;
    e.preventDefault();
    onAction(action);
  });
  addEventListener('keyup', (e) => {
    held.delete(e.code);
    // A focused button would also react to the space bar (click on release).
    if (e.code === 'Space' && !typing(e.target)) e.preventDefault();
  });
  // Keys released while the window was in the background never send keyup.
  addEventListener('blur', () => held.clear());

  return {
    pan: () => panVector(held),
    get mode() {
      return mode;
    },
  };
}
