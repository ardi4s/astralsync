import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { AppShellLayout } from "./components/app/AppShellLayout";
import { StandaloneScreen } from "./components/app/StandaloneScreen";
import { Button } from "./components/ui/Button";
import {
  emptyBody,
  emptyDescription,
  emptyTitle,
} from "./components/ui/StateViews/StateViews.styles";
import { cn } from "./lib/cn";
import { useAuth } from "./lib/auth";
import { BookmarkDetailPage } from "./pages/BookmarkDetailPage";
import { BookmarksPage } from "./pages/BookmarksPage";
import { DevicesPage } from "./pages/DevicesPage";
import { HistoryPage } from "./pages/HistoryPage";
import { LoginPage } from "./pages/LoginPage";
import { MorePage } from "./pages/MorePage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { OverviewPage } from "./pages/OverviewPage";
import { SearchPage } from "./pages/SearchPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ShareTargetPage } from "./pages/ShareTargetPage";
import { TabsPage } from "./pages/TabsPage";

const skeleton = () => "rounded-sm bg-hover";

function RequireAuth() {
  const { me, loading, unreachable, retry } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <StandaloneScreen>
        <div className={emptyBody()} aria-busy="true">
          <div className={cn(skeleton(), "h-5 w-[180px]")} />
          <div className={cn(skeleton(), "h-3 w-[260px]")} />
        </div>
      </StandaloneScreen>
    );
  }

  if (!me && unreachable) {
    return (
      <StandaloneScreen>
        <div className={emptyBody()} role="alert">
          <h1 className={emptyTitle()}>Can&apos;t reach your server</h1>
          <p className={emptyDescription()}>
            You are still signed in. Check the connection and try again.
          </p>
          <Button variant="primary" onClick={retry}>
            Try again
          </Button>
        </div>
      </StandaloneScreen>
    );
  }

  if (!me) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }

  return <Outlet />;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/share-target" element={<ShareTargetPage />} />

      <Route element={<RequireAuth />}>
        <Route element={<AppShellLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="bookmarks" element={<BookmarksPage />} />
          <Route path="bookmarks/:id" element={<BookmarkDetailPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="tabs" element={<TabsPage />} />
          <Route path="devices" element={<DevicesPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="settings/:section" element={<SettingsPage />} />
          <Route path="more" element={<MorePage />} />
          <Route path="search" element={<SearchPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
