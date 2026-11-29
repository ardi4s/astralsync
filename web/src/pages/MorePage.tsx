import { useQuery } from "@tanstack/react-query";
import { Navigate, useNavigate } from "react-router-dom";
import { IconRows, type IconRow } from "../components/app/IconRows";
import { PageHeader } from "../components/app/PageHeader";
import { Button } from "../components/ui/Button";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { getOverview } from "../lib/api";
import { useAuth, useTheme, type Theme } from "../lib/auth";
import { formatNumber } from "../lib/format";
import { APP_VERSION } from "../lib/version";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import { appearance, footnote, heading, more, signOut, version } from "./MorePage.styles";

const THEMES: Array<{ value: Theme; label: string }> = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/** Mobile-only destination for everything that is not a tab. On desktop the sidebar has these. */
export function MorePage() {
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const { theme, setTheme } = useTheme();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const overview = useQuery({ queryKey: ["overview"], queryFn: getOverview, enabled: mobile });
  if (!mobile) return <Navigate to="/" replace />;

  const browsers = overview.data?.counts.devices;
  const items: IconRow[] = [
    {
      to: "/devices",
      kind: "devices",
      title: "Devices",
      subtitle: browsers === undefined ? undefined : `${formatNumber(browsers)} ${browsers === 1 ? "browser" : "browsers"} paired`,
    },
    { to: "/bookmarks?deleted=1", kind: "deleted", title: "Recently deleted", subtitle: "Kept for 90 days" },
    { to: "/settings", kind: "settings", title: "Settings", subtitle: "Share target and bookmarklet" },
  ];

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <>
      <PageHeader title="More" />
      <div className={more()}>
        <IconRows label="Destinations" items={items} />

        <section className={appearance()} aria-label="Appearance">
          <h2 className={heading()}>Appearance</h2>
          <SegmentedControl
            className="pwa:w-full"
            label="Theme"
            value={theme}
            onChange={(value) => setTheme(value)}
            options={THEMES}
          />
        </section>

        <div className={signOut()}>
          <Button variant="secondary" size="lg" onClick={handleLogout}>
            Sign out
          </Button>
          <p className={footnote()}>
            AstralSync <span className={version()}>v{APP_VERSION}</span> · Self-hosted
          </p>
        </div>
      </div>
    </>
  );
}
