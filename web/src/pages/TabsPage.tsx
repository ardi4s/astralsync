import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Inbox, MonitorSmartphone, PanelsTopLeft, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader } from "../components/app/PageHeader";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { ErrorState, LoadingRows } from "../components/ui/StateViews";
import { getTabs, promoteTab } from "../lib/api";
import { errorMessage, formatRelativeTime, hostname, normalizeHttpUrl } from "../lib/format";
import { useToast } from "../lib/toast";

export function TabsPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [query, setQuery] = useState("");
  const tabs = useQuery({ queryKey: ["tabs"], queryFn: getTabs });

  const promote = useMutation({
    mutationFn: promoteTab,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["tabs"] }),
        queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
        queryClient.invalidateQueries({ queryKey: ["overview"] }),
      ]);
      notify("Tab promoted to Inbox.", "success");
    },
    onError: (error) => notify(errorMessage(error), "danger"),
  });

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = tabs.data?.tabs ?? [];
    if (!needle) return rows;
    return rows.filter(
      (tab) =>
        tab.title.toLowerCase().includes(needle) ||
        tab.url.toLowerCase().includes(needle) ||
        tab.deviceName.toLowerCase().includes(needle),
    );
  }, [query, tabs.data?.tabs]);

  return (
    <>
      <PageHeader
        title="Open tabs"
        description="A short-lived snapshot of tabs on paired browsers. Promote a tab to keep the link."
        actions={
          <Badge variant="warning">
            <PanelsTopLeft size={13} aria-hidden="true" /> Ephemeral
          </Badge>
        }
      />

      <div className="as-library">
        <aside className="as-folder-rail" aria-label="Open tab summary">
          <p className="as-folder-rail__title">Snapshot</p>
          <div className="as-detail-panel" style={{ padding: 16 }}>
            <p className="as-stat__label">Open now</p>
            <p className="as-stat__value" style={{ fontSize: 20 }}>
              {tabs.data ? tabs.data.tabs.length : "—"}
            </p>
            <p className="as-stat__detail">
              {tabs.data
                ? `${new Set(tabs.data.tabs.map((tab) => tab.deviceId)).size} devices reporting`
                : "Waiting for snapshot"}
            </p>
          </div>
        </aside>

        <section className="as-library__main" aria-label="Open tabs list">
          <div className="as-library-toolbar">
            <form
              className="as-library-toolbar__search"
              onSubmit={(event) => event.preventDefault()}
              role="search"
            >
              <label className="as-visually-hidden" htmlFor="tabs-search">
                Search open tabs
              </label>
              <div style={{ position: "relative" }}>
                <Search
                  size={16}
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: 12,
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "var(--color-text-muted)",
                  }}
                />
                <input
                  id="tabs-search"
                  className="as-input"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Filter open tabs"
                  style={{ paddingLeft: 36 }}
                />
              </div>
            </form>
            <span className="as-library-toolbar__meta">
              {tabs.data ? `${filtered.length} visible` : "Loading…"}
            </span>
          </div>

          {tabs.isError ? (
            <ErrorState message={errorMessage(tabs.error)} onRetry={() => tabs.refetch()} />
          ) : null}

          {tabs.isLoading ? <LoadingRows rows={6} /> : null}

          {!tabs.isLoading && filtered.length === 0 ? (
            <div className="as-empty-panel">
              <div className="as-empty">
                <span className="as-device-row__icon" aria-hidden="true">
                  <PanelsTopLeft size={18} />
                </span>
                <h2 className="as-empty__title">
                  {query ? "No matching tabs" : "No open tabs reported"}
                </h2>
                <p className="as-empty__description">
                  {query
                    ? "Try a shorter query or another device."
                    : "Paired browsers send a tab snapshot while the extension is connected. Snapshots expire."}
                </p>
                {query ? (
                  <Button variant="secondary" onClick={() => setQuery("")}>
                    Clear filter
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          {filtered.length ? (
            <div className="as-table-wrap">
              <table className="as-table as-table--stack">
                <caption>Live tab snapshots by device</caption>
                <thead>
                  <tr>
                    <th scope="col">Tab</th>
                    <th scope="col">Device</th>
                    <th scope="col">Last seen</th>
                    <th scope="col">
                      <span className="as-visually-hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((tab) => {
                    const safeUrl = normalizeHttpUrl(tab.url) ?? tab.url;
                    return (
                      <tr key={tab.id}>
                        <td>
                          <a
                            className="as-table__title"
                            href={safeUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {tab.title || hostname(tab.url)}
                          </a>
                          <span className="as-table__url">{hostname(tab.url)}</span>
                        </td>
                        <td>
                          <span className="as-inline as-muted">
                            <MonitorSmartphone size={14} aria-hidden="true" />
                            {tab.deviceName}
                          </span>
                        </td>
                        <td>
                          <span className="as-inline as-muted">
                            {tab.active ? (
                              <span className="as-status__dot as-status__dot--success" />
                            ) : null}
                            {formatRelativeTime(tab.lastSeenAt)}
                          </span>
                        </td>
                        <td>
                          <div className="as-table__actions">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => promote.mutate(tab.id)}
                              disabled={promote.isPending}
                            >
                              {promote.isPending && promote.variables === tab.id ? (
                                "Saving…"
                              ) : (
                                <>
                                  <Inbox size={14} aria-hidden="true" /> Promote
                                </>
                              )}
                            </Button>
                            <a
                              className="as-table__link-action"
                              href={safeUrl}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`Open ${tab.title}`}
                            >
                              <ArrowUpRight size={15} aria-hidden="true" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      </div>
    </>
  );
}
