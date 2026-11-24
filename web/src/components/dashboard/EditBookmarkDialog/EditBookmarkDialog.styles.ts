import { cva } from "class-variance-authority";

/**
 * Fields use the shared `as-field`, `as-label`, `as-input`, `as-select` and
 * `as-error` classes (design-token package). The tag editor is an input box
 * that holds removable chips and the text field.
 */
export const form = cva("grid gap-4");

export const optional = cva("text-text-secondary");

export const address = cva("text-[12px] font-mono break-all text-text-secondary");

/**
 * The description box. It also carries `as-input`; the web dialog sets inputs to
 * 36px, which the box's 72px minimum height hides, as it always did.
 */
export const textarea = cva("h-auto min-h-[72px] resize-y py-2 leading-[20px] web:h-(--control-height-lg)");

export const tagEditor = cva(
  [
    "relative flex min-h-(--control-height-md) cursor-text flex-wrap items-center gap-1 rounded-sm border border-solid border-border bg-bg px-2 py-1",
    "focus-within:shadow-focus",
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
