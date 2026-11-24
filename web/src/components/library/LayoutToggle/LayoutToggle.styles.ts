import { cva } from "class-variance-authority";

/**
 * Table, list, card and grid switch in the web toolbar (≥961px only). A
 * sliding pill (`SlidingPill`, moved by `motion`) paints the pressed button, so
 * the buttons themselves stay transparent; the 1px dividers sit between
 * buttons, not before the pill.
 */
export const layoutToggle = cva("relative flex overflow-hidden rounded-sm border border-solid border-border");

/** Colour of the `SlidingPill` behind the buttons. */
export const layoutPill = cva("bg-selected");

export const layoutButton = cva([
  "relative z-1 grid size-(--control-height-sm) cursor-pointer place-items-center border-none bg-transparent text-text-secondary",
  "[button+&]:[border-left:1px_solid_var(--color-border)]",
  "hover:bg-hover hover:text-text aria-pressed:bg-transparent aria-pressed:text-text",
  "coarse:min-h-11 coarse:min-w-11",
]);
