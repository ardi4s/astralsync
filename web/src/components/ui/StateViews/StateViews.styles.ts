import { cva } from "class-variance-authority";

/**
 * Loading, empty and error views. Every page builds its empty panel from these
 * styles (`EmptyPanel` when it needs its own icon).
 * On the phone the empty panel has no card: it sits flat on the page.
 * Loading rows: a soft highlight sweeps across (`animate-shimmer`, keyframes in
 * theme/animation.css), never a pulsing glow.
 */
export const loadingList = cva("grid gap-2");

export const loadingRow = cva([
  "h-11 rounded-sm animate-shimmer motion-reduce:animate-none pwa:h-14 pwa:rounded-full",
  "[background:linear-gradient(90deg,transparent_0%,color-mix(in_srgb,var(--color-bg)_55%,transparent)_50%,transparent_100%)_0_0/200%_100%_no-repeat,var(--color-hover)]",
]);

export const emptyPanel = cva("web:rounded-md web:border web:border-solid web:border-border web:bg-surface");

export const emptyBody = cva("grid max-w-[440px] justify-items-start gap-3 px-6 py-10");

export const emptyIcon = cva(
  "grid size-9 flex-[0_0_36px] place-items-center rounded-sm border border-solid border-border text-text-secondary",
);

export const emptyTitle = cva("text-[16px]/[24px] font-semibold");

export const emptyDescription = cva("text-[14px]/[20px] text-text-secondary");

export const emptyActions = cva("flex flex-wrap items-center gap-2");

export const errorAlert = cva(
  [
    "flex items-start gap-2 rounded-sm border border-solid border-danger bg-danger-bg p-3",
    "text-[14px]/[20px] text-danger-text",
  ],
);

export const errorBody = cva("grid gap-2");
