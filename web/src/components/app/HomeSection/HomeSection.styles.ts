import { cva } from "class-variance-authority";

/** A Home section: a bold title (phone-section), an optional count and a link on the right. */
export const homeSection = cva("grid gap-3");

export const heading = cva("flex items-center justify-between gap-3");

export const title = cva("m-0 flex items-center gap-2 text-phone-section font-bold text-text");

/** The yellow count: this is what needs a look. */
export const count = cva(
  "inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-attention px-2 font-mono text-[12px]/[16px] font-semibold text-on-attention tabular-nums",
);

export const action = cva("flex items-center text-[14px]/[20px]");
