import { cva } from "class-variance-authority";

/**
 * A numbered list with an outlined circle per step (a CSS counter, so the
 * markup stays a plain `<ol><li>`). `framed` is the glass card Settings uses on
 * the phone; the pairing dialog's list is bare.
 */
export const steps = cva(
  [
    "m-0 grid gap-3 p-0 [counter-reset:step]",
    "[&>li]:relative [&>li]:min-h-6 [&>li]:pl-[calc(24px+var(--space-2))] [&>li]:text-[14px]/[20px] [&>li]:text-text-secondary",
    "[&>li]:[counter-increment:step]",
    "[&>li]:before:absolute [&>li]:before:top-0 [&>li]:before:left-0 [&>li]:before:grid [&>li]:before:size-6",
    "[&>li]:before:place-items-center [&>li]:before:rounded-full [&>li]:before:border [&>li]:before:border-solid",
    "[&>li]:before:border-border [&>li]:before:font-mono [&>li]:before:text-[12px]/[16px] [&>li]:before:text-text",
    "[&>li]:before:content-[counter(step)]",
    "[&_strong]:font-medium [&_strong]:text-text",
  ],
  {
    variants: {
      framed: {
        true: "pwa:rounded-lg pwa:border pwa:border-solid pwa:border-glass-edge pwa:p-4 pwa:glass-card pwa:shadow-glass-card",
        false: "",
      },
    },
    defaultVariants: { framed: false },
  },
);
