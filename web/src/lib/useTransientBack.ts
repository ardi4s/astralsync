import { useEffect, useRef } from "react";

const MARK = "asTransientBack";

type HistoryLike = {
  readonly state: unknown;
  pushState(state: unknown, unused: string): void;
  replaceState(state: unknown, unused: string): void;
  go(delta: number): void;
};

type BackStackEnv = {
  history: HistoryLike;
  /** Subscribe to popstate. Returns an unsubscribe function. */
  onPopState(listener: () => void): () => void;
  /** Runs `task` after the current synchronous work, so pushes and pops in one render can cancel out. */
  defer(task: () => void): void;
};

type Entry = { id: number; onExit: () => void; popped: boolean };

function markOf(state: unknown): number | null {
  if (state && typeof state === "object" && MARK in state) {
    const value = (state as Record<string, unknown>)[MARK];
    return typeof value === "number" ? value : null;
  }
  return null;
}

function withMark(state: unknown, id: number) {
  return { ...(state && typeof state === "object" ? state : {}), [MARK]: id };
}

/**
 * Transient UI (a sheet, select mode) gets one history entry while it is open, so the
 * browser or Android back button closes it instead of leaving the page.
 *
 * Pure of React and `window` so it can be tested with a fake history.
 */
export function createBackStack(env: BackStackEnv) {
  const stack: Entry[] = [];
  // History entries we pushed that are waiting to be popped. A push in the same tick
  // reuses one instead, so swapping one sheet for another leaves history alone.
  let pendingPops = 0;
  let ignoredPopEvents = 0;
  let nextId = 1;
  let listening: (() => void) | null = null;

  function onPop() {
    if (ignoredPopEvents > 0) {
      ignoredPopEvents -= 1;
      stopListening();
      return;
    }
    const entry = stack.pop();
    if (!entry) return;
    entry.popped = true;
    if (stack.length === 0) stopListening();
    entry.onExit();
  }

  function startListening() {
    if (!listening) listening = env.onPopState(onPop);
  }

  function stopListening() {
    // Keep listening while our own pops are still in flight.
    if (stack.length > 0 || pendingPops > 0 || ignoredPopEvents > 0) return;
    listening?.();
    listening = null;
  }

  function flush() {
    const count = pendingPops;
    pendingPops = 0;
    if (count > 0) {
      // Only pop what is ours: if the app navigated meanwhile, leave history alone.
      if (markOf(env.history.state) !== null) {
        ignoredPopEvents += 1;
        env.history.go(-count);
      }
    }
    if (ignoredPopEvents === 0) stopListening();
  }

  function push(onExit: () => void): () => void {
    const entry: Entry = { id: nextId++, onExit, popped: false };
    if (pendingPops > 0) {
      pendingPops -= 1;
      env.history.replaceState(withMark(env.history.state, entry.id), "");
    } else {
      env.history.pushState(withMark(env.history.state, entry.id), "");
    }
    stack.push(entry);
    startListening();

    return () => {
      if (entry.popped) return;
      const index = stack.indexOf(entry);
      if (index === -1) return;
      stack.splice(index, 1);
      entry.popped = true;
      pendingPops += 1;
      env.defer(flush);
    };
  }

  return { push, depth: () => stack.length };
}

let shared: ReturnType<typeof createBackStack> | null = null;

function sharedStack() {
  shared ??= createBackStack({
    history: window.history,
    onPopState(listener) {
      window.addEventListener("popstate", listener);
      return () => window.removeEventListener("popstate", listener);
    },
    defer: (task) => queueMicrotask(task),
  });
  return shared;
}

/**
 * While `active`, the back button calls `onExit` instead of leaving the page. Closing the UI
 * by hand pops the history entry again.
 */
export function useTransientBack(active: boolean, onExit: () => void): void {
  const exitRef = useRef(onExit);
  useEffect(() => {
    exitRef.current = onExit;
  });

  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    return sharedStack().push(() => exitRef.current());
  }, [active]);
}
