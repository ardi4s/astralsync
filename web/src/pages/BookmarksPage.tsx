import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Copy, ExternalLink, Folder, Plus, Search } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AddBookmarkDialog } from "../components/dashboard/AddBookmarkDialog";
import { PageHeader } from "../components/app/PageHeader";
import { Button } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { ErrorState, LoadingRows } from "../components/ui/StateViews";
import { createBookmark, getBookmarks } from "../lib/api";
import { errorMessage, formatRelativeTime, hostname } from "../lib/format";
import { useToast } from "../lib/toast";
import type { Bookmark as BookmarkType } from "../lib/types";

export function BookmarksPage() {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [adding, setAdding] = useState(params.get("new") === "1");
  const [query, setQuery] = useState(params.get("q") ?? "");
  const folderId = params.get("folder") ?? "";
  const search = params.get("q") ?? "";

  useEffect(() => {
    setQuery(params.get("q") ?? "");
  }, [params]);

  const bookmarks = useQuery({
    queryKey: ["bookmarks", search, folderId],
    queryFn: () =>
      getBookmarks({
        q: search || undefined,
        folderId: folderId || undefined,
      }),
  });

  const saveAgain = useMutation({
    mutationFn: (bookmark: BookmarkType) =>
      createBookmark({ url: bookmark.url, title: bookmark.title }),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
        queryClient.invalidateQueries({ queryKey: ["overview"] }),
      ]);
      notify(result.created ? "Saved to Inbox." : "Already saved in your vault.", "success");
    },
    onError: (error) => notify(errorMessage(error), "danger"),
  });

  function updateParams(next: { q?: string; folder?: string; new?: boolean }) {
    const draft = new URLSearchParams(params);
    if (next.q !== undefined) {
      if (next.q.trim()) draft.set("q", next.q.trim());
      else draft.delete("q");
    }
    if (next.folder !== undefined) {
      if (next.folder) draft.set("folder", next.folder);
      else draft.delete("folder");
    }
    if (next.new !== undefined) {
      if (next.new) draft.set("new", "1");
      else draft.delete("new");
    }
    setParams(draft, { replace: true });
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateParams({ q: query });
  }

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      notify("Link copied.", "success");
    } catch {
      notify("Clipboard access was blocked.", "danger");
    }
  }

  const folders = bookmarks.data?.folders ?? [];
  const total = bookmarks.data?.total ?? 0;

  return (
    <>
      <PageHeader
        title="Bookmarks"
        description="Curated links sync both ways. History and tabs stay read-only until you promote them."
        actions={
          <Button variant="primary" onClick={() => setAdding(true)}>
            <Plus size={16} aria-hidden="true" />
            Add bookmark
          </Button>
        }
      />

      <div className="as-library">
        <nav className="as-folder-rail" aria-label="Folders">
          <p className="as-folder-rail__title">Folders</p>
          <button
            type="button"
            className="as-folder-link"
            aria-current={!folderId ? "true" : undefined}
            onClick={() => updateParams({ folder: "" })}
          >
            <span className="as-folder-link__name">All bookmarks</span>
            <span className="as-folder-link__count">{bookmarks.data ? total : ""}</span>
          </button>
          {folders.map((folder) => (
            <button
              key={folder.id}
              type="button"
              className="as-folder-link"
              aria-current={folderId === folder.id ? "true" : undefined}
              onClick={() => updateParams({ folder: folder.id })}
            >
              <span className="as-folder-link__name">
                <Folder size={14} aria-hidden="true" style={{ marginRight: 8 }} />
                {folder.name}
              </span>
              <span className="as-folder-link__count">{folder.count}</span>
            </button>
          ))}
        </nav>

        <section className="as-library__main" aria-label="Bookmark list">
          <div className="as-library-toolbar">
            <form className="as-library-toolbar__search" onSubmit={handleSearch} role="search">
              <label className="as-visually-hidden" htmlFor="bookmark-search">
                Search bookmarks
              </label>
              <div style={{ position: "relative" }}>
                <Search
                  size={16}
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
                  id="bookmark-search"
                  className="as-input"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Filter by title, URL, or tag"
                  style={{ paddingLeft: 36 }}
                />
              </div>
            </form>
            <span className="as-library-toolbar__meta">
              {bookmarks.data ? `${total} ${total === 1 ? "bookmark" : "bookmarks"}` : "Loading…"}
            </span>
          </div>

          {bookmarks.isError ? (
            <ErrorState
              message={errorMessage(bookmarks.error)}
              onRetry={() => bookmarks.refetch()}
            />
          ) : null}

          {bookmarks.isLoading ? <LoadingRows rows={8} /> : null}

          {!bookmarks.isLoading && !bookmarks.isError && bookmarks.data?.bookmarks.length === 0 ? (
            <div className="as-empty-panel">
              <div className="as-empty">
                <span className="as-device-row__icon" aria-hidden="true">
                  <Bookmark size={18} />
                </span>
                <h2 className="as-empty__title">
                  {search || folderId ? "No matching bookmarks" : "Nothing stitched here yet"}
                </h2>
                <p className="as-empty__description">
                  {search || folderId
                    ? "Try a broader search or switch folders."
                    : "Add a link manually, or share a page from Android to land in Inbox."}
                </p>
                <div className="as-cluster">
                  <Button variant="primary" onClick={() => setAdding(true)}>
                    <Plus size={16} aria-hidden="true" />
                    Add bookmark
                  </Button>
                  {(search || folderId) && (
                    <Link className="as-button as-button--secondary" to="/bookmarks">
                      Clear filters
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {bookmarks.data?.bookmarks.length ? (
            <div className="as-table-wrap">
              <table className="as-table">
                <caption>{search ? `Results for “${search}”` : "All curated bookmarks"}</caption>
                <thead>
                  <tr>
                    <th scope="col">Bookmark</th>
                    <th scope="col">Folder</th>
                    <th scope="col">Tags</th>
                    <th scope="col">Saved</th>
                    <th scope="col">
                      <span className="as-visually-hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {bookmarks.data.bookmarks.map((bookmark) => (
                    <tr key={bookmark.id}>
                      <td>
                        <a
                          className="as-table__title"
                          href={bookmark.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {bookmark.title}
                        </a>
                        <span className="as-table__url">{hostname(bookmark.url)}</span>
                      </td>
                      <td>
                        <Badge variant={bookmark.folderName === "Inbox" ? "info" : "neutral"}>
                          {bookmark.folderName}
                        </Badge>
                      </td>
                      <td>
                        <span className="as-tag-list">
                          {bookmark.tags.slice(0, 3).map((tag) => (
                            <Badge key={`${tag.name}-${tag.source}`} variant="ai">
                              {tag.name}
                            </Badge>
                          ))}
                          {!bookmark.tags.length ? <span className="as-muted">—</span> : null}
                        </span>
                      </td>
                      <td>
                        <time className="as-muted" dateTime={bookmark.createdAt}>
                          {formatRelativeTime(bookmark.createdAt)}
                        </time>
                      </td>
                      <td>
                        <div className="as-table__actions">
                          <button
                            type="button"
                            className="as-table__link-action"
                            onClick={() => saveAgain.mutate(bookmark)}
                            aria-label={`Save ${bookmark.title} to Inbox`}
                            title="Save a copy to Inbox"
                          >
                            <Bookmark size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="as-table__link-action"
                            onClick={() => copyUrl(bookmark.url)}
                            aria-label={`Copy link to ${bookmark.title}`}
                            title="Copy link"
                          >
                            <Copy size={15} aria-hidden="true" />
                          </button>
                          <a
                            className="as-table__link-action"
                            href={bookmark.url}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Open ${bookmark.title} in a new tab`}
                            title="Open"
                          >
                            <ExternalLink size={15} aria-hidden="true" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      </div>

      <AddBookmarkDialog
        open={adding}
        onClose={() => {
          setAdding(false);
          updateParams({ new: false });
        }}
      />
    </>
  );
}
