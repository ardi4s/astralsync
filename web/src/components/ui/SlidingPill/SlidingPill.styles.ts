import { cva } from "class-variance-authority";

/**
 * The pill sits behind the items (they are `relative z-1`). `web` pills only show
 * at ≥961px, the tab bar pill only at ≤960px, and `any` pills (chips, segmented
 * controls) on both layouts. Colour and radius come from the caller.
 */
export const slidingPill = cva("", {
  variants: {
    speed: {
      web: "pointer-events-none absolute top-0 left-0 z-0 hidden will-change-transform web:block",
      any: "pointer-events-none absolute top-0 left-0 z-0 block will-change-transform",
      tabbar: "pwa:pointer-events-none pwa:opacity-0 pwa:absolute pwa:top-0 pwa:left-0 pwa:z-0 pwa:block pwa:rounded-full pwa:bg-glass-selected pwa:will-change-transform",
    },
  },
  defaultVariants: { speed: "web" },
});
