import { useCallback, useEffect, useState } from "react";

/** Desktop sidebar: shown or hidden (off canvas), like Faved's shadcn sidebar. */
export const SIDEBAR_KEY = "as:sidebar";

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function storage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Open unless the user hid it before. */
export function readSidebarOpen(store: StorageLike | null = storage()): boolean {
  try {
    return store?.getItem(SIDEBAR_KEY) !== "collapsed";
  } catch {
    return true;
  }
}

export function writeSidebarOpen(open: boolean, store: StorageLike | null = storage()): void {
  try {
    store?.setItem(SIDEBAR_KEY, open ? "open" : "collapsed");
  } catch {
    // Private browsing: the choice lasts for this page only.
  }
}

type KeyLike = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey"> & {
  target: EventTarget | null;
};

/** Cmd+B on macOS, Ctrl+B elsewhere; not while typing in rich text. */
export function isSidebarShortcut(event: KeyLike): boolean {
  if (event.key.toLowerCase() !== "b" || event.altKey || event.shiftKey) return false;
  if (!(event.metaKey || event.ctrlKey)) return false;
  const target = event.target as HTMLElement | null;
  return !target?.isContentEditable;
}

export function useSidebar(enabled: boolean) {
  const [open, setOpenState] = useState(readSidebarOpen);

  const setOpen = useCallback((next: boolean) => {
    setOpenState(next);
    writeSidebarOpen(next);
  }, []);

  const toggle = useCallback(() => {
    setOpenState((current) => {
      writeSidebarOpen(!current);
      return !current;
    });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (!isSidebarShortcut(event)) return;
      event.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled, toggle]);

  return { open, setOpen, toggle };
}
