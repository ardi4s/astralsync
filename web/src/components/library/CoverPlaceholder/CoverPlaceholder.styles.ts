import { cva } from "class-variance-authority";

/**
 * The cover of a phone bookmark that has no image: the site name on a colour mesh.
 * The box has the same shape as a real cover (`CoverImage.styles.ts`), so every card
 * and tile is the same height. The name sits at the bottom left with a few pixels of
 * padding and is sized to fill the width (`fitFontSize`). The mesh and the text colour
 * are inline custom properties from the `--geist-cover-*` tokens.
 */
export const placeholder = cva("relative flex w-full flex-none items-end overflow-hidden p-2.5 select-none", {
  variants: {
    shape: { card: "h-[140px]", tile: "aspect-[16/10] h-auto" },
  },
  defaultVariants: { shape: "card" },
});

/** `transition-none`: the fit sets font-size and reads the width at once; a transition (even the
 * 0.01ms of reduced motion) would make it read the old size. */
export const label = cva("block whitespace-nowrap transition-none leading-[0.85] pb-[0.08em]", {
  variants: {
    address: {
      true: "font-mono font-bold tracking-[-0.02em]",
      false: "font-sans font-heavy tracking-[-0.045em]",
    },
  },
  defaultVariants: { address: false },
});
