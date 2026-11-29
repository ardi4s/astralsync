import { animate } from "motion/react";
import { EASE_OUT, MOTION, WEB_SHIFT } from "./motion";

/**
 * Web route change: the page fades in and rises 6 px (200 ms ease-out, `fast`).
 * Plays on the page container; afterwards the inline end frame is removed, because a
 * leftover transform would become the containing block of fixed descendants.
 * The page is clickable throughout, nothing waits for the animation.
 */
export function playPageEnter(element: HTMLElement) {
  const controls = animate(
    element,
    { opacity: [0, 1], transform: [`translateY(${WEB_SHIFT}px)`, "none"] },
    { duration: MOTION.fast, ease: EASE_OUT },
  );
  const clear = () =>
    requestAnimationFrame(() => {
      element.style.removeProperty("opacity");
      element.style.removeProperty("transform");
    });
  controls.then(clear, clear);
  return controls;
}
