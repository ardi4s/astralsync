import { cva } from "class-variance-authority";

/**
 * One cell of the Overview stat strip (web). The strip is a 4-column grid that
 * folds to 2 columns at ≤1200px and 1 at ≤600px; the cell draws its own
 * separators, so the rules depend on its position (`last:`, `nth-`).
 * `[border-right:0]` is the old `border-right: 0` (style none, colour reset).
 */
export const statCard = cva([
  "min-w-0 px-6 py-4 border-r border-solid border-r-border last:[border-right:0]",
  "max-[1200px]:nth-2:[border-right:0]",
  "max-[1200px]:nth-[-n+2]:[border-bottom:1px_solid_var(--color-border)]",
  "max-[600px]:px-4 max-[600px]:py-3 max-[600px]:[border-right:0]",
  "max-[600px]:[border-bottom:1px_solid_var(--color-border)] max-[600px]:last:[border-bottom:0]",
]);

export const label = cva("text-[13px]/[18px] text-text-secondary");

export const value = cva(
  "mt-1 text-[24px]/[32px] font-semibold tracking-[-0.96px] tabular-nums",
);

export const detail = cva("mt-1 text-[12px]/[16px] text-text-muted");
