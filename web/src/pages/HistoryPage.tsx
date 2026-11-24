import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Clock3, ExternalLink, Inbox, Link2 } from "lucide-react";
import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { PageHeader } from "../components/app/PageHeader";
import { SwipeRow } from "../components/dashboard/SwipeRow";
import { ActionMenu } from "../components/ui/ActionMenu";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { StatusButton } from "../components/ui/StatusButton";
import { useFlash } from "../lib/useFlash";
import { FilterBar } from "../components/ui/FilterBar";
import { InsetList, InsetListRow } from "../components/ui/InsetList";
import { ErrorState, LoadingRows } from "../components/ui/StateViews";
import { getHistory, promoteHistory } from "../lib/api";
import {
  TIME_RANGE_LABELS,
  deviceChips,
  filterHistory,
  parseTimeRange,
  type TimeRange,
} from "../lib/ephemeralFilters";
import {
  errorMessage,
  formatRelativeTime,
  hostname,
  normalizeHttpUrl,
} from "../lib/format";
import { haptic } from "../lib/haptics";
import { useToast } from "../lib/toast";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import { useUrlQuery } from "../lib/useUrlQuery";

export function HistoryPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const [query, setQuery] = useUrlQuery();
  const [params, setParams] = useSearchParams();
  // Device and time window only exist on desktop; phones keep the plain list.
  const device = mobile ? "" : (params.get("device") ?? "");
  const range: TimeRange = mobile ? "all" : parseTimeRange(params.get("range"));

  function setParam(key: "device" | "range", value: string) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value && value !== "all") next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  }
  const history = useQuery({ queryKey: ["history"], queryFn: getHistory });

  const [promoted, flashPromoted] = useFlash<string>();
  const promote = useMutation({
    mutationFn: promoteHistory,
    onSuccess: async (_result, id) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["history"] }),
        queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
        queryClient.invalidateQueries({ queryKey: ["overview"] }),
      ]);
      notify("Promoted to Inbox.", "success");
      flashPromoted(id);
      haptic("success");
    },
    onError: (error) => notify(errorMessage(error), "danger"),
  });

  const events = useMemo(() => history.data?.events ?? [], [history.data?.events]);
  const devices = useMemo(() => deviceChips(events), [events]);
  const filtered = useMemo(
    () => filterHistory(events, { query, device, range }),
    [events, query, device, range],
  );
  const filtering = Boolean(query || device || range !== "all");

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
                    grouped
                    rightColor="green"
                    leftEnabled={false}
                    rightLabel="Promote to Inbox"
                    rightIcon={<Inbox size={18} />}
                    onSwipeRight={() => promote.mutate(event.id)}
                    onSwipeLeft={() => undefined}
                  >
                    <div className="as-ephemeral__row" data-appear="">
                      <a
                        className="as-inset__main as-ephemeral__main pwa:[-webkit-tap-highlight-color:transparent] pwa:[transition:background-color_160ms_var(--ease-out)]"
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

      <div className="as-library as-library--full">
        <section className="as-library__main" aria-label="History list">
          <FilterBar
            label="Devices"
            value={device}
            onChange={(id) => setParam("device", id)}
            chips={[
              { id: "", label: "All devices", count: history.data ? events.length : undefined },
              ...devices.map((chip) => ({ id: chip.id, label: chip.name, count: chip.count })),
            ]}
            meta={history.data ? `${filtered.length} visible` : "Loading…"}
          >
            <ActionMenu
              label={`Time range: ${TIME_RANGE_LABELS[range]}`}
              title="Time range"
              trigger={{ kind: "dropdown", text: TIME_RANGE_LABELS[range] }}
              items={(Object.keys(TIME_RANGE_LABELS) as TimeRange[]).map((key) => ({
                id: key,
                label: TIME_RANGE_LABELS[key],
                checked: range === key,
                onSelect: () => setParam("range", key),
              }))}
            />
          </FilterBar>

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
                  {filtering ? "No matching history" : "No history yet"}
                </h2>
                <p className="as-empty__description">
                  {filtering
                    ? "Try a shorter query, another device, or a longer time range."
                    : "Install the extension and browse normally. Visits appear here without page content."}
                </p>
                {filtering ? (
                  <Button variant="secondary" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                    Clear filters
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
                            <StatusButton
                              variant="secondary"
                              size="sm"
                              onClick={() => promote.mutate(event.id)}
                              disabled={promote.isPending && promote.variables !== event.id}
                              status={
                                promoted === event.id
                                  ? "success"
                                  : promote.isPending && promote.variables === event.id
                                    ? "pending"
                                    : "idle"
                              }
                              pendingLabel="Promoting"
                              successLabel="Promoted"
                            >
                              <Inbox size={14} aria-hidden="true" /> Promote
                            </StatusButton>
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
