import { cva } from "class-variance-authority";

/** The settings column: sections 40px apart on the web, 24px on the phone. */
export const settings = cva("grid max-w-[920px] gap-10 pwa:gap-6");

export const toolbar = cva("flex flex-wrap items-center gap-2");

/** The theme switch row on the phone: tighter than a normal row. */
export const segmentRow = cva("pwa:px-4 pwa:py-2");
