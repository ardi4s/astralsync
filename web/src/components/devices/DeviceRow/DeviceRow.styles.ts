import { cva } from "class-variance-authority";

/** Paired browsers on the web (≥961px): a hairline list, one row per browser. */
export const deviceList = cva("grid border-t border-solid border-t-border");

export const deviceRow = cva(
  "grid min-h-[72px] grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-solid border-b-border-subtle",
);

export const deviceMain = cva("flex min-w-0 items-center gap-3");

export const deviceText = cva("min-w-0");

export const deviceName = cva("overflow-hidden text-[14px]/[20px] font-medium text-ellipsis whitespace-nowrap");

export const deviceMeta = cva("text-[12px]/[16px] text-text-muted");

export const deviceActions = cva("flex items-center gap-2");
