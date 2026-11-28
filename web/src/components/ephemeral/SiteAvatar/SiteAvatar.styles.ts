import { cva } from "class-variance-authority";

/** The host's first letter, in the grey disc the list row already draws. */
export const letter = cva("text-[15px]/[20px] font-bold text-text");

/** A site icon in that disc. Small enough to keep the disc visible around it. */
export const icon = cva("block size-6 rounded-[6px] object-contain");
