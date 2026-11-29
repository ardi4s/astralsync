import { cva } from "class-variance-authority";

/**
 * The symbol of a destination row (More): the bare symbol in the text colour, no box
 * behind it. These rows open screens, not collections, so they borrow nothing from the
 * folder list. The fixed width keeps the titles in one column.
 */
/**
 * The destination's name, at the size and weight of the section headings on the same screen
 * (More's "Appearance"), so the screen reads as one list of equal entries (owner request 2026-11-29).
 */
export const destination = cva("truncate text-phone-section font-bold text-text");

export const symbol = cva("grid w-7 flex-none place-items-center text-text");
