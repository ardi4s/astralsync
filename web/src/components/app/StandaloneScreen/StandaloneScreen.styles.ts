import { cva } from "class-variance-authority";

/**
 * A full-height screen outside the app shell (sign in, not found, the
 * session check). Web: centred on the page background. PWA: the plain page
 * colour with the safe areas as minimum padding.
 */
export const standalone = cva([
  "grid min-h-dvh place-items-center p-6 bg-bg",
  "pwa:pt-[max(var(--space-4),env(safe-area-inset-top))] pwa:pr-[max(var(--space-4),env(safe-area-inset-right))]",
  "pwa:pb-[max(var(--space-4),env(safe-area-inset-bottom))] pwa:pl-[max(var(--space-4),env(safe-area-inset-left))]",
]);

export const brand = cva("mb-6 flex items-center gap-2");

export const brandName = cva("text-[15px]/[20px] font-semibold tracking-[-0.2px]");

/** The card on a standalone screen (sign in, not found). */
export const panel = cva([
  "web:rounded-md web:border web:border-solid web:border-border web:bg-surface web:p-6",
  "pwa:p-0",
]);

export const kicker = cva("text-[13px]/[18px] text-text-muted");

export const title = cva("text-[24px]/[32px] font-semibold tracking-[-0.96px] pwa:text-phone-detail pwa:font-heavy");

export const description = cva("mt-2 text-[14px]/[20px] text-text-secondary");

export const column = cva("w-[min(400px,100%)]");
