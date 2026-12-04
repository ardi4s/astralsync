import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Inbox as StashIcon, MonitorSmartphone, Plus } from "lucide-react";
import { useState } from "react";
import { QuietLink } from "../components/ui/QuietLink";
import { StatLedger } from "../components/app/StatLedger";
import { StatCards } from "../components/app/StatCards";
import { FolderTiles, homeFolders } from "../components/app/FolderTiles";
import { HomeSection } from "../components/app/HomeSection";
import { StashRail } from "../components/app/StashRail";
import { TagChips } from "../components/app/TagChips";
import { PromoteButton } from "../components/ephemeral/PromoteButton";
import { button } from "../components/ui/Button";
import { PushLink } from "../components/ui/PushLink";
import { TAGS_QUERY_KEY, getBookmarks, getFolders, getOverview, getTabs, getTags, promoteHistory } from "../lib/api";
import { errorMessage, formatRelativeTime } from "../lib/format";
import { foldersWithContent } from "../lib/folderTree";
import { haptic } from "../lib/haptics";
import { keptMessage, markKept } from "../lib/markKept";
import { useToast } from "../lib/toast";
import { AddBookmarkDialog } from "../components/dashboard/AddBookmarkDialog";
import { PageHeader } from "../components/app/PageHeader";
import { SyncStatus } from "../components/app/SyncStatus";
import { Button } from "../components/ui/Button";
import { InsetList, InsetListRow } from "../components/ui/InsetList";
import { SiteAvatar } from "../components/ephemeral/SiteAvatar";
import { NavBarButton } from "../components/ui/NavBarButton";
import { iconForUrl } from "../lib/hostIcons";
import { deviceStatus, summarizeSync } from "../lib/syncStatus";
import { bookmarksNote, browsersNote, historyNote, tabsNote } from "../lib/overviewStats";
import { useHostIcons } from "../lib/useHostIcons";
import { ErrorState, LoadingRows } from "../components/ui/StateViews";
import * as styles from "./OverviewPage.styles";

const { home, wide, browserDot, browserStatus } = styles;

