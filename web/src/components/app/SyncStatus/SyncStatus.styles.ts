import { cva } from "class-variance-authority";

/**
 * The line under the Home title: a pill (green while a browser is online) and
 * "Browser · time". The pill always carries text, so colour is never the only signal.
 */
export const syncStatus = cva("flex min-w-0 items-center gap-2 whitespace-nowrap");

export const pill = cva(
  "inline-flex h-6 flex-none items-center gap-1.5 rounded-full px-2.5 text-[12px]/[16px] font-semibold",
  {
    variants: {
      tone: {
        live: "bg-live text-on-live",
        idle: "bg-field text-text-secondary",
        attention: "bg-attention text-on-attention",
      },
    },
    defaultVariants: { tone: "idle" },
  },
);

export const dot = cva("size-1.5 rounded-full bg-current");

export const detail = cva("min-w-0 truncate text-[14px]/[20px] text-text-secondary");
