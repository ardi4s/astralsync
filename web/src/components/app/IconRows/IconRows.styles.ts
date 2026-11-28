import { cva } from "class-variance-authority";

/**
 * The symbol of a destination row (More): the bare symbol in the text colour, no box
 * behind it. These rows open screens, not collections, so they borrow nothing from the
 * folder list. The fixed width keeps the titles in one column.
 */
export const symbol = cva("grid w-7 flex-none place-items-center text-text");
