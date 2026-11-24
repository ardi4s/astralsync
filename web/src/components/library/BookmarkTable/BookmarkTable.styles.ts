import { cva } from "class-variance-authority";

/**
 * The library table (web; at 641–960px it is the same table with the PWA
 * badges). History and Open tabs still use the legacy `.as-table` rules until
 * task 9, so nothing here relies on those classes.
 *
 * Hooks, all attributes: the row is the `group/row` (hover, focus within and
 * the last row's lost bottom border); `data-selected` marks a chosen row;
 * `data-row-menu` (ActionMenu's "⋯") is dimmed on the web until the row is
 * hovered or focused.
 */
export const tableWrap = cva(
  "relative w-full overflow-x-auto rounded-md border border-solid border-border bg-surface min-[1200px]:overflow-x-clip",
);

export const table = cva("w-full min-w-[600px] table-fixed border-collapse text-[14px]/[20px] text-text");

/** Visually hidden, but it keeps the table's own caption styles. */
export const caption = cva("text-left text-[13px]/[18px] text-text-secondary");

export const th = cva(
  [
    "h-9 overflow-hidden border-b border-solid border-b-border px-3 py-0 text-left text-[12px]/[16px] font-medium whitespace-nowrap text-text-muted",
    // Wide enough that the table never scrolls sideways: the header sticks under the top bar.
    "min-[1200px]:sticky min-[1200px]:top-(--topbar-height) min-[1200px]:z-2 min-[1200px]:bg-surface",
    "min-[1200px]:first:rounded-tl-md min-[1200px]:last:rounded-tr-md",
  ],
  {
    variants: {
      column: {
        select: "w-10",
        title: "",
        folder: "w-[110px] web:w-[132px]",
        tags: "w-[150px]",
        saved: "w-[88px] web:w-[104px]",
        actions: "w-[52px]",
      },
    },
    defaultVariants: { column: "title" },
  },
);

export const row = cva([
  "group/row hover:bg-hover data-[selected=true]:bg-bg-subtle",
  "web:transition-[background-color] web:duration-(--duration-state) web:ease-standard web:motion-reduce:transition-none",
]);

export const td = cva(
  [
    "h-11 overflow-hidden border-b border-solid border-b-border-subtle px-3 py-2 align-middle",
    "group-last/row:[border-bottom:0]",
  ],
  {
    variants: { saved: { true: "web:whitespace-nowrap", false: "" } },
    defaultVariants: { saved: false },
  },
);

export const titleCell = cva("flex items-start gap-2");

export const titleText = cva("min-w-0");

export const title = cva("block max-w-none overflow-hidden font-medium text-ellipsis whitespace-nowrap text-text");

export const description = cva(
  "m-0 max-w-none overflow-hidden text-[12px]/[16px] text-ellipsis whitespace-nowrap text-text-secondary",
);

export const url = cva(
  "block max-w-none overflow-hidden font-mono text-[12px]/[16px] text-ellipsis whitespace-nowrap text-text-muted",
);

/** Wraps an inline badge so it can carry its own morph name. */
export const morphBox = cva("inline-flex max-w-full");

export const muted = cva("text-text-secondary");

export const saved = cva("text-text-secondary web:whitespace-nowrap");

export const actions = cva([
  "flex items-center justify-end gap-1",
  "web:[&_[data-row-menu]]:opacity-45 web:[&_[data-row-menu]]:transition-opacity web:[&_[data-row-menu]]:duration-(--duration-state) web:[&_[data-row-menu]]:ease-standard",
  "web:group-hover/row:[&_[data-row-menu]]:opacity-100 web:group-focus-within/row:[&_[data-row-menu]]:opacity-100",
  "web:[&_[data-row-menu][aria-expanded=true]]:opacity-100",
]);
