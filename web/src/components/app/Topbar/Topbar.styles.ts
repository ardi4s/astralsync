import { cva } from "class-variance-authority";

/**
 * The web top bar (≥961px): sidebar toggle, brand mark (shown when the sidebar
 * is collapsed), search, status and account. At ≤960px it is hidden: the
 * navigation bar and More replace it.
 *
 * The field is `controlBase()` plus `search-glyph` (theme/utilities.css).
 */
export const topbar = cva([
  "sticky top-0 z-(--z-sticky) flex h-(--topbar-height) items-center justify-between gap-4 border-b border-solid border-b-border bg-bg px-(--page-gutter-desktop)",
  "pwa:hidden pwa:h-[calc(var(--topbar-height)+env(safe-area-inset-top))] pwa:pt-[env(safe-area-inset-top)]",
  "pwa:pr-[max(var(--page-gutter-tablet),env(safe-area-inset-right))] pwa:pl-[max(var(--page-gutter-tablet),env(safe-area-inset-left))]",
  "pwa:max-[600px]:pr-[max(var(--page-gutter-mobile),env(safe-area-inset-right))] pwa:max-[600px]:pl-[max(var(--page-gutter-mobile),env(safe-area-inset-left))]",
]);

export const left = cva("flex min-w-0 flex-1 items-center gap-2");

export const right = cva("flex min-w-0 flex-none items-center gap-2 pwa:hidden");

/** Added to `iconButton`: 28px, pulled 8px left, quiet until hovered. */
export const sidebarToggle = cva("-ml-2 size-(--control-height-sm) flex-none text-text-secondary hover:text-text");

export const brand = cva([
  "hidden",
  "pwa:inline-grid pwa:size-8 pwa:flex-none pwa:place-items-center pwa:text-text",
  "web:in-data-[sidebar=collapsed]:inline-flex web:in-data-[sidebar=collapsed]:items-center web:in-data-[sidebar=collapsed]:text-text",
]);

export const search = cva("w-[min(360px,100%)] pwa:w-full web:relative");

export const searchInput = cva([
  "peer search-glyph pl-8 web:text-[13px] coarse:text-[16px] web:pr-[calc(var(--space-2)+20px+var(--space-2))]",
]);

export const searchKey = cva([
  "hidden",
  "web:absolute web:top-1/2 web:right-2 web:grid web:h-5 web:min-w-5 web:place-items-center web:rounded-[5px] web:border web:border-solid web:border-border",
  "web:bg-bg-subtle web:px-1 web:font-mono web:text-[11px] web:leading-none web:text-text-muted web:pointer-events-none web:[transform:translateY(-50%)]",
  "web:transition-opacity web:peer-focus:opacity-0 web:peer-[:not(:placeholder-shown)]:opacity-0",
]);

export const status = cva([
  "hidden items-center gap-2 text-[13px]/[18px] whitespace-nowrap text-text-secondary no-underline hover:text-text web:inline-flex",
]);

export const statusDot = cva("size-1.5 flex-[0_0_6px] rounded-full", {
  variants: {
    tone: { live: "bg-success", attention: "bg-warning", idle: "bg-text-muted", none: "bg-text-muted" },
  },
  defaultVariants: { tone: "idle" },
});

export const accountMeta = cva("hidden web:grid web:gap-0 web:text-right");

export const accountName = cva("web:text-[13px]/[16px] web:font-medium");

export const accountDetail = cva("web:text-[12px]/[16px] web:text-text-muted");

/** The account link: quiet text, underlined on hover. */
export const accountLink = cva(
  "inline-flex items-center gap-[6px] text-text-secondary no-underline hover:text-text hover:underline",
);
