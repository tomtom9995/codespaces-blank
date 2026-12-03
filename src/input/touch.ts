import { GestureTracker, type GestureHandlers } from './gestures';

/**
 * Binds pointer + wheel events on the canvas to the gesture tracker.
 * Returns an unbind function.
 */
export function bindTouchInput(
  el: HTMLElement,
  handlers: GestureHandlers & { onWheelZoom?: (x: number, y: number, factor: number) => void },
): () => void {
  const tracker = new GestureTracker(handlers);

  const local = (e: PointerEvent | WheelEvent) => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  let holdTimer = 0;
  // Mouse: dragging with the right or middle button rotates the view (P2e).
  let turning: { id: number; x: number } | null = null;
  const onDown = (e: PointerEvent) => {
    el.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse' && (e.button === 1 || e.button === 2)) {
      e.preventDefault();
      turning = { id: e.pointerId, x: e.clientX };
      return;
    }
    const p = local(e);
    tracker.down(e.pointerId, p.x, p.y, e.timeStamp, e.isPrimary);
    // Poll for press-and-hold while the finger rests.
    window.clearInterval(holdTimer);
    holdTimer = window.setInterval(() => {
      tracker.poll(performance.now());
      if (tracker.activePointers === 0 || tracker.isHolding) window.clearInterval(holdTimer);
    }, 50);
  };
  const onMove = (e: PointerEvent) => {
    if (turning?.id === e.pointerId) {
      handlers.onRotate?.(local(e), (e.clientX - turning.x) * 0.006);
      turning.x = e.clientX;
      return;
    }
    const p = local(e);
    tracker.move(e.pointerId, p.x, p.y);
  };
  const onUp = (e: PointerEvent) => {
    if (turning?.id === e.pointerId) turning = null;
    else tracker.up(e.pointerId, e.timeStamp);
  };
  const onCancel = (e: PointerEvent) => {
    if (turning?.id === e.pointerId) turning = null;
    else tracker.cancel(e.pointerId);
  };
  // Capture lost without an up event (system gesture, alert): forget that finger.
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const p = local(e);
    handlers.onWheelZoom?.(p.x, p.y, Math.exp(-e.deltaY * 0.0015));
  };
  // iOS Safari fires proprietary gesture events for pinch; block page zoom.
  const block = (e: Event) => e.preventDefault();

  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onCancel);
  el.addEventListener('lostpointercapture', onCancel);
  el.addEventListener('wheel', onWheel, { passive: false });
  el.addEventListener('contextmenu', block);
  document.addEventListener('gesturestart', block);
  document.addEventListener('dblclick', block);

  return () => {
    el.removeEventListener('pointerdown', onDown);
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerup', onUp);
    el.removeEventListener('pointercancel', onCancel);
    el.removeEventListener('lostpointercapture', onCancel);
    el.removeEventListener('wheel', onWheel);
    el.removeEventListener('contextmenu', block);
    document.removeEventListener('gesturestart', block);
    document.removeEventListener('dblclick', block);
  };
}
