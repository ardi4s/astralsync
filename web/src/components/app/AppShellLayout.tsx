import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { COARSE_QUERY, MOBILE_SHELL_QUERY, useMediaQuery } from "../../lib/useMediaQuery";
import { BottomNav } from "./BottomNav";
import { OfflineBanner } from "./OfflineBanner";
import { PullToRefresh } from "./PullToRefresh";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShellLayout() {
  const location = useLocation();
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const coarse = useMediaQuery(COARSE_QUERY);
  const queryClient = useQueryClient();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  // Leaving the mobile layout while the drawer is open would strand it open.
  useEffect(() => {
    if (!mobile) setSidebarOpen(false);
  }, [mobile]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [sidebarOpen]);

  return (
    <>
      <a className="as-skip-link" href="#main">
        Skip to content
      </a>
      <PullToRefresh
        enabled={mobile && coarse}
        onRefresh={() => queryClient.refetchQueries({ type: "active" })}
      />
      <div className="as-shell">
        <Sidebar open={sidebarOpen} hidden={mobile && !sidebarOpen} onClose={() => setSidebarOpen(false)} />
        <div className="as-main">
          <Topbar />
          <OfflineBanner />
          <main id="main" className="as-page">
            <Outlet />
          </main>
        </div>
      </div>
      {mobile ? <BottomNav menuOpen={sidebarOpen} onMenu={() => setSidebarOpen(true)} /> : null}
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
