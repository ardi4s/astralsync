import { Bookmark, Clock3, Ellipsis, LayoutDashboard, PanelsTopLeft, Search } from "lucide-react";
import type { MouseEvent } from "react";
import { Link, useLocation } from "react-router-dom";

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

  // Re-tapping the tab you are on goes back to the top of it.
  function scrollTopIfCurrent(event: MouseEvent, href: string) {
    if (pathname !== href) return;
    event.preventDefault();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "instant" : "smooth" });
  }

  const searchActive = isActive(pathname, ["/search"]);

  return (
    <nav className="as-tabbar" aria-label="Main">
      <div className="as-tabbar__capsule">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = isActive(pathname, tab.match, tab.exact);
          return (
            <Link
              key={tab.id}
              className="as-tabbar__item"
              to={tab.href}
              aria-current={active ? "page" : undefined}
              onClick={(event) => scrollTopIfCurrent(event, tab.href)}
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
        onClick={(event) => scrollTopIfCurrent(event, "/search")}
      >
        <Search size={22} strokeWidth={searchActive ? 2.3 : 1.75} aria-hidden="true" />
      </Link>
    </nav>
  );
}
