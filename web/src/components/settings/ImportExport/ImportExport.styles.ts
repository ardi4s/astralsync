import { cva } from "class-variance-authority";

/** The import and export blocks inside a Settings section. */
export const panel = cva("grid gap-4");

export const row = cva("flex flex-wrap items-center gap-2");

/** The chosen file and what the server found in it. A soft fill on the phone, a hairline on the web. */
export const summary = cva(
  "grid gap-4 rounded-sm border border-solid border-border bg-surface p-4 pwa:rounded-lg pwa:border-0 pwa:bg-field",
);

export const fileName = cva("font-mono text-[13px]/[18px] break-all text-text-secondary");

/** Numbers in a row: new bookmarks, folders, tags. */
export const stats = cva("grid grid-cols-3 gap-4");

/** The label comes first in the markup (a term, then its value) and sits under the number on screen. */
export const stat = cva("flex flex-col-reverse gap-1");

export const statValue = cva("font-mono text-[20px]/[26px] font-medium tabular-nums pwa:text-[22px]/[26px] pwa:font-bold");

export const statLabel = cva("text-[13px]/[18px] text-text-secondary");

export const skipList = cva("grid gap-1 text-[13px]/[18px] text-text-secondary");

export const samples = cva("grid gap-2");

export const sample = cva("grid gap-0.5 text-[13px]/[18px]");

export const sampleTitle = cva("truncate text-text");

export const sampleMeta = cva("truncate font-mono text-[12px]/[16px] text-text-secondary");

export const hint = cva("text-[13px]/[18px] text-text-secondary");

export const errorText = cva("text-[13px]/[18px] text-danger-text");

export const resultText = cva("text-[14px]/[20px] text-text");
