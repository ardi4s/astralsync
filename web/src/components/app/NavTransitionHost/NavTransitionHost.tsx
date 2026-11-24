import { useEffect, useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import {
  consumeForwardPending,
  consumePendingPop,
  notifyNavigationCommitted,
  prefersReducedMotion,
  setCommittedPath,
  setHostMounted,
} from "../../../lib/navTransition";
import { playPop } from "../../../lib/navMotion";
import { startRowAppear } from "../../../lib/rowAppear";

/**
 * Renders nothing. Tells `navTransition` that a router is present, releases a running
 * view transition when the location commits, animates browser/Android back and forward,
 * and lets the rows of a freshly mounted page appear once (rowAppear.ts).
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
    const pop = consumePendingPop();
    const main = document.getElementById("main");
    if (pop && main) playPop(main, pop, prefersReducedMotion());
  }, [location.key, location.pathname]);

  // Rows appear once per page mount, never on later re-renders or data changes.
  // Phone layout only, and not while a push or pop is running or motion is reduced.
  useLayoutEffect(() => {
    const animating = Boolean(document.documentElement.dataset.navDir);
    const main = document.getElementById("main");
    if (animating || !main || !window.matchMedia("(max-width: 960px)").matches || prefersReducedMotion()) return;
    return startRowAppear(main);
  }, [location.pathname]);

  return null;
}
