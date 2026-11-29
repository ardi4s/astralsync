import { cva } from "class-variance-authority";

/**
 * Folders on Library: one flat row each, the glass folder on the left. The row is a
 * rounded press target pulled out by its own padding, so the text keeps the page gutter.
 */
export const rows = cva("m-0 grid list-none gap-1 p-0");

export const row = cva([
  "-mx-3 flex min-h-20 items-center gap-4 rounded-cover corner-squircle px-3 py-2 text-text no-underline",
  "[-webkit-tap-highlight-color:transparent] [transition:background-color_120ms_var(--ease-out)] active:bg-field",
  "focus-visible:shadow-focus focus-visible:outline-none",
]);

export const copy = cva("grid min-w-0 flex-1 gap-0.5");

export const name = cva("truncate text-phone-row font-semibold");

export const count = cva("font-mono text-[12px]/[16px] text-text-muted tabular-nums");

/** A line of words under a row title (the Stash, More's destinations): Geist Sans, as meta text. Counts stay `count`. */
export const note = cva("truncate font-sans text-phone-meta text-text-secondary");

/** Yellow means "needs a look": the Stash row says how many are waiting. */
export const badge = cva(
  "grid h-7 min-w-7 place-items-center rounded-full bg-attention px-2 text-[14px]/[20px] font-bold text-on-attention tabular-nums",
);

export const chevron = cva("flex-none text-text-muted");
