import { cva, type VariantProps } from "class-variance-authority";

/**
 * A button for the navigation bar slots and the sheet header: a 44px target,
 * no chrome, opacity on press.
 *
 * Context, set by the container:
 * - `[data-navbar-side]` (PageHeader, PWA): 42px tall, tinted text, 12px padding.
 * - `[data-bar-header]` (Modal's Cancel/Done header): pulled 8px past the edges.
 *
 * The opacity transition: on the PWA `as-press--bar` (ios/motion.css) already
 * owns it (200ms), so `NavBarButton` adds it on the web only. Other users of
 * this style (the ActionMenu trigger) have no press class and use `always`.
 */
export const navBarButton = cva(
  [
    "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-0.5 border-none bg-transparent",
    "text-[16px]/[22px] whitespace-nowrap text-text no-underline [-webkit-tap-highlight-color:transparent]",
    "focus-visible:rounded-sm focus-visible:outline-none focus-visible:shadow-focus",
    "not-disabled:active:opacity-50 disabled:cursor-default disabled:text-text-disabled",
    "pwa:in-data-navbar-side:min-h-[42px] pwa:in-data-navbar-side:text-[15px]",
    "in-data-bar-header:-mx-2 in-data-bar-header:first:justify-self-start in-data-bar-header:last:justify-self-end",
  ],
  {
    variants: {
      icon: {
        true: "p-0 pwa:in-data-navbar-side:min-w-[42px]",
        false: "px-2 pwa:in-data-navbar-side:px-3",
      },
      strong: { true: "font-[600]", false: "" },
      destructive: {
        true: "text-danger-text",
        false: "pwa:in-data-navbar-side:not-disabled:text-ios-tint-text",
      },
      transition: {
        web: "web:[transition:opacity_100ms_var(--as-ease-out)] web:motion-reduce:transition-none",
        always: "[transition:opacity_100ms_var(--as-ease-out)] motion-reduce:transition-none",
      },
    },
    defaultVariants: { icon: false, strong: false, destructive: false, transition: "web" },
  },
);

export type NavBarButtonVariants = VariantProps<typeof navBarButton>;
