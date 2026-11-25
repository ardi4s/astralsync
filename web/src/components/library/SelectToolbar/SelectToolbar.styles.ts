import { cva } from "class-variance-authority";

/**
 * The phone's selection bar (mounted only at ≤960px): a glass capsule in the
 * tab bar's place. `data-select-toolbar` is what the tab bar looks for to hide
 * itself (`BottomNav.styles.ts`); `data-glass="toolbar"` is the lens target.
 * The on-screen keyboard shrinks the viewport, so the bar hides while a field
 * has focus on a touch screen.
 */
export const selectToolbar = cva([
  "fixed right-(--as-glass-inset-end) bottom-(--as-glass-gap) left-(--as-glass-inset) z-[calc(var(--z-sticky)+1)]",
  "flex h-(--as-glass-bar) items-center justify-center rounded-full border border-solid border-glass-edge px-2 py-0",
  "glass-chrome shadow-float",
  "coarse:[body:has(input:focus,textarea:focus,select:focus)_&]:hidden",
]);

/** Delete fades while pressed, like a bar button. */
export const selectToolbarButton = cva([
  "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-none bg-transparent px-5",
  "text-[15px] font-[500] text-danger-text tabular-nums",
  "focus-visible:[outline:none] focus-visible:shadow-focus",
  "disabled:pointer-events-none disabled:cursor-default disabled:text-text-muted",
  "[-webkit-tap-highlight-color:transparent] [transition:opacity_120ms_var(--ease-out)] active:bg-transparent active:opacity-50",
]);
