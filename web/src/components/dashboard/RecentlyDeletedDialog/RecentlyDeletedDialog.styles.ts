import { cva } from "class-variance-authority";

export const note = cva("text-text-secondary");

export const list = cva("m-0 grid list-none rounded-md border border-solid border-border p-0");

export const row = cva(
  "flex items-center justify-between gap-3 px-3 py-2 not-first:border-t not-first:border-t-border-subtle",
);

export const text = cva("grid min-w-0 gap-0.5");

export const title = cva("overflow-hidden text-ellipsis whitespace-nowrap text-text");

export const meta = cva("overflow-hidden text-[12px]/[16px] text-ellipsis whitespace-nowrap text-text-muted");

/** The host in the meta line: Geist Mono, as hosts are everywhere else. */
export const host = cva("font-mono");

export const actions = cva("flex flex-none items-center gap-1");
