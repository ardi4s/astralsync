import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShellLayout() {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [sidebarOpen]);

  return (
    <>
      <a className="as-skip-link" href="#main">
        Skip to content
      </a>
      <div className="as-shell">
        <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
        <div className="as-main">
          <Topbar onMenu={() => setSidebarOpen(true)} />
          <main id="main" className="as-page">
            <Outlet />
          </main>
        </div>
      </div>
      {sidebarOpen ? (
        <div
          className="as-sidebar__scrim"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      ) : null}
    </>
  );
}
