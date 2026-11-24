import { cva } from "class-variance-authority";

/** Pull-to-refresh indicator (mounted only at ≤960px on touch screens): a glass badge under the status bar. */
export const ptr = cva("pointer-events-none fixed right-0 left-0 top-[env(safe-area-inset-top)] z-(--z-dropdown) flex justify-center");

export const badge = cva([
  "grid size-9 place-items-center rounded-full border border-solid border-glass-edge text-text-secondary",
  "glass-float shadow-glass",
]);
