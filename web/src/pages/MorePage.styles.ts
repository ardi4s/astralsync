import { cva } from "class-variance-authority";

/** The More screen (phone only): destinations, then Appearance, then Sign out, spaced rather than ruled. */
export const more = cva("grid gap-8");

export const appearance = cva("grid gap-3");

export const heading = cva("m-0 text-phone-section font-bold text-text");

export const signOut = cva("grid");
