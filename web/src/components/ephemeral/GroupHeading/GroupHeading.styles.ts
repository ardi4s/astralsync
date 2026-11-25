import { cva } from "class-variance-authority";

/** "Today", "Yesterday" or a browser name above a flat group of rows. Bold and secondary: it labels, it does not compete with the rows. */
export const heading = cva("m-0 flex items-center gap-2 pt-5 pb-1 text-[15px]/[20px] font-bold text-text-secondary");

export const count = cva("font-mono text-[13px]/[18px] font-medium text-text-muted tabular-nums");
