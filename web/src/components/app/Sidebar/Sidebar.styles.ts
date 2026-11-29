import { cva } from "class-variance-authority";

/**
 * The sidebar. Web (≥961px): a sticky column that slides out and fades when
 * `data-sidebar="collapsed"` is set on the shell. PWA (≤960px): the old drawer,
 * parked off screen (it is inert there; the tab bar and More replace it).
 *
 * `data-nav-link` marks the links (the sliding pill measures
 * `[data-nav-link][aria-current="page"]`).
 */
export const sidebar = cva([
  "sticky top-0 z-(--z-sticky) flex h-dvh min-w-0 flex-col border-r border-solid border-r-border bg-bg px-3 py-4",
  "web:[transition:transform_var(--duration-popover)_var(--ease-standard),opacity_var(--duration-popover)_var(--ease-standard)]",
  "web:in-data-[sidebar=collapsed]:invisible web:in-data-[sidebar=collapsed]:overflow-hidden web:in-data-[sidebar=collapsed]:border-r-transparent",
  "web:in-data-[sidebar=collapsed]:opacity-0 web:in-data-[sidebar=collapsed]:[transform:translateX(-100%)]",
  "web:in-data-[sidebar=collapsed]:[transition:transform_var(--duration-popover)_var(--ease-standard),opacity_var(--duration-popover)_var(--ease-standard),visibility_0s_linear_var(--duration-popover)]",
  "web:motion-reduce:transition-none",
  "pwa:fixed pwa:[inset:0_auto_0_0] pwa:z-(--z-overlay) pwa:w-[min(320px,calc(100vw-var(--space-8)))] pwa:shadow-modal",
  "pwa:[transform:translateX(-100%)] pwa:data-[open=true]:[transform:translateX(0)]",
  "pwa:[transition:transform_var(--duration-popover)_var(--ease-standard)]",
  "pwa:pt-[calc(var(--space-4)+env(safe-area-inset-top))] pwa:pb-[calc(var(--space-4)+env(safe-area-inset-bottom))]",
]);

export const brand = cva("flex min-h-(--control-height-md) items-center gap-2 px-2 text-text no-underline");

export const brandMark = cva("grid size-6 place-items-center text-text");

export const brandName = cva("text-[15px]/[20px] font-semibold tracking-[-0.2px]");

export const nav = cva("mt-4 grid gap-1 border-t border-solid border-t-border pt-4 web:relative");

export const navPill = cva("web:rounded-sm web:bg-selected");

export const navSection = cva("mx-2 mt-4 mb-1 text-[12px]/[16px] font-regular text-text-muted");

export const navLink = cva([
  "flex min-h-9 items-center gap-2 rounded-sm px-2 text-[14px]/[20px] text-text-secondary no-underline",
  "web:relative web:z-1 web:min-h-(--control-height-md) web:text-[13px]/[20px]",
  "hover:bg-hover hover:text-text",
  "aria-[current=page]:bg-selected aria-[current=page]:font-medium aria-[current=page]:text-text",
  "web:aria-[current=page]:bg-transparent",
]);

export const navIcon = cva("size-4 flex-[0_0_16px] text-current");

export const footer = cva("mt-auto grid gap-2 border-t border-solid border-t-border pt-4");

export const footerRow = cva("flex flex-wrap items-center justify-between gap-2");

export const status = cva("inline-flex items-center gap-2 text-[13px]/[18px] whitespace-nowrap text-text-secondary");

export const statusDot = cva("size-1.5 flex-[0_0_6px] rounded-full", {
  variants: {
    tone: { live: "bg-success", attention: "bg-warning", idle: "bg-text-muted", none: "bg-text-muted" },
  },
  defaultVariants: { tone: "idle" },
});

export const version = cva("font-mono text-[12px] text-text-secondary tabular-nums");
