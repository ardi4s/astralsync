/**
 * When the phone tab bar shrinks to its active tab. Scrolling down minimises it,
 * scrolling up or reaching the top brings it back, and a small wobble does
 * neither. Pure functions; `useTabBarState` feeds them the scroll position.
 */
export type TabBarScroll = {
  minimized: boolean;
  /** Where the current direction of travel started (the lowest point while open, the highest while minimised). */
  anchor: number;
};

/** The bar never minimises this close to the top. */
export const MINIMIZE_FROM = 64;
/** Pixels of travel in one direction before the state flips. */
export const TRAVEL = 12;
/** At or above this scroll position the page counts as "at the top". */
export const TOP = 16;
/** Past this scroll position the chrome shows its deeper shadow. */
export const SCROLLED = 8;

export const initialTabBarScroll: TabBarScroll = { minimized: false, anchor: 0 };

export function nextTabBarScroll(previous: TabBarScroll, y: number): TabBarScroll {
  if (!Number.isFinite(y)) return previous;
  if (y <= TOP) return previous.minimized || previous.anchor !== y ? { minimized: false, anchor: y } : previous;
  if (!previous.minimized) {
    if (y - previous.anchor > TRAVEL && y > MINIMIZE_FROM) return { minimized: true, anchor: y };
    return y < previous.anchor ? { minimized: false, anchor: y } : previous;
  }
  if (previous.anchor - y > TRAVEL) return { minimized: false, anchor: y };
  return y > previous.anchor ? { minimized: true, anchor: y } : previous;
}

export function isScrolled(y: number): boolean {
  return Number.isFinite(y) && y > SCROLLED;
}
