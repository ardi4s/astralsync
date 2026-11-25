import { cva } from "class-variance-authority";

/**
 * Search. Two markups: on the phone the field is an iOS search bar in the
 * navigation bar's search slot (it also wears `searchPill`), with a Cancel button
 * while focused; on the web a plain form above sectioned results.
 */

// ---- PWA ----
export const searchbar = cva("flex items-center gap-2");

/** The field and the scope chips under it. */
export const searchStack = cva("grid gap-3");

export const searchFieldBox = cva("relative min-w-0 flex-1");

export const searchIcon = cva(
  "pointer-events-none absolute top-1/2 left-3 text-text-secondary [transform:translateY(-50%)]",
);

/** On top of `formControl` and `searchPill`: a 44px target, room for the icon, no focus zoom on iOS. */
export const searchInput = cva("min-h-11 pl-[38px] text-[16px]");

export const cancelButton = cva([
  "min-h-11 flex-none cursor-pointer border-none bg-transparent px-1 py-0 text-[17px] text-ios-tint-text",
  "[transition:opacity_120ms_var(--as-ease-out)] active:opacity-50",
]);

export const results = cva("grid gap-6");

export const plain = cva("m-0 px-4 py-8 text-center text-[15px]/[22px] text-text-secondary");

// ---- Web ----
export const webForm = cva("relative w-full");

export const webRow = cva("flex gap-2");

export const webField = cva("relative flex-1");

export const webIcon = cva("absolute top-1/2 left-3 text-text-muted [transform:translateY(-50%)]");

export const webInput = cva("pl-[38px]");

export const cluster = cva("flex flex-wrap items-center gap-2");

export const resultsFor = cva("text-[13px] text-text-secondary");
