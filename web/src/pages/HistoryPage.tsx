import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Clock3, ExternalLink, Inbox, Link2, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader } from "../components/app/PageHeader";
import { SwipeRow } from "../components/dashboard/SwipeRow";
import { ActionMenu } from "../components/ui/ActionMenu";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { InsetList, InsetListRow } from "../components/ui/InsetList";
import { ErrorState, LoadingRows } from "../components/ui/StateViews";
import { getHistory, promoteHistory } from "../lib/api";
import {
  errorMessage,
  formatRelativeTime,
  hostname,
  normalizeHttpUrl,
} from "../lib/format";
import { haptic } from "../lib/haptics";
import { useToast } from "../lib/toast";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../lib/useMediaQuery";

export function HistoryPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);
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
      haptic("success");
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

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      notify("Link copied.", "success");
    } catch {
      notify("Could not copy the link.", "danger");
    }
  }

  if (mobile) {
    return (
      <div className="as-ephemeral">
        <PageHeader
          title="History"
          subtitle={history.data ? `${filtered.length} ${query ? "matching" : "visits"}` : undefined}
          search={
            <input
              className="as-input"
              type="search"
              aria-label="Search history"
              enterKeyHint="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search"
            />
          }
        />

        {history.isError ? (
          <ErrorState message={errorMessage(history.error)} onRetry={() => history.refetch()} />
        ) : null}

        {history.isLoading ? (
          <div className="as-ephemeral__skeleton" aria-busy="true" aria-label="Loading">
            {Array.from({ length: 8 }).map((_, index) => (
              <div className="as-ephemeral__skeleton-row" key={index}>
                <span className="as-skeleton as-ephemeral__skeleton-icon" />
                <span className="as-ephemeral__skeleton-text">
                  <span className="as-skeleton as-ephemeral__skeleton-line" />
                  <span className="as-skeleton as-ephemeral__skeleton-line as-ephemeral__skeleton-line--short" />
                </span>
              </div>
            ))}
          </div>
        ) : null}

        {!history.isLoading && !history.isError && filtered.length === 0 ? (
          <div className="as-ephemeral__empty">
            <p className="as-ephemeral__empty-title">
              {query ? "No matching history" : "No history yet"}
            </p>
            <p className="as-ephemeral__empty-text">
              {query
                ? "Try a shorter query or a device name."
                : "Turn on history in the extension options. Visits appear here without page content."}
            </p>
            {query ? (
              <Button variant="secondary" onClick={() => setQuery("")}>
                Clear search
              </Button>
            ) : null}
          </div>
        ) : null}

        {filtered.length ? (
          <InsetList aria-label="History">
            {filtered.map((event) => {
              const safeUrl = normalizeHttpUrl(event.url) ?? event.url;
              const title = event.title || hostname(event.url);
              return (
                <InsetListRow key={event.id}>
                  <SwipeRow
                    enabled
                    leftEnabled={false}
                    rightLabel="Promote to Inbox"
                    rightIcon={<Inbox size={18} />}
                    onSwipeRight={() => promote.mutate(event.id)}
                    onSwipeLeft={() => undefined}
                  >
                    <div className="as-ephemeral__row">
                      <a
                        className="as-inset__main as-ephemeral__main"
                        href={safeUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <span className="as-inset__leading" aria-hidden="true">
                          <span className="as-ephemeral__avatar">
                            {hostname(event.url).replace(/^www\./, "").charAt(0).toUpperCase()}
                          </span>
                        </span>
                        <span className="as-inset__text">
                          <span className="as-inset__title">{title}</span>
                          <span className="as-inset__subtitle">
                            {hostname(event.url)} · {event.deviceName} ·{" "}
                            <time dateTime={event.visitedAt}>
                              {formatRelativeTime(event.visitedAt)}
                            </time>
                          </span>
                        </span>
                      </a>
                      <div className="as-inset__accessory">
                        <ActionMenu
                          label={`Actions for ${title}`}
                          title={title}
                          description={hostname(event.url)}
                          items={[
                            {
                              id: "open",
                              label: "Open",
                              icon: <ExternalLink size={16} aria-hidden="true" />,
                              href: safeUrl,
                            },
                            {
                              id: "copy",
                              label: "Copy link",
                              icon: <Link2 size={16} aria-hidden="true" />,
                              onSelect: () => void copyLink(safeUrl),
                            },
                            {
                              id: "promote",
                              label: "Promote to Inbox",
                              icon: <Inbox size={16} aria-hidden="true" />,
                              onSelect: () => promote.mutate(event.id),
                            },
                          ]}
                        />
                      </div>
                    </div>
                  </SwipeRow>
                </InsetListRow>
              );
            })}
          </InsetList>
        ) : null}
      </div>
    );
  }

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
