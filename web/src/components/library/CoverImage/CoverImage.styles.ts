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
    "web:[transition:transform_var(--duration-overlay)_var(--ease-nav)] web:motion-reduce:transition-none",
    "web:group-hover/item:[transform:scale(1.02)] web:motion-reduce:group-hover/item:[transform:none]",
  ],
  {
    variants: {
      shape: { card: "h-[140px]", tile: "h-auto aspect-[16/10]" },
      empty: {
        true: "grid place-items-center bg-bg-subtle text-text-muted",
        false: "block",
      },
    },
    defaultVariants: { shape: "card", empty: false },
  },
);
