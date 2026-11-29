import { cva } from "class-variance-authority";

/**
 * Cover of a card or tile. The card is the `group/item`: on the web (≥961px)
 * hovering it eases the cover in by 2% (reduced motion: no movement). On the
 * PWA the cover is flush with the top of the card surface (CardSurface.styles.ts), which rounds its
 * top corners; the cover itself has no radius.
 */
export const coverLink = cva("block leading-[0] web:overflow-hidden");

export const cover = cva(
  [
    "w-full object-cover web:border-b web:border-solid web:border-b-border",
    "[transition:opacity_var(--motion-fast)_var(--ease-out)] data-[loaded=false]:opacity-0",
    "web:[transition:transform_var(--duration-overlay)_var(--ease-nav),opacity_var(--motion-fast)_var(--ease-out)] web:motion-reduce:transition-none",
    "web:group-hover/item:[transform:scale(1.02)] web:motion-reduce:group-hover/item:[transform:none]",
  ],
  {
    variants: {
      shape: { card: "h-[140px]", tile: "h-auto aspect-[16/10]" },
      // The wrapper of a "fitted" cover: the image whole, over a blurred copy.
      fitted: { true: "relative block overflow-hidden bg-bg-subtle", false: "" },
      empty: {
        true: "grid place-items-center bg-bg-subtle text-text-muted",
        false: "block",
      },
    },
    defaultVariants: { shape: "card", empty: false, fitted: false },
  },
);

/** The blurred, brightened copy behind a fitted cover. */
export const coverBackdrop = cva("absolute inset-0 size-full scale-125 object-cover blur-xl brightness-110");

/** The cover itself, whole. */
export const coverFitted = cva("relative block size-full object-contain");
