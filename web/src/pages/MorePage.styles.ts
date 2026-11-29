import { cva } from "class-variance-authority";

/** The More screen (phone only): destinations, then Appearance, then Sign out, spaced rather than ruled. */
export const more = cva([
  "grid grid-rows-[auto_auto_1fr] gap-8",
  // Fill the screen so Sign out rests at the bottom, above the tab bar, instead of leaving a void.
  "min-h-[calc(100dvh-var(--as-glass-bar)-var(--as-glass-gap)-var(--space-8)-12rem)]",
]);

export const appearance = cva("grid gap-3");

export const heading = cva("m-0 text-phone-section font-bold text-text");

export const signOut = cva("grid content-end gap-3");

export const footnote = cva("m-0 text-center text-phone-meta text-text-secondary");

/** The version number in the footnote: a small technical detail, so Geist Mono. */
export const version = cva("font-mono");
