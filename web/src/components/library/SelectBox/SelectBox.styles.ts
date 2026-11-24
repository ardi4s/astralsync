import { cva } from "class-variance-authority";

/**
 * The whole padded square is the tap target (a 44px area on touch screens),
 * not just the checkbox inside.
 *
 * - `row`: a list row's box, sits in the row's flow.
 * - `chip`: the box over a card or tile cover, pinned top left. Round glass on
 *   the PWA.
 */
export const selectHit = cva(
  "cursor-pointer flex-none place-items-center coarse:after:absolute coarse:after:-inset-2 coarse:after:content-['']",
  {
    variants: {
      kind: {
        row: "relative inline-grid pwa:z-1",
        chip: [
          "absolute top-2 left-2 z-1 grid size-7 border border-solid border-border rounded-sm bg-bg coarse:size-[30px]",
          "pwa:border-glass-edge pwa:rounded-full pwa:glass-thin pwa:shadow-glass-rim",
        ],
      },
    },
    defaultVariants: { kind: "row" },
  },
);

/**
 * A native checkbox. `plain` is the table's 16px box (22px on touch screens);
 * `round` is the iOS circle with a check mark, systemBlue when on (≤960px).
 */
export const selectCheckbox = cva(
  "m-0 size-4 flex-[0_0_16px] cursor-pointer accent-primary",
  {
    variants: {
      look: {
        plain: "coarse:size-[22px] coarse:basis-[22px]",
        round: [
          "web:coarse:size-[22px] web:coarse:basis-[22px]",
          "pwa:relative pwa:grid pwa:size-6 pwa:flex-[0_0_24px] pwa:appearance-none pwa:place-items-center",
          "pwa:rounded-full pwa:border-[1.5px] pwa:border-solid pwa:border-border-strong pwa:bg-transparent",
          "pwa:[transition:background-color_120ms_var(--as-ease-out),border-color_120ms_var(--as-ease-out)]",
          "pwa:checked:border-ios-tint-fill pwa:checked:bg-ios-tint-fill",
          "pwa:focus-visible:[outline:none] pwa:focus-visible:shadow-focus",
          "pwa:after:mt-[-2px] pwa:after:h-[11px] pwa:after:w-[6px] pwa:after:border-solid pwa:after:border-on-primary",
          "pwa:after:border-t-0 pwa:after:border-r-2 pwa:after:border-b-2 pwa:after:border-l-0",
          "pwa:after:content-[''] pwa:after:opacity-0 pwa:after:[transform:rotate(45deg)]",
          "pwa:after:[transition:opacity_120ms_var(--as-ease-out)] pwa:checked:after:opacity-100",
        ],
      },
    },
    defaultVariants: { look: "plain" },
  },
);
