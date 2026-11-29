import { cva } from "class-variance-authority";
import { floatingGlass } from "../FloatingGlass/FloatingGlass.styles";

/**
 * Phone tab bar (mounted only at ≤960px): a floating glass capsule with five
 * tabs, and Search as a round button beside it. Scrolling down shrinks the
 * capsule to a compact one with the active tab (`mini`); both float on the
 * `shadow-float` token, the same at rest and while content scrolls under them.
 *
 * Hooks for other code, all data attributes: `data-tabbar` (the nav itself, and the
 * view-transition name in pwa/view-transition.css), `data-glass="capsule"` and
 * `data-glass="search"` (GlassFilterDefs lens targets), `data-tab-item`
 * (the selected tab becomes a lens inside the capsule), `data-glass-pill`.
 * Liquid-glass overrides for these live in styles/pwa/refraction.css.
 *
 * The tab bar itself is `select-none` (task 12): its labels are controls, not text.
 */
export const tabbar = cva([
  "pointer-events-none fixed select-none right-(--as-glass-inset-end) bottom-(--as-glass-gap) left-(--as-glass-inset) z-(--z-sticky)",
  "flex h-(--as-glass-bar) grid-cols-[repeat(5,minmax(0,1fr))] items-stretch gap-2 border-none bg-transparent p-0",
  // The selection toolbar (BookmarksPage) takes the tab bar's place.
  "[body:has([data-select-toolbar])_&]:hidden",
  // The on-screen keyboard shrinks the viewport; do not let the bar ride up.
  "coarse:[body:has(input:focus,textarea:focus,select:focus)_&]:hidden",
]);

export const capsule = cva([
  "pointer-events-auto relative grid min-w-0 flex-[1_1_auto] grid-cols-[repeat(5,minmax(0,1fr))] rounded-full p-1",
  "origin-left",
  ...floatingGlass,
]);

/** The tab bar minimised to the tab you are on. Tapping it opens the bar again. */
export const mini = cva([
  "pointer-events-auto absolute inset-y-0 left-0 flex cursor-pointer items-center gap-2 rounded-full px-5",
  "origin-left text-text [-webkit-tap-highlight-color:transparent]",
  "focus-visible:shadow-focus focus-visible:outline-none",
  ...floatingGlass,
]);

export const miniLabel = cva("text-[13px]/[16px] font-[600]");

/** Soft fade where content passes under the floating bar, instead of a rule. */
export const edge = cva([
  "pointer-events-none fixed inset-x-0 bottom-0 z-(--z-sticky) bg-linear-to-t from-bg/70 via-bg/35 to-transparent",
  "h-[calc(var(--as-glass-bar)+var(--as-glass-gap)+var(--space-8))]",
  "[body:has([data-select-toolbar])_&]:hidden",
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
  "pointer-events-auto relative grid w-(--as-glass-bar) flex-[0_0_var(--as-glass-bar)] place-items-center rounded-full",
  "text-text-secondary [-webkit-tap-highlight-color:transparent] aria-[current=page]:text-text",
  "focus-visible:shadow-focus focus-visible:outline-none",
  ...floatingGlass,
]);

/**
 * A focusable field nobody sees. iOS only raises the keyboard for a focus() made
 * inside the tap itself, and the Search page mounts a moment later, so the Search
 * button focuses this first and the page's own field takes the focus over (the
 * keyboard stays up). 16px so Safari does not zoom; off-screen, not `display: none`.
 */
export const keyboardBridge = cva("pointer-events-none fixed top-0 left-0 size-px border-0 p-0 text-[16px] opacity-0");
