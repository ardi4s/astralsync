import { animate } from "motion/react";
import { APPEAR_DURATION, APPEAR_WINDOW_MS, EASE_OUT, appearDelay } from "./motion";

/** Rows that rise in once when a page mounts carry this attribute. */
export const APPEAR_SELECTOR = "[data-appear]";

/** Position among the element's siblings (0-based), the number `nth-child` used. */
export function siblingIndex(element: Element): number {
  const parent = element.parentElement;
  return parent ? Array.prototype.indexOf.call(parent.children, element) : 0;
}

/**
 * Rows appear once, when a page mounts: each `[data-appear]` element inside
 * `root`, present now or added within `windowMs`, rises 8 px and fades in
 * (200 ms ease-out), 24 ms after its previous sibling, capped at 168 ms. Rows
 * that arrive later, or re-render, never animate. Returns a stop function.
 */
export function startRowAppear(root: HTMLElement, windowMs = APPEAR_WINDOW_MS): () => void {
  const seen = new WeakSet<Element>();
  const play = (element: HTMLElement) => {
    if (seen.has(element)) return;
    seen.add(element);
    const controls = animate(
      element,
      { opacity: [0, 1], transform: ["translateY(8px)", "none"] },
      { duration: APPEAR_DURATION, ease: EASE_OUT, delay: appearDelay(siblingIndex(element)) / 1000 },
    );
    // Leave no inline end frame behind: the row's own styles own it at rest.
    const clear = () =>
      // `motion` writes its end frame after the promise settles: clear a frame later.
      requestAnimationFrame(() => {
        element.style.removeProperty("opacity");
        element.style.removeProperty("transform");
      });
    controls.then(clear, clear);
  };
  const scan = (node: Node) => {
    if (!(node instanceof HTMLElement)) return;
    if (node.matches(APPEAR_SELECTOR)) play(node);
    node.querySelectorAll<HTMLElement>(APPEAR_SELECTOR).forEach(play);
  };

  scan(root);
  const observer = new MutationObserver((records) => {
    for (const record of records) record.addedNodes.forEach(scan);
  });
  observer.observe(root, { childList: true, subtree: true });
  const timer = window.setTimeout(() => observer.disconnect(), windowMs);
  return () => {
    window.clearTimeout(timer);
    observer.disconnect();
  };
}
