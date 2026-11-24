import { cva } from "class-variance-authority";

/** The web (≥961px) bar that rises in once rows are selected. The PWA uses `SelectToolbar`. */
export const bulkBar = cva(
  "flex items-center justify-between gap-3 rounded-sm border border-solid border-border bg-surface px-3 py-2",
);

export const bulkCount = cva("text-[14px]/[20px] font-medium");

export const bulkActions = cva("flex items-center gap-2");
