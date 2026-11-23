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
import { useSlidingIndicator } from "../../lib/useSlidingIndicator";
import { BrandMark } from "./BrandMark";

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
  const pill = useSlidingIndicator(navRef, '.as-nav__link[aria-current="page"]', pathname);
  return (
    <aside
      id="app-sidebar"
      className="as-sidebar"
      data-open={open ? "true" : "false"}
      aria-label="Primary"
      inert={hidden}
    >
      <NavLink className="as-brand" to="/" onClick={onClose}>
        <span className="as-brand__mark">
          <BrandMark size={24} />
        </span>
        <span className="as-brand__name">AstralSync</span>
      </NavLink>

      <nav className="as-nav" aria-label="Library" ref={navRef}>
        <span
          className="as-slide-pill as-nav__pill"
          aria-hidden="true"
          data-animate={pill.animate ? "true" : undefined}
          style={pill.style}
        />
        {primary.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.id} className="as-nav__link" to={item.href} end={item.end}>
              <Icon className="as-nav__icon" size={16} aria-hidden="true" />
              {item.label}
            </NavLink>
          );
        })}

        <p className="as-nav__section">System</p>
        {system.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.id} className="as-nav__link" to={item.href} end={item.end}>
              <Icon className="as-nav__icon" size={16} aria-hidden="true" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>

      <div className="as-sidebar__footer">
        <div className="as-cluster" style={{ justifyContent: "space-between" }}>
          <span className="as-status">
            <span className="as-status__dot as-status__dot--success" />
            Sync healthy
          </span>
          <span className="as-mono as-muted" style={{ fontSize: 12 }}>
            v0.1.0
          </span>
        </div>
      </div>
    </aside>
  );
}
