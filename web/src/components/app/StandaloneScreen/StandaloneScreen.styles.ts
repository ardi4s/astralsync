import { cva } from "class-variance-authority";

/**
 * A full-height screen outside the app shell (sign in, not found, the
 * session check). Web: centred on the page background. PWA: a soft tinted
 * backdrop with the safe areas as minimum padding (these screens have no cover
 * backdrop of their own).
 *
 * ShareTargetPage still emits the legacy `as-standalone` until task 9.
 */
export const standalone = cva([
  "grid min-h-dvh place-items-center p-6 bg-bg",
  "pwa:[background:radial-gradient(120%_60%_at_50%_0%,color-mix(in_srgb,var(--ios-tint)_22%,transparent),transparent_70%),var(--color-bg-subtle)]",
  "pwa:pt-[max(var(--space-4),env(safe-area-inset-top))] pwa:pr-[max(var(--space-4),env(safe-area-inset-right))]",
  "pwa:pb-[max(var(--space-4),env(safe-area-inset-bottom))] pwa:pl-[max(var(--space-4),env(safe-area-inset-left))]",
]);

export const brand = cva("mb-6 flex items-center gap-2");

export const brandName = cva("text-[15px]/[20px] font-semibold tracking-[-0.2px]");

/** The card on a standalone screen (sign in, not found). */
export const panel = cva([
  "border border-solid border-border rounded-md bg-surface p-6",
  "pwa:rounded-lg pwa:border-glass-edge pwa:glass-thick pwa:shadow-glass-sheet",
  "pwa:glass-lite:[backdrop-filter:none] pwa:glass-lite:[-webkit-backdrop-filter:none]",
]);

export const kicker = cva("text-[13px]/[18px] text-text-muted");

export const title = cva("text-[24px]/[32px] font-semibold tracking-[-0.96px]");

export const description = cva("mt-2 text-[14px]/[20px] text-text-secondary");

export const column = cva("w-[min(400px,100%)]");
