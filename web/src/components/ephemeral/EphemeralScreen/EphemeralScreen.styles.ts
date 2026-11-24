import { cva } from "class-variance-authority";

/**
 * History and Open tabs on the phone (≤960px): the page is a grid of inset
 * lists. Everything here is rendered only at that width, so none of it is
 * prefixed. The loading skeleton and the empty state are shaped like the lists:
 * glass cards with the same row height.
 */
export const screen = cva("grid gap-4");

const glassCard = "border border-solid border-glass-edge rounded-lg glass-card shadow-glass-card";

export const skeleton = cva(`overflow-hidden ${glassCard}`);

export const skeletonRow = cva("flex min-h-14 items-center gap-3 px-4 py-2");

export const skeletonIcon = cva("size-8 flex-[0_0_32px] rounded-md bg-hover");

export const skeletonText = cva("grid flex-1 gap-2");

export const skeletonLine = cva("block h-3 rounded-sm bg-hover", {
  variants: { short: { true: "w-[60%]", false: "" } },
  defaultVariants: { short: false },
});

export const empty = cva(`grid justify-items-center gap-2 px-6 py-8 text-center ${glassCard}`);

export const emptyTitle = cva("m-0 text-[17px]/[24px] font-[600]");

export const emptyText = cva("m-0 mb-2 max-w-[28ch] text-[14px]/[20px] text-text-secondary");
