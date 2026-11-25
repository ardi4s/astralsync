import { cva } from "class-variance-authority";
import { cardFrame } from "../CardSurface/CardSurface.styles";

/**
 * Grid layout: compact tiles, the column count from the slider. The page sets
 * `--as-grid-cols` (the requested count) inline. A tile never gets narrower
 * than `--as-tile-min`: a small floor on desktop so the slider is honoured and
 * a larger one on phones, so they drop columns instead of overflowing.
 */
export const grid = cva([
  "grid gap-3 [--as-tile-min:64px] max-[640px]:[--as-tile-min:120px]",
  // Phone: the cards run 12px past the page gutter on each side, so the edge gap equals the gap between cards.
  "pwa:-mx-3",
  "grid-cols-[repeat(auto-fill,minmax(max(var(--as-tile-min),calc((100%_-_(var(--as-grid-cols)_-_1)_*_var(--space-3))_/_var(--as-grid-cols))),1fr))]",
]);

export const tile = cva([
  "group/item relative flex min-w-0 flex-col overflow-hidden web:rounded-md web:border web:border-solid web:border-border web:bg-surface pwa:overflow-visible",
  cardFrame,
  "data-[selected=true]:-outline-offset-2 data-[selected=true]:outline-2 data-[selected=true]:outline-solid data-[selected=true]:outline-primary",
  "web:transition-[background-color,border-color] web:duration-(--duration-state) web:ease-standard web:motion-reduce:transition-none",
  "web:hover:border-border-strong web:focus-within:border-border-strong",
  "pwa:data-[selected=true]:outline-ios-tint",
]);

/** `bare`: a phone tile without a cover keeps clear of the menu, and of the checkbox while selecting. */
export const body = cva("grid min-w-0 gap-1 px-3 pt-2 pb-3 pwa:px-2.5 pwa:pt-3", {
  variants: {
    bare: { true: "pwa:pt-3 pwa:pr-[calc(var(--space-2)+36px)]", false: "" },
    selecting: { true: "", false: "" },
  },
  compoundVariants: [{ bare: true, selecting: true, class: "pwa:pl-[calc(var(--space-2)+30px+var(--space-2))]" }],
  defaultVariants: { bare: false, selecting: false },
});

export const title = cva([
  "line-clamp-2 overflow-hidden pwa:min-h-[36px] text-[13px]/[18px] font-medium text-text no-underline [overflow-wrap:anywhere] hover:underline pwa:text-[14px]/[18px] pwa:font-semibold",
  "pwa:after:absolute pwa:after:inset-0 pwa:after:content-['']",
]);

export const footer = cva("flex min-w-0 items-center");

export const domain = cva("flex min-w-0 items-center gap-1 font-mono text-[11px]/[16px] text-text-muted");

export const domainText = cva("truncate");

/** Same placement and menu halo as the card (`BookmarkCards.styles.ts`). */
export const actions = cva([
  "absolute top-2 right-2 z-1 pwa:z-2",
  "[&_[data-row-menu]]:text-text",
  "[&_[data-row-menu]]:[filter:drop-shadow(0_0_3px_var(--color-bg))_drop-shadow(0_0_1px_var(--color-bg))]",
  "[&_[data-row-menu]:hover]:bg-transparent [&_[data-row-menu]:hover]:text-text-secondary",
  "[&_[data-row-menu][aria-expanded=true]]:bg-transparent [&_[data-row-menu][aria-expanded=true]]:text-text-secondary",
  "coarse:[&_[data-row-menu]]:size-[30px]",
]);
