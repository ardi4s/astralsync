import { useLayoutEffect, useRef, type RefObject } from "react";

export type Point = { x: number; y: number };

/** How far each still-present key moved, ignoring sub-pixel jitter. */
export function flipDeltas(before: Map<string, Point>, after: Map<string, Point>, min = 0.5): Map<string, Point> {
  const out = new Map<string, Point>();
  for (const [key, next] of after) {
    const prev = before.get(key);
    if (!prev) continue;
    const dx = prev.x - next.x;
    const dy = prev.y - next.y;
    if (Math.abs(dx) >= min || Math.abs(dy) >= min) out.set(key, { x: dx, y: dy });
  }
  return out;
}

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * FLIP for a wrapping list: children with `data-flip` keep their old position for
 * one frame and glide to the new one (transform only) when the list changes.
 * Used where a view transition would freeze typing, e.g. the tag editor.
 */
export function useFlip(container: RefObject<HTMLElement | null>, deps: unknown) {
  const last = useRef<Map<string, Point>>(new Map());

  useLayoutEffect(() => {
    const root = container.current;
    if (!root) return;
    const now = new Map<string, Point>();
    const elements = new Map<string, HTMLElement>();
    for (const element of root.querySelectorAll<HTMLElement>("[data-flip]")) {
      const key = element.dataset.flip!;
      const rect = element.getBoundingClientRect();
      now.set(key, { x: rect.left, y: rect.top });
      elements.set(key, element);
    }
    if (!reducedMotion() && typeof Element !== "undefined" && "animate" in Element.prototype) {
      const easing =
        getComputedStyle(document.documentElement).getPropertyValue("--as-spring-snappy").trim() || "ease-out";
      for (const [key, delta] of flipDeltas(last.current, now)) {
        elements.get(key)?.animate(
          [{ transform: `translate(${delta.x}px, ${delta.y}px)` }, { transform: "translate(0, 0)" }],
          { duration: 360, easing },
        );
      }
    }
    last.current = now;
  }, [container, deps]);
}
