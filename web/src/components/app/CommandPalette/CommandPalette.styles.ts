import { cva } from "class-variance-authority";

/** Command palette (web only, Cmd/Ctrl+K). It rises and settles on a spring (`motion`, CommandPalette.tsx). */
export const palette = cva("fixed inset-0 z-(--z-modal) grid [align-items:start] justify-items-center pt-[min(18vh,160px)]");

export const backdrop = cva("absolute inset-0 bg-overlay");

export const panel = cva([
  "relative grid max-h-[min(480px,70vh)] w-[min(600px,calc(100vw-var(--space-8)))] origin-[50%_0] grid-rows-[auto_minmax(0,1fr)_auto]",
  "overflow-hidden rounded-md border border-solid border-border bg-surface-overlay shadow-modal",
]);

export const field = cva("flex items-center gap-2 border-b border-solid border-b-border px-4");

export const searchIcon = cva("flex-none text-text-muted");

export const input = cva(
  "h-12 min-w-0 flex-[1_1_auto] border-none bg-transparent text-[15px] web:text-ui text-text [outline:none] placeholder:text-text-muted",
);

/** Key caps: the Esc hint and the footer. */
export const kbd = cva(
  "inline-grid h-5 min-w-5 place-items-center rounded-[5px] border border-solid border-border bg-bg-subtle px-1 font-mono text-[11px] web:text-meta leading-none text-text-muted",
);

export const list = cva("m-0 list-none overflow-y-auto overscroll-contain p-2");

export const group = cva("px-2 pt-2 pb-1 text-meta text-text-muted");

export const item = cva(
  "flex min-h-9 cursor-pointer items-center gap-3 rounded-sm px-2 text-[13px] web:text-ui text-text-secondary aria-selected:bg-selected aria-selected:text-text",
);

export const icon = cva("grid size-4 flex-none place-items-center text-text-muted");

export const favicon = cva("size-4 rounded-[3px]");

export const label = cva("min-w-0 flex-[1_1_auto] truncate");

export const hint = cva("flex-none font-mono text-[12px] web:text-meta text-text-muted");

export const empty = cva("px-2 py-6 text-center text-[13px] web:text-ui text-text-muted");

export const footer = cva("flex gap-4 border-t border-solid border-t-border px-4 py-2 text-[12px] web:text-meta text-text-muted");

export const footerHint = cva("inline-flex items-center gap-1");
