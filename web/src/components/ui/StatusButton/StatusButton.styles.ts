import { cva } from "class-variance-authority";

/**
 * StatusButton's three faces share one grid cell, so the button keeps its width
 * (they slide with `motion`, StatusButton.tsx). Disabled while busy or done, but
 * not greyed out: the state is the feedback. The success colour for a secondary
 * button is a utility, so it does not depend on `.as-button--secondary`.
 */
export const statusButton = cva(
  [
    "data-[status=pending]:disabled:cursor-default data-[status=pending]:disabled:opacity-100",
    "data-[status=success]:disabled:cursor-default data-[status=success]:disabled:opacity-100",
  ],
  {
    variants: { secondary: { true: "data-[status=success]:text-success", false: "" } },
    defaultVariants: { secondary: false },
  },
);
export const statusStack = cva("inline-grid overflow-hidden");
export const statusFace = cva("inline-flex [grid-area:1/1] items-center justify-center gap-2");
export const statusCheck = cva("[&_path]:[stroke-dasharray:24]");
