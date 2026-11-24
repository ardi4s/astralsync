import { cva } from "class-variance-authority";

/** Fields use the shared `as-field`, `as-label`, `as-input`, `as-select` and `as-error` classes. */
export const manager = cva("grid gap-4");

export const panel = cva("grid gap-4 rounded-md border border-solid border-border p-3");

export const note = cva("text-text-secondary");

export const actions = cva("flex justify-end gap-2");

export const list = cva("m-0 grid list-none rounded-md border border-solid border-border p-0");

/** The indent per level comes from an inline `padding-inline-start`. */
export const row = cva("flex min-h-9 items-center gap-2 py-1 pe-2 not-first:border-t not-first:border-t-border-subtle");

export const folderName = cva("flex min-w-0 flex-1 items-center gap-2 text-text");

export const nameText = cva("min-w-0 truncate");

export const count = cva("text-[12px]/[16px] text-text-muted tabular-nums");

export const tools = cva("flex flex-none gap-0");
