import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Bookmark,
  Clock3,
  Inbox as StashIcon,
  MonitorSmartphone,
  PanelsTopLeft,
  Plus,
} from "lucide-react";
import { useState } from "react";
import { QuietLink } from "../components/ui/QuietLink";
import { StatCard } from "../components/app/StatCard";
import { StatLedger } from "../components/app/StatLedger";
import { FolderTiles, homeFolders } from "../components/app/FolderTiles";
import { HomeSection } from "../components/app/HomeSection";
import { StashRail } from "../components/app/StashRail";
import { TagChips } from "../components/app/TagChips";
import { SyncStatus } from "../components/app/SyncStatus";
import { PromoteButton } from "../components/ephemeral/PromoteButton";
import { cn } from "../lib/cn";
import { button } from "../components/ui/Button";
import { PushLink } from "../components/ui/PushLink";
import { TAGS_QUERY_KEY, getBookmarks, getFolders, getOverview, getTags, promoteHistory } from "../lib/api";
import { errorMessage, formatNumber, formatRelativeTime, hostname } from "../lib/format";
import { foldersWithContent } from "../lib/folderTree";
import { haptic } from "../lib/haptics";
import { summarizeSync } from "../lib/syncStatus";
import { keptMessage, markKept } from "../lib/markKept";
import { useToast } from "../lib/toast";
import { AddBookmarkDialog } from "../components/dashboard/AddBookmarkDialog";
import { PageHeader } from "../components/app/PageHeader";
import { Button } from "../components/ui/Button";
import { InsetList, InsetListRow } from "../components/ui/InsetList";
import { SiteAvatar } from "../components/ephemeral/SiteAvatar";
import { NavBarButton } from "../components/ui/NavBarButton";
import { iconForUrl } from "../lib/hostIcons";
import { useHostIcons } from "../lib/useHostIcons";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import { ErrorState, LoadingRows } from "../components/ui/StateViews";
import {
  emptyBody,
  emptyDescription,
  emptyPanel,
  emptyTitle,
} from "../components/ui/StateViews/StateViews.styles";
import * as styles from "./OverviewPage.styles";

const {
  home, page, stats, grid, section,
  sectionHeader, sectionTitle, sectionDescription, stack, recentList, recentItem, recentIcon,
  recentMain, recentTitle, recentUrl, recentTime, deviceList, deviceRow, deviceMain, deviceName,
  muted, status, statusDot, timeline, timelineItem, rowTitle, rowMeta, quickPanel, quickHeader,
  quickLinks,
} = styles;

const countText = (n: number | undefined) => (typeof n === "number" ? formatNumber(n) : "—");

