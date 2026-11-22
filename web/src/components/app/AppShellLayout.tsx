import { useQueryClient } from "@tanstack/react-query";
import { Outlet } from "react-router-dom";
import { COARSE_QUERY, MOBILE_SHELL_QUERY, useMediaQuery } from "../../lib/useMediaQuery";
import { AmbientBackdrop } from "./AmbientBackdrop";
import { BottomNav } from "./BottomNav";
import { NavTransitionHost } from "./NavTransitionHost";
import { OfflineBanner } from "./OfflineBanner";
import { PullToRefresh } from "./PullToRefresh";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShellLayout() {
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const coarse = useMediaQuery(COARSE_QUERY);
  const queryClient = useQueryClient();

  return (
    <>
      {mobile ? <AmbientBackdrop /> : null}
      <NavTransitionHost />
      <a className="as-skip-link" href="#main">
        Skip to content
      </a>
      <PullToRefresh
        enabled={mobile && coarse}
        onRefresh={() => queryClient.refetchQueries({ type: "active" })}
      />
      <div className="as-shell">
        {/* On mobile the tab bar and More replace the sidebar drawer. */}
        <Sidebar open={false} hidden={mobile} onClose={() => {}} />
        <div className="as-main">
          <Topbar />
          <OfflineBanner />
          <main id="main" className="as-page">
            <Outlet />
          </main>
        </div>
      </div>
      {mobile ? <BottomNav /> : null}
    </>
  );
}
