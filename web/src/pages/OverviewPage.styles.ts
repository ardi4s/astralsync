import { cva } from "class-variance-authority";

/**
 * Overview. One markup for the phone Home and the web: the same sections in the same order
 * (stat row, Stash, Tags, Folders, From other browsers). The phone is one column; the web is two,
 * with the stat row and the Stash across both. "Browsers" is web only (`pwa:hidden`).
 */
export const home = cva("grid gap-8 pb-6 web:grid-cols-2 web:gap-x-8 web:gap-y-10 web:pb-0");

/** Spans both web columns. */
export const wide = "web:col-span-2";

/** Web only. The dot next to a browser's status; the phrase beside it carries the meaning. */
export const browserDot = cva("size-1.5 flex-none rounded-full", {
  variants: { tone: { live: "bg-success", idle: "bg-text-muted", attention: "bg-warning" } },
  defaultVariants: { tone: "idle" },
});

export const browserStatus = cva("inline-flex items-center gap-2 whitespace-nowrap text-ui-sm text-text-secondary");
