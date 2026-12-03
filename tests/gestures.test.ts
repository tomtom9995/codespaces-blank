import { describe, expect, it } from 'vitest';
import { GestureTracker, type Point } from '../src/input/gestures';

function setup() {
  const pans: [Point, Point][] = [];
  const pinches: number[] = [];
  const taps: Point[] = [];
  const t = new GestureTracker({
    onPan: (a, b) => pans.push([a, b]),
    onPinch: (_c, f) => pinches.push(f),
    onTap: (p) => taps.push(p),
  });
  return { t, pans, pinches, taps };
}

describe('GestureTracker', () => {
  it('recognises a tap', () => {
    const { t, taps, pans } = setup();
    t.down(1, 100, 100, 0);
    t.move(1, 103, 101);
    t.up(1, 120);
    expect(taps).toEqual([{ x: 100, y: 100 }]);
    expect(pans).toHaveLength(0);
  });

  it('turns a drag into pans and no tap', () => {
    const { t, taps, pans } = setup();
    t.down(1, 100, 100, 0);
    t.move(1, 130, 100);
    t.move(1, 160, 110);
    t.up(1, 100);
    expect(taps).toHaveLength(0);
    expect(pans).toEqual([
      [{ x: 100, y: 100 }, { x: 130, y: 100 }],
      [{ x: 130, y: 100 }, { x: 160, y: 110 }],
    ]);
  });

  it('a long press is not a tap', () => {
    const { t, taps } = setup();
    t.down(1, 50, 50, 0);
    t.up(1, 1000);
    expect(taps).toHaveLength(0);
  });

  it('reports pinch scale and suppresses taps', () => {
    const { t, taps, pinches } = setup();
    t.down(1, 100, 100, 0);
    t.down(2, 200, 100, 10);
    t.move(2, 300, 100);
    t.up(2, 50);
    t.up(1, 60);
    expect(pinches).toHaveLength(1);
    expect(pinches[0]).toBeCloseTo(2, 5);
    expect(taps).toHaveLength(0);
  });
});

describe('GestureTracker hold-drag and rotate', () => {
  it('a still press turns into a hold; moves go to onHoldMove, release to onHoldEnd', () => {
    const events: string[] = [];
    const t = new GestureTracker({
      onHold: () => {
        events.push('hold');
        return true;
      },
      onHoldMove: () => events.push('move'),
      onHoldEnd: () => events.push('end'),
      onPan: () => events.push('pan'),
      onTap: () => events.push('tap'),
    });
    t.down(1, 50, 50, 0);
    t.poll(100);
    expect(events).toEqual([]);
    t.poll(400);
    t.move(1, 80, 90);
    t.up(1, 600);
    expect(events).toEqual(['hold', 'move', 'end']);
  });

  it('a declined hold pans as usual', () => {
    const events: string[] = [];
    const t = new GestureTracker({ onHold: () => false, onPan: () => events.push('pan'), onTap: () => events.push('tap') });
    t.down(1, 50, 50, 0);
    t.poll(400);
    t.move(1, 90, 50);
    t.up(1, 600);
    expect(events).toEqual(['pan']);
  });

  it('reports two-finger rotation', () => {
    let angle = 0;
    const t = new GestureTracker({ onRotate: (_c, a) => (angle += a) });
    t.down(1, 100, 100, 0);
    t.down(2, 200, 100, 0);
    t.move(2, 100, 200);
    expect(angle).toBeCloseTo(Math.PI / 2, 5);
  });
});

describe('GestureTracker robustness (P2d)', () => {
  it('a slow tap still counts when no hold takes over', () => {
    const taps: Point[] = [];
    const t = new GestureTracker({ onHold: () => false, onTap: (p) => taps.push(p) });
    t.down(1, 50, 50, 0);
    t.poll(400);
    t.up(1, 450);
    expect(taps).toHaveLength(1);
  });

  it('a press that stops the gliding camera selects nothing', () => {
    const taps: Point[] = [];
    let gliding = true;
    const t = new GestureTracker({ onDown: () => gliding, onTap: (p) => taps.push(p) });
    t.down(1, 50, 50, 0);
    t.up(1, 80);
    expect(taps).toHaveLength(0);
    gliding = false;
    t.down(1, 50, 50, 100);
    t.up(1, 180);
    expect(taps).toHaveLength(1);
  });

  it('pinching with a slight twist does not rotate; a clear twist rotates fully', () => {
    let angle = 0;
    const t = new GestureTracker({ onRotate: (_c, a) => (angle += a) });
    t.down(1, 100, 100, 0);
    t.down(2, 200, 100, 0);
    t.move(2, 300, 110); // ≈ 3° while spreading the fingers
    expect(angle).toBe(0);
    t.move(2, 100, 200); // now a quarter turn
    expect(angle).toBeCloseTo(Math.PI / 2, 5);
  });

  it('a lost up event does not block the next gesture', () => {
    const taps: Point[] = [];
    const pinches: number[] = [];
    const t = new GestureTracker({ onTap: (p) => taps.push(p), onPinch: (_c, f) => pinches.push(f) });
    t.down(1, 50, 50, 0, true); // its up event never arrives
    t.down(2, 80, 80, 1000, true);
    t.up(2, 1080);
    expect(taps).toEqual([{ x: 80, y: 80 }]);
    expect(pinches).toHaveLength(0);
  });

  it('reports when the last finger lifts or is cancelled', () => {
    let ups = 0;
    const t = new GestureTracker({ onUp: () => ups++ });
    t.down(1, 0, 0, 0);
    t.down(2, 10, 0, 0);
    t.up(1, 10);
    expect(ups).toBe(0);
    t.cancel(2);
    expect(ups).toBe(1);
    t.cancel(2);
    expect(ups).toBe(1);
  });
});
