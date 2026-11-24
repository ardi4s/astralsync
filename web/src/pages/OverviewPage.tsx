import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Bookmark,
  Clock3,
  Inbox,
  MonitorSmartphone,
  PanelsTopLeft,
  Plus,
} from "lucide-react";
import { useState } from "react";
import { QuietLink } from "../components/ui/QuietLink";
import { StatCard } from "../components/app/StatCard";
import { cn } from "../lib/cn";
import { button } from "../components/ui/Button";
import { PushLink } from "../components/ui/PushLink";
import { getOverview } from "../lib/api";
import { errorMessage, formatNumber, formatRelativeTime, hostname } from "../lib/format";
import { AddBookmarkDialog } from "../components/dashboard/AddBookmarkDialog";
import { PageHeader } from "../components/app/PageHeader";
import { Button } from "../components/ui/Button";
import { InsetList, InsetListRow } from "../components/ui/InsetList";
import { NavBarButton } from "../components/ui/NavBarButton";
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
  home, homeStats, homeStat, homeStatValue, homeStatLabel, page, stats, grid, section,
  sectionHeader, sectionTitle, sectionDescription, stack, recentList, recentItem, recentIcon,
  recentMain, recentTitle, recentUrl, recentTime, deviceList, deviceRow, deviceMain, deviceName,
  muted, status, statusDot, timeline, timelineItem, rowTitle, rowMeta, quickPanel, quickHeader,
  quickLinks,
} = styles;

const countText = (n: number | undefined) => (typeof n === "number" ? formatNumber(n) : "—");

export function OverviewPage() {
  const [adding, setAdding] = useState(false);
  const overview = useQuery({ queryKey: ["overview"], queryFn: getOverview });

  const counts = overview.data?.counts;
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);

  if (mobile) {
    return (
      <>
        <PageHeader
          title="Overview"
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
          <section className={homeStats()} aria-label="Vault summary">
            {[
              ["Bookmarks", counts?.bookmarks],
              ["History", counts?.history],
              ["Open tabs", counts?.tabs],
              ["Devices", counts?.devices],
            ].map(([label, value]) => (
              <div className={homeStat()} key={label}>
                <p className={homeStatValue()}>
                  {typeof value === "number" ? formatNumber(value) : "—"}
                </p>
                <p className={homeStatLabel()}>{label}</p>
              </div>
            ))}
          </section>

          {overview.isLoading ? (
            <LoadingRows rows={4} />
          ) : overview.data?.recentBookmarks.length ? (
            <InsetList
              header="Recently saved"
              headerAction={
                <QuietLink to="/bookmarks">
                  See All
                </QuietLink>
              }
            >
              {overview.data.recentBookmarks.map((bookmark) => (
                <InsetListRow
                  key={bookmark.id}
                  leading={<Bookmark size={18} aria-hidden="true" />}
                  title={bookmark.title}
                  subtitle={`${hostname(bookmark.url)} · ${formatRelativeTime(bookmark.createdAt)}`}
                  href={bookmark.url}
                />
              ))}
            </InsetList>
          ) : (
            <InsetList header="Recently saved">
              <InsetListRow
                title="Nothing saved yet"
                subtitle="Add a link, promote history, or share a page."
                onClick={() => setAdding(true)}
              />
            </InsetList>
          )}

          <InsetList
            header="Paired devices"
            headerAction={
              <QuietLink to="/devices">
                See All
              </QuietLink>
            }
          >
            {overview.data?.devices.length ? (
              overview.data.devices.map((device) => (
                <InsetListRow
                  key={device.id}
                  leading={<MonitorSmartphone size={18} aria-hidden="true" />}
                  title={device.name}
                  trailing={`${device.online ? "Online" : "Offline"} · ${formatRelativeTime(device.lastSeenAt)}`}
                  to="/devices"
                />
              ))
            ) : (
              <InsetListRow
                title={overview.isLoading ? "Loading…" : "No devices paired yet"}
              />
            )}
          </InsetList>

          <InsetList
            header="Recent activity"
            headerAction={
              <QuietLink to="/history">
                See All
              </QuietLink>
            }
          >
            {overview.data?.recentHistory.length ? (
              overview.data.recentHistory.slice(0, 5).map((event) => (
                <InsetListRow
                  key={event.id}
                  leading={<Clock3 size={18} aria-hidden="true" />}
                  title={event.title}
                  subtitle={`${event.deviceName} · ${formatRelativeTime(event.visitedAt)}`}
                  to="/history"
                />
              ))
            ) : (
              <InsetListRow
                title={overview.isLoading ? "Loading…" : "No history yet"}
                subtitle={overview.isLoading ? undefined : "History appears after a browser syncs."}
              />
            )}
          </InsetList>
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
            <PushLink className={button({ variant: "secondary" })} to="/bookmarks?folder=inbox">
              <Inbox size={16} aria-hidden="true" />
              Open inbox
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
                  <h2 className={emptyTitle()}>Nothing stitched here yet</h2>
                  <p className={emptyDescription()}>
                    Save a link, promote history, or share a page from Android.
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
                  <p className={sectionDescription()}>Promotable history, never full content.</p>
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
                  <Inbox size={14} aria-hidden="true" /> Set up share shortcuts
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
