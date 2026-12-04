import { cva } from "class-variance-authority";

/**
 * Folders on Home. Phone: two per row, no card, the glass folder is the whole tile. Web: two flat
 * rows per line, a small folder glyph, the name and the count at the end, on the bordered surface
 * the other web lists use (the glass folder is a phone material).
 */
export const tiles = cva("m-0 grid list-none grid-cols-2 gap-x-4 gap-y-6 p-0 web:gap-2");

export const tile = cva([
  "grid justify-items-start gap-2 text-text no-underline [-webkit-tap-highlight-color:transparent]",
  "focus-visible:rounded-cover focus-visible:corner-squircle-native focus-visible:shadow-focus focus-visible:outline-none",
  "web:flex web:h-12 web:items-center web:gap-3 web:rounded-md web:border web:border-solid web:border-border web:bg-surface web:px-3",
  "web:[transition:background-color_var(--motion-micro)_var(--ease-out)] web:hover:bg-hover web:motion-reduce:transition-none",
  "web:focus-visible:rounded-md web:focus-visible:[corner-shape:round]",
]);

/** The glass folder: phone only. */
export const phoneIcon = cva("w-full web:hidden");

/** The flat folder glyph: web only. */
export const glyph = cva("hidden flex-none text-text-secondary web:block");

export const name = cva("max-w-full truncate text-phone-row font-semibold web:min-w-0 web:flex-1 web:text-ui web:font-medium");

export const count = cva("-mt-1 font-mono text-meta text-text-muted tabular-nums web:mt-0 web:flex-none");
