import { cva } from "class-variance-authority";

/**
 * An input box that holds removable tag chips and the text field. On the phone it
 * matches the other fields (`controlBase`): 44px, surface fill and a capsule; once the
 * chips wrap to a second line it keeps a large radius instead of a pill.
 */
export const tagEditor = cva(
  [
    "relative flex min-h-(--control-height-md) cursor-text flex-wrap items-center gap-1 rounded-sm border border-solid border-border bg-bg px-2 py-1",
    "focus-within:shadow-focus",
    "max-[600px]:min-h-11 pwa:rounded-[22px] pwa:bg-surface pwa:px-3",
    "pwa:in-data-glass-panel:border-glass-edge pwa:in-data-glass-panel:bg-ios-fill-tertiary",
  ],
);

export const tagChip = cva("inline-flex items-center gap-0.5");

export const tagBadge = cva("inline-flex");

export const tagRemove = cva(
  "grid size-4 cursor-pointer place-items-center rounded-[2px] border-none bg-transparent text-text-muted hover:bg-hover hover:text-text",
);

export const tagField = cva(
  "min-w-20 flex-1 border-none bg-transparent text-[14px]/[20px] text-text [outline:none] coarse:text-[16px]",
);
