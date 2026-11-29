import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Bookmark, Clock3, PanelsTopLeft, Search } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { PushLink } from "../components/ui/PushLink";
import { QuietLink } from "../components/ui/QuietLink";
import { quietLink } from "../components/ui/QuietLink/QuietLink.styles";
import {
  recentIcon,
  recentItem,
  recentList,
  recentMain,
  recentTime,
  recentTitle,
  recentUrl,
} from "../components/ui/RecentList/RecentList.styles";
import { searchPill } from "../components/ui/SearchPill";
import { muted, section, sectionDescription, sectionHeader, sectionTitle, stack } from "../components/ui/Section/Section.styles";
import { PageHeader } from "../components/app/PageHeader";
import { FlipGroup } from "../components/ui/FlipGroup";
import { BrowserChips } from "../components/app/BrowserChips";
import { SearchScopeChips } from "../components/app/SearchScopeChips";
import { Badge } from "../components/ui/Badge";
import { Button, button } from "../components/ui/Button";
import { EmptyPanel, ErrorState, LoadingRows } from "../components/ui/StateViews";
import { getBookmarks, getDevices, getHistory, getTabs } from "../lib/api";
import {
  VAULT_ID,
  VAULT_NAME,
  bookmarkBrowser,
  filterBookmarksByBrowser,
  filterByBrowser,
  parseBrowser,
} from "../lib/browserFilter";
import { matchesText } from "../lib/ephemeralFilters";
import { parseScope, scopeIncludes, type SearchScope } from "../lib/searchScope";
import { InsetList, InsetListRow } from "../components/ui/InsetList";
import {
  addRecentSearch,
  clearRecentSearches,
  readRecentSearches,
} from "../lib/recentSearches";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import { cn } from "../lib/cn";
import { formControl } from "../components/ui/FormControl";
import { errorMessage, formatRelativeTime, hostname, normalizeHttpUrl } from "../lib/format";
import {
  cancelButton,
  cluster,
  plain,
  resultsFor,
  results,
  searchFieldBox,
  webIcon,
  searchIcon,
  searchInput,
  searchbar,
  searchStack,
  webField,
  webForm,
  webInput,
  webRow,
} from "./SearchPage.styles";

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const [draft, setDraft] = useState(query);
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const [focused, setFocused] = useState(false);
  const [recent, setRecent] = useState<string[]>(() => readRecentSearches());
  const inputRef = useRef<HTMLInputElement>(null);

  // "What to search" is a phone feature: the chips under the field. The web searches bookmarks and history.
  const scope: SearchScope = mobile ? parseScope(params.get("in")) : "all";
  // Which browser the results come from: the chips under the scope chips (phone only).
  const browser = mobile ? parseBrowser(params.get("device")) : "";

  const bookmarks = useQuery({
    queryKey: ["bookmarks", "search", query],
    queryFn: () => getBookmarks({ q: query }),
    enabled: query.length > 0 && scopeIncludes(scope, "bookmarks"),
  });
  const history = useQuery({
    queryKey: ["history"],
    queryFn: getHistory,
    enabled: query.length > 0 && scopeIncludes(scope, "history"),
  });
  const tabs = useQuery({
    queryKey: ["tabs"],
    queryFn: getTabs,
    enabled: mobile && query.length > 0 && scopeIncludes(scope, "tabs"),
  });

  const devices = useQuery({ queryKey: ["devices"], queryFn: getDevices, enabled: mobile });

  // Matches before the browser filter, so the chips keep counting every browser.
  const tabMatches = useMemo(() => {
    if (!mobile || !scopeIncludes(scope, "tabs") || !query.trim()) return [];
    return (tabs.data?.tabs ?? []).filter((tab) => matchesText(tab, query));
  }, [mobile, scope, tabs.data?.tabs, query]);

  const historyMatches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle || !scopeIncludes(scope, "history")) return [];
    return (history.data?.events ?? []).filter(
      (event) => event.title.toLowerCase().includes(needle) || event.url.toLowerCase().includes(needle),
    );
  }, [history.data?.events, query, scope]);

  const tabResults = useMemo(() => filterByBrowser(tabMatches, browser).slice(0, 20), [tabMatches, browser]);
  const historyResults = useMemo(() => filterByBrowser(historyMatches, browser).slice(0, 20), [historyMatches, browser]);

  /** The address for a query, keeping the chosen scope. */
  function withScope(q: string, chosen: SearchScope = scope, chosenBrowser: string = browser): URLSearchParams {
    const next = new URLSearchParams();
    if (q.trim()) next.set("q", q.trim());
    if (mobile && chosen !== "all") next.set("in", chosen);
    if (mobile && chosenBrowser) next.set("device", chosenBrowser);
    return next;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = withScope(draft);
    setParams(next, { replace: true });
    if (mobile && draft.trim()) setRecent(addRecentSearch(draft));
    if (mobile) inputRef.current?.blur();
  }

  function runRecent(value: string) {
    setDraft(value);
    setParams(withScope(value), { replace: true });
    setRecent(addRecentSearch(value));
  }

  function cancel() {
    setDraft("");
    setParams(withScope(""), { replace: true });
    inputRef.current?.blur();
  }

  function chooseScope(next: SearchScope) {
    setParams(withScope(query, next), { replace: true });
  }

  function chooseBrowser(next: string) {
    setParams(withScope(query, scope, next), { replace: true });
  }

  const bookmarkMatches = scopeIncludes(scope, "bookmarks") ? (bookmarks.data?.bookmarks ?? []) : [];
  const shownBookmarks = filterBookmarksByBrowser(bookmarkMatches, browser);

  // One chip per paired browser, even before you type; with a query each shows how many results it has.
  const browserChips = useMemo(() => {
    const counts = new Map<string, number>();
    const add = (id: string) => counts.set(id, (counts.get(id) ?? 0) + 1);
    for (const bookmark of bookmarkMatches) add(bookmarkBrowser(bookmark));
    for (const row of [...historyMatches, ...tabMatches]) add(row.deviceId);
    const known = (devices.data?.devices ?? []).map((device) => ({
      id: device.id,
      name: device.name,
      count: query ? (counts.get(device.id) ?? 0) : undefined,
    }));
    const vault = counts.get(VAULT_ID);
    return vault ? [...known, { id: VAULT_ID, name: VAULT_NAME, count: vault }] : known;
  }, [bookmarkMatches, historyMatches, tabMatches, devices.data?.devices, query]);
  const bookmarkCount = shownBookmarks.length;
  const resultCount = bookmarkCount + historyResults.length + tabResults.length;

  if (mobile) {
    const searchField = (
      <form className={searchbar()} onSubmit={submit} role="search">
        <div className={searchFieldBox()}>
          <label className="visually-hidden" htmlFor="search-page-input">
            Search the vault
          </label>
          <Search size={18} className={searchIcon()} aria-hidden="true" />
          <input
            id="search-page-input"
            ref={inputRef}
            className={cn(formControl(), searchPill(), searchInput())}
            type="search"
            enterKeyHint="search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Search your vault"
            // The tab bar's search button already raised the keyboard; this takes the focus over.
            autoFocus={!query}
          />
        </div>
        {focused ? (
          <button
            type="button"
            className={cancelButton()}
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
        <PageHeader
          title="Search"
          search={
            <div className={searchStack()}>
              {searchField}
              <SearchScopeChips value={scope} onChange={chooseScope} />
              <BrowserChips browsers={browserChips} value={browser} onChange={chooseBrowser} />
            </div>
          }
        />
        <div className={results()}>
          {!query ? (
            recent.length ? (
              <InsetList
                header="Recent searches"
                headerAction={
                  <button
                    type="button"
                    className={quietLink()}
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
              <p className={plain()}>Search your bookmarks, history and open tabs.</p>
            )
          ) : (
            <FlipGroup
              ids={[
                ...shownBookmarks.map((bookmark) => `b${bookmark.id}`),
                ...historyResults.map((event) => `h${event.id}`),
                ...tabResults.map((tab) => `t${tab.id}`),
              ]}
            >
              {bookmarks.isError ? (
                <ErrorState
                  message={errorMessage(bookmarks.error)}
                  onRetry={() => bookmarks.refetch()}
                />
              ) : null}
              {bookmarks.isLoading || history.isLoading || tabs.isLoading ? <LoadingRows rows={4} /> : null}
              {!bookmarks.isLoading && !history.isLoading && !tabs.isLoading && resultCount === 0 ? (
                <p className={plain()}>No results for “{query}”.</p>
              ) : null}
              {bookmarkCount ? (
                <InsetList
                  header="Bookmarks"
                  headerAction={
                    <QuietLink to={`/bookmarks?q=${encodeURIComponent(query)}`}>See All</QuietLink>
                  }
                >
                  {shownBookmarks.map((bookmark) => (
                    <InsetListRow
                      key={bookmark.id}
                      flipId={`b${bookmark.id}`}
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
                    <QuietLink to="/history">See All</QuietLink>
                  }
                >
                  {historyResults.map((event) => (
                    <InsetListRow
                      key={event.id}
                      flipId={`h${event.id}`}
                      leading={<Clock3 size={18} aria-hidden="true" />}
                      title={event.title}
                      subtitle={`${event.deviceName} · ${hostname(event.url)}`}
                      href={normalizeHttpUrl(event.url) ?? event.url}
                    />
                  ))}
                </InsetList>
              ) : null}
              {tabResults.length ? (
                <InsetList
                  header="Open tabs"
                  headerAction={<QuietLink to="/tabs">See All</QuietLink>}
                >
                  {tabResults.map((tab) => (
                    <InsetListRow
                      key={tab.id}
                      flipId={`t${tab.id}`}
                      leading={<PanelsTopLeft size={18} aria-hidden="true" />}
                      title={tab.title || hostname(tab.url)}
                      subtitle={`${tab.deviceName} · ${hostname(tab.url)}`}
                      href={normalizeHttpUrl(tab.url) ?? tab.url}
                    />
                  ))}
                </InsetList>
              ) : null}
            </FlipGroup>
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

      <div className={stack()}>
        <form className={webForm()} onSubmit={submit} role="search">
          <label className="visually-hidden" htmlFor="search-page-input">
            Search the vault
          </label>
          <div className={webRow()}>
            <div className={webField()}>
              <Search size={18} aria-hidden="true" className={webIcon()} />
              <input
                id="search-page-input"
                className={cn(formControl(), webInput())}
                type="search"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Search titles, URLs, and tags"
                autoFocus
              />
            </div>
            <Button variant="primary" type="submit">
              Search
            </Button>
          </div>
        </form>

        {!query ? (
          <EmptyPanel
            icon={<Search size={18} />}
            title="Search without leaving the vault"
            description="Keyword search is always available. If AI is configured, semantic ranking is layered on top, with keyword results as the fallback."
          >
            <PushLink className={button({ variant: "secondary" })} to="/bookmarks">
              Browse bookmarks
            </PushLink>
          </EmptyPanel>
        ) : null}

        {query ? (
          <>
            <div className={cluster()}>
              <Badge variant="info">{resultCount} results</Badge>
              <span className={resultsFor()}>
                for “{query}”
              </span>
            </div>

            {bookmarks.isError ? (
              <ErrorState
                message={errorMessage(bookmarks.error)}
                onRetry={() => bookmarks.refetch()}
              />
            ) : null}

            <section className={section()} aria-label="Bookmark results">
              <div className={sectionHeader()}>
                <div>
                  <h2 className={sectionTitle()}>Bookmarks</h2>
                  <p className={sectionDescription()}>
                    {bookmarks.isLoading ? "Searching…" : `${bookmarkCount} curated matches`}
                  </p>
                </div>
                <QuietLink to={`/bookmarks?q=${encodeURIComponent(query)}`}>Open in bookmarks</QuietLink>
              </div>

              {bookmarks.isLoading ? <LoadingRows rows={4} /> : null}

              {!bookmarks.isLoading && bookmarkCount === 0 ? (
                <p className={muted()}>No curated bookmarks matched.</p>
              ) : null}

              {bookmarkCount ? (
                <div className={recentList()}>
                  {bookmarks.data?.bookmarks.map((bookmark) => (
                    <a
                      className={recentItem()}
                      href={normalizeHttpUrl(bookmark.url) ?? bookmark.url}
                      target="_blank"
                      rel="noreferrer"
                      key={bookmark.id}
                    >
                      <Bookmark className={recentIcon()} size={16} aria-hidden="true" />
                      <span className={recentMain()}>
                        <span className={recentTitle()}>{bookmark.title}</span>
                        <span className={recentUrl()}>
                          {bookmark.folderName} · {hostname(bookmark.url)}
                        </span>
                      </span>
                      <span className={recentTime()}>
                        {formatRelativeTime(bookmark.updatedAt)}
                      </span>
                    </a>
                  ))}
                </div>
              ) : null}
            </section>

            <section className={section()} aria-label="History results">
              <div className={sectionHeader()}>
                <div>
                  <h2 className={sectionTitle()}>History</h2>
                  <p className={sectionDescription()}>
                    {history.isLoading ? "Searching…" : `${historyResults.length} recent matches`}
                  </p>
                </div>
                <QuietLink to="/history">
                  Open history <ArrowUpRight size={14} aria-hidden="true" />
                </QuietLink>
              </div>

              {history.isLoading ? <LoadingRows rows={4} /> : null}

              {!history.isLoading && historyResults.length === 0 ? (
                <p className={muted()}>No history events matched.</p>
              ) : null}

              {historyResults.length ? (
                <div className={recentList()}>
                  {historyResults.map((event) => (
                    <a
                      className={recentItem()}
                      href={normalizeHttpUrl(event.url) ?? event.url}
                      target="_blank"
                      rel="noreferrer"
                      key={event.id}
                    >
                      <Clock3 className={recentIcon()} size={16} aria-hidden="true" />
                      <span className={recentMain()}>
                        <span className={recentTitle()}>{event.title}</span>
                        <span className={recentUrl()}>
                          {event.deviceName} · {hostname(event.url)}
                        </span>
                      </span>
                      <span className={recentTime()}>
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
