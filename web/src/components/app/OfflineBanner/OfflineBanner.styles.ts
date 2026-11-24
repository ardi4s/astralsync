import { cva } from "class-variance-authority";

/**
 * Shown above the page while the browser is offline. Kept as it was: the
 * banner is `display: none` on the web (≥961px) and only appears at ≤960px,
 * where it also clears the status bar.
 */
export const offline = cva([
  "hidden items-center gap-2 border-b border-solid border-b-border bg-bg-subtle px-(--page-gutter-desktop) py-2 text-[13px]/[18px] text-text-secondary",
  "pwa:flex pwa:pt-[calc(var(--space-2)+env(safe-area-inset-top))] pwa:pr-(--page-gutter-tablet) pwa:pl-(--page-gutter-tablet)",
  "pwa:max-[600px]:pr-(--page-gutter-mobile) pwa:max-[600px]:pl-(--page-gutter-mobile)",
]);
