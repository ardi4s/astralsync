import { useCallback, useEffect, useRef, useState } from "react";
import { initialTabBarScroll, isScrolled, nextTabBarScroll } from "./tabBarScroll";

/**
 * Scroll state for the phone tab bar: `minimized` (shrunk to the active tab),
 * `scrolled` (content has moved under the chrome, so its shadow deepens), and
 * `expand` to open it again (tapping the compact bar, or a route change).
 * One passive listener, read once per frame.
 */
export function useTabBarState(enabled = true) {
  const state = useRef(initialTabBarScroll);
  const [minimized, setMinimized] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const y = window.scrollY;
      const next = nextTabBarScroll(state.current, y);
      state.current = next;
      setMinimized(next.minimized);
      setScrolled(isScrolled(y));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [enabled]);

  const expand = useCallback(() => {
    state.current = { minimized: false, anchor: window.scrollY };
    setMinimized(false);
  }, []);

  return { minimized, scrolled, expand };
}
