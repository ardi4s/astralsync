import { cva } from "class-variance-authority";

/**
 * Modal: a centred dialog on the web, a glass dialog at ≤960px, and a bottom
 * sheet at ≤640px (the phone query used by `useMediaQuery(PHONE_QUERY)`). The
 * sheet floats: inset 8px from the edges, corners `rounded-sheet`. With `alert`
 * the phone gets a centred glass card instead (ConfirmDialog).
 *
 * The sheet (and the dialog at 641–960px) is `glass-floating`, the clear glass of the tab bar,
 * the navigation-bar capsules and the Search button. An alert keeps the denser `glass-thick`.
 *
 * Entrance, drag and release are `motion` values in Modal.tsx (inline
 * `transform` and `opacity`).
 *
 * Containers for descendants: `data-large-controls` on the panel and
 * `data-dialog-footer` on the footer (Button), `data-bar-header` on the
 * Cancel/Done header (NavBarButton), `data-glass-panel` on the panel: fields inside a glass
 * sheet are a see-through fill (`FormControl`, `TagInput`), never an opaque slab.
 */
export const dialogRoot = cva("fixed inset-0 z-(--z-modal) grid place-items-center p-4", {
  variants: {
    // A sheet floats 8px off the screen edges; an alert sits in the middle.
    alert: {
      false: "max-[640px]:[place-items:end_center] max-[640px]:p-2",
      true: "max-[640px]:[place-items:center] max-[640px]:p-6",
    },
  },
  defaultVariants: { alert: false },
});

// The web dims the page behind a dialog. A phone sheet does not: the clear glass shows the page
// through it, undimmed, like the tab bar does. It still catches the tap that dismisses it. An alert dims.
export const dialogBackdrop = cva("absolute inset-0 bg-overlay", {
  variants: {
    alert: { false: "max-[640px]:bg-transparent", true: "" },
  },
  defaultVariants: { alert: false },
});

export const dialogPanel = cva(
  [
    "relative z-1 max-h-[calc(100dvh-var(--space-8))] w-[min(560px,100%)] overflow-y-auto rounded-md border border-solid border-border",
    "bg-surface-overlay p-6 shadow-modal",
    "pwa:border-glass-edge pwa:shadow-float-deep pwa:corner-squircle-native pwa:min-[641px]:rounded-hero",
    "max-[640px]:overscroll-contain",
    // Never rendered: the old sheet handle (`::before`) was hidden by a later rule
    // but kept its computed size. Reproduced so the style check stays identical;
    // delete with the legacy files (task 10).
    "max-[640px]:before:mx-auto max-[640px]:before:-mt-3 max-[640px]:before:mb-3 max-[640px]:before:hidden",
    "max-[640px]:before:h-1 max-[640px]:before:w-9 max-[640px]:before:rounded-full max-[640px]:before:bg-border-strong",
  ],
  {
    variants: {
      alert: {
        // Phone sheet: inset by the root, corners from the radius scale (concentric with the 64px device corner).
        false: [
          // The same clear glass as the tab bar (components/app/FloatingGlass).
          "pwa:glass-floating",
          "max-[640px]:max-h-[92dvh] max-[640px]:w-full max-[640px]:rounded-sheet",
          "max-[640px]:px-4 max-[640px]:pt-0 max-[640px]:pb-[calc(var(--space-4)+env(safe-area-inset-bottom))]",
        ],
        // Phone alert: a narrow glass card in the middle of the screen.
        true: [
          // An alert is mostly text on a small card: the denser glass.
          "pwa:glass-thick",
          "max-[640px]:max-h-[80dvh] max-[640px]:w-[min(320px,100%)] max-[640px]:rounded-hero max-[640px]:px-5 max-[640px]:py-6",
          "max-[640px]:text-center",
        ],
      },
    },
    defaultVariants: { alert: false },
  },
);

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
    alert: { true: "max-[640px]:mb-2 max-[640px]:justify-center", false: "" },
  },
  defaultVariants: { bar: false, alert: false },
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

export const dialogFooter = cva("mt-6 flex flex-wrap justify-end gap-2", {
  variants: {
    alert: {
      false: "max-[640px]:flex-col-reverse",
      // Two capsules side by side, like an iOS alert.
      true: "max-[640px]:mt-5 max-[640px]:flex-row max-[640px]:flex-nowrap max-[640px]:[&>*]:flex-1",
    },
  },
  defaultVariants: { alert: false },
});
