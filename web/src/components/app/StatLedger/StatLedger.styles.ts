import { cva } from "class-variance-authority";

/**
 * The Overview stat row: four numbers in one line. No card, no rules, no glass: the number
 * (Geist Mono, tabular) and its label sit flat on the page, both centred on the cell's middle,
 * and spacing is the only separator. Each cell is a link and a rounded press target.
 *
 * Phone: the row is pulled out by the cell padding (8px) so the first number keeps the page gutter.
 * Web (≥961px): the same row at desktop sizes (24px figure, 13px label), centred and at most 640px
 * wide so four numbers stay one group; a hover tint replaces the press fill.
 */
export const ledger = cva(
  "m-0 -mx-2 grid list-none grid-cols-4 gap-0 p-0 web:mx-auto web:max-w-[640px]",
);

export const cell = cva([
  "flex min-w-0 flex-col items-center gap-1 rounded-cover corner-squircle px-1 py-3 text-center text-text no-underline",
  "[-webkit-tap-highlight-color:transparent] focus-visible:[outline:none] focus-visible:shadow-focus",
  "transition-colors duration-(--duration-state) ease-standard motion-reduce:transition-none",
  "active:bg-field",
  "web:rounded-md web:[corner-shape:round] web:py-2 web:hover:bg-hover",
]);

/**
 * Phone: the number is 40px bold. A cell is about 85px wide, so a longer count steps down instead of spilling
 * into its neighbour: a count of 4 characters (such as 1,24) gets 32px and 5 or more (1,204) 25px. The line height
 * stays 44px, which is the odometer's `--roll-line`.
 * Web: one size for every count (the title role, 24/32), with the odometer line to match.
 */
export const figure = cva(
  "block font-mono font-bold tabular-nums [--roll-line:44px] web:font-semibold web:text-title web:tracking-[-0.6px] web:[--roll-line:32px]",
  {
    variants: {
      size: {
        short: "text-phone-stat",
        four: "text-[32px]/[44px] tracking-[-0.04em]",
        long: "text-[25px]/[44px] tracking-[-0.04em]",
      },
    },
    defaultVariants: { size: "short" },
  },
);

export const caption = cva("block max-w-full truncate text-phone-meta text-text-secondary web:text-ui-sm");
