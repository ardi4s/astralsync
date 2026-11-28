import { cva } from "class-variance-authority";

/**
 * The folder picker: a field that opens a list under it, inside the form. It is not a
 * popover, so a sheet's own scroll never clips it, and it is not the system's full-screen list.
 * Inside a glass sheet the panel is the same see-through fill as the fields.
 */
export const trigger = cva(
  "flex cursor-pointer items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60",
);

export const triggerText = cva("flex min-w-0 flex-1 items-baseline gap-2");

export const triggerName = cva("truncate");

export const triggerHint = cva("truncate text-[12px]/[16px] text-text-secondary");

export const panel = cva([
  "mt-2 grid gap-1 rounded-md border border-solid border-border bg-surface p-1",
  "pwa:rounded-[22px] pwa:border-transparent pwa:bg-field pwa:p-2",
  "pwa:in-data-glass-panel:border-glass-edge pwa:in-data-glass-panel:bg-ios-fill-tertiary",
]);

export const list = cva(
  "m-0 max-h-[min(40dvh,288px)] list-none overflow-y-auto overscroll-contain p-0 [-webkit-overflow-scrolling:touch] focus-visible:outline-none",
);

export const option = cva([
  "flex min-h-9 cursor-pointer items-center gap-2 rounded-sm pr-2 text-[14px]/[20px] text-text",
  "pwa:min-h-11 pwa:rounded-full pwa:pr-3 pwa:text-[16px]/[22px]",
  "data-[active=true]:bg-hover pwa:data-[active=true]:bg-ios-fill-tertiary",
  "aria-selected:font-medium",
]);

export const optionText = cva("grid min-w-0 flex-1");

export const optionName = cva("truncate");

export const optionPath = cva("truncate text-[12px]/[16px] text-text-secondary");

export const optionIcon = cva("flex-none text-text-secondary");

export const optionCheck = cva("flex-none text-text pwa:text-ios-tint-text");

export const empty = cva("px-3 py-3 text-[13px]/[18px] text-text-secondary");
