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
import { PushLink } from "../components/ui/PushLink";
import { getOverview } from "../lib/api";
import { errorMessage, formatNumber, formatRelativeTime, hostname } from "../lib/format";
import { AddBookmarkDialog } from "../components/dashboard/AddBookmarkDialog";
import { PageHeader } from "../components/app/PageHeader";
import { RollingNumber } from "../components/ui/RollingNumber";
import { Button } from "../components/ui/Button";
import { InsetList, InsetListRow } from "../components/ui/InsetList";
import { NavBarButton } from "../components/ui/NavBarButton";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import { ErrorState, LoadingRows } from "../components/ui/StateViews";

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
        <div className="as-home">
          <section className="as-home__stats" aria-label="Vault summary">
            {[
              ["Bookmarks", counts?.bookmarks],
              ["History", counts?.history],
              ["Open tabs", counts?.tabs],
              ["Devices", counts?.devices],
            ].map(([label, value]) => (
              <div className="as-home__stat" key={label}>
                <p className="as-home__stat-value">
                  {typeof value === "number" ? formatNumber(value) : "—"}
                </p>
                <p className="as-home__stat-label">{label}</p>
              </div>
            ))}
          </section>

          {overview.isLoading ? (
            <LoadingRows rows={4} />
          ) : overview.data?.recentBookmarks.length ? (
            <InsetList
              header="Recently saved"
              headerAction={
                <PushLink className="as-link as-link--quiet" to="/bookmarks">
                  See All
                </PushLink>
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
              <PushLink className="as-link as-link--quiet" to="/devices">
                See All
              </PushLink>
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
              <PushLink className="as-link as-link--quiet" to="/history">
                See All
              </PushLink>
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
            <PushLink className="as-button as-button--secondary" to="/bookmarks?folder=inbox">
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

      <div className="as-overview">
        <section className="as-stats" aria-label="Vault summary">
          <div className="as-stat" data-appear="">
            <p className="as-stat__label">Bookmarks</p>
            <p className="as-stat__value"><RollingNumber value={counts ? formatNumber(counts.bookmarks) : "—"} className="[--roll-line:32px]" /></p>
            <p className="as-stat__detail">Curated and synced</p>
          </div>
          <div className="as-stat" data-appear="">
            <p className="as-stat__label">History events</p>
            <p className="as-stat__value"><RollingNumber value={counts ? formatNumber(counts.history) : "—"} className="[--roll-line:32px]" /></p>
            <p className="as-stat__detail">Read-only, searchable</p>
          </div>
          <div className="as-stat" data-appear="">
            <p className="as-stat__label">Open tabs</p>
            <p className="as-stat__value"><RollingNumber value={counts ? formatNumber(counts.tabs) : "—"} className="[--roll-line:32px]" /></p>
            <p className="as-stat__detail">Ephemeral snapshots</p>
          </div>
          <div className="as-stat" data-appear="">
            <p className="as-stat__label">Devices</p>
            <p className="as-stat__value"><RollingNumber value={counts ? formatNumber(counts.devices) : "—"} className="[--roll-line:32px]" /></p>
            <p className="as-stat__detail">Paired browsers</p>
          </div>
        </section>

        <div className="as-overview__grid">
          <section className="as-section">
            <div className="as-section__header">
              <div>
                <h2 className="as-section__title">Recently saved</h2>
                <p className="as-section__description">Latest bookmarks across every folder.</p>
              </div>
              <PushLink className="as-link as-link--quiet" to="/bookmarks">
                View all <ArrowUpRight size={14} aria-hidden="true" />
              </PushLink>
            </div>

            {overview.isLoading ? (
              <LoadingRows rows={5} />
            ) : overview.data?.recentBookmarks.length ? (
              <div className="as-recent-list">
                {overview.data.recentBookmarks.map((bookmark) => (
                  <a
                    className="as-recent-item"
                    href={bookmark.url}
                    target="_blank"
                    rel="noreferrer"
                    key={bookmark.id}
                  >
                    <Bookmark className="as-recent-item__icon" size={16} aria-hidden="true" />
                    <span className="as-recent-item__main">
                      <span className="as-recent-item__title">{bookmark.title}</span>
                      <span className="as-recent-item__url">{hostname(bookmark.url)}</span>
                    </span>
                    <span className="as-recent-item__time">
                      {formatRelativeTime(bookmark.createdAt)}
                    </span>
                  </a>
                ))}
              </div>
            ) : (
              <div className="as-empty-panel">
                <div className="as-empty">
                  <h2 className="as-empty__title">Nothing stitched here yet</h2>
                  <p className="as-empty__description">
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

          <aside className="as-stack">
            <section className="as-section">
              <div className="as-section__header">
                <div>
                  <h2 className="as-section__title">Paired devices</h2>
                  <p className="as-section__description">Last heartbeat per browser.</p>
                </div>
                <PushLink className="as-link as-link--quiet" to="/devices">
                  Manage
                </PushLink>
              </div>

              <div className="as-device-mini">
                {overview.data?.devices.map((device) => (
                  <div className="as-device-mini__row" key={device.id}>
                    <span className="as-device-mini__main">
                      <MonitorSmartphone
                        size={16}
                        className="as-muted"
                        aria-hidden="true"
                      />
                      <span className="as-device-mini__name">{device.name}</span>
                    </span>
                    <span
                      className="as-status"
                      title={device.online ? "Online" : "Offline"}
                    >
                      <span
                        className={`as-status__dot ${
                          device.online ? "as-status__dot--success" : ""
                        }`}
                      />
                      {formatRelativeTime(device.lastSeenAt)}
                    </span>
                  </div>
                ))}
                {!overview.data?.devices.length && !overview.isLoading ? (
                  <p className="as-muted" style={{ padding: "16px 0" }}>
                    No devices paired yet.
                  </p>
                ) : null}
              </div>
            </section>

            <section className="as-section">
              <div className="as-section__header">
                <div>
                  <h2 className="as-section__title">Recent activity</h2>
                  <p className="as-section__description">Promotable history, never full content.</p>
                </div>
              </div>

              <div className="as-timeline">
                {overview.data?.recentHistory.slice(0, 5).map((event) => (
                  <div className="as-timeline__item" key={event.id}>
                    <span className="as-row__title">{event.title}</span>
                    <span className="as-row__meta">
                      {event.deviceName} · {formatRelativeTime(event.visitedAt)}
                    </span>
                  </div>
                ))}
                {!overview.data?.recentHistory.length && !overview.isLoading ? (
                  <p className="as-muted">History appears after a browser syncs.</p>
                ) : null}
              </div>
            </section>

            <section className="as-detail-panel">
              <div className="as-inline" style={{ justifyContent: "space-between" }}>
                <span className="as-section__title">Quick actions</span>
                <PanelsTopLeft size={16} className="as-muted" aria-hidden="true" />
              </div>
              <div className="as-stack as-stack--tight" style={{ marginTop: 12 }}>
                <PushLink className="as-link as-link--quiet" to="/tabs">
                  <PanelsTopLeft size={14} aria-hidden="true" /> Review open tabs
                </PushLink>
                <PushLink className="as-link as-link--quiet" to="/history">
                  <Clock3 size={14} aria-hidden="true" /> Search history
                </PushLink>
                <PushLink className="as-link as-link--quiet" to="/settings">
                  <Inbox size={14} aria-hidden="true" /> Set up share shortcuts
                </PushLink>
              </div>
            </section>
          </aside>
        </div>
      </div>

      <AddBookmarkDialog open={adding} onClose={() => setAdding(false)} />
    </>
  );
}
