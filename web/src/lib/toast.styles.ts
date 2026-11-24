import { cva } from "class-variance-authority";

/**
 * Toasts on `sonner` (`<Toaster unstyled>`). Sonner injects its own unlayered
 * stylesheet, which beats every Tailwind utility, so each property it sets
 * (width, font, display, gap, overflow-wrap, z-index) is overridden with `!`.
 *
 * Web: a flat Geist toast, bottom right, 16px from the edges.
 * PWA (≤960px): a glass-thick pill that floats above the tab bar. Below 600px it
 * spans the screen with 12px side margins (sonner's `mobileOffset`).
 *
 * `as-icon-button` on the dismiss button is the shared legacy icon button
 * (still owned by design-tokens/components.css).
 */

/**
 * The `<ol>`: sonner places it from `--offset-*`, and `--toast-bottom` (set on
 * the region) is the distance of the stack from the bottom edge.
 */
export const toaster = cva("z-(--z-toast)! [font-family:inherit]!");

/**
 * Parity shim: the old `.as-toast-region`, kept as an empty fixed box so the
 * style check sees the same element and computed style. Sonner's own `<section>`
 * mounts inside it on the first toast. Drop it with the baseline refresh (task 10).
 */
export const toastRegion = cva([
  "fixed right-4 bottom-(--toast-bottom) z-(--z-toast) grid gap-2 max-[600px]:right-3 max-[600px]:left-3",
  "[--toast-bottom:var(--space-4)]",
  "pwa:[--toast-bottom:calc(62px_+_max(var(--space-3),_calc(env(safe-area-inset-bottom)_-_var(--space-1)))_+_var(--space-3))]",
]);

/** One toast (the `<li>`). */
export const toast = cva([
  "flex! w-fit! max-w-[360px] items-start! gap-2! [overflow-wrap:normal]!",
  "max-[600px]:w-full!",
  "rounded-sm border border-solid border-border bg-surface-overlay px-4 py-3 shadow-menu",
  "text-[14px]/[20px]! text-text",
  "pwa:rounded-lg pwa:border-glass-edge pwa:glass-thick pwa:shadow-glass",
]);

export const toastMessage = cva("flex-1");

export type ToastTone = "info" | "success" | "danger";

/** Which icon each tone shows; the toast itself looks the same for all of them. */
export const toastIconName: Record<ToastTone, "Info" | "CheckCircle2" | "AlertCircle"> = {
  info: "Info",
  success: "CheckCircle2",
  danger: "AlertCircle",
};
