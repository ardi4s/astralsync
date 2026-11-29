import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookmarkPlus, Clock3 } from "lucide-react";
import { Fragment, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { BrowserChips } from "../components/app/BrowserChips";
import { PageHeader } from "../components/app/PageHeader";
import { GroupHeading } from "../components/ephemeral/GroupHeading";
import { FlipGroup } from "../components/ui/FlipGroup";
import { EphemeralRow } from "../components/ephemeral/EphemeralRow";
import {
  EphemeralEmpty,
  EphemeralScreen,
  EphemeralSkeleton,
} from "../components/ephemeral/EphemeralScreen";
import { ActionMenu } from "../components/ui/ActionMenu";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { StatusButton } from "../components/ui/StatusButton";
import { iconForUrl } from "../lib/hostIcons";
import { useFlash } from "../lib/useFlash";
import { useHostIcons } from "../lib/useHostIcons";
import { FilterBar } from "../components/ui/FilterBar";
import {
  DataCell,
  DataGroupRow,
  DataRow,
  DataTable,
  ActionsCell,
  PageCell,
  muted,
  time,
} from "../components/ui/DataTable";
import { InsetList } from "../components/ui/InsetList";
import {
  EmptyPanel,
  ErrorState,
  LoadingRows,
} from "../components/ui/StateViews";
import { getHistory, getSettings, promoteHistory } from "../lib/api";
import { historyNote } from "../lib/historyNote";
import { retentionLabel } from "../lib/historyRetention";
import {
  TIME_RANGE_LABELS,
  deviceChips,
  filterHistory,
  parseTimeRange,
  type TimeRange,
} from "../lib/ephemeralFilters";
import {
  errorMessage,
  formatClock,
  formatRelativeTime,
  hostname,
  normalizeHttpUrl,
} from "../lib/format";
import { groupByDay } from "../lib/dayGroups";
import { haptic } from "../lib/haptics";
import { keptMessage, markKept } from "../lib/markKept";
import { useToast } from "../lib/toast";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import { useUrlQuery } from "../lib/useUrlQuery";
import { footnote, listMain, listPage } from "./ListPage.styles";
import { QuietLink } from "../components/ui/QuietLink";

export function HistoryPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const [query] = useUrlQuery();
  const [params, setParams] = useSearchParams();
  // The browser chip works on both layouts; the time window only exists on desktop.
  const device = params.get("device") ?? "";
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
  const settings = useQuery({ queryKey: ["settings"], queryFn: getSettings });

  const icons = useHostIcons();
  const [promoted, flashPromoted] = useFlash<string>();
  const promote = useMutation({
    mutationFn: promoteHistory,
    onSuccess: async (result, id) => {
      markKept(queryClient, result.bookmark.url);
      notify(keptMessage(result.created), "success");
      flashPromoted(id);
      haptic("success");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["history"] }),
        queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
        queryClient.invalidateQueries({ queryKey: ["folders"] }),
        queryClient.invalidateQueries({ queryKey: ["overview"] }),
      ]);
    },
    onError: (error) => notify(errorMessage(error), "danger"),
  });

  const events = useMemo(
    () => history.data?.events ?? [],
    [history.data?.events],
  );
  const devices = useMemo(() => deviceChips(events), [events]);
  const filtered = useMemo(
    () => filterHistory(events, { query, device, range }),
    [events, query, device, range],
  );
  const filtering = Boolean(query || device || range !== "all");

  const kept = settings.data
    ? `Visits are kept for ${retentionLabel(settings.data.historyRetentionDays)}.`
    : "";
  const shown = [historyNote(events.length, history.data?.total), kept]
    .filter(Boolean)
    .join(" ");
  const footnoteText = shown ? (
    <p className={footnote()}>
      {shown} <QuietLink to="/settings">Change in Settings</QuietLink>
    </p>
  ) : null;

  const days = useMemo(
    () => groupByDay(filtered, (event) => event.visitedAt),
    [filtered],
  );

  if (mobile) {
    return (
      <EphemeralScreen>
        <PageHeader
          title="History"
          subtitle={
            history.data
              ? `${filtered.length} ${query ? "matching" : "visits"}`
              : undefined
          }
          search={
            <BrowserChips
              browsers={devices}
              value={device}
              onChange={(id) => setParam("device", id)}
              total={events.length}
            />
          }
        />

        {history.isError ? (
          <ErrorState
            message={errorMessage(history.error)}
            onRetry={() => history.refetch()}
          />
        ) : null}

        {history.isLoading ? <EphemeralSkeleton rows={8} /> : null}

        {!history.isLoading && !history.isError && filtered.length === 0 ? (
          <EphemeralEmpty
            title={query || device ? "No matching history" : "No history yet"}
            text={
              query || device
                ? "Try a shorter query or another browser."
                : "Turn on history in the extension options. Visits appear here without page content."
            }
          >
            {query || device ? (
              <Button
                variant="secondary"
                onClick={() =>
                  setParams(new URLSearchParams(), { replace: true })
                }
              >
                Clear filters
              </Button>
            ) : null}
          </EphemeralEmpty>
        ) : null}

        <FlipGroup ids={filtered.map((event) => event.id)}>
        {days.map((day) => (
          <section key={day.key} aria-label={day.label}>
            <GroupHeading>{day.label}</GroupHeading>
            <InsetList aria-label={`History, ${day.label}`}>
              {day.items.map((event) => (
                <EphemeralRow
                  key={event.id}
                  flipId={event.id}
                  url={event.url}
                  icon={iconForUrl(icons, event.url)}
                  title={event.title}
                  subtitle={
                    <>
                      {event.deviceName} ·{" "}
                      <time dateTime={event.visitedAt}>
                        {formatClock(event.visitedAt)}
                      </time>
                    </>
                  }
                  pending={promote.isPending && promote.variables === event.id}
                  done={promoted === event.id || event.bookmarked}
                  onPromote={() => promote.mutate(event.id)}
                />
              ))}
            </InsetList>
          </section>
        ))}
        </FlipGroup>

        {footnoteText}
      </EphemeralScreen>
    );
  }

  return (
    <>
      <PageHeader
        title="History"
        description="Read-only visits from paired browsers. Use Keep to save a page to Stash as a bookmark."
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
              {
                id: "",
                label: "All devices",
                count: history.data ? events.length : undefined,
              },
              ...devices.map((chip) => ({
                id: chip.id,
                label: chip.name,
                count: chip.count,
              })),
            ]}
            meta={history.data ? `${filtered.length} visible` : "Loading…"}
          >
            <ActionMenu
              label={`Time range: ${TIME_RANGE_LABELS[range]}`}
              title="Time range"
              trigger={{ kind: "dropdown", text: TIME_RANGE_LABELS[range] }}
              items={(Object.keys(TIME_RANGE_LABELS) as TimeRange[]).map(
                (key) => ({
                  id: key,
                  label: TIME_RANGE_LABELS[key],
                  checked: range === key,
                  onSelect: () => setParam("range", key),
                }),
              )}
            />
          </FilterBar>

          {history.isError ? (
            <ErrorState
              message={errorMessage(history.error)}
              onRetry={() => history.refetch()}
            />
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
                <Button
                  variant="secondary"
                  onClick={() =>
                    setParams(new URLSearchParams(), { replace: true })
                  }
                >
                  Clear filters
                </Button>
              ) : null}
            </EmptyPanel>
          ) : null}

          {filtered.length ? (
            <DataTable
              flipIds={filtered.map((event) => event.id)}
              caption="Read-only history events"
              columns={["Page", "Device", "Visited"]}
            >
              {days.map((day) => (
                <Fragment key={day.key}>
                  <DataGroupRow label={day.label} span={4} />
                  {day.items.map((event) => {
                    const safeUrl = normalizeHttpUrl(event.url) ?? event.url;
                    return (
                      <DataRow key={event.id} flipId={event.id}>
                        <PageCell
                          href={safeUrl}
                          label={event.title || hostname(event.url)}
                          host={hostname(event.url)}
                        />
                        <DataCell>
                          <span className={muted()}>{event.deviceName}</span>
                        </DataCell>
                        <DataCell>
                          <time className={time()} dateTime={event.visitedAt}>
                            {formatRelativeTime(event.visitedAt)}
                          </time>
                        </DataCell>
                        <ActionsCell
                          href={safeUrl}
                          openLabel={`Open ${event.title}`}
                        >
                          <StatusButton
                            variant="secondary"
                            size="sm"
                            onClick={() => promote.mutate(event.id)}
                            status={
                              promoted === event.id || event.bookmarked
                                ? "success"
                                : promote.isPending &&
                                    promote.variables === event.id
                                  ? "pending"
                                  : "idle"
                            }
                            pendingLabel="Keeping"
                            successLabel="Kept"
                          >
                            <BookmarkPlus size={14} aria-hidden="true" /> Keep
                          </StatusButton>
                        </ActionsCell>
                      </DataRow>
                    );
                  })}
                </Fragment>
              ))}
            </DataTable>
          ) : null}

          {footnoteText}
        </section>
      </div>
    </>
  );
}
