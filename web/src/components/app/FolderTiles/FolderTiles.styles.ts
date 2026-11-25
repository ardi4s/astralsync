import { cva } from "class-variance-authority";

/** Two folders per row on Home. No card around them: the glass folder is the whole tile. */
export const tiles = cva("m-0 grid list-none grid-cols-2 gap-x-4 gap-y-6 p-0");

export const tile = cva([
  "grid justify-items-start gap-2 text-text no-underline [-webkit-tap-highlight-color:transparent]",
  "focus-visible:rounded-cover focus-visible:corner-squircle-native focus-visible:shadow-focus focus-visible:outline-none",
]);

export const name = cva("max-w-full truncate text-phone-row font-semibold");

export const count = cva("-mt-1 font-mono text-[12px]/[16px] text-text-muted tabular-nums");
