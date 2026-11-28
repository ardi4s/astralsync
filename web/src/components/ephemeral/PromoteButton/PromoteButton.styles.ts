import { cva } from "class-variance-authority";

/**
 * Promote (history or tab → Stash). Green because data is moving between planes.
 * `pill` has a word (Home); `round` is an icon button (History, Tabs). The faces
 * (idle, working, done) share one grid cell so the button keeps its size.
 */
export const promoteButton = cva(
  [
    "inline-grid flex-none cursor-pointer place-items-center overflow-hidden rounded-full border-none font-semibold",
    "[-webkit-tap-highlight-color:transparent] focus-visible:shadow-focus focus-visible:outline-none",
    "transition-colors duration-(--duration-state) ease-standard motion-reduce:transition-none",
    "disabled:cursor-default",
  ],
  {
    variants: {
      shape: {
        pill: "h-9 min-w-20 px-4 text-[13px]/[18px]",
        round: "size-9",
      },
      done: {
        false: "bg-live text-on-live",
        true: "bg-field text-text-secondary",
      },
    },
    defaultVariants: { shape: "pill", done: false },
  },
);

export const face = cva("inline-flex items-center justify-center gap-1 [grid-area:1/1]");
