import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Clock3, Inbox, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader } from "../components/app/PageHeader";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { ErrorState, LoadingRows } from "../components/ui/StateViews";
import { getHistory, promoteHistory } from "../lib/api";
import {
  errorMessage,
  formatRelativeTime,
  hostname,
  normalizeHttpUrl,
} from "../lib/format";
import { useToast } from "../lib/toast";

export function HistoryPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [query, setQuery] = useState("");
  const history = useQuery({ queryKey: ["history"], queryFn: getHistory });

  const promote = useMutation({
    mutationFn: promoteHistory,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["history"] }),
        queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
        queryClient.invalidateQueries({ queryKey: ["overview"] }),
      ]);
      notify("Promoted to Inbox.", "success");
    },
    onError: (error) => notify(errorMessage(error), "danger"),
  });

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const events = history.data?.events ?? [];
    if (!needle) return events;
    return events.filter(
      (event) =>
        event.title.toLowerCase().includes(needle) ||
        event.url.toLowerCase().includes(needle) ||
        event.deviceName.toLowerCase().includes(needle),
    );
  }, [history.data?.events, query]);

  return (
    <>
      <PageHeader
        title="History"
        description="Read-only visits from paired browsers. Promote only what deserves a permanent place."
        actions={
          <Badge variant="success">
            <Clock3 size={13} aria-hidden="true" /> Ephemeral
          </Badge>
        }
      />

      <div className="as-library">
        <aside className="as-folder-rail" aria-label="History summary">
          <p className="as-folder-rail__title">Window</p>
          <div className="as-detail-panel" style={{ padding: 16 }}>
            <p className="as-stat__label">This view</p>
            <p className="as-stat__value" style={{ fontSize: 20 }}>
              {history.data ? filtered.length : "—"}
            </p>
            <p className="as-stat__detail">
              {query ? "Matching events" : "Recent events retained by the server"}
            </p>
          </div>
        </aside>

        <section className="as-library__main" aria-label="History list">
          <div className="as-library-toolbar">
            <form
              className="as-library-toolbar__search"
              onSubmit={(event) => event.preventDefault()}
              role="search"
            >
              <label className="as-visually-hidden" htmlFor="history-search">
                Search history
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
                  id="history-search"
                  className="as-input"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Filter by title, URL, or device"
                  style={{ paddingLeft: 36 }}
                />
              </div>
            </form>
            <span className="as-library-toolbar__meta">
              {history.data ? `${filtered.length} visible` : "Loading…"}
            </span>
          </div>

          {history.isError ? (
            <ErrorState message={errorMessage(history.error)} onRetry={() => history.refetch()} />
          ) : null}

          {history.isLoading ? <LoadingRows rows={8} /> : null}

          {!history.isLoading && filtered.length === 0 ? (
            <div className="as-empty-panel">
              <div className="as-empty">
                <span className="as-device-row__icon" aria-hidden="true">
                  <Clock3 size={18} />
                </span>
                <h2 className="as-empty__title">
                  {query ? "No matching history" : "No history yet"}
                </h2>
                <p className="as-empty__description">
                  {query
                    ? "Try a shorter query or search for the device name."
                    : "Install the extension and browse normally. Visits appear here without page content."}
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
                <caption>Read-only history events</caption>
                <thead>
                  <tr>
                    <th scope="col">Page</th>
                    <th scope="col">Device</th>
                    <th scope="col">Visited</th>
                    <th scope="col">
                      <span className="as-visually-hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((event) => {
                    const safeUrl = normalizeHttpUrl(event.url) ?? event.url;
                    return (
                      <tr key={event.id}>
                        <td>
                          <a
                            className="as-table__title"
                            href={safeUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {event.title || hostname(event.url)}
                          </a>
                          <span className="as-table__url">{hostname(event.url)}</span>
                        </td>
                        <td>
                          <span className="as-muted">{event.deviceName}</span>
                        </td>
                        <td>
                          <time className="as-muted" dateTime={event.visitedAt}>
                            {formatRelativeTime(event.visitedAt)}
                          </time>
                        </td>
                        <td>
                          <div className="as-table__actions">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => promote.mutate(event.id)}
                              disabled={promote.isPending}
                            >
                              {promote.isPending && promote.variables === event.id ? (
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
                              aria-label={`Open ${event.title}`}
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
