import { cva } from "class-variance-authority";

/**
 * The signed-in app's shape while the session check runs: sidebar and top bar on the web, a
 * plain page on the phone. `index.html` paints the same shape before the bundle loads, so the
 * hand-over from the static page to this one does not jump.
 */
export const skeletonShell = cva("grid min-h-dvh grid-cols-[minmax(0,1fr)] bg-bg web:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]");

export const skeletonSide = cva("hidden web:block web:border-r web:border-solid web:border-border web:p-4");

export const skeletonTop = cva("hidden web:block web:h-(--topbar-height) web:border-b web:border-solid web:border-border");

export const skeletonMain = cva("grid content-start gap-3 px-4 py-8 web:px-(--page-gutter-desktop)");

export const skeletonBar = cva("h-5 rounded-sm bg-hover", {
  variants: {
    kind: {
      line: "",
      title: "mb-3 h-8 w-[180px]",
      row: "h-11",
    },
  },
  defaultVariants: { kind: "line" },
});
