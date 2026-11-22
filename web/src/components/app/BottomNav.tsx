import { Bookmark, Clock3, LayoutDashboard, Menu, PanelsTopLeft } from "lucide-react";
import { NavLink } from "react-router-dom";

type BottomNavProps = {
  menuOpen: boolean;
  onMenu: () => void;
};

const tabs = [
  { id: "overview", label: "Home", href: "/", icon: LayoutDashboard, end: true },
  { id: "bookmarks", label: "Library", href: "/bookmarks", icon: Bookmark, end: false },
  { id: "history", label: "History", href: "/history", icon: Clock3, end: false },
  { id: "tabs", label: "Tabs", href: "/tabs", icon: PanelsTopLeft, end: false },
];

/** Primary navigation on phones and small tablets. Devices, Settings and Search live under More. */
export function BottomNav({ menuOpen, onMenu }: BottomNavProps) {
  return (
    <nav className="as-tabbar" aria-label="Main">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <NavLink key={tab.id} className="as-tabbar__item" to={tab.href} end={tab.end}>
            <Icon className="as-tabbar__icon" size={20} aria-hidden="true" />
            <span className="as-tabbar__label">{tab.label}</span>
          </NavLink>
        );
      })}
      <button
        type="button"
        className="as-tabbar__item"
        onClick={onMenu}
        aria-expanded={menuOpen}
        aria-controls="app-sidebar"
      >
        <Menu className="as-tabbar__icon" size={20} aria-hidden="true" />
        <span className="as-tabbar__label">More</span>
      </button>
    </nav>
  );
}