export function OverviewPage() {
  const [adding, setAdding] = useState(false);
  const [promoted, setPromoted] = useState<ReadonlySet<string>>(() => new Set());
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const overview = useQuery({ queryKey: ["overview"], queryFn: getOverview });

  const counts = overview.data?.counts;
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const icons = useHostIcons(mobile);

  // Phone Home only: the Stash rail and folder tiles. Desktop does not read them.
  const folders = useQuery({ queryKey: ["folders"], queryFn: getFolders, enabled: mobile });
  const stash = folders.data?.folders.find((folder) => folder.systemKind === "stash");
  const stashItems = useQuery({
    queryKey: ["bookmarks", "stash", stash?.id],
    queryFn: () => getBookmarks({ folderId: stash?.id }),
    enabled: mobile && Boolean(stash),
  });
  const shownFolders = homeFolders(foldersWithContent(folders.data?.folders ?? []));
  const tags = useQuery({ queryKey: TAGS_QUERY_KEY, queryFn: getTags, enabled: mobile });
  const shownTags = tags.data?.tags ?? [];
  const fromBrowsers = (overview.data?.recentHistory ?? []).slice(0, 4);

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

  if (mobile) {
    return (
      <>
        <PageHeader
          title="Vault"
          subtitle={
            overview.data ? (
              <SyncStatus summary={summarizeSync(overview.data.devices, overview.data.lastSyncAt)} />
            ) : undefined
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
          <StatLedger
            stats={[
              { label: "Bookmarks", to: "/bookmarks", value: counts?.bookmarks },
              { label: "History", to: "/history", value: counts?.history },
              { label: "Open tabs", to: "/tabs", value: counts?.tabs },
              { label: "Browsers", to: "/devices", value: counts?.devices },
            ]}
          />

          <HomeSection
            title="Stash"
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
        </div>
        <AddBookmarkDialog open={adding} onClose={() => setAdding(false)} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Overview"
        description="Your curated bookmarks, recent history, and open tabs across paired browsers."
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
      />

      {overview.isError ? (
        <ErrorState message={errorMessage(overview.error)} onRetry={() => overview.refetch()} />
      ) : null}

      <div className={page()}>
        <section className={stats()} aria-label="Vault summary">
          <StatCard label="Bookmarks" value={countText(counts?.bookmarks)} detail="Curated and synced" />
          <StatCard label="History events" value={countText(counts?.history)} detail="Read-only, searchable" />
          <StatCard label="Open tabs" value={countText(counts?.tabs)} detail="Ephemeral snapshots" />
          <StatCard label="Devices" value={countText(counts?.devices)} detail="Paired browsers" />
        </section>

        <div className={grid()}>
          <section className={section()}>
            <div className={sectionHeader()}>
              <div>
                <h2 className={sectionTitle()}>Recently saved</h2>
                <p className={sectionDescription()}>Latest bookmarks across every folder.</p>
              </div>
              <QuietLink to="/bookmarks">
                View all <ArrowUpRight size={14} aria-hidden="true" />
              </QuietLink>
            </div>

            {overview.isLoading ? (
              <LoadingRows rows={5} />
            ) : overview.data?.recentBookmarks.length ? (
              <div className={recentList()}>
                {overview.data.recentBookmarks.map((bookmark) => (
                  <a
                    className={recentItem()}
                    href={bookmark.url}
                    target="_blank"
                    rel="noreferrer"
                    key={bookmark.id}
                  >
                    <Bookmark className={recentIcon()} size={16} aria-hidden="true" />
                    <span className={recentMain()}>
                      <span className={recentTitle()}>{bookmark.title}</span>
                      <span className={recentUrl()}>{hostname(bookmark.url)}</span>
                    </span>
                    <span className={recentTime()}>
                      {formatRelativeTime(bookmark.createdAt)}
                    </span>
                  </a>
                ))}
              </div>
            ) : (
              <div className={emptyPanel()}>
                <div className={emptyBody()}>
                  <h2 className={emptyTitle()}>No bookmarks yet</h2>
                  <p className={emptyDescription()}>
                    Add a link, keep an item from History or Open tabs, or share a page from Android. New links go to Stash.
                  </p>
                  <Button variant="primary" onClick={() => setAdding(true)}>
                    <Plus size={16} aria-hidden="true" />
                    Add bookmark
                  </Button>
                </div>
              </div>
            )}
          </section>

          <aside className={stack()}>
            <section className={section()}>
              <div className={sectionHeader()}>
                <div>
                  <h2 className={sectionTitle()}>Paired devices</h2>
                  <p className={sectionDescription()}>Last heartbeat per browser.</p>
                </div>
                <QuietLink to="/devices">
                  Manage
                </QuietLink>
              </div>

              <div className={deviceList()}>
                {overview.data?.devices.map((device) => (
                  <div className={deviceRow()} key={device.id}>
                    <span className={deviceMain()}>
                      <MonitorSmartphone
                        size={16}
                        className={muted()}
                        aria-hidden="true"
                      />
                      <span className={deviceName()}>{device.name}</span>
                    </span>
                    <span
                      className={status()}
                      title={device.online ? "Online" : "Offline"}
                    >
                      <span className={statusDot({ online: device.online })} />
                      {formatRelativeTime(device.lastSeenAt)}
                    </span>
                  </div>
                ))}
                {!overview.data?.devices.length && !overview.isLoading ? (
                  <p className={cn(muted(), "py-4")}>
                    No devices paired yet.
                  </p>
                ) : null}
              </div>
            </section>

            <section className={section()}>
              <div className={sectionHeader()}>
                <div>
                  <h2 className={sectionTitle()}>Recent activity</h2>
                  <p className={sectionDescription()}>History you can keep, never full content.</p>
                </div>
              </div>

              <div className={timeline()}>
                {overview.data?.recentHistory.slice(0, 5).map((event) => (
                  <div className={timelineItem()} key={event.id}>
                    <span className={rowTitle()}>{event.title}</span>
                    <span className={rowMeta()}>
                      {event.deviceName} · {formatRelativeTime(event.visitedAt)}
                    </span>
                  </div>
                ))}
                {!overview.data?.recentHistory.length && !overview.isLoading ? (
                  <p className={muted()}>History appears after a browser syncs.</p>
                ) : null}
              </div>
            </section>

            <section className={quickPanel()}>
              <div className={quickHeader()}>
                <span className={sectionTitle()}>Quick actions</span>
                <PanelsTopLeft size={16} className={muted()} aria-hidden="true" />
              </div>
              <div className={quickLinks()}>
                <QuietLink to="/tabs">
                  <PanelsTopLeft size={14} aria-hidden="true" /> Review open tabs
                </QuietLink>
                <QuietLink to="/history">
                  <Clock3 size={14} aria-hidden="true" /> Search history
                </QuietLink>
                <QuietLink to="/settings">
                  <StashIcon size={14} aria-hidden="true" /> Set up share shortcuts
                </QuietLink>
              </div>
            </section>
          </aside>
        </div>
      </div>

      <AddBookmarkDialog open={adding} onClose={() => setAdding(false)} />
    </>
  );
}
