import { cva } from "class-variance-authority";

/**
 * A secondary text link ("See All", "Manage", "View all"): muted, no
 * underline until hovered. The old `as-link as-link--quiet`; the hover rule was
 * never wrapped in a media query, so it applies to touch as well.
 */
export const quietLink = cva([
  "inline-flex items-center gap-[6px] text-text-secondary no-underline",
  "underline-offset-2 decoration-1 hover:text-text hover:underline",
  "pwa:font-medium pwa:text-link pwa:hover:text-link pwa:hover:no-underline",
]);
