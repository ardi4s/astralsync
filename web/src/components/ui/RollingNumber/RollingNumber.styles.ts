import { cva } from "class-variance-authority";

/**
 * The odometer: `--roll-line` sets the cell height (a caller can override it,
 * the Overview stat uses 32px), the digit cells clip the strips, and each strip
 * is ten lines tall so a percentage translate equals `-digit * --roll-line`.
 * The strips slide with `motion` (RollingNumber.tsx).
 */
export const roll = cva("inline-flex leading-(--roll-line) tabular-nums [--roll-line:1.25em]");
export const rollChar = cva("");
export const rollDigit = cva("inline-block h-(--roll-line) overflow-hidden");
export const rollStrip = cva(
  "flex flex-col [&>span]:block [&>span]:h-(--roll-line) [&>span]:text-center",
);
