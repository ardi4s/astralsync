import { cva } from "class-variance-authority";

/**
 * SegmentedControl: a few mutually exclusive choices. On the web a bordered
 * track with an outlined selected segment; on the PWA (≤960px) a tertiary-fill
 * pill track with a thick-glass thumb. Columns come from an inline style.
 *
 * Weights are literal on purpose: the old rules used 500/600 on every width,
 * while `font-medium` is a step lighter on desktop.
 */
export const segmentedTrack = cva([
  "grid gap-0.5 p-0.5",
  "web:rounded-md web:border web:border-solid web:border-border web:bg-bg-subtle",
  "pwa:rounded-full pwa:border-0 pwa:border-none pwa:border-current pwa:glass-track",
]);

export const segmentedItem = cva([
  "inline-flex min-h-10 min-w-0 cursor-pointer items-center justify-center gap-2 border border-solid border-transparent",
  "bg-transparent px-3 text-[14px]/[20px] font-[500] whitespace-nowrap [-webkit-tap-highlight-color:transparent]",
  "web:rounded-[calc(var(--radius-md)-3px)] web:text-text-secondary pwa:rounded-full pwa:text-text",
  "active:opacity-60 focus-visible:outline-none focus-visible:shadow-focus",
  "[transition:background-color_120ms_var(--as-ease-out),color_120ms_var(--as-ease-out),opacity_100ms_var(--as-ease-out)]",
  "motion-reduce:transition-none",
  "aria-checked:text-text web:aria-checked:border-border-strong web:aria-checked:bg-bg",
  "pwa:aria-checked:border-glass-edge pwa:aria-checked:bg-glass-thick pwa:aria-checked:shadow-glass-card pwa:aria-checked:font-[600]",
]);
