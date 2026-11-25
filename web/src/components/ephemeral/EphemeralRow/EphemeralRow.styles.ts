import { cva } from "class-variance-authority";

/**
 * One History or Open tabs row on the phone: an inset list row whose content is
 * a swipeable link plus a "⋯" menu. The row is a block (the swipe layer fills
 * it), and its leading disc is the host's first letter. Rendered only at ≤960px.
 */
export const ephemeralRow = cva(
  "block [--inset-sep:calc(var(--space-4)_+_32px_+_var(--space-3))]",
);

export const rowBox = cva("relative flex items-center has-[a:active]:bg-hover");

/** Added to the inset row's tappable area: a taller target. */
export const ephemeralMain = cva([
  "min-h-14 cursor-pointer [-webkit-tap-highlight-color:transparent]",
  "[transition:background-color_160ms_var(--ease-out)]",
]);

/** The host's first letter, in the grey disc the list row already draws. */
export const avatar = cva("text-[15px]/[20px] font-bold text-text");

/** The "active tab" dot inside a subtitle. */
export const activeDot = cva("inline-block align-middle");
