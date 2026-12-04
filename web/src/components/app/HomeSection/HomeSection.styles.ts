import { cva } from "class-variance-authority";

/**
 * A Home section: a title (phone: phone-section bold; web: the heading role), an optional count and
 * a link on the right.
 */
export const homeSection = cva("grid gap-3 web:min-w-0 web:content-start");

export const heading = cva("flex items-center justify-between gap-3");

export const title = cva(
  "m-0 flex items-center gap-2 text-phone-section font-bold text-text web:text-heading web:font-semibold",
);

/**
 * The count. Phone: yellow, this is what needs a look. Web: a quiet neutral capsule (the yellow
 * fill is a phone token).
 */
export const count = cva(
  [
    "inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-attention px-2 font-mono text-meta font-semibold text-on-attention tabular-nums",
    "web:h-5 web:min-w-5 web:bg-hover web:px-1.5 web:font-normal web:text-text-secondary",
  ],
);

export const action = cva("flex items-center text-ui");
