import { cva } from "class-variance-authority";

/**
 * A tag: the Badge's shape (small label on the web, capsule on the phone) on a soft Geist
 * tint with its own ink. The hue comes from the tag name (`lib/tagColor.ts`), so a tag has
 * one colour everywhere. `tagTone` is also used on its own where a tag sits in another
 * control (the Home chips, the Detail screen).
 */
export const tagTone = cva("", {
  variants: {
    hue: {
      blue: "bg-tag-blue text-on-tag-blue",
      purple: "bg-tag-purple text-on-tag-purple",
      pink: "bg-tag-pink text-on-tag-pink",
      amber: "bg-tag-amber text-on-tag-amber",
      green: "bg-tag-green text-on-tag-green",
      teal: "bg-tag-teal text-on-tag-teal",
    },
  },
});

export const tagBadge = cva([
  "inline-flex min-h-6 items-center gap-1 border border-solid border-transparent px-2 py-px whitespace-nowrap",
  "text-[12px]/[16px] font-medium",
  "web:rounded-sm pwa:rounded-full pwa:px-3 pwa:font-semibold",
]);
