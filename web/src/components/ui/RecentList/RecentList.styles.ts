import { cva } from "class-variance-authority";

/** A flat list of recent links: icon, title and URL, time. */
export const recentList = cva("grid border-t border-solid border-t-border");

export const recentItem = cva([
  "grid min-h-14 grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-3",
  "border-b border-solid border-b-border-subtle text-text no-underline hover:bg-hover",
]);

export const recentIcon = cva("text-text-muted");

export const recentMain = cva("grid min-w-0 gap-0.5");

export const recentTitle = cva(
  "overflow-hidden text-ui font-medium text-ellipsis whitespace-nowrap",
);

export const recentUrl = cva(
  "overflow-hidden font-mono text-meta text-text-muted text-ellipsis whitespace-nowrap",
);

export const recentTime = cva("text-meta text-text-muted tabular-nums whitespace-nowrap");
