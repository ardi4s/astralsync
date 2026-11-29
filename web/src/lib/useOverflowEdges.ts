import { useEffect, useState, type RefObject } from "react";

/** Which ends of a scroll box still hide content, for the edge fades. */
export function overflowEdges(scrollLeft: number, clientWidth: number, scrollWidth: number) {
  return { start: scrollLeft > 1, end: scrollLeft + clientWidth < scrollWidth - 1 };
}

/**
 * Tracks whether a sideways-scrolling row hides content at its start or end, so the
 * row can fade that side. Re-measures on scroll, when the box or any child changes
 * size (counts arriving, chips added) and when web fonts finish loading, which widens
 * the chips without resizing the box.
 */
export function useOverflowEdges(ref: RefObject<HTMLElement | null>, dependency: unknown) {
  const [edges, setEdges] = useState({ start: false, end: false });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const next = overflowEdges(element.scrollLeft, element.clientWidth, element.scrollWidth);
      setEdges((current) => (current.start === next.start && current.end === next.end ? current : next));
    };
    update();
    element.addEventListener("scroll", update, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(element);
    for (const child of Array.from(element.children)) observer?.observe(child);
    void document.fonts?.ready.then(update);
    return () => {
      element.removeEventListener("scroll", update);
      observer?.disconnect();
    };
  }, [ref, dependency]);
  return edges;
}
