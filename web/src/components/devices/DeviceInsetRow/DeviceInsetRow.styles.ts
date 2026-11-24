import { cva } from "class-variance-authority";

/**
 * A paired browser on the phone (≤960px): an inset list row with a swipe to
 * revoke. The row clips the swipe layers; the content is a plain (not
 * tappable) inset area, then the "⋯" menu.
 */
export const deviceInsetRow = cva("overflow-hidden");

export const deviceItem = cva("flex min-h-12 items-center");

export const deviceStatus = cva("flex-[0_0_auto] text-[15px]/[20px] text-text-muted data-[online=true]:text-success");
