import { Bookmark, Clock3, Ellipsis, LayoutDashboard, PanelsTopLeft, Search } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { haptic } from "../../lib/haptics";
import { isPlainLeftClick } from "../../lib/navTransition";
import { useTransitionNavigate } from "../../lib/useTransitionNavigate";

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
  const [pill, setPill] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [animate, setAnimate] = useState(false);
  const activeId = tabs.find((tab) => isActive(pathname, tab.match, tab.exact))?.id ?? null;

  // The selected pill is one element that slides between tabs. Position is measured so it
  // follows the real layout, and applied with transform only.
  const measure = useCallback(() => {
    const item = capsuleRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!item) {
      setPill(null);
      return;
    }
    setPill((previous) => {
      const next = { x: item.offsetLeft, y: item.offsetTop, w: item.offsetWidth, h: item.offsetHeight };
      return previous && previous.x === next.x && previous.y === next.y && previous.w === next.w && previous.h === next.h
        ? previous
        : next;
    });
  }, []);

  useLayoutEffect(() => {
    measure();
    const capsule = capsuleRef.current;
    if (!capsule || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(capsule);
    return () => observer.disconnect();
  }, [measure, activeId]);

  // No slide from the corner on first paint: enable the transition one frame later.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setAnimate(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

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
    <nav className="as-tabbar" aria-label="Main">
      <div className="as-tabbar__capsule" ref={capsuleRef}>
        <span
          className="as-tabbar__pill"
          aria-hidden="true"
          data-visible={pill ? "true" : "false"}
          data-animate={animate ? "true" : undefined}
          style={
            pill
              ? {
                  width: pill.w,
                  height: pill.h,
                  transform: `translate(${pill.x}px, ${pill.y}px)`,
                }
              : undefined
          }
        />
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = isActive(pathname, tab.match, tab.exact);
          return (
            <Link
              key={tab.id}
              className="as-tabbar__item"
              to={tab.href}
              aria-current={active ? "page" : undefined}
              onClick={(event) => onTabClick(event, tab.href)}
            >
              <Icon
                className="as-tabbar__icon"
                size={22}
                strokeWidth={active ? 2.3 : 1.75}
                aria-hidden="true"
              />
              <span className="as-tabbar__label">{tab.label}</span>
            </Link>
          );
        })}
      </div>
      <Link
        className="as-tabbar__search"
        to="/search"
        aria-label="Search"
        aria-current={searchActive ? "page" : undefined}
        onClick={(event) => onTabClick(event, "/search")}
      >
        <Search size={22} strokeWidth={searchActive ? 2.3 : 1.75} aria-hidden="true" />
      </Link>
    </nav>
  );
}
