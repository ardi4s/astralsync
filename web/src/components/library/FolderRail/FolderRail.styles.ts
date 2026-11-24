import { cva } from "class-variance-authority";

/**
 * Folder chips on the phone (the rail exists only at ≤960px): small glass
 * pills in one row that scrolls sideways under the gutters. The tap area of a
 * 32px pill grows to the rail's padding through an `::after`.
 */
export const folderRail = cva([
  "no-scrollbar static top-[calc(var(--topbar-height)+var(--space-6))] flex min-w-0 gap-2 overflow-x-auto",
  "[margin-inline:calc(-1*var(--as-gutter-start))_calc(-1*var(--as-gutter-end))]",
  "pt-2 pr-(--as-gutter-end) pb-2 pl-(--as-gutter-start)",
]);

/** The "Folders" heading; the chips name themselves, so it stays hidden. */
export const folderRailTitle = cva("mx-2 mb-1 hidden text-[12px]/[16px] text-text-muted");

export const folderLink = cva([
  "relative flex min-h-8 flex-[0_0_auto] items-center justify-between gap-2 rounded-full border border-solid border-glass-edge",
  "glass-thin px-3 py-0 text-left text-[13px]/[18px] font-[500] whitespace-nowrap text-text-secondary shadow-glass-rim",
  "after:absolute after:-inset-y-1 after:inset-x-0 after:content-['']",
  "aria-[current=true]:border-transparent aria-[current=true]:bg-ios-tint-fill aria-[current=true]:text-on-primary",
]);

export const folderName = cva("inline min-w-0 items-center overflow-hidden text-ellipsis whitespace-nowrap");

export const folderIcon = cva("mr-2 hidden flex-[0_0_auto]");

export const folderCount = cva(
  [
    "ml-1 text-[12px]/[16px] text-text-muted tabular-nums",
    "in-aria-[current=true]:text-inherit in-aria-[current=true]:opacity-70",
  ],
);
