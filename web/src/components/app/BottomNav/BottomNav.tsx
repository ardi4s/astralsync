import { Bookmark, Clock3, Ellipsis, LayoutDashboard, PanelsTopLeft, Search } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, type MouseEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { haptic } from "../../../lib/haptics";
import { isPlainLeftClick } from "../../../lib/navTransition";
import { springOrInstant } from "../../../lib/motion";
import { useSlidingIndicator } from "../../../lib/useSlidingIndicator";
import { useTabBarState } from "../../../lib/useTabBarState";
import { useTransitionNavigate } from "../../../lib/useTransitionNavigate";
import { PressLink } from "../../ui/Pressable";
import { SlidingPill } from "../../ui/SlidingPill";
import { capsule, edge, item, keyboardBridge, label, mini, miniLabel, search, tabbar } from "./BottomNav.styles";

const tabs = [
  { id: "overview", label: "Home", href: "/", icon: LayoutDashboard, match: ["/"], exact: true },
  { id: "bookmarks", label: "Library", href: "/bookmarks", icon: Bookmark, match: ["/bookmarks"] },
  { id: "history", label: "History", href: "/history", icon: Clock3, match: ["/history"] },
  { id: "tabs", label: "Tabs", href: "/tabs", icon: PanelsTopLeft, match: ["/tabs"] },
  {
    id: "more",
    label: "More",
    href: "/more",
    icon: Ellipsis,
    match: ["/more", "/devices", "/settings"],
  },
];

function isActive(pathname: string, match: string[], exact?: boolean): boolean {
  if (exact) return match.includes(pathname);
  return match.some((base) => pathname === base || pathname.startsWith(`${base}/`));
}

/**
 * Primary navigation on phones and small tablets: a floating glass capsule with
 * five peer tabs, and Search as its own round button beside it.
 */
export function BottomNav() {
  const { pathname } = useLocation();
  const go = useTransitionNavigate();
  const capsuleRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { minimized, scrolled, expand } = useTabBarState();
  const activeId = tabs.find((tab) => isActive(pathname, tab.match, tab.exact))?.id ?? null;
  // The selected pill is one element that slides between tabs, measured so it
  // follows the real layout.
  const pill = useSlidingIndicator(capsuleRef, '[aria-current="page"]', activeId, true);
  // A new screen starts with the full bar.
  useEffect(() => {
    expand();
  }, [pathname, expand]);

  // Re-tapping the tab you are on goes back to the top of it.
  function scrollTopIfCurrent(event: MouseEvent, href: string) {
    if (pathname !== href) return;
    event.preventDefault();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "instant" : "smooth" });
  }

  // Tabs never slide: a short crossfade, and a light tick like a native tab bar.
  function onTabClick(event: MouseEvent<HTMLAnchorElement>, href: string) {
    scrollTopIfCurrent(event, href);
    if (event.defaultPrevented || !isPlainLeftClick(event)) return;
    haptic("light");
    event.preventDefault();
    go(href, "fade");
  }

  const searchActive = isActive(pathname, ["/search"]);
  const bridgeRef = useRef<HTMLInputElement>(null);

  // The Search button raises the keyboard in the tap itself. On /search already, the real field takes it.
  function onSearchClick(event: MouseEvent<HTMLAnchorElement>) {
    const field = document.getElementById("search-page-input");
    (field ?? bridgeRef.current)?.focus({ preventScroll: true });
    onTabClick(event, "/search");
  }
  const current = tabs.find((tab) => tab.id === activeId);
  const CurrentIcon = current?.icon ?? Search;
  const move = springOrInstant("snappy", reduced);

  return (
    <>
      <div className={edge()} aria-hidden="true" />
      <motion.nav
        className={tabbar()}
        aria-label="Main"
        data-tabbar=""
        initial={{ opacity: 0, y: reduced ? 0 : 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={move}
      >
      <motion.div
        className={capsule()}
        ref={capsuleRef}
        data-glass="capsule"
        data-scrolled={scrolled}
        inert={minimized}
        animate={minimized ? { opacity: 0, scale: reduced ? 1 : 0.6 } : { opacity: 1, scale: 1 }}
        transition={move}
      >
        <SlidingPill data-glass-pill="" speed="tabbar" rect={pill.rect} animate={pill.animate} />
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = isActive(pathname, tab.match, tab.exact);
          return (
            <Link
              key={tab.id}
              className={item()}
              data-tab-item=""
              to={tab.href}
              aria-current={active ? "page" : undefined}
              onClick={(event) => onTabClick(event, tab.href)}
            >
              <Icon
                size={22}
                strokeWidth={active ? 2.3 : 1.75}
                aria-hidden="true"
              />
              <span className={label()}>{tab.label}</span>
            </Link>
          );
        })}
      </motion.div>
      <motion.button
        type="button"
        className={mini()}
        data-glass="capsule"
        data-scrolled={scrolled}
        aria-label={`Show tab bar (${current?.label ?? "Search"})`}
        inert={!minimized}
        initial={false}
        animate={minimized ? { opacity: 1, scale: 1 } : { opacity: 0, scale: reduced ? 1 : 0.7 }}
        transition={move}
        whileTap={reduced ? undefined : { scale: 0.96 }}
        onClick={expand}
      >
        <CurrentIcon size={22} strokeWidth={2.3} aria-hidden="true" />
        <span className={miniLabel()}>{current?.label ?? "Search"}</span>
      </motion.button>
      <PressLink
        className={search()}
        data-glass="search"
        data-scrolled={scrolled}
        to="/search"
        aria-label="Search"
        aria-current={searchActive ? "page" : undefined}
        onClick={onSearchClick}
      >
        <Search size={22} strokeWidth={searchActive ? 2.3 : 1.75} aria-hidden="true" />
      </PressLink>
      </motion.nav>
      {/* Outside the tab bar on purpose: the bar hides itself while any field has focus
          (BottomNav.styles), and on iOS an input inside a hidden parent loses focus at once,
          which closes the keyboard the Search tap just raised. */}
      <input
        ref={bridgeRef}
        className={keyboardBridge()}
        type="search"
        inputMode="search"
        enterKeyHint="search"
        tabIndex={-1}
        aria-hidden="true"
      />
    </>
  );
}
