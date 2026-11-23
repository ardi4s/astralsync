import { useReducedMotion } from "motion/react";
import { EASE_OUT, PLAYED, PRESS_IN, fade } from "./motion";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "./useMediaQuery";

/** Scale of a pressed control on the phone layout (buttons, cards, tiles, chrome). */
export const PRESS_SCALE = 0.96;
/** Opacity of a pressed control when the user asks for reduced motion. */
export const PRESS_REDUCED_OPACITY = 0.7;

/**
 * `motion` props for press feedback: scale in 100 ms on press, spring back on
 * release (the smooth spring as the CSS played it, velocity carried if pressed
 * again mid-flight). Reduced motion dims instead of scaling. The web layout has
 * no press scale, and a disabled control does not react.
 */
export function pressMotion(options: { phone: boolean; reduced: boolean | null; disabled?: boolean }) {
  if (!options.phone || options.disabled) return {};
  if (options.reduced) {
    return {
      whileTap: { opacity: PRESS_REDUCED_OPACITY, transition: fade(PRESS_IN) },
      transition: fade(PRESS_IN),
    };
  }
  return {
    whileTap: { scale: PRESS_SCALE, transition: { duration: PRESS_IN, ease: EASE_OUT } },
    transition: PLAYED.smooth400,
  };
}

/** Press feedback for a `motion.*` element; see `pressMotion`. */
export function usePress(disabled?: boolean) {
  const phone = useMediaQuery(MOBILE_SHELL_QUERY);
  const reduced = useReducedMotion();
  return pressMotion({ phone, reduced, disabled });
}
