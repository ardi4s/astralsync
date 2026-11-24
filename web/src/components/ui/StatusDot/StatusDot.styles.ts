import { cva } from "class-variance-authority";

/** A status label with a 6px dot. The dot is colour plus the text next to it, never colour alone. */
export const status = cva(
  "inline-flex items-center gap-2 text-[13px]/[18px] whitespace-nowrap text-text-secondary",
);

export const statusDot = cva("size-1.5 flex-[0_0_6px] rounded-full", {
  variants: { online: { true: "bg-success", false: "bg-text-muted" } },
  defaultVariants: { online: false },
});
