import { flushSync } from "react-dom";

/**
 * Desktop layout morph with the View Transitions API: each bookmark (row, card,
 * tile), its icon, title and cover carry `data-vt`; while a morph runs those near
 * the viewport get `view-transition-name`, so the browser moves and resizes each
 * one from the old layout to the new. Names exist only during the morph, so they
 * never clash with the phone's page transitions, and long lists stay cheap.
 *
 * No API, phones or a second morph in flight: the update runs at once. Reduced
 * motion keeps the cross-fade but drops movement (styles/theme/view-transition.css).
 */

export const MORPH_ATTRIBUTE = "morph";
/** Items further than this outside the viewport are not morphed, only faded. */
export const MORPH_MARGIN_PX = 200;

/** A `view-transition-name` from a prefix and an opaque id: a valid CSS identifier. */
export function morphName(prefix: string, id: string): string {
  const safe = id.replace(/[^a-zA-Z0-9_-]/g, "");
  return `${prefix}-${safe || "x"}`;
}

type Rect = { top: number; bottom: number; left: number; right: number };

export function nearViewport(rect: Rect, width: number, height: number, margin = MORPH_MARGIN_PX): boolean {
  return rect.bottom >= -margin && rect.top <= height + margin && rect.right >= -margin && rect.left <= width + margin;
}

type ViewTransition = { finished: Promise<void> };
type StartViewTransition = (callback: () => void) => ViewTransition;

let running = false;
/** Latest update asked for while a morph runs; it morphs next (rapid slider drags). */
let queued: (() => void) | null = null;

function startApi(): StartViewTransition | null {
  if (typeof document === "undefined") return null;
  const start = (document as Document & { startViewTransition?: StartViewTransition }).startViewTransition;
  return typeof start === "function" ? start.bind(document) : null;
}

function nameVisible(root: ParentNode) {
  const seen = new Set<string>();
  const width = window.innerWidth;
  const height = window.innerHeight;
  for (const element of root.querySelectorAll<HTMLElement>("[data-vt]")) {
    const name = element.dataset.vt;
    if (!name || seen.has(name)) continue;
    if (!nearViewport(element.getBoundingClientRect(), width, height)) continue;
    seen.add(name);
    element.style.setProperty("view-transition-name", name);
    if (element.dataset.vtClass) element.style.setProperty("view-transition-class", element.dataset.vtClass);
  }
}

function clearNames(root: ParentNode) {
  for (const element of root.querySelectorAll<HTMLElement>("[data-vt]")) {
    element.style.removeProperty("view-transition-name");
    element.style.removeProperty("view-transition-class");
  }
}

/**
 * Runs `update` (a React state change) inside a layout morph when possible.
 * With `queue`, an update that arrives mid-morph waits and morphs next (only the
 * latest one is kept); without it, it applies at once.
 */
export function runMorph(update: () => void, { queue = false }: { queue?: boolean } = {}): void {
  const start = startApi();
  const desktop = typeof window !== "undefined" && window.matchMedia("(min-width: 961px)").matches;
  if (running && queue && start && desktop) {
    queued = update;
    return;
  }
  if (!start || !desktop || running) {
    update();
    return;
  }
  const root = document.documentElement;
  running = true;
  root.dataset[MORPH_ATTRIBUTE] = "true";
  nameVisible(document);
  try {
    const transition = start(() => {
      clearNames(document);
      flushSync(update);
      nameVisible(document);
    });
    const done = () => {
      clearNames(document);
      delete root.dataset[MORPH_ATTRIBUTE];
      running = false;
      const next = queued;
      queued = null;
      if (next) runMorph(next, { queue: true });
    };
    transition.finished.then(done, done);
  } catch {
    clearNames(document);
    delete root.dataset[MORPH_ATTRIBUTE];
    running = false;
    update();
  }
}
