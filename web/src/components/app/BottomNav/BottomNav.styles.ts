import { cva } from "class-variance-authority";

/**
 * Phone tab bar (mounted only at ≤960px): a floating glass capsule with five
 * tabs, and Search as a round button beside it.
 *
 * Hooks for other code, all data attributes: `data-tabbar` (the nav itself, and the
 * view-transition name in pwa/view-transition.css), `data-glass="capsule"` and
 * `data-glass="search"` (GlassFilterDefs lens targets), `data-tab-item`
 * (the selected tab becomes a lens inside the capsule), `data-glass-pill`.
 * Liquid-glass overrides for these live in styles/pwa/refraction.css.
 *
 * `select-none` is not set: the tab bar never had it, and adding it is a
 * behaviour change for the phone fixes (task 12).
 */
export const tabbar = cva([
  "pointer-events-none fixed right-(--as-glass-inset-end) bottom-(--as-glass-gap) left-(--as-glass-inset) z-(--z-sticky)",
  "flex h-(--as-glass-bar) grid-cols-[repeat(5,minmax(0,1fr))] items-stretch gap-2 border-none bg-transparent p-0",
  // The selection toolbar (BookmarksPage) takes the tab bar's place.
  "[body:has([data-select-toolbar])_&]:hidden",
  // The on-screen keyboard shrinks the viewport; do not let the bar ride up.
  "coarse:[body:has(input:focus,textarea:focus,select:focus)_&]:hidden",
]);

export const capsule = cva([
  "pointer-events-auto relative grid min-w-0 flex-[1_1_auto] grid-cols-[repeat(5,minmax(0,1fr))] rounded-full p-1",
  "glass-chrome border border-solid border-glass-edge shadow-glass",
]);

export const item = cva([
  "relative z-1 flex min-h-0 min-w-0 cursor-pointer flex-col items-center justify-center gap-px rounded-full border-none bg-transparent",
  "text-[10px]/[12px] font-[500] text-text-secondary no-underline [-webkit-tap-highlight-color:transparent]",
  "[transition:background-color_160ms_var(--ease-out),opacity_100ms_var(--ease-out)] motion-reduce:transition-none",
  "active:bg-glass-selected active:opacity-70",
  "aria-[current=page]:bg-transparent aria-[current=page]:font-[600] aria-[current=page]:text-text aria-[current=page]:active:bg-transparent",
  "focus-visible:shadow-focus focus-visible:outline-none",
]);

export const label = cva("max-w-full truncate");

export const search = cva([
  "pointer-events-auto grid w-(--as-glass-bar) flex-[0_0_var(--as-glass-bar)] place-items-center rounded-full",
  "glass-chrome border border-solid border-glass-edge shadow-glass",
  "text-text-secondary [-webkit-tap-highlight-color:transparent] aria-[current=page]:text-text active:opacity-60",
  "focus-visible:shadow-focus focus-visible:outline-none",
]);
