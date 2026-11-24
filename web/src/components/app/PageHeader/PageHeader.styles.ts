import { cva } from "class-variance-authority";

/**
 * The page header. Two separate markups: the web header (title, description,
 * actions) and, at ≤960px, an iOS navigation bar plus a large title.
 *
 * The search slot: the pages' own field wears `searchPill` (components/ui/SearchPill),
 * and an icon inside the slot uses the secondary label colour on glass.
 *
 * The navigation bar carries `data-navbar` (the page clears the status bar when
 * it is absent), and its sides `data-navbar-side` (NavBarButton context) and
 * `data-glass="nav-side"` (GlassFilterDefs).
 */
export const header = cva("flex flex-wrap items-start justify-between gap-4 pb-6");

export const copy = cva("grid max-w-[680px] gap-2");

export const title = cva("text-[28px]/[36px] font-semibold tracking-[-0.6px]");

export const description = cva("text-[14px]/[20px] text-text-secondary");

export const actions = cva("flex flex-wrap items-center gap-2");

export const largeHeader = cva(
  "grid grid-cols-[minmax(0,1fr)] flex-wrap items-start justify-between gap-1 pt-1 pb-3",
);

export const largeTitle = cva("text-heading-32 font-semibold");

export const subtitle = cva("text-[14px]/[20px] text-text-secondary tabular-nums");

export const search = cva("mt-2 pwa:[&_svg]:text-text-secondary");

export const navbar = cva([
  "sticky top-0 z-(--z-sticky) isolate grid min-h-[calc(44px+var(--space-2)+env(safe-area-inset-top))]",
  "grid-cols-[max-content_minmax(0,1fr)_max-content] items-center gap-2",
  "[margin-inline:calc(-1*var(--as-gutter-start))_calc(-1*var(--as-gutter-end))]",
  "[border-bottom:0] bg-transparent",
  "pt-[calc(env(safe-area-inset-top)+var(--space-1))] pr-[calc(var(--as-gutter-end)-var(--space-2))] pb-1 pl-[calc(var(--as-gutter-start)-var(--space-2))]",
  "data-[collapsed=true]:[border-bottom-color:transparent]",
  // Scroll-edge effect: content softens as it passes under the status bar.
  "before:pointer-events-none before:absolute before:-z-1 before:[inset:0_0_calc(-1*var(--space-4))] before:content-['']",
  "before:bg-glass-thick before:[-webkit-backdrop-filter:blur(12px)] before:[backdrop-filter:blur(12px)]",
  "before:[-webkit-mask-image:linear-gradient(to_bottom,black_55%,transparent)] before:[mask-image:linear-gradient(to_bottom,black_55%,transparent)]",
  "before:opacity-0 before:[transition:opacity_var(--duration-state)_var(--ease-out)] before:motion-reduce:transition-none",
  "data-[collapsed=true]:before:opacity-100",
  "before:no-backdrop:bg-surface before:reduced-transparency:bg-surface",
  "before:reduced-transparency:[-webkit-backdrop-filter:none] before:reduced-transparency:[backdrop-filter:none]",
]);

export const navbarTitle = cva(
  [
    "max-w-full justify-self-center overflow-hidden text-center text-ellipsis whitespace-nowrap text-text",
    "text-[length:var(--type-heading-16-font-size)] leading-(--type-heading-16-line-height) font-[600]",
  ],
);

export const navbarSide = cva(
  [
    "flex w-max max-w-full min-w-0 items-center gap-1",
    "not-empty:min-h-11 not-empty:gap-0 not-empty:rounded-full not-empty:px-1",
    "not-empty:glass-chrome not-empty:border not-empty:border-solid not-empty:border-glass-edge not-empty:shadow-glass",
  ],
  {
    variants: {
      side: {
        start: "[justify-self:start]",
        end: "justify-end [justify-self:end]",
      },
    },
  },
);
