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
  /** Two-finger twist: angle delta in radians. */
  onRotate?: (center: Point, deltaAngle: number) => void;
  onTap?: (at: Point) => void;
  /** Press-and-hold without moving. Return true to take over the drag (else it pans). */
  onHold?: (at: Point) => boolean;
  onHoldMove?: (at: Point) => void;
  onHoldEnd?: (at: Point) => void;
  onHoldCancel?: () => void;
}

/** Max travel (px) for a press to still count as a tap. */
export const TAP_SLOP = 10;
/** Max duration (ms) for a tap. */
export const TAP_MAX_MS = 350;
/** Press duration (ms) that starts a hold-drag. */
export const HOLD_MS = 320;

interface Tracked {
  start: Point;
  last: Point;
  startTime: number;
}

export class GestureTracker {
  private readonly pointers = new Map<number, Tracked>();
  /** False once the current interaction moved too far, lasted too long or used two fingers. */
  private tapCandidate = false;
  private holding = false;
  /** Hold was offered and declined: behave like a normal pan. */
  private holdDeclined = false;

  constructor(private readonly handlers: GestureHandlers) {}

  get activePointers(): number {
    return this.pointers.size;
  }

  down(id: number, x: number, y: number, time: number): void {
    const p = { x, y };
    this.pointers.set(id, { start: p, last: p, startTime: time });
    this.tapCandidate = this.pointers.size === 1;
    this.holdDeclined = false;
    if (this.pointers.size > 1 && this.holding) {
      this.holding = false;
      this.handlers.onHoldCancel?.();
    }
  }

  get isHolding(): boolean {
    return this.holding;
  }

  /** Call periodically while a pointer is down; starts a hold when due. */
  poll(time: number): void {
    if (this.holding || this.holdDeclined || !this.tapCandidate || this.pointers.size !== 1) return;
    const t = [...this.pointers.values()][0];
    if (!t || time - t.startTime < HOLD_MS || dist(t.start, t.last) > TAP_SLOP) return;
    this.tapCandidate = false;
    if (this.handlers.onHold?.(t.last)) this.holding = true;
    else this.holdDeclined = true;
  }

  move(id: number, x: number, y: number): void {
    const tracked = this.pointers.get(id);
    if (!tracked) return;
    const to = { x, y };

    if (this.pointers.size === 1 && this.holding) {
      tracked.last = to;
      this.handlers.onHoldMove?.(to);
      return;
    }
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
      const a0 = Math.atan2(tracked.last.y - other.last.y, tracked.last.x - other.last.x);
      const a1 = Math.atan2(to.y - other.last.y, to.x - other.last.x);
      let da = a1 - a0;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > 1e-4) this.handlers.onRotate?.(midAfter, da);
      this.handlers.onPan?.(midBefore, midAfter);
    }
    tracked.last = to;
  }

  up(id: number, time: number): void {
    const tracked = this.pointers.get(id);
    if (!tracked) return;
    this.pointers.delete(id);
    if (this.holding) {
      this.holding = false;
      if (this.pointers.size === 0) this.handlers.onHoldEnd?.(tracked.last);
      else this.handlers.onHoldCancel?.();
      return;
    }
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
    if (this.holding) {
      this.holding = false;
      this.handlers.onHoldCancel?.();
    }
  }
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function mid(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
