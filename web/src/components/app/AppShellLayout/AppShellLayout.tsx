import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { isHelpShortcut } from "../../../lib/searchShortcut";
import { useSidebar } from "../../../lib/sidebar";
import { COARSE_QUERY, MOBILE_SHELL_QUERY, useMediaQuery } from "../../../lib/useMediaQuery";
import { FolderClipDefs } from "../FolderIcon";
import { GlassFilterDefs } from "../GlassFilterDefs";
import { BottomNav } from "../BottomNav";
import { CommandPalette } from "../CommandPalette";
import { NavTransitionHost } from "../NavTransitionHost";
import { OfflineBanner } from "../OfflineBanner";
import { PullToRefresh } from "../PullToRefresh";
import { ShortcutsDialog } from "../ShortcutsDialog";
import { Sidebar } from "../Sidebar";
import { Topbar } from "../Topbar";
import { main, page, shell, skipLink } from "./AppShellLayout.styles";

export function AppShellLayout() {
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const coarse = useMediaQuery(COARSE_QUERY);
  const queryClient = useQueryClient();
  // Desktop only: phones use the tab bar and More instead of a sidebar.
  const sidebar = useSidebar(!mobile);
  const sidebarShown = !mobile && sidebar.open;
  const [helpOpen, setHelpOpen] = useState(false);

  // "?" lists the keyboard shortcuts. The narrow layout gets the short list: a desktop window
  // can be that narrow, and a tablet can have a keyboard.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!isHelpShortcut(event)) return;
      event.preventDefault();
      setHelpOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      {mobile ? <GlassFilterDefs /> : null}
      {mobile ? <FolderClipDefs /> : null}
      <NavTransitionHost />
      <a className={skipLink()} href="#main">
        Skip to content
      </a>
      <PullToRefresh
        enabled={mobile && coarse}
        onRefresh={() => queryClient.refetchQueries({ type: "active" })}
      />
      <div className={shell()} data-sidebar={sidebarShown ? "open" : "collapsed"}>
        {/* On mobile the tab bar and More replace the sidebar drawer. */}
        <Sidebar open={false} hidden={!sidebarShown} onClose={() => {}} />
        <div className={main()}>
          <Topbar sidebarOpen={sidebarShown} onToggleSidebar={mobile ? undefined : sidebar.toggle} />
          <OfflineBanner />
          <main id="main" className={page()}>
            <Outlet />
          </main>
        </div>
      </div>
      {mobile ? <BottomNav /> : <CommandPalette onToggleSidebar={sidebar.toggle} />}
      <ShortcutsDialog open={helpOpen} onClose={() => setHelpOpen(false)} compact={mobile} />
    </>
  );
}
