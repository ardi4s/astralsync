import { cva } from "class-variance-authority";

export const list = cva("m-0 grid list-none gap-1 p-0");

export const rowItem = cva("flex min-h-9 items-center justify-between gap-6 text-ui text-text-secondary");

export const keys = cva("flex flex-none items-center gap-1");

/** One key cap, the same look as the command palette's. */
export const key = cva(
  "inline-grid h-6 min-w-6 place-items-center rounded-[5px] border border-solid border-border bg-bg-subtle px-1.5 font-mono text-[12px] web:text-meta leading-none text-text",
);
