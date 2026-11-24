import { cva } from "class-variance-authority";

/** The stitched seam: a dashed border (the strong border token) around the one-time code. */
export const pairingCode = cva(
  "grid justify-items-center gap-2 rounded-md border border-dashed border-border-strong p-6 text-center",
);

export const pairingKicker = cva("text-[13px]/[18px] text-text-muted");

export const pairingValue = cva("font-mono text-[32px]/[40px] font-semibold tracking-[4px] tabular-nums");

export const pairingHelp = cva("text-[13px]/[18px] text-text-secondary");
