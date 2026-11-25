import { cva } from "class-variance-authority";
import { cardFrame } from "../CardSurface/CardSurface.styles";

/**
 * Card layout: cover on top, then domain, title, description and tags. The
 * card is the `group/item` (cover hover, see `CoverImage.styles.ts`). On the web
 * it is a flat bordered box that darkens its edge on hover or focus; on the PWA
 * a soft filled card with iOS elevation in a single column (CardSurface.styles.ts).
 *
 * The "⋯" menu (`data-row-menu`, ActionMenu) is restyled from its container:
 * it sits over the cover, so it gets a halo and no hover fill.
 */
export const cards = cva([
  "grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4 pwa:grid-cols-[minmax(0,1fr)] pwa:gap-3",
  // Phone: 12px past the page gutter on each side, the same as the Grid layout.
  "pwa:-mx-3",
]);

export const card = cva([
  "group/item relative flex flex-col overflow-hidden web:rounded-md web:border web:border-solid web:border-border web:bg-surface pwa:overflow-visible",
  cardFrame,
  "data-[selected=true]:-outline-offset-2 data-[selected=true]:outline-2 data-[selected=true]:outline-solid data-[selected=true]:outline-primary",
  "web:transition-[background-color,border-color] web:duration-(--duration-state) web:ease-standard web:motion-reduce:transition-none",
  "web:hover:border-border-strong web:focus-within:border-border-strong",
  "pwa:data-[selected=true]:outline-ios-tint",
]);

/**
 * `bare`: a phone card without a cover keeps clear of the menu, and of the checkbox while selecting.
 * Phone: every card is the same size. The body reserves the room of the fullest card (domain, two title
 * lines, two description lines, tags), so a card without a description or tags keeps the same height.
 */
export const body = cva("flex flex-1 flex-col gap-2 p-3 pwa:min-h-[168px] pwa:px-4 pwa:pt-3 pwa:pb-4", {
  variants: {
    bare: { true: "pwa:pr-[calc(var(--space-2)+44px)]", false: "" },
    selecting: { true: "", false: "" },
  },
  compoundVariants: [{ bare: true, selecting: true, class: "pwa:pl-[calc(var(--space-2)+30px+var(--space-2))]" }],
  defaultVariants: { bare: false, selecting: false },
});

export const header = cva("flex items-center gap-1");

export const domain = cva("overflow-hidden font-mono text-[11px]/[16px] text-ellipsis whitespace-nowrap text-text-muted");

export const title = cva([
  "line-clamp-2 overflow-hidden pwa:min-h-[40px] text-[14px]/[20px] font-medium text-text no-underline hover:underline pwa:text-[15px]/[20px] pwa:font-semibold",
  "pwa:after:absolute pwa:after:inset-0 pwa:after:content-['']",
]);

export const description = cva("m-0 line-clamp-2 flex-1 text-[12px]/[18px] text-text-secondary");

export const footer = cva("mt-auto flex items-center justify-between gap-2");

export const actions = cva([
  "absolute top-2 right-2 z-1 pwa:z-2",
  "[&_[data-row-menu]]:text-text",
  "[&_[data-row-menu]]:[filter:drop-shadow(0_0_3px_var(--color-bg))_drop-shadow(0_0_1px_var(--color-bg))]",
  "[&_[data-row-menu]:hover]:bg-transparent [&_[data-row-menu]:hover]:text-text-secondary",
  "[&_[data-row-menu][aria-expanded=true]]:bg-transparent [&_[data-row-menu][aria-expanded=true]]:text-text-secondary",
  "coarse:[&_[data-row-menu]]:size-[30px]",
]);
