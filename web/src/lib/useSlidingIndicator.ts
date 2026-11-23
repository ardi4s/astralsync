import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";

export type IndicatorRect = { x: number; y: number; w: number; h: number };

/** Box of `item` relative to its offset parent, or null when nothing is active. */
export function measureIndicator(
  item: Pick<HTMLElement, "offsetLeft" | "offsetTop" | "offsetWidth" | "offsetHeight"> | null,
): IndicatorRect | null {
  if (!item || item.offsetWidth === 0 || item.offsetHeight === 0) return null;
  return { x: item.offsetLeft, y: item.offsetTop, w: item.offsetWidth, h: item.offsetHeight };
}

export function sameRect(a: IndicatorRect | null, b: IndicatorRect | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

/** Inline style for the pill: size and transform only, hidden until measured. */
export function indicatorStyle(rect: IndicatorRect | null): CSSProperties {
  if (!rect) return { opacity: 0 };
  return { width: rect.w, height: rect.h, transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`, opacity: 1 };
}

/**
 * One background pill that slides to the active item of a group (chips, layout
 * toggle, sidebar nav), like the phone tab bar. `selector` finds the active item
 * inside `container`; `key` changes when the selection changes. The first
 * placement does not animate, so the pill never flies in from a corner.
 */
export function useSlidingIndicator(
  container: RefObject<HTMLElement | null>,
  selector: string,
  key: unknown,
) {
  const [rect, setRect] = useState<IndicatorRect | null>(null);
  const [animate, setAnimate] = useState(false);
  const placed = useRef(false);

  const measure = useCallback(() => {
    const item = container.current?.querySelector<HTMLElement>(selector) ?? null;
    const next = measureIndicator(item);
    setRect((previous) => (sameRect(previous, next) ? previous : next));
  }, [container, selector]);

  useLayoutEffect(() => {
    measure();
    const element = container.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
    return () => observer.disconnect();
  }, [measure, container, key]);

  useEffect(() => {
    if (placed.current || !rect) return;
    placed.current = true;
    const frame = window.requestAnimationFrame(() => setAnimate(true));
    return () => window.cancelAnimationFrame(frame);
  }, [rect]);

  return { style: indicatorStyle(rect), animate, visible: rect !== null };
}
