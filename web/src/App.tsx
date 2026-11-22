import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { AppShellLayout } from "./components/app/AppShellLayout";
import { Button } from "./components/ui/Button";
import { useAuth } from "./lib/auth";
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

function RequireAuth() {
  const { me, loading, unreachable, retry } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="as-standalone">
        <div className="as-empty" aria-busy="true">
          <div className="as-skeleton as-skeleton--title" style={{ width: 180 }} />
          <div className="as-skeleton as-skeleton--line" style={{ width: 260 }} />
        </div>
      </div>
    );
  }

  if (!me && unreachable) {
    return (
      <div className="as-standalone">
        <div className="as-empty" role="alert">
          <h1 className="as-empty__title">Can&apos;t reach your server</h1>
          <p className="as-empty__description">
            You are still signed in. Check the connection and try again.
          </p>
          <Button variant="primary" onClick={retry}>
            Try again
          </Button>
        </div>
      </div>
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
