import { cva } from "class-variance-authority";

/**
 * List layout. On the web a flat list under a hairline; on the PWA flat rows
 * with no rules, each a rounded press target whose title link is stretched over
 * the whole row, so a tap anywhere opens the bookmark. The menu and the checkbox
 * sit above that link (`z-1`).
 *
 * `SwipeRow` marks itself `data-swipe-row`.
 */
export const list = cva([
  "grid web:border-t web:border-solid web:border-t-border",
]);

export const item = cva(
  [
    "flex items-start gap-3 web:border-b web:border-solid web:border-b-border-subtle py-3",
    "web:data-[selected=true]:-mx-2 web:data-[selected=true]:bg-bg-subtle web:data-[selected=true]:px-2",
    "web:transition-[background-color,border-color] web:duration-(--duration-state) web:ease-standard web:motion-reduce:transition-none",
    "pwa:relative pwa:min-h-16 pwa:items-center pwa:rounded-cover pwa:corner-squircle pwa:bg-transparent pwa:px-3",
    "pwa:data-[selected=true]:not-active:bg-primary-tint",
    // Pressing a row highlights it; it never scales.
    "pwa:[-webkit-tap-highlight-color:transparent] pwa:[transition:background-color_120ms_var(--ease-out)] pwa:active:bg-hover",
  ],
);

export const body = cva("grid min-w-0 flex-1 gap-0.5");

export const title = cva([
  "overflow-hidden text-ui font-medium text-ellipsis whitespace-nowrap text-text no-underline hover:underline",
  "pwa:after:absolute pwa:after:inset-0 pwa:after:content-['']",
]);

export const description = cva(
  "m-0 line-clamp-2 text-ui-sm text-text-secondary pwa:line-clamp-1",
);

export const meta = cva("mt-1 flex flex-wrap items-center gap-2");

export const host = cva("font-mono text-[12px] web:text-meta text-text-secondary tabular-nums");

export const time = cva("text-[12px] web:text-meta text-text-secondary");

export const actions = cva("flex items-center justify-end gap-1 pwa:relative pwa:z-1");
