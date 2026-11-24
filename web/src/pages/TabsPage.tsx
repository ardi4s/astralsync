import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  ExternalLink,
  Inbox,
  Link2,
  MonitorSmartphone,
  PanelsTopLeft,
} from "lucide-react";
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
import { getTabs, promoteTab } from "../lib/api";
import { deviceChips, filterTabs } from "../lib/ephemeralFilters";
import { errorMessage, formatRelativeTime, hostname, normalizeHttpUrl } from "../lib/format";
import { haptic } from "../lib/haptics";
import { useToast } from "../lib/toast";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import { useUrlQuery } from "../lib/useUrlQuery";

export function TabsPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const [query, setQuery] = useUrlQuery();
  const [params, setParams] = useSearchParams();
  // Device chips and the active toggle are desktop-only; phones group by device.
  const device = mobile ? "" : (params.get("device") ?? "");
  const activeOnly = !mobile && params.get("active") === "1";

  function setParam(key: "device" | "active", value: string) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  }
  const tabs = useQuery({ queryKey: ["tabs"], queryFn: getTabs });

  const [promoted, flashPromoted] = useFlash<string>();
  const promote = useMutation({
    mutationFn: promoteTab,
    onSuccess: async (_result, id) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["tabs"] }),
        queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
        queryClient.invalidateQueries({ queryKey: ["overview"] }),
      ]);
      notify("Tab promoted to Inbox.", "success");
      flashPromoted(id);
      haptic("success");
    },
    onError: (error) => notify(errorMessage(error), "danger"),
  });

  const rows = useMemo(() => tabs.data?.tabs ?? [], [tabs.data?.tabs]);
  const devices = useMemo(() => deviceChips(rows), [rows]);
  const filtered = useMemo(
    () => filterTabs(rows, { query, device, activeOnly }),
    [rows, query, device, activeOnly],
  );
  const filtering = Boolean(query || device || activeOnly);

  const groups = useMemo(() => {
    const byDevice = new Map<string, { name: string; tabs: typeof filtered }>();
    for (const tab of filtered) {
      const group = byDevice.get(tab.deviceId) ?? { name: tab.deviceName, tabs: [] };
      group.tabs.push(tab);
      byDevice.set(tab.deviceId, group);
    }
    return [...byDevice.entries()];
  }, [filtered]);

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
          title="Open tabs"
          subtitle={
            tabs.data
              ? `${filtered.length} ${query ? "matching" : filtered.length === 1 ? "tab" : "tabs"}`
              : undefined
          }
          search={
            <input
              className="as-input"
              type="search"
              aria-label="Search open tabs"
              enterKeyHint="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search"
            />
          }
        />

        {tabs.isError ? (
          <ErrorState message={errorMessage(tabs.error)} onRetry={() => tabs.refetch()} />
        ) : null}

        {tabs.isLoading ? (
          <div className="as-ephemeral__skeleton" aria-busy="true" aria-label="Loading">
            {Array.from({ length: 6 }).map((_, index) => (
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

        {!tabs.isLoading && !tabs.isError && filtered.length === 0 ? (
          <div className="as-ephemeral__empty">
            <p className="as-ephemeral__empty-title">
              {query ? "No matching tabs" : "No open tabs reported"}
            </p>
            <p className="as-ephemeral__empty-text">
              {query
                ? "Try a shorter query or a device name."
                : "Paired browsers send a tab snapshot while the extension is connected. Snapshots expire."}
            </p>
            {query ? (
              <Button variant="secondary" onClick={() => setQuery("")}>
                Clear search
              </Button>
            ) : null}
          </div>
        ) : null}

        {groups.map(([deviceId, group]) => (
          <InsetList key={deviceId} header={group.name}>
            {group.tabs.map((tab) => {
              const safeUrl = normalizeHttpUrl(tab.url) ?? tab.url;
              const title = tab.title || hostname(tab.url);
              return (
                <InsetListRow key={tab.id}>
                  <SwipeRow
                    enabled
                    grouped
                    rightColor="green"
                    leftEnabled={false}
                    rightLabel="Promote to Inbox"
                    rightIcon={<Inbox size={18} />}
                    onSwipeRight={() => promote.mutate(tab.id)}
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
                            {hostname(tab.url).replace(/^www\./, "").charAt(0).toUpperCase()}
                          </span>
                        </span>
                        <span className="as-inset__text">
                          <span className="as-inset__title">{title}</span>
                          <span className="as-inset__subtitle">
                            {tab.active ? (
                              <>
                                <span className="as-status__dot as-status__dot--success" />{" "}
                                Active ·{" "}
                              </>
                            ) : null}
                            {hostname(tab.url)} · {formatRelativeTime(tab.lastSeenAt)}
                          </span>
                        </span>
                      </a>
                      <div className="as-inset__accessory">
                        <ActionMenu
                          label={`Actions for ${title}`}
                          title={title}
                          description={hostname(tab.url)}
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
                              onSelect: () => promote.mutate(tab.id),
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
        ))}
      </div>
    );
  }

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

      <div className="as-library as-library--full">
        <section className="as-library__main" aria-label="Open tabs list">
          <FilterBar
            label="Devices"
            value={device}
            onChange={(id) => setParam("device", id)}
            chips={[
              { id: "", label: "All devices", count: tabs.data ? rows.length : undefined },
              ...devices.map((chip) => ({ id: chip.id, label: chip.name, count: chip.count })),
            ]}
            meta={tabs.data ? `${filtered.length} visible` : "Loading…"}
          >
            <label className="as-switch-field as-filter-bar__switch">
              <input
                type="checkbox"
                role="switch"
                className="as-switch"
                checked={activeOnly}
                onChange={() => setParam("active", activeOnly ? "" : "1")}
              />
              Active only
            </label>
          </FilterBar>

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
                  {filtering ? "No matching tabs" : "No open tabs reported"}
                </h2>
                <p className="as-empty__description">
                  {filtering
                    ? "Try a shorter query, another device, or include inactive tabs."
                    : "Paired browsers send a tab snapshot while the extension is connected. Snapshots expire."}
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
                            <StatusButton
                              variant="secondary"
                              size="sm"
                              onClick={() => promote.mutate(tab.id)}
                              disabled={promote.isPending && promote.variables !== tab.id}
                              status={
                                promoted === tab.id
                                  ? "success"
                                  : promote.isPending && promote.variables === tab.id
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
