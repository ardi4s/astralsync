import { cva } from "class-variance-authority";

/**
 * ActionMenu: a trigger plus a popover (pointer devices) or a bottom sheet (phones).
 *
 * Kept as legacy classes until the pages that style them move (tasks 8 and 9):
 * - `as-row-menu`, the default "⋯" trigger. Library cards and the table restyle
 *   it by context (`.as-card__actions .as-row-menu`, `.as-table tbody .as-row-menu`).
 *
 * Kept as motion hooks until task 4 (app.css animates them):
 * - `as-popover` on the popover, and `as-menu__item` on each item (pop-in,
 *   stagger delays through `> div:nth-child(n)`). They carry no static style.
 */

/** The popover; fixed at an inline top/left, opens with `as-popover` animations. */
export const menuPopover = cva([
  "fixed z-(--z-dropdown) min-w-[220px] rounded-md border border-solid border-border bg-surface-overlay p-1 shadow-menu",
  "pwa:rounded-lg pwa:border-glass-edge pwa:glass-thick pwa:shadow-glass",
]);

const itemBase = [
  "flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-sm border-none bg-transparent px-2",
  "text-left text-[14px]/[20px] no-underline hover:bg-hover focus-visible:bg-hover",
];

export const menuItem = cva(itemBase, {
  variants: {
    danger: {
      false: "text-text [&_svg]:flex-none [&_svg]:text-text-secondary",
      true: "text-danger-text [&_svg]:flex-none [&_svg]:text-inherit",
    },
  },
  defaultVariants: { danger: false },
});

export const menuSeparator = cva("-mx-1 my-1 h-px bg-border-subtle");

/** Check mark at the end of an item or sheet action. */
export const menuCheck = cva("ml-auto flex-none");

export const sheetActions = cva("m-0 grid list-none p-0");

export const sheetAction = cva(
  [
    // Only the top edge draws; the other sides keep style none, as `border: 0` left them.
    "flex min-h-12 w-full cursor-pointer items-center gap-3 border-t border-solid border-t-border-subtle",
    "[border-inline-style:none] [border-bottom-style:none]",
    "bg-transparent px-1 text-left text-[15px]/[20px] no-underline pwa:border-t-border active:bg-hover",
  ],
  {
    variants: {
      danger: {
        false: "text-text [&_svg]:flex-none [&_svg]:text-text-secondary",
        true: "text-danger-text [&_svg]:flex-none [&_svg]:text-inherit",
      },
    },
    defaultVariants: { danger: false },
  },
);

/**
 * "dropdown" trigger: a bordered control with the current choice and a chevron,
 * in place of a native <select>. The chevron turns while the menu is open.
 */
export const dropdownTrigger = cva([
  "group inline-flex h-(--control-height-sm) cursor-pointer items-center gap-1 rounded-sm border border-solid border-border bg-bg",
  "pr-2 pl-3 text-[13px]/[18px] whitespace-nowrap text-text",
  "transition-[background-color,border-color] duration-(--duration-state) ease-standard motion-reduce:transition-none",
  "hover:border-border-strong hover:bg-hover aria-expanded:border-border-strong aria-expanded:bg-hover",
  "focus-visible:outline-none focus-visible:shadow-focus",
]);

export const dropdownChevron = cva([
  "text-text-muted transition-transform duration-(--duration-state) ease-standard motion-reduce:transition-none",
  "group-aria-expanded:[transform:rotate(180deg)]",
]);