export function OverviewPage() {
  const [adding, setAdding] = useState(false);
  const [promoted, setPromoted] = useState<ReadonlySet<string>>(() => new Set());
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const overview = useQuery({ queryKey: ["overview"], queryFn: getOverview });

  const counts = overview.data?.counts;
  const icons = useHostIcons();

  const folders = useQuery({ queryKey: ["folders"], queryFn: getFolders });
  const stash = folders.data?.folders.find((folder) => folder.systemKind === "stash");
  const stashItems = useQuery({
    queryKey: ["bookmarks", "stash", stash?.id],
    queryFn: () => getBookmarks({ folderId: stash?.id }),
    enabled: Boolean(stash),
  });
  const shownFolders = homeFolders(foldersWithContent(folders.data?.folders ?? []));
  const tags = useQuery({ queryKey: TAGS_QUERY_KEY, queryFn: getTags });
  // Web only (the note under the Open tabs count): which browsers the tabs come from.
  const openTabs = useQuery({ queryKey: ["tabs"], queryFn: getTabs });
  const shownTags = tags.data?.tags ?? [];
  const fromBrowsers = (overview.data?.recentHistory ?? []).slice(0, 4);
  const devices = overview.data?.devices ?? [];

  const promote = useMutation({
    mutationFn: promoteHistory,
    onSuccess: async (result, id) => {
      setPromoted((current) => new Set(current).add(id));
      markKept(queryClient, result.bookmark.url);
      notify(keptMessage(result.created), "success");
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

  return (
    <>
      <PageHeader
        title="Overview"
        subtitle={
          overview.data ? (
            <SyncStatus summary={summarizeSync(overview.data.devices, overview.data.lastSyncAt)} />
          ) : undefined
        }
        actions={
          <>
            <PushLink className={button({ variant: "secondary" })} to="/bookmarks?folder=stash">
              <StashIcon size={16} aria-hidden="true" />
              Open stash
            </PushLink>
            <Button variant="primary" onClick={() => setAdding(true)}>
              <Plus size={16} aria-hidden="true" />
              Add bookmark
            </Button>
          </>
        }
        navTrailing={
          <NavBarButton
            aria-label="Add bookmark"
            icon={<Plus size={22} aria-hidden="true" />}
            onClick={() => setAdding(true)}
          />
        }
      />
      {overview.isError ? (
        <ErrorState message={errorMessage(overview.error)} onRetry={() => overview.refetch()} />
      ) : null}
      <div className={home()}>
        {/* Phone: the flat row. Web: bordered cards with one computed line each. */}
        <StatLedger
          className="web:hidden"
          stats={[
            { label: "Bookmarks", to: "/bookmarks", value: counts?.bookmarks },
            { label: "History", to: "/history", value: counts?.history },
            { label: "Open tabs", to: "/tabs", value: counts?.tabs },
            { label: "Browsers", to: "/devices", value: counts?.devices },
          ]}
        />
        <StatCards
          className={`${wide} pwa:hidden`}
          items={[
            { label: "Bookmarks", to: "/bookmarks", value: counts?.bookmarks, note: bookmarksNote(stash?.count) },
            {
              label: "History",
              to: "/history",
              value: counts?.history,
              note: historyNote(overview.data?.recentHistory[0]?.visitedAt, counts?.history),
            },
            { label: "Open tabs", to: "/tabs", value: counts?.tabs, note: tabsNote(openTabs.data?.tabs) },
            { label: "Browsers", to: "/devices", value: counts?.devices, note: browsersNote(overview.data?.devices) },
          ]}
        />

        <HomeSection
          title="Stash"
          className={wide}
          count={stash?.count}
          action={<QuietLink to={stash ? `/bookmarks?folder=${encodeURIComponent(stash.id)}` : "/bookmarks"}>See all</QuietLink>}
        >
          {stashItems.isLoading || folders.isLoading ? (
            <LoadingRows rows={1} />
          ) : (
            <StashRail bookmarks={(stashItems.data?.bookmarks ?? []).slice(0, 10)} />
          )}
        </HomeSection>

        {shownTags.length > 0 ? (
          <HomeSection title="Tags">
            <TagChips tags={shownTags} />
          </HomeSection>
        ) : null}

        {shownFolders.length > 0 ? (
          <HomeSection title="Folders" action={<QuietLink to="/bookmarks">See all</QuietLink>}>
            <FolderTiles folders={shownFolders} />
          </HomeSection>
        ) : null}

        <HomeSection title="From other browsers" action={<QuietLink to="/history">See all</QuietLink>}>
          {overview.isLoading ? (
            <LoadingRows rows={3} />
          ) : (
            <InsetList aria-label="From other browsers">
              {fromBrowsers.length ? (
                fromBrowsers.map((event) => (
                  <InsetListRow
                    key={event.id}
                    leading={<SiteAvatar url={event.url} icon={iconForUrl(icons, event.url)} />}
                    title={event.title}
                    subtitle={`${event.deviceName} · ${formatRelativeTime(event.visitedAt)}`}
                    href={event.url}
                    accessory={
                      <PromoteButton
                        name={event.title}
                        pending={promote.isPending && promote.variables === event.id}
                        done={promoted.has(event.id) || event.bookmarked}
                        onPromote={() => promote.mutate(event.id)}
                      />
                    }
                  />
                ))
              ) : (
                <InsetListRow title="No history yet" subtitle="History appears after a browser syncs." />
              )}
            </InsetList>
          )}
        </HomeSection>

        {/* Web only: the phone keeps the browser count in the stat row and Devices under More. */}
        <HomeSection title="Browsers" className="pwa:hidden" action={<QuietLink to="/devices">Manage</QuietLink>}>
          {overview.isLoading ? (
            <LoadingRows rows={2} />
          ) : (
            <InsetList aria-label="Browsers">
              {devices.length ? (
                devices.map((device) => {
                  const state = deviceStatus(device);
                  return (
                    <InsetListRow
                      key={device.id}
                      to="/devices"
                      chevron={false}
                      leading={<MonitorSmartphone size={16} aria-hidden="true" />}
                      title={device.name}
                      subtitle={`Seen ${formatRelativeTime(device.lastSeenAt)}`}
                      trailing={
                        <span className={browserStatus()}>
                          <span className={browserDot({ tone: state.tone })} aria-hidden="true" />
                          {state.label}
                        </span>
                      }
                    />
                  );
                })
              ) : (
                <InsetListRow title="No browser paired yet" subtitle="Pair one from Devices." to="/devices" />
              )}
            </InsetList>
          )}
        </HomeSection>
      </div>
      <AddBookmarkDialog open={adding} onClose={() => setAdding(false)} />
    </>
  );
}
