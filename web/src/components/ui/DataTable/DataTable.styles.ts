import { cva } from "class-variance-authority";

/**
 * DataTable: the read-only table of History and Open tabs (web layout only; the
 * phone shows an inset list instead). The wide table scrolls inside its wrapper;
 * from 1200px it fits, and the header sticks under the top bar. A row is the
 * `group/row`, so the last row loses its bottom hairline.
 */
export const tableWrap = cva(
  "relative w-full overflow-x-auto rounded-md border border-solid border-border bg-surface min-[1200px]:overflow-x-clip",
);

export const table = cva("w-full min-w-[720px] border-collapse text-[14px]/[20px] text-text");

export const caption = cva(
  "border-b border-solid border-b-border px-4 py-3 text-left text-[13px]/[18px] text-text-secondary",
);

export const th = cva([
  "h-9 border-b border-solid border-b-border px-4 py-0 text-left text-[12px]/[16px] font-medium whitespace-nowrap text-text-muted",
  "min-[1200px]:sticky min-[1200px]:top-(--topbar-height) min-[1200px]:z-2 min-[1200px]:bg-surface",
  "min-[1200px]:first:rounded-tl-md min-[1200px]:last:rounded-tr-md",
]);

export const row = cva([
  "group/row hover:bg-hover",
  "web:transition-[background-color] web:duration-(--duration-state) web:ease-standard",
]);

/** A day heading inside the table body ("Today", "Yesterday"): one quiet full-width row. */
export const groupHeading = cva(
  "h-9 border-b border-solid border-b-border-subtle bg-bg-subtle px-4 py-0 text-left text-[12px]/[16px] font-medium text-text-secondary",
);

export const td = cva(
  "h-11 border-b border-solid border-b-border-subtle px-4 py-2 align-middle group-last/row:[border-bottom:0]",
);

/** A page cell with a site icon in front: the icon, then the title over its host. */
export const pageCell = cva("flex items-center gap-3");

export const pageLead = cva("grid size-7 flex-none place-items-center overflow-hidden rounded-full bg-hover");

export const title = cva(
  "block max-w-[460px] overflow-hidden font-medium text-ellipsis whitespace-nowrap text-text",
);

export const url = cva(
  "block max-w-[460px] overflow-hidden font-mono text-[12px]/[16px] text-ellipsis whitespace-nowrap text-text-muted",
);

export const muted = cva("text-text-secondary");

/** A muted cell with an icon or dot in front of the text. */
export const mutedInline = cva("inline-flex items-center gap-2 text-text-secondary");

export const time = cva("text-text-secondary whitespace-nowrap");

export const actions = cva("flex items-center justify-end gap-1");

/** The icon link that opens the page. 44px on touch. */
export const linkAction = cva([
  "inline-grid size-(--control-height-sm) place-items-center rounded-sm text-text-secondary",
  "hover:bg-hover hover:text-text coarse:min-h-11 coarse:min-w-11",
]);
