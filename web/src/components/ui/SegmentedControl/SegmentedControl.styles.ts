import { cva } from "class-variance-authority";

/**
 * SegmentedControl: a few mutually exclusive choices. On the web a bordered
 * track with an outlined selected segment; on the PWA (≤960px) a tertiary-fill
 * pill track with a thick-glass thumb. Columns come from an inline style.
 *
 * The selected look is one `SlidingPill` (`segmentedPill`) that slides between the
 * segments; the segments themselves stay transparent and only their label changes.
 *
 * Weights are literal on purpose: the old rules used 500/600 on every width,
 * while `font-medium` is a step lighter on desktop.
 */
export const segmentedTrack = cva([
  "relative grid gap-0.5 p-0.5",
  "web:rounded-md web:border web:border-solid web:border-border web:bg-bg-subtle",
  "pwa:rounded-full pwa:border-0 pwa:border-none pwa:border-current pwa:glass-track",
]);

export const segmentedItem = cva([
  "inline-flex min-h-10 web:min-h-[calc(var(--control-height-md)-var(--space-1))] min-w-0 cursor-pointer items-center justify-center gap-2 border border-solid border-transparent",
  "bg-transparent px-3 text-ui font-[500] whitespace-nowrap [-webkit-tap-highlight-color:transparent]",
  "web:rounded-[calc(var(--radius-md)-3px)] web:text-text-secondary pwa:rounded-full pwa:text-text",
  "active:opacity-60 focus-visible:outline-none focus-visible:shadow-focus",
  "[transition:background-color_120ms_var(--as-ease-out),color_120ms_var(--as-ease-out),opacity_100ms_var(--as-ease-out)]",
  "motion-reduce:transition-none",
  "relative z-1 aria-checked:text-text pwa:aria-checked:font-[600]",
]);

/** The selected segment's fill, as one pill that slides. Same look the selected segment had. */
export const segmentedPill = cva([
  "border border-solid",
  "web:rounded-[calc(var(--radius-md)-3px)] web:border-border-strong web:bg-bg",
  "pwa:rounded-full pwa:border-glass-edge pwa:bg-glass-thick pwa:shadow-glass-card",
]);
