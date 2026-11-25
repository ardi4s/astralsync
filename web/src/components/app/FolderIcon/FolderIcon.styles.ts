import { cva } from "class-variance-authority";

/**
 * A frosted-glass folder with a symbol in the middle (phone). Three layers share
 * one 210×180 box: the solid shape behind (blue, yellow or green), a real glass
 * layer in front that blurs it (backdrop-filter, clipped to the folder outline by
 * `#as-folder-clip`, see FolderClipDefs), and the outline, rim light and symbol on top.
 * The part of the solid shape that rises above the glass stays sharp; the rest is
 * soft because the glass blurs it. Glass fallbacks follow the other glass layers:
 * no backdrop-filter, reduced transparency and glass-lite give a plain fill.
 */
export const folderIcon = cva("relative block aspect-[210/180] w-24 flex-none select-none");

export const layer = cva("absolute inset-0 size-full");

export const solid = cva("", {
  variants: {
    tint: { primary: "fill-primary", attention: "fill-attention", live: "fill-live" },
  },
  defaultVariants: { tint: "primary" },
});

export const glass = cva([
  "absolute inset-0 bg-glass-clear [clip-path:url(#as-folder-clip)]",
  "[-webkit-backdrop-filter:var(--glass-blur-folder)] [backdrop-filter:var(--glass-blur-folder)]",
  "no-backdrop:bg-surface reduced-transparency:bg-surface glass-lite:bg-surface",
  "reduced-transparency:[-webkit-backdrop-filter:none] reduced-transparency:[backdrop-filter:none]",
  "glass-lite:[-webkit-backdrop-filter:none] glass-lite:[backdrop-filter:none]",
]);

export const outline = cva("fill-none stroke-glass-edge [stroke-width:1.6]");

export const rim = cva("fill-none stroke-glass-highlight [stroke-linecap:round] [stroke-width:2.2]");

/** The symbol sits where the white slot sits in the reference: centred, a little below the middle. */
export const glyph = cva(
  "absolute top-[56%] left-1/2 aspect-square w-[27%] -translate-x-1/2 -translate-y-1/2 [filter:drop-shadow(0_1px_1px_rgb(0_0_0/0.25))]",
  {
    variants: {
      tint: { primary: "text-on-primary", attention: "text-on-attention", live: "text-on-live" },
    },
    defaultVariants: { tint: "primary" },
  },
);
