import { describe, expect, it, vi } from "vitest";
import { createBackStack } from "./useTransientBack";

/** A tiny session history: entries, an index, and asynchronous traversal like a browser. */
function fakeBrowser() {
  const entries: unknown[] = [{ usr: "page" }];
  let index = 0;
  const listeners = new Set<() => void>();
  const deferred: Array<() => void> = [];
  const traversals: number[] = [];

  const history = {
    get state() {
      return entries[index];
    },
    pushState(state: unknown, _unused?: string) {
      entries.splice(index + 1);
      entries.push(state);
      index += 1;
    },
    replaceState(state: unknown, _unused?: string) {
      entries[index] = state;
    },
    go(delta: number) {
      traversals.push(delta);
    },
  };

  const stack = createBackStack({
    history,
    onPopState(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    defer: (task) => deferred.push(task),
  });

  return {
    stack,
    history,
    listenerCount: () => listeners.size,
    length: () => entries.length,
    runDeferred() {
      while (deferred.length) deferred.shift()?.();
    },
    /** Complete queued history.go() calls the way a browser would, firing one popstate each. */
    settleTraversals() {
      while (traversals.length) {
        index = Math.max(0, index + (traversals.shift() as number));
        listeners.forEach((listener) => listener());
      }
    },
    /** The user presses the back button. */
    pressBack() {
      index = Math.max(0, index - 1);
      listeners.forEach((listener) => listener());
    },
  };
}

describe("transient back", () => {
  it("adds one history entry while active and keeps the page state", () => {
    const b = fakeBrowser();
    b.stack.push(() => {});
    expect(b.length()).toBe(2);
    expect(b.history.state).toMatchObject({ usr: "page" });
  });

  it("calls onExit on back instead of leaving, then stops listening", () => {
    const b = fakeBrowser();
    const onExit = vi.fn();
    b.stack.push(onExit);
    b.pressBack();
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(b.stack.depth()).toBe(0);
    expect(b.listenerCount()).toBe(0);
  });

  it("does not call onExit again when the UI releases after back", () => {
    const b = fakeBrowser();
    const onExit = vi.fn();
    const release = b.stack.push(onExit);
    b.pressBack();
    release();
    b.runDeferred();
    b.settleTraversals();
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("pops its entry when closed from the UI, without calling onExit", () => {
    const b = fakeBrowser();
    const onExit = vi.fn();
    const release = b.stack.push(onExit);
    release();
    b.runDeferred();
    b.settleTraversals();
    expect(onExit).not.toHaveBeenCalled();
    expect(b.history.state).toMatchObject({ usr: "page" });
    expect(b.listenerCount()).toBe(0);
  });

  it("swapping one sheet for another in the same tick reuses the entry", () => {
    const b = fakeBrowser();
    const first = vi.fn();
    const second = vi.fn();
    const releaseFirst = b.stack.push(first);
    releaseFirst();
    b.stack.push(second);
    b.runDeferred();
    b.settleTraversals();
    expect(b.length()).toBe(2);
    b.pressBack();
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it("closes the newest layer first when layers are stacked", () => {
    const b = fakeBrowser();
    const sheet = vi.fn();
    const select = vi.fn();
    b.stack.push(select);
    b.stack.push(sheet);
    b.pressBack();
    expect(sheet).toHaveBeenCalledTimes(1);
    expect(select).not.toHaveBeenCalled();
    b.pressBack();
    expect(select).toHaveBeenCalledTimes(1);
  });

  it("does not undo a navigation that happened before release", () => {
    const b = fakeBrowser();
    const release = b.stack.push(() => {});
    b.history.pushState({ usr: "next-page" }, "");
    release();
    b.runDeferred();
    b.settleTraversals();
    expect(b.history.state).toMatchObject({ usr: "next-page" });
  });

  it("ignores back presses when nothing is active", () => {
    const b = fakeBrowser();
    const onExit = vi.fn();
    const release = b.stack.push(onExit);
    release();
    b.runDeferred();
    b.settleTraversals();
    b.pressBack();
    expect(onExit).not.toHaveBeenCalled();
  });
});
