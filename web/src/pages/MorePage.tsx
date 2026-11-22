import { MonitorSmartphone, Search, Settings } from "lucide-react";
import { Navigate } from "react-router-dom";
import { PageHeader } from "../components/app/PageHeader";
import { InsetList, InsetListRow } from "../components/ui/InsetList";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../lib/useMediaQuery";

const VERSION = "0.1.0";

/** Mobile-only destination for everything that is not a tab. On desktop the sidebar has these. */
export function MorePage() {
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);
  if (!mobile) return <Navigate to="/" replace />;

  return (
    <>
      <PageHeader title="More" />
      <div className="as-more">
        <InsetList aria-label="Destinations">
          <InsetListRow
            to="/search"
            leading={<Search size={18} aria-hidden="true" />}
            title="Search"
          />
          <InsetListRow
            to="/devices"
            leading={<MonitorSmartphone size={18} aria-hidden="true" />}
            title="Devices"
          />
          <InsetListRow
            to="/settings"
            leading={<Settings size={18} aria-hidden="true" />}
            title="Settings"
          />
        </InsetList>

        <InsetList aria-label="About">
          <InsetListRow
            title="Sync"
            trailing={
              <span className="as-status">
                <span className="as-status__dot as-status__dot--success" />
                Sync healthy
              </span>
            }
          />
          <InsetListRow
            title="Version"
            trailing={<span className="as-mono">{VERSION}</span>}
          />
        </InsetList>
      </div>
    </>
  );
}

