import { cva } from "class-variance-authority";

/** The host's first letter, in a disc whose Geist hue comes from the host (`tagTone`), so each site keeps one colour. */
export const letter = cva("grid size-full place-items-center rounded-full text-[15px]/[20px] font-bold");

/** A site icon in that disc. Small enough to keep the disc visible around it. */
export const icon = cva("block size-6 rounded-[6px] object-contain");
