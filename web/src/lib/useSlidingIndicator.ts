import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { EASE_OUT, EASE_STANDARD, INSTANT, PLAYED } from "./motion";

export type IndicatorRect = { x: number; y: number; w: number; h: number };

/** Box of `item` relative to its offset parent, or null when nothing is active. */
export function measureIndicator(
  item: Pick<HTMLElement, "offsetLeft" | "offsetTop" | "offsetWidth" | "offsetHeight"> | null,
  allowEmpty = false,
): IndicatorRect | null {
  if (!item) return null;
  if (!allowEmpty && (item.offsetWidth === 0 || item.offsetHeight === 0)) return null;
  return { x: item.offsetLeft, y: item.offsetTop, w: item.offsetWidth, h: item.offsetHeight };
}

export function sameRect(a: IndicatorRect | null, b: IndicatorRect | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

/**
 * `motion` target for the pill: position, size and opacity; hidden until
 * measured. `keepCssUntilPlaced` leaves opacity to the stylesheet until the
 * first measurement (the tab bar pill, which the web layout never measures).
 */
export function indicatorTarget(rect: IndicatorRect | null, keepCssUntilPlaced = false) {
  if (!rect) return keepCssUntilPlaced ? {} : { opacity: 0 };
  return { x: rect.x, y: rect.y, width: rect.w, height: rect.h, opacity: 1 };
}

export type PillSpeed = "web" | "any" | "tabbar";

/**
 * How the pill moves: the snappy spring as the CSS played it (360 ms on the web,
 * 380 ms in the tab bar), opacity on a short tween. The first placement and
 * reduced motion jump.
 */
export function indicatorTransition(speed: PillSpeed, animate: boolean, reduced: boolean | null) {
  if (!animate || reduced) return INSTANT;
  return speed === "tabbar"
    ? { default: PLAYED.snappy380, opacity: { duration: 0.12, ease: EASE_OUT } }
    : { default: PLAYED.snappy360, opacity: { duration: 0.15, ease: EASE_STANDARD } };
}

/**
 * Measures the active item of a group (chips, layout toggle, sidebar nav, tab
 * bar) for one background pill that slides to it. `selector` finds the active
 * item inside `container`; `key` changes when the selection changes. The first
 * placement does not animate, so the pill never flies in from a corner.
 * `allowEmpty` keeps a hidden item's empty box (the tab bar keeps its pill
 * while the bar is hidden, so it does not fade back in).
 */
export function useSlidingIndicator(
  container: RefObject<HTMLElement | null>,
  selector: string,
  key: unknown,
  allowEmpty = false,
) {
  const [rect, setRect] = useState<IndicatorRect | null>(null);
  const [animate, setAnimate] = useState(false);
  const placed = useRef(false);

  const measure = useCallback(() => {
    const item = container.current?.querySelector<HTMLElement>(selector) ?? null;
    const next = measureIndicator(item, allowEmpty);
    setRect((previous) => (sameRect(previous, next) ? previous : next));
  }, [container, selector, allowEmpty]);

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

  return { rect, animate };
}
