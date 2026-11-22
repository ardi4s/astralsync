import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Bookmark, Clock3, Search } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { PushLink } from "../components/ui/PushLink";
import { PageHeader } from "../components/app/PageHeader";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { ErrorState, LoadingRows } from "../components/ui/StateViews";
import { getBookmarks, getHistory } from "../lib/api";
import { InsetList, InsetListRow } from "../components/ui/InsetList";
import {
  addRecentSearch,
  clearRecentSearches,
  readRecentSearches,
} from "../lib/recentSearches";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import { errorMessage, formatRelativeTime, hostname, normalizeHttpUrl } from "../lib/format";

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const [draft, setDraft] = useState(query);
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const [focused, setFocused] = useState(false);
  const [recent, setRecent] = useState<string[]>(() => readRecentSearches());
  const inputRef = useRef<HTMLInputElement>(null);

  const bookmarks = useQuery({
    queryKey: ["bookmarks", "search", query],
    queryFn: () => getBookmarks({ q: query }),
    enabled: query.length > 0,
  });
  const history = useQuery({
    queryKey: ["history"],
    queryFn: getHistory,
    enabled: query.length > 0,
  });

  const historyResults = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return (history.data?.events ?? [])
      .filter(
        (event) =>
          event.title.toLowerCase().includes(needle) ||
          event.url.toLowerCase().includes(needle),
      )
      .slice(0, 20);
  }, [history.data?.events, query]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = new URLSearchParams();
    if (draft.trim()) next.set("q", draft.trim());
    setParams(next, { replace: true });
    if (mobile && draft.trim()) setRecent(addRecentSearch(draft));
    if (mobile) inputRef.current?.blur();
  }

  function runRecent(value: string) {
    setDraft(value);
    setParams(new URLSearchParams({ q: value }), { replace: true });
    setRecent(addRecentSearch(value));
  }

  function cancel() {
    setDraft("");
    setParams(new URLSearchParams(), { replace: true });
    inputRef.current?.blur();
  }

  const bookmarkCount = bookmarks.data?.bookmarks.length ?? 0;
  const resultCount = bookmarkCount + historyResults.length;

  if (mobile) {
    const searchField = (
      <form className="as-searchbar" onSubmit={submit} role="search">
        <div className="as-searchbar__field">
          <label className="as-visually-hidden" htmlFor="search-page-input">
            Search the vault
          </label>
          <Search size={18} className="as-searchbar__icon" aria-hidden="true" />
          <input
            id="search-page-input"
            ref={inputRef}
            className="as-input as-searchbar__input"
            type="search"
            enterKeyHint="search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Search titles, URLs, and tags"
          />
        </div>
        {focused ? (
          <button
            type="button"
            className="as-searchbar__cancel"
            // Keep focus until the click lands, otherwise the button unmounts first.
            onPointerDown={(event) => event.preventDefault()}
            onClick={cancel}
          >
            Cancel
          </button>
        ) : null}
      </form>
    );

    return (
      <>
        <PageHeader title="Search" search={searchField} />
        <div className="as-search-results">
          {!query ? (
            recent.length ? (
              <InsetList
                header="Recent searches"
                headerAction={
                  <button
                    type="button"
                    className="as-link as-link--quiet"
                    onClick={() => setRecent(clearRecentSearches())}
                  >
                    Clear
                  </button>
                }
              >
                {recent.map((item) => (
                  <InsetListRow
                    key={item}
                    leading={<Clock3 size={18} aria-hidden="true" />}
                    title={item}
                    onClick={() => runRecent(item)}
                    chevron={false}
                  />
                ))}
              </InsetList>
            ) : (
              <p className="as-search-plain">Search your bookmarks and recent history.</p>
            )
          ) : (
            <>
              {bookmarks.isError ? (
                <ErrorState
                  message={errorMessage(bookmarks.error)}
                  onRetry={() => bookmarks.refetch()}
                />
              ) : null}
              {bookmarks.isLoading || history.isLoading ? <LoadingRows rows={4} /> : null}
              {!bookmarks.isLoading && !history.isLoading && resultCount === 0 ? (
                <p className="as-search-plain">No results for “{query}”.</p>
              ) : null}
              {bookmarkCount ? (
                <InsetList
                  header="Bookmarks"
                  headerAction={
                    <PushLink
                      className="as-link as-link--quiet"
                      to={`/bookmarks?q=${encodeURIComponent(query)}`}
                    >
                      See All
                    </PushLink>
                  }
                >
                  {bookmarks.data?.bookmarks.map((bookmark) => (
                    <InsetListRow
                      key={bookmark.id}
                      leading={<Bookmark size={18} aria-hidden="true" />}
                      title={bookmark.title}
                      subtitle={`${bookmark.folderName} · ${hostname(bookmark.url)}`}
                      href={normalizeHttpUrl(bookmark.url) ?? bookmark.url}
                    />
                  ))}
                </InsetList>
              ) : null}
              {historyResults.length ? (
                <InsetList
                  header="History"
                  headerAction={
                    <PushLink className="as-link as-link--quiet" to="/history">
                      See All
                    </PushLink>
                  }
                >
                  {historyResults.map((event) => (
                    <InsetListRow
                      key={event.id}
                      leading={<Clock3 size={18} aria-hidden="true" />}
                      title={event.title}
                      subtitle={`${event.deviceName} · ${hostname(event.url)}`}
                      href={normalizeHttpUrl(event.url) ?? event.url}
                    />
                  ))}
                </InsetList>
              ) : null}
            </>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Search"
        description="One query across curated bookmarks and the read-only history window."
      />

      <div className="as-stack">
        <form className="as-search" onSubmit={submit} role="search" style={{ width: "100%" }}>
          <label className="as-visually-hidden" htmlFor="search-page-input">
            Search the vault
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <div style={{ position: "relative", flex: 1 }}>
              <Search
                size={18}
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
                id="search-page-input"
                className="as-input"
                type="search"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Search titles, URLs, and tags"
                autoFocus
                style={{ paddingLeft: 38 }}
              />
            </div>
            <Button variant="primary" type="submit">
              Search
            </Button>
          </div>
        </form>

        {!query ? (
          <div className="as-empty-panel">
            <div className="as-empty">
              <span className="as-device-row__icon" aria-hidden="true">
                <Search size={18} />
              </span>
              <h2 className="as-empty__title">Search without leaving the vault</h2>
              <p className="as-empty__description">
                Keyword search is always available. If AI is configured, semantic ranking is layered
                on top, with keyword results as the fallback.
              </p>
              <PushLink className="as-button as-button--secondary" to="/bookmarks">
                Browse bookmarks
              </PushLink>
            </div>
          </div>
        ) : null}

        {query ? (
          <>
            <div className="as-cluster">
              <Badge variant="info">{resultCount} results</Badge>
              <span className="as-muted" style={{ fontSize: 13 }}>
                for “{query}”
              </span>
            </div>

            {bookmarks.isError ? (
              <ErrorState
                message={errorMessage(bookmarks.error)}
                onRetry={() => bookmarks.refetch()}
              />
            ) : null}

            <section className="as-section" aria-label="Bookmark results">
              <div className="as-section__header">
                <div>
                  <h2 className="as-section__title">Bookmarks</h2>
                  <p className="as-section__description">
                    {bookmarks.isLoading ? "Searching…" : `${bookmarkCount} curated matches`}
                  </p>
                </div>
                <PushLink className="as-link as-link--quiet" to={`/bookmarks?q=${encodeURIComponent(query)}`}>
                  Open in bookmarks
                </PushLink>
              </div>

              {bookmarks.isLoading ? <LoadingRows rows={4} /> : null}

              {!bookmarks.isLoading && bookmarkCount === 0 ? (
                <p className="as-muted">No curated bookmarks matched.</p>
              ) : null}

              {bookmarkCount ? (
                <div className="as-recent-list">
                  {bookmarks.data?.bookmarks.map((bookmark) => (
                    <a
                      className="as-recent-item"
                      href={normalizeHttpUrl(bookmark.url) ?? bookmark.url}
                      target="_blank"
                      rel="noreferrer"
                      key={bookmark.id}
                    >
                      <Bookmark className="as-recent-item__icon" size={16} aria-hidden="true" />
                      <span className="as-recent-item__main">
                        <span className="as-recent-item__title">{bookmark.title}</span>
                        <span className="as-recent-item__url">
                          {bookmark.folderName} · {hostname(bookmark.url)}
                        </span>
                      </span>
                      <span className="as-recent-item__time">
                        {formatRelativeTime(bookmark.updatedAt)}
                      </span>
                    </a>
                  ))}
                </div>
              ) : null}
            </section>

            <section className="as-section" aria-label="History results">
              <div className="as-section__header">
                <div>
                  <h2 className="as-section__title">History</h2>
                  <p className="as-section__description">
                    {history.isLoading ? "Searching…" : `${historyResults.length} recent matches`}
                  </p>
                </div>
                <PushLink className="as-link as-link--quiet" to="/history">
                  Open history <ArrowUpRight size={14} aria-hidden="true" />
                </PushLink>
              </div>

              {history.isLoading ? <LoadingRows rows={4} /> : null}

              {!history.isLoading && historyResults.length === 0 ? (
                <p className="as-muted">No history events matched.</p>
              ) : null}

              {historyResults.length ? (
                <div className="as-recent-list">
                  {historyResults.map((event) => (
                    <a
                      className="as-recent-item"
                      href={normalizeHttpUrl(event.url) ?? event.url}
                      target="_blank"
                      rel="noreferrer"
                      key={event.id}
                    >
                      <Clock3 className="as-recent-item__icon" size={16} aria-hidden="true" />
                      <span className="as-recent-item__main">
                        <span className="as-recent-item__title">{event.title}</span>
                        <span className="as-recent-item__url">
                          {event.deviceName} · {hostname(event.url)}
                        </span>
                      </span>
                      <span className="as-recent-item__time">
                        {formatRelativeTime(event.visitedAt)}
                      </span>
                    </a>
                  ))}
                </div>
              ) : null}
            </section>
          </>
        ) : null}
      </div>
    </>
  );
}
