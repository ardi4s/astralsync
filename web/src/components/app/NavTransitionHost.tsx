import { useEffect, useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import {
  consumeForwardPending,
  notifyNavigationCommitted,
  setCommittedPath,
  setHostMounted,
} from "../../lib/navTransition";
import { APPEAR_WINDOW_MS } from "../../lib/motion";

/**
 * Renders nothing. Tells `navTransition` that a router is present, releases a running
 * view transition when the location commits, animates browser/Android back and forward,
 * and marks the page as "just mounted" so rows can appear once (motion.css, M6).
 */
export function NavTransitionHost() {
  const location = useLocation();
  // Browser/Android back is handled by the popstate listener in navTransition.ts.
  useEffect(() => {
    setHostMounted(true);
    return () => setHostMounted(false);
  }, []);

  // Runs after the router committed the new page, before paint.
  useLayoutEffect(() => {
    consumeForwardPending();
    setCommittedPath(location.pathname);
    notifyNavigationCommitted();
  }, [location.key, location.pathname]);

  // Rows appear once per page mount, never on later re-renders or data changes.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const animating = Boolean(root.dataset.navDir);
    if (animating) return;
    root.dataset.pageAppear = "on";
    const timer = window.setTimeout(() => {
      delete root.dataset.pageAppear;
    }, APPEAR_WINDOW_MS);
    return () => {
      window.clearTimeout(timer);
      delete root.dataset.pageAppear;
    };
  }, [location.pathname]);

  return null;
}
