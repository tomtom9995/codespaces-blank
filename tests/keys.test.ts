import { describe, expect, it } from 'vitest';
import { initialMode, keyAction, modeAfter, panelKey, panVector } from '../src/input/keys';

const key = (code: string, key = '', mods: { ctrlKey?: boolean; metaKey?: boolean } = {}) => keyAction({ code, key, ...mods });

describe('keyboard (P2e)', () => {
  it('maps speed, pause, zoom, rotate and escape', () => {
    expect(key('Space', ' ')).toEqual({ type: 'pause' });
    expect(key('Digit1', '1')).toEqual({ type: 'speed', speed: 1 });
    expect(key('Digit2', '2')).toEqual({ type: 'speed', speed: 2 });
    expect(key('Digit3', '3')).toEqual({ type: 'speed', speed: 4 });
    expect(key('BracketRight', '+')).toEqual({ type: 'zoom', dir: 1 });
    expect(key('Slash', '-')).toEqual({ type: 'zoom', dir: -1 });
    expect(key('KeyQ', 'q')).toEqual({ type: 'rotate', dir: -1 });
    expect(key('KeyE', 'e')).toEqual({ type: 'rotate', dir: 1 });
    expect(key('Escape', 'Escape')).toEqual({ type: 'escape' });
  });

  it('opens panels by shortcut letter, independent of the keyboard layout', () => {
    expect(key('KeyP', 'p')).toEqual({ type: 'open', panel: 'staff' });
    expect(key('KeyB', 'b')).toEqual({ type: 'open', panel: 'build' });
    expect(key('KeyK', 'k')).toEqual({ type: 'open', panel: 'menu' });
    expect(panelKey('staff')).toBe('P');
    expect(panelKey('options')).toBeNull();
  });

  it('leaves browser shortcuts alone', () => {
    expect(key('KeyP', 'p', { ctrlKey: true })).toBeNull();
    expect(key('KeyC', 'c', { metaKey: true })).toBeNull();
    expect(key('KeyZ', 'z')).toBeNull();
  });

  it('combines held movement keys into one direction', () => {
    expect(panVector([])).toEqual({ x: 0, y: 0 });
    expect(panVector(['KeyD'])).toEqual({ x: 1, y: 0 });
    expect(panVector(['ArrowUp'])).toEqual({ x: 0, y: -1 });
    const diag = panVector(['KeyW', 'KeyD']);
    expect(diag.x).toBeCloseTo(Math.SQRT1_2, 5);
    expect(diag.y).toBeCloseTo(-Math.SQRT1_2, 5);
    expect(panVector(['KeyA', 'KeyD'])).toEqual({ x: 0, y: 0 });
    expect(panVector(['KeyW', 'ArrowUp'])).toEqual({ x: 0, y: -1 });
  });

  it('detects the input mode and switches at run time', () => {
    expect(initialMode(true, true)).toBe('mouse');
    expect(initialMode(false, false)).toBe('touch');
    expect(modeAfter('mouse', { pointerType: 'touch' })).toBe('touch');
    expect(modeAfter('touch', { pointerType: 'mouse' })).toBe('mouse');
    expect(modeAfter('touch', { key: true })).toBe('mouse');
    expect(modeAfter('touch', { pointerType: 'pen' })).toBe('touch');
    expect(modeAfter('mouse', {})).toBe('mouse');
  });
});
