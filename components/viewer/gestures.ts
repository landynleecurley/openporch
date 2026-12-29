export type Point = { x: number; y: number };
type Reactions = {
  /** Two fingers apart or together, or the wheel with Ctrl held, which is also what a trackpad's pinch sends. */
  zoom?: (by: number, at: Point) => void;
  /** A finger swept sideways. */
  step?: (by: 1 | -1) => void;
};

/** Whether a finger moving sideways here scrolls something. */
export const scrollsSideways = (el: Element | null): boolean => {
  if (!el) return false;
  const { overflowX } = el.ownerDocument.defaultView!.getComputedStyle(el);
  const scrolls = /auto|scroll/.test(overflowX) || el === el.ownerDocument.documentElement;
  return (scrolls && el.scrollWidth > el.clientWidth + 1) || scrollsSideways(el.parentElement);
};

/** Listens until the function it returns is called. */
export function onGestures(target: HTMLElement | Document, { zoom, step }: Reactions): () => void {
  const stop = new AbortController();
  const on = <E extends Event>(name: string, run: (e: E) => void) => target.addEventListener(name, run as EventListener, { signal: stop.signal, passive: false });
  let gap = 0;
  let start: Point | null = null;
  const between = ([a, b]: TouchList) => ({ gap: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), at: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 } });

  on<TouchEvent>('touchstart', (e) => {
    const one = e.touches.length === 1;
    start = one && !scrollsSideways(e.target as Element) ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    gap = e.touches.length === 2 ? between(e.touches).gap : 0;
  });
  on<TouchEvent>('touchend', (e) => {
    const touch = e.changedTouches[0];
    if (step && start && e.touches.length === 0) {
      const [x, y] = [touch.clientX - start.x, touch.clientY - start.y];
      if (Math.abs(x) > 60 && Math.abs(x) > 2 * Math.abs(y)) step(x < 0 ? 1 : -1);
    }
    start = null;
    if (e.touches.length < 2) gap = 0;
  });
  if (zoom) {
    on<TouchEvent>('touchmove', (e) => {
      if (e.touches.length !== 2 || !gap) return;
      e.preventDefault();
      const now = between(e.touches);
      zoom(now.gap / gap, now.at);
      gap = now.gap;
    });
    on<WheelEvent>('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoom(Math.exp(-Math.max(-50, Math.min(50, e.deltaY)) / 100), { x: e.clientX, y: e.clientY });
    });
    // Safari on a Mac has its own events for the trackpad. iPhones send them too, next to touches.
    let last = 1;
    type Pinch = UIEvent & { scale: number; clientX: number; clientY: number };
    on<Pinch>('gesturestart', (e) => { e.preventDefault(); last = 1; });
    on<Pinch>('gesturechange', (e) => {
      e.preventDefault();
      if (!gap) zoom(e.scale / last, { x: e.clientX, y: e.clientY });
      last = e.scale;
    });
  }
  return () => stop.abort();
}

/** Resizes what's inside a scrolling box, keeping the spot under the pointer where it is. */
export function resizeAround(scroller: Element, content: Element, at: Point, resize: () => void) {
  const before = content.getBoundingClientRect();
  resize();
  const after = content.getBoundingClientRect();
  // Not "scrollBy": in a frame, Safari on phones goes twice as far.
  scroller.scrollTo({
    left: scroller.scrollLeft + after.left + ((at.x - before.left) / before.width) * after.width - at.x,
    top: scroller.scrollTop + after.top + ((at.y - before.top) / before.height) * after.height - at.y,
    behavior: 'instant',
  });
}
