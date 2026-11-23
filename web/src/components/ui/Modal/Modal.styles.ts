import { cva } from "class-variance-authority";

/**
 * Modal: a centred dialog on the web, a glass dialog at ≤960px, and a bottom
 * sheet at ≤640px (the phone query used by `useMediaQuery(PHONE_QUERY)`).
 *
 * Motion hooks kept until task 4: `as-dialog__panel` (sheet spring, reduced
 * motion) and `as-dialog__backdrop` (fade) are animated by app.css, ios/shell.css
 * and ios/motion.css, and `as-dialog__panel` is also the scope of the desktop
 * `.as-dialog__panel .as-input` height rule. They carry no static style any more.
 * The drag handlers set `transform`, `transition` and `opacity` inline.
 *
 * Containers for descendants: `data-large-controls` on the panel and
 * `data-dialog-footer` on the footer (Button), `data-bar-header` on the
 * Cancel/Done header (NavBarButton).
 */
export const dialogRoot = cva("fixed inset-0 z-(--z-modal) grid place-items-center p-4 max-[640px]:[place-items:end_center] max-[640px]:p-0");

export const dialogBackdrop = cva("absolute inset-0 bg-overlay");

export const dialogPanel = cva([
  "relative z-1 max-h-[calc(100dvh-var(--space-8))] w-[min(560px,100%)] overflow-y-auto rounded-md border border-solid border-border",
  "bg-surface-overlay p-6 shadow-modal",
  "pwa:rounded-lg pwa:border-glass-edge pwa:glass-thick pwa:shadow-glass-sheet",
  "max-[640px]:max-h-[92dvh] max-[640px]:w-full max-[640px]:overscroll-contain",
  "max-[640px]:px-4 max-[640px]:pt-0 max-[640px]:pb-[calc(var(--space-4)+env(safe-area-inset-bottom))]",
  // Never rendered: the old sheet handle (`::before`) was hidden by a later rule
  // but kept its computed size. Reproduced so the style check stays identical;
  // delete with the legacy files (task 10).
  "max-[640px]:before:mx-auto max-[640px]:before:-mt-3 max-[640px]:before:mb-3 max-[640px]:before:hidden",
  "max-[640px]:before:h-1 max-[640px]:before:w-9 max-[640px]:before:rounded-full max-[640px]:before:bg-border-strong",
]);

/** The strip you drag to dismiss a sheet: the grabber and the header. */
export const dialogDrag = cva("max-[640px]:touch-none");

export const dialogGrabber = cva([
  "hidden max-[640px]:flex max-[640px]:h-6 max-[640px]:items-center max-[640px]:justify-center",
  "max-[640px]:before:h-[5px] max-[640px]:before:w-9 max-[640px]:before:rounded-full max-[640px]:before:bg-border-strong",
]);

export const dialogHeader = cva("", {
  variants: {
    bar: {
      false: "mb-4 flex items-start justify-between gap-4",
      true: "mb-2 grid grid-cols-[minmax(64px,1fr)_auto_minmax(64px,1fr)] items-center justify-between gap-4",
    },
  },
  defaultVariants: { bar: false },
});

export const dialogTitle = cva("font-semibold tracking-[-0.4px]", {
  variants: {
    bar: {
      false: "text-[20px]/[26px]",
      true: "text-center text-[length:var(--type-heading-16-font-size)] leading-(--type-heading-16-line-height)",
    },
  },
  defaultVariants: { bar: false },
});

export const dialogDescription = cva("text-[14px]/[20px] text-text-secondary", {
  variants: { bar: { false: "mt-1", true: "m-0 mb-3 text-center" } },
  defaultVariants: { bar: false },
});

export const dialogFooter = cva("mt-6 flex flex-wrap justify-end gap-2 max-[640px]:flex-col-reverse");
