import { cva } from "class-variance-authority";

/**
 * The search field in the phone navigation bar's search slot (`PageHeader`'s
 * `search` prop): an iOS search pill. Add it next to `formControl()` on the page's
 * own `<input type="search">`. It does nothing on the web (≥961px), where the
 * slot is not used.
 *
 * `glass-thin` brings the blur and its solid fallbacks. The clear button is a
 * pseudo-element, so it is the `search-clear` utility in `styles/pwa/search.css`.
 */
export const searchPill = cva([
  "pwa:h-10 pwa:w-full pwa:border pwa:border-solid pwa:border-glass-edge pwa:rounded-full",
  "pwa:glass-thin pwa:shadow-glass-rim pwa:pr-3 pwa:hover:bg-glass-thin",
  "pwa:focus-visible:[outline:none] pwa:focus-visible:[box-shadow:var(--glass-rim),var(--focus-ring)]",
  "pwa:placeholder:text-text-muted pwa:search-clear",
]);
