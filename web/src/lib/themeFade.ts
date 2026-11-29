/**
 * Theme switch cross-fade with the View Transitions API: the browser snapshots the page in
 * the old colours, `update` applies the new theme, and the two snapshots cross-fade over
 * the base duration (--motion-base, styles/theme/view-transition.css under
 * `html[data-theme-switch]`). Opacity only, and nothing costs anything at rest.
 *
 * Runs `update` at once when the API is missing, motion is reduced, or another view
 * transition (a phone push or a layout morph) is running: that one wins.
 */
export const THEME_SWITCH_ATTRIBUTE = "themeSwitch";

type StartViewTransition = (callback: () => void) => { finished: Promise<void> };

export function crossFadeTheme(update: () => void): void {
  const root = typeof document === "undefined" ? null : document.documentElement;
  const start = root
    ? (document as Document & { startViewTransition?: StartViewTransition }).startViewTransition
    : undefined;
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const busy = root ? Boolean(root.dataset.navDir || root.dataset.morph || root.dataset[THEME_SWITCH_ATTRIBUTE]) : true;
  if (!root || typeof start !== "function" || reduced || busy) {
    update();
    return;
  }
  root.dataset[THEME_SWITCH_ATTRIBUTE] = "";
  const done = () => delete root.dataset[THEME_SWITCH_ATTRIBUTE];
  try {
    start.call(document, update).finished.then(done, done);
  } catch {
    done();
    update();
  }
}
