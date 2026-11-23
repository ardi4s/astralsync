import { NativeAnimation, animate } from "motion/react";
import { DURATIONS, EASE_NAV, FADE_REDUCED } from "./motion";
import type { NavDir } from "./navTransition";

/**
 * Keyframes for the phone push/pop, played with `motion` on the View Transition
 * pseudo-elements (the static part, names and stacking, is styles/pwa/view-transition.css).
 *
 * Push: the old page shifts left 30% and dims to 0.6, the new page slides in
 * from the right. Pop reverses it. Tab switches and reduced motion crossfade in
 * 140 ms. The navigation bar always crossfades; the tab bar never moves.
 */
export type NavLayerAnimation = {
  pseudoElement: string;
  name: "transform" | "opacity";
  keyframes: string[] | number[];
  /** Milliseconds, as the Web Animations API takes them. */
  duration: number;
  ease: "linear" | readonly number[];
};

const OLD_ROOT = "::view-transition-old(root)";
const NEW_ROOT = "::view-transition-new(root)";
const NAV_MS = DURATIONS.overlay * 1000;
const FADE_MS = FADE_REDUCED * 1000;

const fadeOut = (pseudoElement: string): NavLayerAnimation => ({
  pseudoElement,
  name: "opacity",
  keyframes: [1, 0],
  duration: FADE_MS,
  ease: "linear",
});
const fadeIn = (pseudoElement: string): NavLayerAnimation => ({
  pseudoElement,
  name: "opacity",
  keyframes: [0, 1],
  duration: FADE_MS,
  ease: "linear",
});
const slide = (pseudoElement: string, name: "transform" | "opacity", keyframes: string[] | number[]): NavLayerAnimation => ({
  pseudoElement,
  name,
  keyframes,
  duration: NAV_MS,
  ease: EASE_NAV,
});

export function navAnimations(dir: NavDir, reduced: boolean): NavLayerAnimation[] {
  const navbar = [fadeOut("::view-transition-old(as-navbar)"), fadeIn("::view-transition-new(as-navbar)")];
  if (reduced || dir === "fade") return [fadeOut(OLD_ROOT), fadeIn(NEW_ROOT), ...navbar];
  if (dir === "forward") {
    return [
      slide(OLD_ROOT, "transform", ["translateX(0)", "translateX(-30%)"]),
      slide(OLD_ROOT, "opacity", [1, 0.6]),
      slide(NEW_ROOT, "transform", ["translateX(100%)", "translateX(0)"]),
      ...navbar,
    ];
  }
  return [
    slide(OLD_ROOT, "transform", ["translateX(0)", "translateX(100%)"]),
    slide(NEW_ROOT, "transform", ["translateX(-30%)", "translateX(0)"]),
    slide(NEW_ROOT, "opacity", [0.6, 1]),
    ...navbar,
  ];
}

/** Plays the push/pop on the running view transition's pseudo-elements. */
export function playNavAnimations(dir: NavDir, reduced: boolean): void {
  const element = document.documentElement;
  for (const layer of navAnimations(dir, reduced)) {
    new NativeAnimation({
      element,
      name: layer.name,
      keyframes: layer.keyframes,
      pseudoElement: layer.pseudoElement,
      duration: layer.duration,
      ease: layer.ease as never,
    });
  }
}

/**
 * Browser/Android back and forward: the entering page slides in (back from the
 * left, uncovered by a pop; forward from the right, like a push). Reduced
 * motion fades it in. There is no snapshot of the old page to animate.
 */
export function popKeyframes(dir: NavDir, reduced: boolean) {
  if (reduced || dir === "fade") return { keyframes: { opacity: [0, 1] }, duration: FADE_REDUCED, ease: "linear" as const };
  if (dir === "back") {
    return {
      keyframes: { opacity: [0.6, 1], transform: ["translateX(-30%)", "translateX(0%)"] },
      duration: DURATIONS.overlay,
      ease: EASE_NAV,
    };
  }
  return { keyframes: { transform: ["translateX(100%)", "translateX(0%)"] }, duration: DURATIONS.overlay, ease: EASE_NAV };
}

/**
 * Plays it on the page container. Afterwards the inline end frame is removed:
 * a leftover transform on the page would become the containing block of its
 * fixed children (select toolbar, add button).
 */
export function playPop(element: HTMLElement, dir: NavDir, reduced: boolean) {
  const { keyframes, duration, ease } = popKeyframes(dir, reduced);
  const controls = animate(element, keyframes, { duration, ease });
  const clear = () =>
    // `motion` writes its end frame after the promise settles: clear a frame later.
    requestAnimationFrame(() => {
      element.style.removeProperty("transform");
      element.style.removeProperty("opacity");
    });
  controls.then(clear, clear);
  return controls;
}
