/**
 * DOM-free gesture recogniser. Feed it pointer events (id, x, y, time) and it
 * reports pan / pinch / tap through callbacks. Kept pure so it is unit-testable.
 *
 * - 1 pointer moving  → pan (previous + current screen position)
 * - 2 pointers        → pinch (midpoint + scale factor since last move), midpoint also pans
 * - short, still press → tap
 */
export interface Point {
  x: number;
  y: number;
}

export interface GestureHandlers {
  onPan?: (from: Point, to: Point) => void;
  onPinch?: (center: Point, scaleFactor: number) => void;
  onTap?: (at: Point) => void;
}

/** Max travel (px) for a press to still count as a tap. */
export const TAP_SLOP = 10;
/** Max duration (ms) for a tap. */
export const TAP_MAX_MS = 350;

interface Tracked {
  start: Point;
  last: Point;
  startTime: number;
}

export class GestureTracker {
  private readonly pointers = new Map<number, Tracked>();
  /** False once the current interaction moved too far, lasted too long or used two fingers. */
  private tapCandidate = false;

  constructor(private readonly handlers: GestureHandlers) {}

  get activePointers(): number {
    return this.pointers.size;
  }

  down(id: number, x: number, y: number, time: number): void {
    const p = { x, y };
    this.pointers.set(id, { start: p, last: p, startTime: time });
    this.tapCandidate = this.pointers.size === 1;
  }

  move(id: number, x: number, y: number): void {
    const tracked = this.pointers.get(id);
    if (!tracked) return;
    const to = { x, y };

    if (this.pointers.size === 1) {
      if (dist(tracked.start, to) > TAP_SLOP) this.tapCandidate = false;
      // Hold back small jitter while the press may still become a tap.
      if (!this.tapCandidate) this.handlers.onPan?.(tracked.last, to);
      if (!this.tapCandidate) tracked.last = to;
      return;
    }

    if (this.pointers.size === 2) {
      const other = [...this.pointers.entries()].find(([pid]) => pid !== id)?.[1];
      if (!other) return;
      const before = dist(tracked.last, other.last);
      const after = dist(to, other.last);
      const midBefore = mid(tracked.last, other.last);
      const midAfter = mid(to, other.last);
      if (before > 0 && after > 0) this.handlers.onPinch?.(midAfter, after / before);
      this.handlers.onPan?.(midBefore, midAfter);
    }
    tracked.last = to;
  }

  up(id: number, time: number): void {
    const tracked = this.pointers.get(id);
    if (!tracked) return;
    this.pointers.delete(id);
    if (
      this.tapCandidate &&
      this.pointers.size === 0 &&
      time - tracked.startTime <= TAP_MAX_MS &&
      dist(tracked.start, tracked.last) <= TAP_SLOP
    ) {
      this.handlers.onTap?.(tracked.start);
    }
    if (this.pointers.size > 0) {
      this.tapCandidate = false;
      // Re-anchor the remaining finger so the pan does not jump.
      for (const t of this.pointers.values()) t.start = t.last;
    }
  }

  cancel(id: number): void {
    this.pointers.delete(id);
    this.tapCandidate = false;
  }
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function mid(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
