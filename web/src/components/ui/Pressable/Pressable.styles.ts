import { cva } from "class-variance-authority";

/**
 * What a pressable carries besides the `motion` scale (usePress): no tap
 * highlight on the phone, and a short fade for its own opacity and background
 * changes while pressed.
 */
export const pressable = cva(
  "pwa:[-webkit-tap-highlight-color:transparent] pwa:[transition:opacity_160ms_var(--ease-out),background-color_160ms_var(--ease-out)]",
);
