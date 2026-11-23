/**
 * Push/pop transitions for the mobile shell using the View Transitions API.
 *
 * react-router-dom 7 in declarative mode (<BrowserRouter>) ignores `<Link viewTransition>`
 * (documented as "framework, data" modes only), so the wrap happens here:
 * `document.startViewTransition` captures the old page, the callback runs the navigation
 * and resolves once the router has committed (`notifyNavigationCommitted`, called by
 * `NavTransitionHost`). Direction is published as `html[data-nav-dir]` (it names the
 * navigation and tab bars, styles/pwa/view-transition.css); the movement itself is
 * played with `motion` once the transition is ready (navMotion.ts).
 */
import { playNavAnimations } from "./navMotion";

export type NavDir = "forward" | "back" | "fade";
export type NavKind = "push" | "pop";

export const NAV_DIR_ATTRIBUTE = "navDir";
/** Safety net: if the router never reports a commit, release the transition. */
export const COMMIT_TIMEOUT_MS = 600;

/**
 * Depth of a route in the mobile hierarchy: tab roots are 0, screens pushed from
 * More or Home are 1, Settings subpages are 2. Browser/Android back between two
 * depths is a pop; equal depths (tab to tab, sheets) do not animate.
 */
export function routeDepth(pathname: string): number {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (["/", "/bookmarks", "/history", "/tabs", "/more"].includes(path)) return 0;
  if (path.startsWith("/settings/")) return 2;
  if (["/settings", "/devices", "/search"].includes(path)) return 1;
  return 0;
}

export function decidePopDirection(fromPath: string, toPath: string): NavDir | null {
  if (fromPath === toPath) return null;
  const from = routeDepth(fromPath);
  const to = routeDepth(toPath);
  if (to < from) return "back";
  if (to > from) return "forward";
  return null;
}

export type SupportInput = {
  mobile: boolean;
  hasApi: boolean;
  hasHost: boolean;
  /** Another view transition is already running. */
  busy?: boolean;
};

export function canTransition({ mobile, hasApi, hasHost, busy }: SupportInput): boolean {
  return mobile && hasApi && hasHost && !busy;
}

/** Plain left click with no modifier: the only click a router link should intercept. */
export function isPlainLeftClick(event: {
  button: number;
  metaKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  defaultPrevented: boolean;
}): boolean {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.shiftKey
  );
}

/* ---- Runtime state shared with NavTransitionHost ---- */

type Pending = { resolve: () => void; promise: Promise<void> };

let hostMounted = false;
let pending: Pending | null = null;
let running: ViewTransition | null = null;
let forwardPending = false;

type StartViewTransition = (callback: () => void | Promise<void>) => ViewTransition;
type ViewTransition = { finished: Promise<void>; ready?: Promise<void>; skipTransition?: () => void };

function startApi(): StartViewTransition | null {
  if (typeof document === "undefined") return null;
  const start = (document as Document & { startViewTransition?: StartViewTransition })
    .startViewTransition;
  return typeof start === "function" ? start.bind(document) : null;
}

export function setHostMounted(value: boolean): void {
  hostMounted = value;
  if (!value) notifyNavigationCommitted();
}

/** True when the next committed location was created by a forward push. */
export function consumeForwardPending(): boolean {
  const value = forwardPending;
  forwardPending = false;
  return value;
}

/** The router committed a new location. Releases the running view transition. */
export function notifyNavigationCommitted(): void {
  pending?.resolve();
  pending = null;
}

function beginPending(): Pending {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  const entry: Pending = { resolve, promise };
  pending = entry;
  setTimeout(() => entry.resolve(), COMMIT_TIMEOUT_MS);
  return entry;
}

function isMobile(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 960px)").matches;
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function finish(transition: ViewTransition): void {
  running = transition;
  const clear = () => {
    if (running === transition) {
      running = null;
      delete document.documentElement.dataset[NAV_DIR_ATTRIBUTE];
    }
  };
  transition.finished.then(clear, clear);
}

/**
 * Runs `navigate` inside a view transition when supported (mobile, API, host mounted),
 * otherwise runs it immediately. Never throws because of the transition.
 */
export function runNavigation(navigate: () => void, dir: NavDir): void {
  const start = startApi();
  const ok = canTransition({
    mobile: isMobile(),
    hasApi: start !== null,
    hasHost: hostMounted,
    busy: running !== null,
  });
  if (dir === "forward") forwardPending = true;
  if (!ok || !start) {
    navigate();
    return;
  }
  document.documentElement.dataset[NAV_DIR_ATTRIBUTE] = dir;
  try {
    const entry = beginPending();
    const transition = start(async () => {
      navigate();
      await entry.promise;
    });
    finish(transition);
    // The pseudo-elements exist once `ready` resolves; animate them then.
    transition.ready?.then(
      () => playNavAnimations(dir, prefersReducedMotion()),
      () => {},
    );
  } catch {
    delete document.documentElement.dataset[NAV_DIR_ATTRIBUTE];
    navigate();
  }
}

/** A pop that the router has not committed yet is dropped after this long. */
export const POP_PENDING_MS = 340;
let pendingPop: { dir: NavDir; at: number } | null = null;

/**
 * Browser/Android back or forward. React Router commits the new page in a microtask
 * before any later popstate listener runs, so a view transition could only capture
 * the new page. Instead the entering page animates in: this records the direction,
 * and `NavTransitionHost` plays it (navMotion.ts `playPop`) right after the commit.
 */
export function runPopTransition(dir: NavDir): void {
  if (!isMobile() || typeof document === "undefined") return;
  pendingPop = { dir, at: Date.now() };
}

/** The direction of a browser back/forward waiting for its commit, once. */
export function consumePendingPop(now = Date.now()): NavDir | null {
  const value = pendingPop;
  pendingPop = null;
  if (!value || now - value.at > POP_PENDING_MS) return null;
  return value.dir;
}

export { prefersReducedMotion };

/* Path of the page on screen, set by NavTransitionHost after each commit. */
let committedPath: string | null = null;

export function setCommittedPath(pathname: string): void {
  committedPath = pathname;
}

/*
 * Registered at module load, so before <BrowserRouter> adds its own popstate
 * listener. The router's listener triggers a React commit in a microtask that
 * would otherwise overwrite committedPath before a later listener could read it.
 */
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    if (!hostMounted || committedPath === null) return;
    const dir = decidePopDirection(committedPath, window.location.pathname);
    if (dir) runPopTransition(dir);
  });
}

export function historyIdx(state: unknown): number | null {
  if (state && typeof state === "object" && "idx" in state) {
    const idx = (state as { idx: unknown }).idx;
    return typeof idx === "number" ? idx : null;
  }
  return null;
}

export function historyKey(state: unknown): string | null {
  if (state && typeof state === "object" && "key" in state) {
    const key = (state as { key: unknown }).key;
    return typeof key === "string" ? key : null;
  }
  return null;
}
