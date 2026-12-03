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
  const onDown = (e: PointerEvent) => {
    el.setPointerCapture(e.pointerId);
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
    const p = local(e);
    tracker.move(e.pointerId, p.x, p.y);
  };
  const onUp = (e: PointerEvent) => tracker.up(e.pointerId, e.timeStamp);
  const onCancel = (e: PointerEvent) => tracker.cancel(e.pointerId);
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
  document.addEventListener('gesturestart', block);
  document.addEventListener('dblclick', block);

  return () => {
    el.removeEventListener('pointerdown', onDown);
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerup', onUp);
    el.removeEventListener('pointercancel', onCancel);
    el.removeEventListener('lostpointercapture', onCancel);
    el.removeEventListener('wheel', onWheel);
    document.removeEventListener('gesturestart', block);
    document.removeEventListener('dblclick', block);
  };
}
