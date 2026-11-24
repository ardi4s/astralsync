import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock3, Inbox } from "lucide-react";
import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { PageHeader } from "../components/app/PageHeader";
import { EphemeralRow } from "../components/ephemeral/EphemeralRow";
import { EphemeralEmpty, EphemeralScreen, EphemeralSkeleton } from "../components/ephemeral/EphemeralScreen";
import { ActionMenu } from "../components/ui/ActionMenu";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { StatusButton } from "../components/ui/StatusButton";
import { cn } from "../lib/cn";
import { formControl } from "../components/ui/FormControl";
import { useFlash } from "../lib/useFlash";
import { FilterBar } from "../components/ui/FilterBar";
import { DataCell, DataRow, DataTable, ActionsCell, PageCell, muted, time } from "../components/ui/DataTable";
import { InsetList } from "../components/ui/InsetList";
import { searchPill } from "../components/ui/SearchPill";
import { EmptyPanel, ErrorState, LoadingRows } from "../components/ui/StateViews";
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
import { listMain, listPage } from "./ListPage.styles";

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
      <EphemeralScreen>
        <PageHeader
          title="History"
          subtitle={history.data ? `${filtered.length} ${query ? "matching" : "visits"}` : undefined}
          search={
            <input
              className={cn("as-input", formControl(), searchPill())}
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

        {history.isLoading ? <EphemeralSkeleton rows={8} /> : null}

        {!history.isLoading && !history.isError && filtered.length === 0 ? (
          <EphemeralEmpty
            title={query ? "No matching history" : "No history yet"}
            text={
              query
                ? "Try a shorter query or a device name."
                : "Turn on history in the extension options. Visits appear here without page content."
            }
          >
            {query ? (
              <Button variant="secondary" onClick={() => setQuery("")}>
                Clear search
              </Button>
            ) : null}
          </EphemeralEmpty>
        ) : null}

        {filtered.length ? (
          <InsetList aria-label="History">
            {filtered.map((event) => (
              <EphemeralRow
                key={event.id}
                url={event.url}
                title={event.title}
                subtitle={
                  <>
                    {hostname(event.url)} · {event.deviceName} ·{" "}
                    <time dateTime={event.visitedAt}>{formatRelativeTime(event.visitedAt)}</time>
                  </>
                }
                onPromote={() => promote.mutate(event.id)}
                onCopy={(url) => void copyLink(url)}
              />
            ))}
          </InsetList>
        ) : null}
      </EphemeralScreen>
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

      <div className={listPage()}>
        <section className={listMain()} aria-label="History list">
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
            <EmptyPanel
              icon={<Clock3 size={18} />}
              title={filtering ? "No matching history" : "No history yet"}
              description={
                filtering
                  ? "Try a shorter query, another device, or a longer time range."
                  : "Install the extension and browse normally. Visits appear here without page content."
              }
            >
              {filtering ? (
                <Button variant="secondary" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                  Clear filters
                </Button>
              ) : null}
            </EmptyPanel>
          ) : null}

          {filtered.length ? (
            <DataTable caption="Read-only history events" columns={["Page", "Device", "Visited"]}>
              {filtered.map((event) => {
                const safeUrl = normalizeHttpUrl(event.url) ?? event.url;
                return (
                  <DataRow key={event.id}>
                    <PageCell href={safeUrl} label={event.title || hostname(event.url)} host={hostname(event.url)} />
                    <DataCell>
                      <span className={muted()}>{event.deviceName}</span>
                    </DataCell>
                    <DataCell>
                      <time className={time()} dateTime={event.visitedAt}>
                        {formatRelativeTime(event.visitedAt)}
                      </time>
                    </DataCell>
                    <ActionsCell href={safeUrl} openLabel={`Open ${event.title}`}>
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
                    </ActionsCell>
                  </DataRow>
                );
              })}
            </DataTable>
          ) : null}
        </section>
      </div>
    </>
  );
}
