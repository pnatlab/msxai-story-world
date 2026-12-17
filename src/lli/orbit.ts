export interface OrbitInput { azimuth?: number; elevation?: number; zoom?: number }
export const AZIMUTH_PER_PIXEL = Math.PI / 260;
export const ELEVATION_PER_PIXEL = .005;
export const ELEVATION_LIMIT = .88;
export const MIN_DISTANCE = 11;
export const MAX_DISTANCE = 24;

/** The map alone owns gestures; controls and document scrolling elsewhere stay native. */
export function bindOrbit(map: HTMLElement, enabled: () => boolean, move: (input: OrbitInput) => void) {
  const pointers = new Map<number, { x: number; y: number }>();
  let dragged = false;
  let travel = 0;
  let suppressUntil = 0;
  const reset = () => { pointers.clear(); map.classList.remove("is-dragging"); };
  map.addEventListener("pointerdown", event => {
    if (!enabled() || event.button !== 0) return;
    if (!pointers.size) { dragged = false; travel = 0; suppressUntil = 0; }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size > 1) dragged = true;
  });
  map.addEventListener("pointermove", event => {
    const from = pointers.get(event.pointerId);
    if (!from || !enabled()) return;
    const dx = event.clientX - from.x, dy = event.clientY - from.y;
    travel += Math.hypot(dx, dy);
    const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!dragged && travel < 6) return;
    dragged = true;
    map.setPointerCapture(event.pointerId);
    map.classList.add("is-dragging");
    if (other) {
      const oldGap = Math.hypot(from.x-other.x, from.y-other.y);
      const gap = Math.hypot(event.clientX-other.x, event.clientY-other.y);
      move({ zoom: Math.log(Math.max(12, oldGap)/Math.max(12, gap)) });
    } else {
      move({ azimuth: -dx * AZIMUTH_PER_PIXEL, elevation: dy * ELEVATION_PER_PIXEL });
    }
  });
  const release = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) return;
    if (dragged) suppressUntil = performance.now() + 400;
    if (!pointers.size) reset();
  };
  map.addEventListener("pointerup", release);
  map.addEventListener("pointercancel", release);
  map.addEventListener("lostpointercapture", event => {
    // A touch on a button implicitly captures there first. Transferring
    // capture to the map must keep the pointer in the active gesture.
    if (!map.hasPointerCapture(event.pointerId)) release(event);
  });
  map.addEventListener("pointerleave", event => {
    if (!map.hasPointerCapture(event.pointerId)) release(event);
  });
  map.addEventListener("click", event => {
    if (event.detail && performance.now() < suppressUntil) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  map.addEventListener("wheel", event => {
    if (!enabled() || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? map.clientHeight : 1;
    move({ zoom: Math.max(-.25, Math.min(.25, scale*event.deltaY*.0013)) });
  }, { passive: false });
  return reset;
}
