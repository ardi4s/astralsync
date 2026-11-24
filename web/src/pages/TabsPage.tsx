import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Inbox, MonitorSmartphone, PanelsTopLeft } from "lucide-react";
import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { PageHeader } from "../components/app/PageHeader";
import { EphemeralRow } from "../components/ephemeral/EphemeralRow";
import { EphemeralEmpty, EphemeralScreen, EphemeralSkeleton } from "../components/ephemeral/EphemeralScreen";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { StatusButton } from "../components/ui/StatusButton";
import { cn } from "../lib/cn";
import { formControl } from "../components/ui/FormControl";
import { useFlash } from "../lib/useFlash";
import { FilterBar, FilterSwitch } from "../components/ui/FilterBar";
import { ActionsCell, DataCell, DataRow, DataTable, PageCell, mutedInline } from "../components/ui/DataTable";
import { InsetList } from "../components/ui/InsetList";
import { searchPill } from "../components/ui/SearchPill";
import { statusDot } from "../components/ui/StatusDot/StatusDot.styles";
import { EmptyPanel, ErrorState, LoadingRows } from "../components/ui/StateViews";
import { getTabs, promoteTab } from "../lib/api";
import { deviceChips, filterTabs } from "../lib/ephemeralFilters";
import { errorMessage, formatRelativeTime, hostname, normalizeHttpUrl } from "../lib/format";
import { haptic } from "../lib/haptics";
import { useToast } from "../lib/toast";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import { useUrlQuery } from "../lib/useUrlQuery";
import { listMain, listPage } from "./ListPage.styles";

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
      <EphemeralScreen>
        <PageHeader
          title="Open tabs"
          subtitle={
            tabs.data
              ? `${filtered.length} ${query ? "matching" : filtered.length === 1 ? "tab" : "tabs"}`
              : undefined
          }
          search={
            <input
              className={cn("as-input", formControl(), searchPill())}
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

        {tabs.isLoading ? <EphemeralSkeleton rows={6} /> : null}

        {!tabs.isLoading && !tabs.isError && filtered.length === 0 ? (
          <EphemeralEmpty
            title={query ? "No matching tabs" : "No open tabs reported"}
            text={
              query
                ? "Try a shorter query or a device name."
                : "Paired browsers send a tab snapshot while the extension is connected. Snapshots expire."
            }
          >
            {query ? (
              <Button variant="secondary" onClick={() => setQuery("")}>
                Clear search
              </Button>
            ) : null}
          </EphemeralEmpty>
        ) : null}

        {groups.map(([deviceId, group]) => (
          <InsetList key={deviceId} header={group.name} headerClassName="px-4 font-[400]">
            {group.tabs.map((tab) => (
              <EphemeralRow
                key={tab.id}
                url={tab.url}
                title={tab.title}
                active={tab.active}
                subtitle={
                  <>
                    {hostname(tab.url)} · {formatRelativeTime(tab.lastSeenAt)}
                  </>
                }
                onPromote={() => promote.mutate(tab.id)}
                onCopy={(url) => void copyLink(url)}
              />
            ))}
          </InsetList>
        ))}
      </EphemeralScreen>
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

      <div className={listPage()}>
        <section className={listMain()} aria-label="Open tabs list">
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
            <FilterSwitch checked={activeOnly} onChange={() => setParam("active", activeOnly ? "" : "1")}>
              Active only
            </FilterSwitch>
          </FilterBar>

          {tabs.isError ? (
            <ErrorState message={errorMessage(tabs.error)} onRetry={() => tabs.refetch()} />
          ) : null}

          {tabs.isLoading ? <LoadingRows rows={6} /> : null}

          {!tabs.isLoading && filtered.length === 0 ? (
            <EmptyPanel
              icon={<PanelsTopLeft size={18} />}
              title={filtering ? "No matching tabs" : "No open tabs reported"}
              description={
                filtering
                  ? "Try a shorter query, another device, or include inactive tabs."
                  : "Paired browsers send a tab snapshot while the extension is connected. Snapshots expire."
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
            <DataTable caption="Live tab snapshots by device" columns={["Tab", "Device", "Last seen"]}>
              {filtered.map((tab) => {
                const safeUrl = normalizeHttpUrl(tab.url) ?? tab.url;
                return (
                  <DataRow key={tab.id}>
                    <PageCell href={safeUrl} label={tab.title || hostname(tab.url)} host={hostname(tab.url)} />
                    <DataCell>
                      <span className={mutedInline()}>
                        <MonitorSmartphone size={14} aria-hidden="true" />
                        {tab.deviceName}
                      </span>
                    </DataCell>
                    <DataCell>
                      <span className={mutedInline()}>
                        {tab.active ? <span className={statusDot({ online: true })} /> : null}
                        {formatRelativeTime(tab.lastSeenAt)}
                      </span>
                    </DataCell>
                    <ActionsCell href={safeUrl} openLabel={`Open ${tab.title}`}>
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
