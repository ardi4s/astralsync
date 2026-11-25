import { cva } from "class-variance-authority";

/**
 * The Overview stat row on the phone: four numbers in one line. No card, no rules,
 * no glass: the number (Geist Mono bold, tabular) and its label sit flat on the page,
 * both centred on the cell's middle, and spacing is the only separator. Each cell is a link and a rounded press
 * target; the row is pulled out by the cell padding (8px) so the first number keeps the
 * page gutter.
 */
export const ledger = cva("m-0 -mx-2 grid list-none grid-cols-4 gap-0 p-0");

export const cell = cva([
  "flex min-w-0 flex-col items-center gap-1 rounded-cover corner-squircle px-1 py-3 text-center text-text no-underline",
  "[-webkit-tap-highlight-color:transparent] focus-visible:[outline:none] focus-visible:shadow-focus",
  "transition-colors duration-(--duration-state) ease-standard motion-reduce:transition-none",
  "active:bg-field",
]);

/**
 * The number is 40px bold. A cell is about 85px wide, so a longer count steps down instead of spilling
 * into its neighbour: a count of 4 characters (such as 1,24) gets 32px and 5 or more (1,204) 25px. The line height
 * stays 44px, which is the odometer's `--roll-line`.
 */
export const figure = cva("block font-mono font-bold tabular-nums [--roll-line:44px]", {
  variants: {
    size: {
      short: "text-phone-stat",
      four: "text-[32px]/[44px] tracking-[-0.04em]",
      long: "text-[25px]/[44px] tracking-[-0.04em]",
    },
  },
  defaultVariants: { size: "short" },
});

export const caption = cva("block max-w-full truncate text-phone-meta text-text-secondary");
