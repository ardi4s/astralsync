import { animate } from "motion/react";
import { APPEAR_DURATION, APPEAR_WINDOW_MS, EASE_OUT, MOTION, WEB_SHIFT, appearDelay, webAppearDelay } from "./motion";

/** Rows that rise in once when a page mounts carry this attribute. */
export const APPEAR_SELECTOR = "[data-appear]";
/** Elements that reveal when scrolled into view (scrollReveal.ts). Below the fold, rowAppear leaves them to it. */
export const REVEAL_SELECTOR = "[data-reveal]";
/** A loading skeleton. When one is replaced by content, the content fades in whatever the page's age. */
export const SKELETON_SELECTOR = '[aria-busy="true"], [data-skeleton]';

/** Position among the element's siblings (0-based), the number `nth-child` used. */
export function siblingIndex(element: Element): number {
  const parent = element.parentElement;
  return parent ? Array.prototype.indexOf.call(parent.children, element) : 0;
}

type Options = {
  windowMs?: number;
  /** Phone: 8 px, 24 ms apart, 7 rows. Web: 6 px, 30 ms apart, 10 rows. */
  phone?: boolean;
};

function belowFold(element: Element): boolean {
  return element.getBoundingClientRect().top > window.innerHeight;
}

/**
 * Rows appear once, when a page mounts: each `[data-appear]` element inside
 * `root`, present now or added within `windowMs`, rises and fades in
 * (200 ms ease-out), a little after its previous sibling. Rows that arrive
 * later, or re-render, never animate, except content that replaces a loading
 * skeleton: that fades in whenever it arrives, so nothing flashes in.
 *
 * Rows below the fold are not animated (a 688-row history would otherwise start
 * 688 animations for nothing). Returns a stop function.
 */
export function startRowAppear(root: HTMLElement, options: Options | number = {}): () => void {
  const { windowMs = APPEAR_WINDOW_MS, phone = true } = typeof options === "number" ? { windowMs: options } : options;
  const seen = new WeakSet<Element>();
  const clearLater = (element: HTMLElement, controls: { then: (a: () => void, b: () => void) => unknown }) => {
    // Leave no inline end frame behind: the row's own styles own it at rest.
    const clear = () =>
      // `motion` writes its end frame after the promise settles: clear a frame later.
      requestAnimationFrame(() => {
        element.style.removeProperty("opacity");
        element.style.removeProperty("transform");
      });
    controls.then(clear, clear);
  };
  const play = (element: HTMLElement) => {
    if (seen.has(element)) return;
    seen.add(element);
    // Scroll reveal owns what starts below the fold; anything else off screen needs no entrance.
    if (belowFold(element)) return;
    const index = siblingIndex(element);
    const delay = (phone ? appearDelay(index) : webAppearDelay(index)) / 1000;
    const shift = phone ? 8 : WEB_SHIFT;
    clearLater(
      element,
      animate(
        element,
        { opacity: [0, 1], transform: [`translateY(${shift}px)`, "none"] },
        { duration: phone ? APPEAR_DURATION : MOTION.fast, ease: EASE_OUT, delay },
      ),
    );
  };
  /** Content that replaces a skeleton and has no rows of its own: a plain fade. */
  const fadeIn = (element: HTMLElement) => {
    if (seen.has(element) || belowFold(element)) return;
    seen.add(element);
    clearLater(element, animate(element, { opacity: [0, 1] }, { duration: MOTION.fast, ease: EASE_OUT }));
  };
  const scan = (node: Node) => {
    if (!(node instanceof HTMLElement)) return;
    if (node.matches(APPEAR_SELECTOR)) play(node);
    node.querySelectorAll<HTMLElement>(APPEAR_SELECTOR).forEach(play);
  };
  const isSkeleton = (node: Node) =>
    node instanceof Element && (node.matches(SKELETON_SELECTOR) || node.querySelector(SKELETON_SELECTOR) !== null);

  scan(root);
  let open = true;
  const observer = new MutationObserver((records) => {
    const handoff = records.some((record) => Array.prototype.some.call(record.removedNodes, isSkeleton));
    for (const record of records) {
      record.addedNodes.forEach((node) => {
        if (!open && !handoff) return;
        if (isSkeleton(node)) return;
        if (node instanceof HTMLElement && !node.matches(APPEAR_SELECTOR) && !node.querySelector(APPEAR_SELECTOR) && handoff) {
          fadeIn(node);
          return;
        }
        scan(node);
      });
    }
  });
  observer.observe(root, { childList: true, subtree: true });
  // After the window only a skeleton handoff still animates; the observer stays for the page's life.
  const timer = window.setTimeout(() => {
    open = false;
  }, windowMs);
  return () => {
    window.clearTimeout(timer);
    observer.disconnect();
  };
}
