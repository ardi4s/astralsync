import {
  Bookmark,
  Clock3,
  LayoutDashboard,
  MonitorSmartphone,
  PanelsTopLeft,
  Settings,
} from "lucide-react";
import { useRef } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { APP_VERSION } from "../../../lib/version";
import { useFleetStatus } from "../../../lib/useFleetStatus";
import { useSlidingIndicator } from "../../../lib/useSlidingIndicator";
import { SlidingPill } from "../../ui/SlidingPill";
import { BrandMark } from "../BrandMark";
import {
  brand,
  brandMark,
  brandName,
  footer,
  footerRow,
  nav,
  navIcon,
  navLink,
  navPill,
  navSection,
  sidebar,
  status,
  statusDot,
  version,
} from "./Sidebar.styles";

type SidebarProps = {
  open: boolean;
  /** True while the sidebar is an off-screen drawer: keep it out of tab order and the accessibility tree. */
  hidden: boolean;
  onClose: () => void;
};

const primary = [
  { id: "overview", label: "Overview", href: "/", icon: LayoutDashboard, end: true },
  { id: "bookmarks", label: "Bookmarks", href: "/bookmarks", icon: Bookmark, end: false },
  { id: "history", label: "History", href: "/history", icon: Clock3, end: false },
  { id: "tabs", label: "Open tabs", href: "/tabs", icon: PanelsTopLeft, end: false },
];

const system = [
  { id: "devices", label: "Devices", href: "/devices", icon: MonitorSmartphone, end: false },
  { id: "settings", label: "Settings", href: "/settings", icon: Settings, end: false },
];

export function Sidebar({ open, hidden, onClose }: SidebarProps) {
  const navRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  const fleet = useFleetStatus();
  const pill = useSlidingIndicator(navRef, '[data-nav-link][aria-current="page"]', pathname);
  return (
    <aside
      id="app-sidebar"
      className={sidebar()}
      data-open={open ? "true" : "false"}
      aria-label="Primary"
      inert={hidden}
    >
      <NavLink className={brand()} to="/" onClick={onClose}>
        <span className={brandMark()}>
          <BrandMark size={24} />
        </span>
        <span className={brandName()}>AstralSync</span>
      </NavLink>

      <nav className={nav()} aria-label="Library" ref={navRef}>
        <SlidingPill className={navPill()} rect={pill.rect} animate={pill.animate} />
        {primary.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.id} className={navLink()} data-nav-link="" to={item.href} end={item.end}>
              <Icon className={navIcon()} size={16} aria-hidden="true" />
              {item.label}
            </NavLink>
          );
        })}

        <p className={navSection()}>System</p>
        {system.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.id} className={navLink()} data-nav-link="" to={item.href} end={item.end}>
              <Icon className={navIcon()} size={16} aria-hidden="true" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>

      <div className={footer()}>
        <div className={footerRow()}>
          {fleet ? (
            <span className={status()}>
              <span className={statusDot({ tone: fleet.tone })} />
              {fleet.text}
            </span>
          ) : null}
          <span className={version()}>
            v{APP_VERSION}
          </span>
        </div>
      </div>
    </aside>
  );
}
