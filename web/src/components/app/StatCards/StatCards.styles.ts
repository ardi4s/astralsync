import { cva } from "class-variance-authority";

/**
 * The web Overview counts, in the Vercel manner: one bordered box, hairline dividers between the
 * cells (a 1px gap over the border colour, so they hold at any column count), and in each cell a
 * quiet label, the figure and one computed line. Every cell is a link and tints on hover.
 * Web only (the phone keeps the flat StatLedger).
 */
export const cards = cva(
  "m-0 grid list-none grid-cols-4 gap-px overflow-hidden rounded-md border border-solid border-border bg-border p-0 max-[1200px]:grid-cols-2 max-[600px]:grid-cols-1",
);

export const cell = cva(
  [
    "group relative grid h-full min-w-0 content-start gap-1 bg-bg px-6 py-5 text-text no-underline",
    "[transition:background-color_var(--motion-micro)_var(--ease-out)] hover:bg-hover motion-reduce:transition-none",
    "focus-visible:z-1 focus-visible:[outline:none] focus-visible:[box-shadow:inset_var(--focus-ring)]",
  ],
);

export const head = cva("flex items-center justify-between gap-2 text-ui-sm text-text-secondary");

export const arrow = cva(
  "text-text-muted opacity-0 [transition:opacity_var(--motion-micro)_var(--ease-out)] group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none",
);

export const figure = cva("m-0 font-mono text-title font-medium tracking-[-0.6px] tabular-nums [--roll-line:32px]");

export const note = cva("m-0 flex min-h-4 items-center gap-1.5 text-meta text-text-muted");

export const dot = cva("size-1.5 flex-none rounded-full", {
  variants: { tone: { live: "bg-success", attention: "bg-warning" } },
});
