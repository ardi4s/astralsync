import { cva } from "class-variance-authority";

export const installed = cva("inline-flex items-center gap-2");

/** The "not offered yet" note: the same text style as a Settings section description. */
export const hint = cva("max-w-[680px] text-[14px]/[20px] text-text-secondary");
