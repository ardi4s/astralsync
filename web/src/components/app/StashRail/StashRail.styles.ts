import { cva } from "class-variance-authority";
import { cardFrame } from "../../library/CardSurface/CardSurface.styles";

/**
 * The Stash on Home. Phone: a row of cards you swipe sideways, the same card as the Library's (the
 * cover flush on top, title and host below on the soft fill, iOS elevation: CardSurface.styles.ts).
 * They snap to the gutter. A site without a cover gets its first letter instead of an empty box.
 * The rail scrolls sideways, which clips vertically too, so it carries padding for the shadow and the
 * same negative margin to keep the layout as it was.
 *
 * Web (≥961px): one grid row, no sideways scroll: 4 cards, 6 from 1280px (the page passes up to 10
 * and the rest are `display: none`, so they leave the tab order too). Each card is a bordered
 * surface with the web hover lift.
 */
export const rail = cva([
  "m-0 flex list-none snap-x snap-mandatory gap-3 overflow-x-auto p-0 no-scrollbar [padding-block:8px_36px] [margin-block:-8px_-36px]",
  "[margin-inline:calc(-1*var(--as-gutter-start))_calc(-1*var(--as-gutter-end))]",
  "[padding-inline:var(--as-gutter-start)_var(--as-gutter-end)] [scroll-padding-inline:var(--as-gutter-start)]",
  "web:grid web:grid-cols-4 web:gap-4 web:overflow-visible web:[margin:0] web:[padding:0] min-[1280px]:web:grid-cols-6",
]);

/** 164px: with the 11px host (below) the longest host in the vault fits, and a third card still peeks in. */
export const item = cva([
  "w-[164px] flex-none snap-start",
  "web:w-auto web:min-w-0 web:max-[1279px]:nth-[n+5]:hidden web:min-[1280px]:nth-[n+7]:hidden",
]);

export const tile = cva([
  "grid h-full text-text no-underline [-webkit-tap-highlight-color:transparent]",
  cardFrame,
  "focus-visible:shadow-focus focus-visible:outline-none",
  "web:overflow-hidden web:rounded-md web:border web:border-solid web:border-border web:bg-surface",
  "web:[transition:transform_var(--motion-micro)_var(--ease-out),box-shadow_var(--motion-micro)_var(--ease-out)]",
  "web:hover:shadow-raised web:hover:[transform:translateY(-1px)] web:motion-reduce:hover:[transform:none]",
]);

/** Title and host under the cover, on the card fill. */
export const text = cva("grid gap-1 px-3 pt-3 pb-3 web:gap-0.5");

/** The cover is flush with the card's top, left and right edges; the card rounds its top corners. */
export const cover = cva(
  "relative grid h-[108px] w-full place-items-center overflow-hidden bg-field web:h-auto web:aspect-[3/2] web:bg-bg-subtle",
);

export const image = cva("size-full object-cover");

export const initial = cva("text-[46px]/[1] font-heavy tracking-[-0.04em] text-text web:text-title web:font-semibold web:text-text-muted");

export const title = cva(
  "line-clamp-2 min-h-[42px] text-phone-row font-semibold web:min-h-10 web:text-ui web:font-medium",
);

export const host = cva("block truncate font-mono text-[11px]/[16px] text-text-muted web:text-meta");

export const empty = cva("m-0 text-[15px]/[22px] text-text-secondary web:text-ui");
