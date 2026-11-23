import { cva } from "class-variance-authority";

/**
 * Loading, empty and error views. Pages still render the same empty panel by
 * hand (`as-empty-panel`), so those legacy rules stay until the pages move.
 * The loading rows keep `as-skeleton--shimmer` (the sweeping highlight and its
 * keyframes) until task 4.
 */
export const loadingList = cva("grid gap-2");

/** Added to `as-skeleton--shimmer`, which paints the background and animates it. */
export const loadingRow = cva("h-11 rounded-sm");

export const emptyPanel = cva([
  "border border-solid border-border bg-surface rounded-md",
  "pwa:rounded-lg pwa:border-glass-edge pwa:glass-card pwa:shadow-glass-card",
]);

export const emptyBody = cva("grid max-w-[440px] justify-items-start gap-3 px-6 py-10");

export const emptyIcon = cva(
  "grid size-9 flex-[0_0_36px] place-items-center rounded-sm border border-solid border-border text-text-secondary",
);

export const emptyTitle = cva("text-[16px]/[24px] font-semibold");

export const emptyDescription = cva("text-[14px]/[20px] text-text-secondary");

export const emptyActions = cva("flex flex-wrap items-center gap-2");

export const errorAlert = cva(
  [
    "flex items-start gap-2 rounded-sm border border-solid border-danger bg-danger-bg p-3",
    "text-[14px]/[20px] text-danger-text",
  ],
);

export const errorBody = cva("grid gap-2");
