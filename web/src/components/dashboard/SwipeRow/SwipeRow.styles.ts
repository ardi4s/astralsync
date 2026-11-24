import { cva } from "class-variance-authority";

/**
 * SwipeRow: the row, and the two action layers behind it that fade in with the
 * distance. The root is the `group/swipe` and carries `data-state`
 * (`idle`, `edit`, `delete`) and `data-swipe-row` (lists key their separators
 * on it).
 *
 * `grouped` is for rows inside a glass or inset group: the row is transparent
 * so the group's material shows, and turns opaque while a swipe is open so the
 * action layer behind it stays hidden. Every caller today is grouped.
 *
 * The layer colours default to neutral (edit) and danger (delete); the Open
 * tabs and History swipe-to-promote is green and Devices' revoke is red, in
 * white text.
 */
export const swipe = cva("group/swipe relative overflow-hidden");

export const swipeContent = cva("relative [touch-action:pan-y]", {
  variants: {
    grouped: {
      true: [
        "bg-transparent",
        "group-data-[state=edit]/swipe:bg-bg-subtle group-data-[state=delete]/swipe:bg-bg-subtle",
      ],
      false: "bg-bg",
    },
  },
  defaultVariants: { grouped: false },
});

export const swipeLayer = cva(
  "absolute inset-y-0 flex w-1/2 items-center gap-2 px-4 text-[13px]/[18px] font-medium opacity-0",
  {
    variants: {
      side: {
        edit: "left-0 justify-start",
        delete: "right-0 justify-end",
      },
      tone: {
        neutral: "",
        green: "bg-ios-green text-on-primary",
        red: "bg-ios-red text-on-primary",
        danger: "bg-danger-bg text-danger-text",
      },
    },
    compoundVariants: [{ side: "edit", tone: "neutral", class: "bg-bg-subtle text-text" }],
    defaultVariants: { side: "edit", tone: "neutral" },
  },
);
