import { cva } from "class-variance-authority";

/**
 * The Detail screen (phone). One column on the bare page: a big cover, then the
 * title at the detail size and weight, the address in mono, folder and tags as
 * capsules, the description, and three actions. No cards, no rules.
 */
export const detail = cva("grid gap-4 pt-2 pb-6");

export const hero = cva(
  "relative grid aspect-[16/10] w-full place-items-center overflow-hidden rounded-hero bg-field corner-squircle-hero",
);

export const heroImage = cva("size-full object-cover");

export const heroInitial = cva("text-[72px]/[1] font-heavy tracking-[-0.04em] text-text");

export const heading = cva("m-0 text-phone-detail font-heavy text-text [text-wrap:balance]");

export const address = cva(
  "block font-mono text-[14px]/[20px] break-all text-link no-underline focus-visible:rounded-sm focus-visible:shadow-focus focus-visible:outline-none",
);

export const chips = cva("m-0 flex list-none flex-wrap gap-2 p-0");

export const chip = cva(
  [
    "inline-flex h-8 items-center rounded-full bg-field px-3 text-[14px]/[20px] font-semibold text-text no-underline",
    "focus-visible:shadow-focus focus-visible:outline-none",
  ],
  { variants: { link: { true: "[-webkit-tap-highlight-color:transparent] active:bg-hover", false: "" } }, defaultVariants: { link: false } },
);

export const copy = cva("m-0 text-phone-copy text-text");

export const meta = cva("m-0 text-phone-meta text-text-secondary");

export const actions = cva("mt-2 flex items-center gap-3");

export const state = cva("grid gap-3 pt-6");
