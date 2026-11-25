import { cva } from "class-variance-authority";

/**
 * ActionMenu: a trigger plus a popover (pointer devices) or a bottom sheet (phones).
 *
 * The default "⋯" trigger is `rowMenuTrigger`. It also carries `data-row-menu`: the
 * library's cards, tiles and table restyle it from their own containers
 * (`[&_[data-row-menu]]:…`).
 *
 * The popover and its items move with `motion` (usePopoverMotion in ActionMenu.tsx).
 */

/**
 * The default "⋯" trigger. Visually small; on touch the hit area reaches 44px
 * through an invisible ::after.
 */
export const rowMenuTrigger = cva([
  "relative inline-grid size-(--control-height-sm) flex-[0_0_auto] cursor-pointer place-items-center",
  "rounded-sm border-none bg-transparent text-text-secondary hover:text-text aria-expanded:text-text",
  "coarse:size-9 coarse:after:absolute coarse:after:-inset-2 coarse:after:content-['']",
]);

/** The popover; fixed at an inline top/left. Ignores the pointer while it closes. */
export const menuPopover = cva([
  "fixed z-(--z-dropdown) min-w-[220px] rounded-md border border-solid border-border bg-surface-overlay p-1 shadow-menu",
  "min-[641px]:data-[state=closed]:pointer-events-none",
  "pwa:rounded-cover pwa:corner-squircle-native pwa:border-glass-edge pwa:glass-thick pwa:shadow-float-deep",
]);

const itemBase = [
  "flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-sm border-none bg-transparent px-2",
  "text-left text-[14px]/[20px] no-underline hover:bg-hover focus-visible:bg-hover",
  "pwa:min-h-11 pwa:rounded-full pwa:px-4 pwa:text-[16px]/[22px]",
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

export const menuSeparator = cva("-mx-1 my-1 h-px bg-border-subtle pwa:bg-transparent");

/** Check mark at the end of an item or sheet action. */
export const menuCheck = cva("ml-auto flex-none");

export const sheetActions = cva("m-0 grid list-none p-0");

export const sheetAction = cva(
  [
    // Web: a hairline above each action. Phone: no rules, each action is a rounded press target.
    "flex min-h-12 w-full cursor-pointer items-center gap-3 border-0",
    "web:border-t web:border-solid web:border-t-border-subtle",
    "bg-transparent px-1 text-left text-[15px]/[20px] no-underline active:bg-hover",
    "pwa:min-h-14 pwa:rounded-full pwa:px-4 pwa:text-[17px]/[22px] pwa:active:bg-field",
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
  "group inline-flex h-(--control-height-sm) cursor-pointer items-center gap-1 rounded-sm border border-solid border-border bg-bg pwa:rounded-full",
  "pr-2 pl-3 text-[13px]/[18px] whitespace-nowrap text-text",
  "transition-[background-color,border-color] duration-(--duration-state) ease-standard motion-reduce:transition-none",
  "hover:border-border-strong hover:bg-hover aria-expanded:border-border-strong aria-expanded:bg-hover",
  "focus-visible:outline-none focus-visible:shadow-focus",
]);

export const dropdownChevron = cva([
  "text-text-muted transition-transform duration-(--duration-state) ease-standard motion-reduce:transition-none",
  "group-aria-expanded:[transform:rotate(180deg)]",
]);
