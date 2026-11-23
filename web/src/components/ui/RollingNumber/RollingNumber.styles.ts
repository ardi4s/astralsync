import { cva } from "class-variance-authority";

/**
 * The odometer is laid out and animated by `.as-roll*` in app.css: the strips
 * slide on a spring with staggered delays, `--roll-line` sets the cell height
 * (the Overview stat value overrides it to 32px), and the digit cells clip the
 * strips. Layout and motion are one thing here, so the legacy classes stay
 * until task 4 replaces them with the `motion` library.
 */
export const roll = cva("as-roll", {
  variants: { text: { true: "as-roll--text", false: "" } },
  defaultVariants: { text: false },
});
export const rollChar = cva("as-roll__char");
export const rollDigit = cva("as-roll__digit");
export const rollStrip = cva("as-roll__strip");
