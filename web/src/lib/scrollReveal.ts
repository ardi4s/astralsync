import { animate } from "motion/react";
import { EASE_OUT, MOTION, WEB_SHIFT } from "./motion";
import { REVEAL_SELECTOR } from "./rowAppear";

/** Distance (px) the revealed element rises. */
export const REVEAL_SHIFT = WEB_SHIFT * 2;

/** True when the element starts at or below the bottom of the viewport: the only ones that wait to be revealed. */
export function startsBelowFold(top: number, viewportHeight: number): boolean {
  return top >= viewportHeight;
}

/**
 * Reveal on scroll: an element marked `data-reveal` that starts below the fold waits at
 * opacity 0, 12 px low, and rises into place the first time it scrolls into view
 * (IntersectionObserver, 200 ms ease-out). Elements already on screen are left alone
 * (rowAppear gives those their entrance). Nothing waits on the animation: the element is
 * in the layout, focusable and clickable throughout, and keyboard focus reveals it (the
 * browser scrolls it into view). Returns a stop function that reveals whatever is pending.
 */
export function startScrollReveal(root: HTMLElement): () => void {
  if (typeof IntersectionObserver === "undefined") return () => undefined;
  const pending = new Set<HTMLElement>();
  const seen = new WeakSet<Element>();

  const show = (element: HTMLElement, animated: boolean) => {
    pending.delete(element);
    io.unobserve(element);
    if (!animated) {
      element.style.removeProperty("opacity");
      element.style.removeProperty("transform");
      return;
    }
    const controls = animate(
      element,
      { opacity: [0, 1], transform: [`translateY(${REVEAL_SHIFT}px)`, "none"] },
      { duration: MOTION.fast, ease: EASE_OUT },
    );
    const clear = () =>
      requestAnimationFrame(() => {
        element.style.removeProperty("opacity");
        element.style.removeProperty("transform");
      });
    controls.then(clear, clear);
  };

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && entry.target instanceof HTMLElement && pending.has(entry.target)) {
          show(entry.target, true);
        }
      }
    },
    { rootMargin: "0px 0px -8% 0px" },
  );

  const arm = (element: HTMLElement) => {
    if (seen.has(element)) return;
    seen.add(element);
    if (!startsBelowFold(element.getBoundingClientRect().top, window.innerHeight)) return;
    element.style.opacity = "0";
    element.style.transform = `translateY(${REVEAL_SHIFT}px)`;
    pending.add(element);
    io.observe(element);
  };
  const scan = (node: Node) => {
    if (!(node instanceof HTMLElement)) return;
    if (node.matches(REVEAL_SELECTOR)) arm(node);
    node.querySelectorAll<HTMLElement>(REVEAL_SELECTOR).forEach(arm);
  };

  scan(root);
  const observer = new MutationObserver((records) => {
    for (const record of records) record.addedNodes.forEach(scan);
  });
  observer.observe(root, { childList: true, subtree: true });
  return () => {
    observer.disconnect();
    io.disconnect();
    for (const element of pending) show(element, false);
    pending.clear();
  };
}
