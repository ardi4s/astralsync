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

/** The editor plus the tags offered under it. */
export const tagWrap = cva("grid gap-2");

/**
 * Every existing tag, to tap, always under the field (the system's own suggestion list is
 * unreliable). About four rows show at once; the rest scroll inside the box.
 */
export const tagSuggestions = cva(
  "flex max-h-[9.5rem] flex-wrap content-start items-center gap-x-1.5 gap-y-0.5 overflow-y-auto overscroll-contain pwa:max-h-[11rem]",
);

/** The label has its own line, so the chips start under it and wrap evenly. */
export const tagSuggestionsLabel = cva("basis-full text-[12px]/[16px] text-text-secondary");

/** A tap target of at least 32px around the badge, 40px on the phone. */
export const tagSuggest = cva(
  "inline-flex min-h-8 cursor-pointer items-center rounded-full border-none bg-transparent p-0 focus-visible:shadow-focus focus-visible:[outline:none] pwa:min-h-10",
);
