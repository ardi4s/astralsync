import { cva } from "class-variance-authority";

/**
 * The page frame: skip link, the grid with the sidebar column, the main column
 * and the `<main>` content area.
 *
 * Web (≥961px): a full-width grid; the sidebar column closes to 0 when
 * `data-sidebar="collapsed"`. PWA (≤960px): one column on the plain page colour
 * (pure white or black), and the content clears the floating tab bar and
 * its scroll-edge fade, which is taller than the bar (`--as-glass-bar`, `--as-glass-gap`,
 * pwa/shell.css; the fade is `edge` in BottomNav.styles.ts).
 *
 * `--as-gutter-start/end` are read by the navigation bar (PageHeader) and by
 * the library toolbar (ios/library.css), which run edge to edge.
 */
export const skipLink = cva([
  "fixed top-3 left-3 z-(--z-toast) [transform:translateY(-200%)] rounded-sm border border-solid border-border bg-bg px-3 py-2",
  "text-[14px]/[20px] text-text no-underline focus:[transform:translateY(0)]",
]);

export const shell = cva([
  "mx-auto grid min-h-dvh max-w-(--app-max) grid-cols-[var(--sidebar-width)_minmax(0,1fr)] bg-bg",
  "web:max-w-none web:[transition:grid-template-columns_var(--duration-popover)_var(--ease-standard)]",
  "web:data-[sidebar=collapsed]:grid-cols-[0_minmax(0,1fr)] web:motion-reduce:transition-none",
  "pwa:grid-cols-[minmax(0,1fr)]",
]);

export const main = cva("min-w-0 bg-bg");

export const page = cva([
  "mx-auto w-full max-w-(--content-max) px-(--page-gutter-desktop) pt-8 pb-16 web:max-w-none",
  "pwa:[--as-gutter-start:max(var(--page-gutter-tablet),env(safe-area-inset-left))]",
  "pwa:[--as-gutter-end:max(var(--page-gutter-tablet),env(safe-area-inset-right))]",
  "pwa:pt-0 pwa:pr-(--as-gutter-end) pwa:pb-[calc(var(--as-glass-bar)+var(--as-glass-gap)+var(--space-8)+var(--space-6))] pwa:pl-(--as-gutter-start)",
  // No navigation bar on this screen: still clear the status bar.
  "pwa:[&:not(:has([data-navbar]))]:pt-[calc(var(--space-4)+env(safe-area-inset-top)+var(--as-ios-edge-clear))]",
]);
