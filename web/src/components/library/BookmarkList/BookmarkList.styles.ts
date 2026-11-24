import { cva } from "class-variance-authority";

/**
 * List layout. On the web a flat list under a hairline; on the PWA one glass
 * group whose rows sit transparent inside it (no nested blur) and whose title
 * link is stretched over the whole row, so a tap anywhere opens the bookmark.
 * The menu and the checkbox sit above that link (`z-1`).
 *
 * `SwipeRow` marks itself `data-swipe-row`; the hairline between swiping rows
 * is a sibling rule on the list.
 */
export const list = cva([
  "grid border-t border-solid border-t-border",
  "pwa:overflow-hidden pwa:rounded-lg pwa:border pwa:border-glass-edge pwa:glass-card pwa:shadow-glass-card",
  "pwa:[&>[data-swipe-row]+[data-swipe-row]]:border-t pwa:[&>[data-swipe-row]+[data-swipe-row]]:border-t-border-subtle",
]);

export const item = cva(
  [
    "flex items-start gap-3 border-b border-solid border-b-border-subtle py-3",
    "web:data-[selected=true]:-mx-2 web:data-[selected=true]:bg-bg-subtle web:data-[selected=true]:px-2",
    "web:transition-[background-color,border-color] web:duration-(--duration-state) web:ease-standard web:motion-reduce:transition-none",
    "pwa:relative pwa:min-h-14 pwa:items-center pwa:bg-transparent pwa:px-4",
    "pwa:data-[selected=true]:not-active:bg-ios-fill-tertiary",
    // Pressing a row highlights it; it never scales.
    "pwa:[-webkit-tap-highlight-color:transparent] pwa:[transition:background-color_120ms_var(--ease-out)] pwa:active:bg-hover",
  ],
);

export const body = cva("grid min-w-0 flex-1 gap-0.5");

export const title = cva([
  "overflow-hidden text-[14px]/[20px] font-medium text-ellipsis whitespace-nowrap text-text no-underline hover:underline",
  "pwa:after:absolute pwa:after:inset-0 pwa:after:content-['']",
]);

export const description = cva(
  "m-0 line-clamp-2 text-[13px]/[18px] text-text-secondary pwa:line-clamp-1",
);

export const meta = cva("mt-1 flex flex-wrap items-center gap-2");

export const host = cva("font-mono text-[12px] text-text-secondary tabular-nums");

export const time = cva("text-[12px] text-text-secondary");

export const actions = cva("flex items-center justify-end gap-1 pwa:relative pwa:z-1");
