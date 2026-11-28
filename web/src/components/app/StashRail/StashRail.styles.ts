import { cva } from "class-variance-authority";
import { cardFrame } from "../../library/CardSurface/CardSurface.styles";

/**
 * The Stash on Home: a row of cards you swipe sideways, the same card as the Library's (the cover
 * flush on top, title and host below on the soft fill, iOS elevation: CardSurface.styles.ts). They
 * snap to the gutter. A site without a cover gets its first letter instead of an empty box.
 * The rail scrolls sideways, which clips vertically too, so it carries padding for the shadow and the
 * same negative margin to keep the layout as it was.
 */
export const rail = cva([
  "m-0 flex list-none snap-x snap-mandatory gap-3 overflow-x-auto p-0 no-scrollbar [padding-block:8px_36px] [margin-block:-8px_-36px]",
  "[margin-inline:calc(-1*var(--as-gutter-start))_calc(-1*var(--as-gutter-end))]",
  "[padding-inline:var(--as-gutter-start)_var(--as-gutter-end)] [scroll-padding-inline:var(--as-gutter-start)]",
]);

/** 164px: with the 11px host (below) the longest host in the vault fits, and a third card still peeks in. */
export const item = cva("w-[164px] flex-none snap-start");

export const tile = cva([
  "grid h-full text-text no-underline [-webkit-tap-highlight-color:transparent]",
  cardFrame,
  "focus-visible:shadow-focus focus-visible:outline-none",
]);

/** Title and host under the cover, on the card fill. */
export const text = cva("grid gap-1 px-3 pt-3 pb-3");

/** The cover is flush with the card's top, left and right edges; the card rounds its top corners. */
export const cover = cva("relative grid h-[108px] w-full place-items-center overflow-hidden bg-field");

export const image = cva("size-full object-cover");

export const initial = cva("text-[46px]/[1] font-heavy tracking-[-0.04em] text-text");

export const title = cva("line-clamp-2 min-h-[42px] text-phone-row font-semibold");

export const host = cva("block truncate font-mono text-[11px]/[16px] text-text-muted");

export const empty = cva("m-0 text-[15px]/[22px] text-text-secondary");
