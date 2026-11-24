import { Bookmark, Clock3, Ellipsis, LayoutDashboard, PanelsTopLeft, Search } from "lucide-react";
import { useRef, type MouseEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { haptic } from "../../../lib/haptics";
import { isPlainLeftClick } from "../../../lib/navTransition";
import { useSlidingIndicator } from "../../../lib/useSlidingIndicator";
import { useTransitionNavigate } from "../../../lib/useTransitionNavigate";
import { PressLink } from "../../ui/Pressable";
import { SlidingPill } from "../../ui/SlidingPill";
import { capsule, item, label, search, tabbar } from "./BottomNav.styles";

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
  const activeId = tabs.find((tab) => isActive(pathname, tab.match, tab.exact))?.id ?? null;
  // The selected pill is one element that slides between tabs, measured so it
  // follows the real layout.
  const pill = useSlidingIndicator(capsuleRef, '[aria-current="page"]', activeId, true);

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

  return (
    <nav className={tabbar()} aria-label="Main" data-tabbar="">
      <div className={capsule()} ref={capsuleRef} data-glass="capsule">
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
      </div>
      <PressLink
        className={search()}
        data-glass="search"
        to="/search"
        aria-label="Search"
        aria-current={searchActive ? "page" : undefined}
        onClick={(event) => onTabClick(event, "/search")}
      >
        <Search size={22} strokeWidth={searchActive ? 2.3 : 1.75} aria-hidden="true" />
      </PressLink>
    </nav>
  );
}
