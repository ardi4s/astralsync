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

/** Phone hierarchy: Geist at 40px and weight 800, tight tracking (tokens: phone-title). */
export const largeTitle = cva("text-phone-title font-heavy");

export const subtitle = cva("text-[14px]/[20px] text-text-secondary tabular-nums");

export const search = cva("mt-2 pwa:[&_svg]:text-text-secondary");

/**
 * The bar's top padding: 8px under the status bar where the page is drawn under it (iOS, the inset is
 * its height), and at least 16px where the viewport starts below the status bar (Android, inset 0), so
 * the capsules do not sit hard against it.
 */
export const navbar = cva([
  "sticky top-0 z-(--z-sticky) isolate grid min-h-[calc(44px+var(--space-2)+var(--space-1))] select-none",
  "grid-cols-[max-content_minmax(0,1fr)_max-content] items-center gap-2",
  "[margin-inline:calc(-1*var(--as-gutter-start))_calc(-1*var(--as-gutter-end))]",
  "[border-bottom:0] bg-transparent",
  "pt-[calc(env(safe-area-inset-top)+var(--space-2))] pr-[calc(var(--as-gutter-end)-var(--space-2))] pb-1 pl-[calc(var(--as-gutter-start)-var(--space-2))]",
]);

/**
 * Scroll edge (iOS 26 style). One layer behind the bar, from the very top of the screen to 28px
 * below the bar. It is transparent at scroll 0 and fades in with the scroll position (PageHeader
 * sets `opacity` from `scrollEdgeOpacity`). It is the page colour, with no blur and no glass: the
 * capsules over it are clear glass that bends what is under them, and a blurred strip would hide that.
 *
 * The fade is an S-curve (smoothstep, 9 stops) so it has no kink where one linear piece meets the
 * next, which read as a seam between the status bar and the app:
 *   - 100% from the very top to C = 8px into the capsules (the safe-area inset and 16px): the status
 *     bar where iOS draws the page under it, and on Android (inset 0) 16px, so no cropped line shows
 *     at the viewport's edge;
 *   - then 1 - (3t^2 - 2t^3) of the page colour down to clear at the bottom of the layer, t going
 *     from 0 at C to 1 at the bottom. It starts and ends flat, so neither end shows an edge.
 * The fall runs from near the top of the capsules to 28px below the bar (about 68px on Android), so
 * the clear glass of the capsules sees content in its lower half (owner request 2026-11-29: the
 * longer fade that held to the middle of the bar left the glass on plain white), while the small
 * title in the middle of the bar still sits on about 88% page colour.
 */
export const scrollEdge = cva([
  "pointer-events-none absolute -z-1 [inset:0_0_-28px]",
  // In a browser tab the status bar is the browser's own colour, not the page's: a page-coloured
  // band under it reads as a seam (owner report 2026-11-29), so the edge exists only when installed.
  "in-tab:hidden",
  "[background-image:linear-gradient(to_bottom,var(--color-bg)_0,var(--color-bg)_calc(env(safe-area-inset-top)_+_var(--space-4)),color-mix(in_srgb,var(--color-bg)_96%,transparent)_calc((env(safe-area-inset-top)_+_var(--space-4))*0.875_+_12.5%),color-mix(in_srgb,var(--color-bg)_84%,transparent)_calc((env(safe-area-inset-top)_+_var(--space-4))*0.75_+_25%),color-mix(in_srgb,var(--color-bg)_68%,transparent)_calc((env(safe-area-inset-top)_+_var(--space-4))*0.625_+_37.5%),color-mix(in_srgb,var(--color-bg)_50%,transparent)_calc((env(safe-area-inset-top)_+_var(--space-4))*0.5_+_50%),color-mix(in_srgb,var(--color-bg)_32%,transparent)_calc((env(safe-area-inset-top)_+_var(--space-4))*0.375_+_62.5%),color-mix(in_srgb,var(--color-bg)_16%,transparent)_calc((env(safe-area-inset-top)_+_var(--space-4))*0.25_+_75%),color-mix(in_srgb,var(--color-bg)_4%,transparent)_calc((env(safe-area-inset-top)_+_var(--space-4))*0.125_+_87.5%),transparent_100%)]",
]);

export const navbarTitle = cva(
  [
    "max-w-full justify-self-center overflow-hidden text-center text-ellipsis whitespace-nowrap text-text",
    // The small title in the navigation bar: 17px semibold, as an iOS inline title.
    "text-phone-bar-title font-semibold",
    // Without the scroll edge (browser tab) the title keeps a soft halo in the page colour, the same
    // halo the card menus use over covers, so it stays readable over content.
    "in-tab:[filter:drop-shadow(0_0_6px_var(--color-bg))_drop-shadow(0_0_2px_var(--color-bg))]",
  ],
);

export const navbarSide = cva(
  [
    "flex w-max max-w-full min-w-0 items-center gap-1",
    "not-empty:relative not-empty:min-h-11 not-empty:gap-0 not-empty:rounded-full not-empty:px-1",
    // The same material as the tab bar and the Search button (components/app/FloatingGlass),
    // written with `not-empty:` because the slot is empty until a page fills it. A test keeps them equal.
    "not-empty:glass-floating not-empty:border not-empty:border-solid not-empty:border-glass-edge not-empty:shadow-float",
    "not-empty:after:pointer-events-none not-empty:after:absolute not-empty:after:inset-0 not-empty:after:-z-1 not-empty:after:rounded-[inherit] not-empty:after:content-['']",
    "not-empty:after:opacity-0 not-empty:after:shadow-float-deep not-empty:after:transition-opacity not-empty:after:duration-(--duration-overlay) not-empty:after:ease-standard",
    "motion-reduce:not-empty:after:transition-none not-empty:data-[scrolled=true]:after:opacity-100",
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
