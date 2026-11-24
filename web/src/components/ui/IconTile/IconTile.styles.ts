import { cva } from "class-variance-authority";

/** A 36px outlined tile that holds one icon (empty states, device rows, the account link). */
export const iconTile = cva(
  "grid size-9 flex-[0_0_36px] place-items-center rounded-sm border border-solid border-border text-text-secondary",
);
