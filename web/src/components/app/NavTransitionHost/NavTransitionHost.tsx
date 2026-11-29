import { useEffect, useLayoutEffect, useRef } from "react";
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
import { playPageEnter } from "../../../lib/pageEnter";
import { startRowAppear } from "../../../lib/rowAppear";
import { startScrollReveal } from "../../../lib/scrollReveal";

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

  // Web only: the page fades in and rises 6 px when the route changes. The phone has its own
  // push/pop above. The first page of a visit does not animate (the boot shell fades out instead).
  const previousPath = useRef<string | null>(null);
  useLayoutEffect(() => {
    const first = previousPath.current === null;
    const changed = previousPath.current !== location.pathname;
    previousPath.current = location.pathname;
    const main = document.getElementById("main");
    if (first || !changed || !main || window.matchMedia("(max-width: 960px)").matches || prefersReducedMotion()) return;
    playPageEnter(main);
  }, [location.pathname]);

  // Rows appear once per page mount (phone: 24 ms apart; web: 30 ms apart, at most 10 rows), and
  // content that replaces a loading skeleton fades in. Not while a push or pop is running or when
  // motion is reduced. Sections and stat cards below the fold reveal as they scroll into view.
  useLayoutEffect(() => {
    // A push or pop slides the whole page, so rows stay still. A tab switch only cross-fades
    // ("fade"): its rows reveal one by one inside the fade, which shows the live new page.
    const dir = document.documentElement.dataset.navDir;
    const animating = Boolean(dir) && dir !== "fade";
    const main = document.getElementById("main");
    if (animating || !main || prefersReducedMotion()) return;
    const phone = window.matchMedia("(max-width: 960px)").matches;
    const stopAppear = startRowAppear(main, { phone });
    const stopReveal = startScrollReveal(main);
    return () => {
      stopAppear();
      stopReveal();
    };
  }, [location.pathname]);

  return null;
}
