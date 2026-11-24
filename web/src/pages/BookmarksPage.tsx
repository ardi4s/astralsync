import { motion, useReducedMotion } from "motion/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  Copy,
  ExternalLink,
  Folder,
  LayoutGrid,
  LayoutList,
  LayoutPanelTop,
  List,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Undo2,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type MouseEvent,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PageHeader } from "../components/app/PageHeader";
import { AddBookmarkDialog } from "../components/dashboard/AddBookmarkDialog";
import { EditBookmarkDialog } from "../components/dashboard/EditBookmarkDialog";
import { FoldersDialog } from "../components/dashboard/FoldersDialog";
import { RecentlyDeletedDialog } from "../components/dashboard/RecentlyDeletedDialog";
import { SwipeRow } from "../components/dashboard/SwipeRow";
import { ActionMenu, type MenuItem } from "../components/ui/ActionMenu";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { FilterBar } from "../components/ui/FilterBar";
import { NavBarButton } from "../components/ui/NavBarButton";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { ErrorState, LoadingRows } from "../components/ui/StateViews";
import { bulkDeleteBookmarks, fetchBookmarkMetadata, getBookmarks } from "../lib/api";
import { errorMessage, formatRelativeTime, hostname } from "../lib/format";
import {
  GRID_MAX,
  GRID_MIN,
  clampGridColumns,
  effectiveLayout,
  readGridColumns,
  readStoredLayout,
  writeGridColumns,
  writeLayout,
  type Layout,
} from "../lib/layout";
import { flattenFolders } from "../lib/folderTree";
import { haptic } from "../lib/haptics";
import { morphName, runMorph } from "../lib/layoutMorph";
import { useToast } from "../lib/toast";
import { useSlidingIndicator } from "../lib/useSlidingIndicator";
import { PressArticle, PressButton } from "../components/ui/Pressable";
import { DURATIONS, EASE_NAV } from "../lib/motion";
import { SlidingPill } from "../components/ui/SlidingPill";

/** Rows highlight while pressed (phone list layout); they never scale. */
const ROW_PRESS =
  "[-webkit-tap-highlight-color:transparent] [transition:background-color_120ms_var(--ease-out)] active:bg-hover";
/** The select toolbar's Delete fades while pressed, like a bar button. */
const BAR_PRESS =
  "[-webkit-tap-highlight-color:transparent] [transition:opacity_120ms_var(--ease-out)] active:bg-transparent active:opacity-50";
import type { Bookmark as BookmarkType } from "../lib/types";
import { MOBILE_SHELL_QUERY, PHONE_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import { useTransientBack } from "../lib/useTransientBack";

type SortKey = "newest" | "oldest" | "title_asc" | "title_desc" | "domain";

const SORT_LABELS: Record<SortKey, string> = {
  newest: "Newest",
  oldest: "Oldest",
  title_asc: "Title A–Z",
  title_desc: "Title Z–A",
  domain: "Domain",
};

const SORT_MENU_LABELS: Record<SortKey, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  title_asc: "Title A–Z",
  title_desc: "Title Z–A",
  domain: "Domain",
};

const LAYOUT_MENU_LABELS: Record<Layout, string> = {
  table: "As Table",
  list: "As List",
  card: "As Cards",
  grid: "As Grid",
};

/** `null` until the user picks a layout, so a phone can default to the list. */
function useLayout(): [Layout | null, (layout: Layout) => void] {
  const [layout, setLayoutState] = useState<Layout | null>(() => readStoredLayout());
  function setLayout(next: Layout) {
    writeLayout(next);
    // Each bookmark moves and resizes into the new layout (desktop, when supported).
    runMorph(() => setLayoutState(next));
  }
  return [layout, setLayout];
}

/**
 * `columns` drives the grid and changes inside a layout morph, so tiles glide to
 * their new size; `shown` follows the slider at once so dragging never lags.
 */
function useGridColumns(): [number, number, (columns: number) => void] {
  const [columns, setColumnsState] = useState<number>(() => readGridColumns());
  const [shown, setShown] = useState<number>(columns);
  function setColumns(next: number) {
    const clamped = clampGridColumns(next);
    writeGridColumns(clamped);
    setShown(clamped);
    runMorph(() => setColumnsState(clamped), { queue: true });
  }
  return [columns, shown, setColumns];
}

function Favicon({ url, size = 16, vt }: { url: string; size?: number; vt?: string }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <span
        className="as-favicon as-favicon--placeholder"
        style={{ width: size, height: size }}
        aria-hidden="true"
        data-vt={vt}
      />
    );
  }
  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      className="as-favicon"
      style={{ width: size, height: size }}
      data-vt={vt}
      onError={() => setFailed(true)}
    />
  );
}

function CoverImage({
  url,
  title,
  compact = false,
}: {
  url: string;
  title: string;
  /** Mobile: no cover means no empty cover area. */
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    if (compact) return null;
    return (
      <div className="as-card__cover as-card__cover--empty" aria-hidden="true">
        <Bookmark size={20} />
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={`Cover for ${title}`}
      className="as-card__cover"
      onError={() => setFailed(true)}
    />
  );
}

/** The whole padded square is the tap target, not just the 22px box. */
function SelectBox({
  checked,
  title,
  onChange,
  className = "",
  vt,
}: {
  checked: boolean;
  title: string;
  onChange: () => void;
  className?: string;
  /** Morph name, so the box slides in when select mode starts. */
  vt?: string;
}) {
  return (
    <label className={`as-select-hit ${className}`.trim()} data-vt={vt} data-vt-class={vt ? "bm-check" : undefined}>
      <input
        type="checkbox"
        className="as-checkbox"
        checked={checked}
        onChange={onChange}
        aria-label={`Select ${title}`}
      />
    </label>
  );
}

export function BookmarksPage() {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [adding, setAdding] = useState(params.get("new") === "1");
  const [managingFolders, setManagingFolders] = useState(false);
  const [showingDeleted, setShowingDeleted] = useState(false);
  const [editing, setEditing] = useState<BookmarkType | null>(null);
  const [deleting, setDeleting] = useState<BookmarkType | null>(null);
  const [confirmingBulk, setConfirmingBulk] = useState(false);
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [storedLayout, setLayout] = useLayout();
  const phone = useMediaQuery(PHONE_QUERY);
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const reducedMotion = useReducedMotion();
  const layout = effectiveLayout(storedLayout, phone);
  const layoutToggleRef = useRef<HTMLDivElement>(null);
  const layoutPill = useSlidingIndicator(layoutToggleRef, '[aria-pressed="true"]', layout);
  const [gridColumns, shownColumns, setGridColumns] = useGridColumns();
  const [sort, setSort] = useState<SortKey>("newest");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const folderId = params.get("folder") ?? "";
  const search = params.get("q") ?? "";

  useEffect(() => {
    setQuery(params.get("q") ?? "");
  }, [params]);

  // Clear selection when the list changes.
  useEffect(() => {
    setSelected(new Set());
  }, [search, folderId, sort]);

  const bookmarksQuery = useQuery({
    queryKey: ["bookmarks", search, folderId, sort],
    queryFn: () =>
      getBookmarks({
        q: search || undefined,
        folderId: folderId || undefined,
        sort: sort !== "newest" ? sort : undefined,
      }),
  });

  async function refreshLists() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
      queryClient.invalidateQueries({ queryKey: ["overview"] }),
    ]);
  }

  const deleteMutation = useMutation({
    mutationFn: (id: string) => bulkDeleteBookmarks([id]),
    onSuccess: async () => {
      await refreshLists();
      notify("Bookmark deleted.", "success");
    },
    onError: (error) => notify(errorMessage(error), "danger"),
    onSettled: () => setDeleting(null),
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: string[]) => bulkDeleteBookmarks(ids),
    onSuccess: async (result) => {
      setSelected(new Set());
      await refreshLists();
      notify(`${result.deleted} bookmark${result.deleted !== 1 ? "s" : ""} deleted.`, "success");
    },
    onError: (error) => notify(errorMessage(error), "danger"),
    onSettled: () => setConfirmingBulk(false),
  });

  const refetchMetaMutation = useMutation({
    mutationFn: (id: string) => fetchBookmarkMetadata(id),
    onSuccess: () => {
      // The refresh runs in the background on the server.
      setTimeout(() => void queryClient.invalidateQueries({ queryKey: ["bookmarks"] }), 2000);
      notify("Fetching metadata…", "success");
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

  function toggleSelect(id: string) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const bookmarks = bookmarksQuery.data?.bookmarks ?? [];
  const folderRows = flattenFolders(bookmarksQuery.data?.folders ?? []);
  const folders = folderRows.map((row) => ({ ...row.folder, name: row.path }));
  const total = bookmarksQuery.data?.total ?? 0;
  const allSelected = bookmarks.length > 0 && selected.size === bookmarks.length;
  const someSelected = selected.size > 0 && !allSelected;

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected;
  }, [someSelected]);

  function toggleSelectMode() {
    // The checkbox column slides in and titles glide aside instead of jumping.
    runMorph(() => {
      if (selectMode) setSelected(new Set());
      setSelectMode(!selectMode);
    });
  }

  function exitSelectMode() {
    runMorph(() => {
      setSelected(new Set());
      setSelectMode(false);
    });
  }

  // Back leaves select mode instead of leaving the page.
  useTransientBack(mobile && selectMode, exitSelectMode);

  // A tap anywhere on a row, card or tile toggles it while selecting, including
  // on its title link. Buttons and the checkbox keep their own behaviour.
  function selectOnTap(event: MouseEvent<HTMLElement>, id: string) {
    if (!mobile || !selectMode) return;
    const target = event.target as HTMLElement;
    // React events also bubble out of the portalled menu; ignore those.
    if (!event.currentTarget.contains(target)) return;
    if (target.closest("button, label, input")) return;
    event.preventDefault();
    toggleSelect(id);
  }

  function pressClass(base: string) {
    return mobile ? `${base} ${ROW_PRESS}` : base;
  }

  const viewItems: MenuItem[] = [
    ...(Object.keys(SORT_MENU_LABELS) as SortKey[]).map((key) => ({
      id: `sort-${key}`,
      label: SORT_MENU_LABELS[key],
      checked: sort === key,
      onSelect: () => setSort(key),
    })),
    ...(["table", "list", "card", "grid"] as Layout[])
      .filter((key) => key !== "table" || !phone)
      .map((key, index) => ({
        id: `layout-${key}`,
        label: LAYOUT_MENU_LABELS[key],
        checked: layout === key,
        separatorBefore: index === 0,
        onSelect: () => setLayout(key),
      })),
    {
      id: "manage-folders",
      label: "Manage Folders",
      icon: <Folder size={16} aria-hidden="true" />,
      separatorBefore: true,
      onSelect: () => setManagingFolders(true),
    },
    {
      id: "recently-deleted",
      label: "Recently Deleted",
      icon: <Trash2 size={16} aria-hidden="true" />,
      onSelect: () => setShowingDeleted(true),
    },
  ];

  const searchForm = (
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
            pointerEvents: "none",
          }}
        />
        <input
          id="bookmark-search"
          className="as-input"
          type="search"
          enterKeyHint="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter by title, URL, or tag"
          style={{ paddingLeft: 36 }}
        />
      </div>
    </form>
  );

  const countText = bookmarksQuery.data
    ? `${total} ${total === 1 ? "bookmark" : "bookmarks"}`
    : "";

  function toggleSelectAll() {
    setSelected(allSelected ? new Set() : new Set(bookmarks.map((b) => b.id)));
  }

  function menuItems(bookmark: BookmarkType): MenuItem[] {
    return [
      { id: "open", label: "Open in new tab", icon: <ExternalLink size={16} aria-hidden="true" />, href: bookmark.url },
      { id: "copy", label: "Copy link", icon: <Copy size={16} aria-hidden="true" />, onSelect: () => void copyUrl(bookmark.url) },
      { id: "edit", label: "Edit", icon: <Pencil size={16} aria-hidden="true" />, onSelect: () => setEditing(bookmark) },
      {
        id: "refresh",
        label: "Refresh cover and details",
        icon: <RefreshCw size={16} aria-hidden="true" />,
        onSelect: () => refetchMetaMutation.mutate(bookmark.id),
      },
      {
        id: "delete",
        label: "Delete",
        icon: <Trash2 size={16} aria-hidden="true" />,
        danger: true,
        separatorBefore: true,
        onSelect: () => setDeleting(bookmark),
      },
    ];
  }

  // A function returning an element, not a nested component: a component type
  // created during render would remount the menu, and close it, on every render.
  function rowMenu(bookmark: BookmarkType) {
    return (
      <ActionMenu
        label={`Actions for ${bookmark.title}`}
        title={bookmark.title}
        description={hostname(bookmark.url)}
        items={menuItems(bookmark)}
      />
    );
  }

  return (
    <>
      <PageHeader
        title={mobile ? (selectMode ? (selected.size ? `${selected.size} Selected` : "Select Items") : "Library") : "Bookmarks"}
        subtitle={mobile && !selectMode && countText ? countText : undefined}
        description="Curated links sync both ways. History and tabs stay read-only until you promote them."
        actions={
          <Button variant="primary" onClick={() => setAdding(true)}>
            <Plus size={16} aria-hidden="true" />
            Add bookmark
          </Button>
        }
        navLeading={
          selectMode ? (
            <NavBarButton onClick={toggleSelectAll} disabled={bookmarks.length === 0}>
              {allSelected ? "Deselect All" : "Select All"}
            </NavBarButton>
          ) : null
        }
        navTrailing={
          selectMode ? (
            <NavBarButton onClick={exitSelectMode} strong>
              Done
            </NavBarButton>
          ) : (
            <>
              <NavBarButton onClick={toggleSelectMode} disabled={bookmarks.length === 0}>
                Select
              </NavBarButton>
              <ActionMenu
                label="View options"
                title="View"
                items={viewItems}
                trigger={{ icon: <SlidersHorizontal size={20} aria-hidden="true" /> }}
              />
              <NavBarButton
                aria-label="Add bookmark"
                icon={<Plus size={22} aria-hidden="true" />}
                onClick={() => setAdding(true)}
              />
            </>
          )
        }
        search={searchForm}
      />

      <div className={mobile ? "as-library" : "as-library as-library--full"}>
        {mobile ? (
        <nav className="as-folder-rail" aria-label="Folders">
          <p className="as-folder-rail__title">Folders</p>
          <PressButton
            className="as-folder-link"
            aria-current={!folderId ? "true" : undefined}
            onClick={() => updateParams({ folder: "" })}
          >
            <span className="as-folder-link__name">All bookmarks</span>
            <span className="as-folder-link__count">{bookmarksQuery.data ? total : ""}</span>
          </PressButton>
          {folders.map((folder) => (
            <PressButton
              key={folder.id}
              className="as-folder-link"
              aria-current={folderId === folder.id ? "true" : undefined}
              onClick={() => updateParams({ folder: folder.id })}
            >
              <span className="as-folder-link__name">
                <Folder size={14} aria-hidden="true" style={{ marginRight: 8 }} />
                {folder.name}
              </span>
              <span className="as-folder-link__count">{folder.count}</span>
            </PressButton>
          ))}
        </nav>
        ) : null}

        <section className="as-library__main" aria-label="Bookmark list">
          {mobile ? null : (
          <FilterBar
            label="Folders"
            value={folderId}
            onChange={(id) => updateParams({ folder: id })}
            chips={[
              { id: "", label: "All bookmarks", count: bookmarksQuery.data ? total : undefined },
              ...folders.map((folder) => ({ id: folder.id, label: folder.name, count: folder.count })),
            ]}
            meta={countText}
          >
              <ActionMenu
                label={`Sort by: ${SORT_LABELS[sort]}`}
                title="Sort by"
                trigger={{ kind: "dropdown", text: SORT_LABELS[sort] }}
                items={(Object.keys(SORT_MENU_LABELS) as SortKey[]).map((key) => ({
                  id: key,
                  label: SORT_MENU_LABELS[key],
                  checked: sort === key,
                  onSelect: () => setSort(key),
                }))}
              />

              <div className="as-layout-toggle" role="group" aria-label="View layout" ref={layoutToggleRef}>
                <SlidingPill className="as-layout-toggle__pill" rect={layoutPill.rect} animate={layoutPill.animate} />
                {phone ? null : (
                  <button
                    type="button"
                    className="as-layout-toggle__btn"
                    aria-pressed={layout === "table"}
                    aria-label="Table view"
                    title="Table view"
                    onClick={() => setLayout("table")}
                  >
                    <List size={15} />
                  </button>
                )}
                <button
                  type="button"
                  className="as-layout-toggle__btn"
                  aria-pressed={layout === "list"}
                  aria-label="List view"
                  title="List view"
                  onClick={() => setLayout("list")}
                >
                  <LayoutList size={15} />
                </button>
                <button
                  type="button"
                  className="as-layout-toggle__btn"
                  aria-pressed={layout === "card"}
                  aria-label="Card view"
                  title="Card view"
                  onClick={() => setLayout("card")}
                >
                  <LayoutPanelTop size={15} />
                </button>
                <button
                  type="button"
                  className="as-layout-toggle__btn"
                  aria-pressed={layout === "grid"}
                  aria-label="Grid view"
                  title="Grid view"
                  onClick={() => setLayout("grid")}
                >
                  <LayoutGrid size={15} />
                </button>
              </div>

              {layout === "grid" && !phone && (
                <div className="as-grid-size">
                  <label className="as-grid-size__label" htmlFor="bookmark-grid-columns">
                    Columns
                  </label>
                  <input
                    id="bookmark-grid-columns"
                    className="as-grid-size__slider"
                    type="range"
                    min={GRID_MIN}
                    max={GRID_MAX}
                    step={1}
                    value={shownColumns}
                    onChange={(event) => setGridColumns(Number(event.target.value))}
                    aria-valuetext={`${shownColumns} columns`}
                  />
                  <output className="as-grid-size__value" htmlFor="bookmark-grid-columns">
                    {shownColumns}
                  </output>
                </div>
              )}

              <Button size="sm" variant="secondary" onClick={() => setManagingFolders(true)}>
                <Folder size={14} aria-hidden="true" />
                Folders
              </Button>

              <Button size="sm" variant="secondary" onClick={() => setShowingDeleted(true)}>
                <Undo2 size={14} aria-hidden="true" />
                Recently deleted
              </Button>

              <Button
                size="sm"
                variant={selectMode ? "primary" : "secondary"}
                aria-pressed={selectMode}
                onClick={toggleSelectMode}
              >
                {selectMode ? "Done" : "Select"}
              </Button>

          </FilterBar>
          )}

          {!mobile && selectMode && selected.size > 0 && (
            <motion.div
              className="as-bulk-bar"
              role="status"
              initial={reducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: DURATIONS.popover, ease: EASE_NAV }}
            >
              <span className="as-bulk-bar__count">{selected.size} selected</span>
              <div className="as-bulk-bar__actions">
                {!allSelected && (
                  <Button variant="tertiary" onClick={toggleSelectAll}>
                    Select all
                  </Button>
                )}
                <Button variant="secondary" onClick={() => setSelected(new Set())}>
                  Clear
                </Button>
                <Button
                  variant="danger"
                  onClick={() => setConfirmingBulk(true)}
                  disabled={bulkDeleteMutation.isPending}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Delete
                </Button>
              </div>
            </motion.div>
          )}

          {bookmarksQuery.isError ? (
            <ErrorState
              message={errorMessage(bookmarksQuery.error)}
              onRetry={() => bookmarksQuery.refetch()}
            />
          ) : null}

          {bookmarksQuery.isLoading ? <LoadingRows rows={8} /> : null}

          {!bookmarksQuery.isLoading && !bookmarksQuery.isError && bookmarks.length === 0 ? (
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

          {/* Table layout */}
          {layout === "table" && bookmarks.length > 0 && (
            <div className="as-table-wrap">
              <table className="as-table as-table--library">
                <caption className="as-visually-hidden">
                  {search ? `Results for "${search}"` : "All curated bookmarks"}
                </caption>
                <thead>
                  <tr>
                    {selectMode && (
                      <th scope="col" className="as-col-select">
                        <input
                          ref={selectAllRef}
                          data-vt="bmx-all"
                          data-vt-class="bm-check"
                          type="checkbox"
                          className="as-checkbox"
                          checked={allSelected}
                          onChange={toggleSelectAll}
                          aria-label="Select all bookmarks"
                        />
                      </th>
                    )}
                    <th scope="col"><span data-vt="bmh-title" data-vt-class="bm-text">Bookmark</span></th>
                    <th scope="col" className="as-col-folder"><span data-vt="bmh-folder" data-vt-class="bm-text">Folder</span></th>
                    <th scope="col" className="as-col-tags"><span data-vt="bmh-tags" data-vt-class="bm-text">Tags</span></th>
                    <th scope="col" className="as-col-saved"><span data-vt="bmh-saved" data-vt-class="bm-text">Saved</span></th>
                    <th scope="col" className="as-col-actions">
                      <span className="as-visually-hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {bookmarks.map((bookmark) => (
                    <tr
                      key={bookmark.id}
                      data-selected={selected.has(bookmark.id) ? "true" : undefined}
                      data-vt={morphName("bm", bookmark.id)}
                    >
                      {selectMode && (
                        <td>
                          <input
                            type="checkbox"
                            className="as-checkbox"
                            data-vt={morphName("bmx", bookmark.id)}
                            data-vt-class="bm-check"
                            checked={selected.has(bookmark.id)}
                            onChange={() => toggleSelect(bookmark.id)}
                            aria-label={`Select ${bookmark.title}`}
                          />
                        </td>
                      )}
                      <td>
                        <div className="as-table__title-cell">
                          <Favicon url={bookmark.faviconUrl} size={16} vt={morphName("bmi", bookmark.id)} />
                          <div>
                            <a
                              data-vt={morphName("bmt", bookmark.id)}
                              data-vt-class="bm-text"
                              className="as-table__title"
                              href={bookmark.url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {bookmark.title}
                            </a>
                            {bookmark.description && (
                              <p className="as-table__desc" data-vt={morphName("bmd", bookmark.id)} data-vt-class="bm-text">{bookmark.description}</p>
                            )}
                            <span className="as-table__url" data-vt={morphName("bmu", bookmark.id)} data-vt-class="bm-text">{hostname(bookmark.url)}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="as-morph-box" data-vt={morphName("bmf", bookmark.id)} data-vt-class="bm-text">
                          <Badge variant="neutral">
                            <span
                              className="as-folder-dot"
                              data-folder={bookmark.folderName === "Inbox" ? "inbox" : undefined}
                              aria-hidden="true"
                            />
                            {bookmark.folderName}
                          </Badge>
                        </span>
                      </td>
                      <td>
                        <span className="as-tag-list" data-vt={morphName("bmg", bookmark.id)} data-vt-class="bm-text">
                          {bookmark.tags.slice(0, 3).map((tag) => (
                            <Badge key={`${tag.name}-${tag.source}`} variant="neutral">
                              {tag.name}
                            </Badge>
                          ))}
                          {!bookmark.tags.length ? <span className="as-muted">—</span> : null}
                        </span>
                      </td>
                      <td>
                        <time className="as-muted" dateTime={bookmark.createdAt} data-vt={morphName("bmw", bookmark.id)} data-vt-class="bm-text">
                          {formatRelativeTime(bookmark.createdAt)}
                        </time>
                      </td>
                      <td>
                        <div className="as-table__actions">
                          {rowMenu(bookmark)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* List layout. On a phone, rows swipe: right edits, left deletes. */}
          {layout === "list" && bookmarks.length > 0 && (
            <div className="as-bm-list">
              {bookmarks.map((bookmark) => (
                <SwipeRow
                  key={bookmark.id}
                  enabled={phone && !selectMode}
                  onSwipeRight={() => setEditing(bookmark)}
                  onSwipeLeft={() => setDeleting(bookmark)}
                >
                  <div
                    className={pressClass("as-bm-list__item")}
                    data-appear=""
                    data-vt={morphName("bm", bookmark.id)}
                    data-selected={selected.has(bookmark.id) ? "true" : undefined}
                    data-select-mode={selectMode ? "true" : undefined}
                    onClick={(event) => selectOnTap(event, bookmark.id)}
                  >
                    {selectMode && (
                      <SelectBox
                        checked={selected.has(bookmark.id)}
                        title={bookmark.title}
                        onChange={() => toggleSelect(bookmark.id)}
                        vt={morphName("bmx", bookmark.id)}
                      />
                    )}
                    <Favicon url={bookmark.faviconUrl} size={18} vt={morphName("bmi", bookmark.id)} />
                    <div className="as-bm-list__body">
                      <a
                        data-vt={morphName("bmt", bookmark.id)}
                        data-vt-class="bm-text"
                        className="as-bm-list__title"
                        href={bookmark.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {bookmark.title}
                      </a>
                      {bookmark.description && (
                        <p className="as-bm-list__desc" data-vt={morphName("bmd", bookmark.id)} data-vt-class="bm-text">{bookmark.description}</p>
                      )}
                      <div className="as-bm-list__meta">
                        <span className="as-muted as-mono" style={{ fontSize: 12 }} data-vt={morphName("bmu", bookmark.id)} data-vt-class="bm-text">
                          {hostname(bookmark.url)}
                        </span>
                        <span className="as-tag-list" data-vt={morphName("bmg", bookmark.id)} data-vt-class="bm-text">
                          {bookmark.tags.slice(0, 3).map((tag) => (
                            <Badge key={`${tag.name}-${tag.source}`} variant="neutral">
                              {tag.name}
                            </Badge>
                          ))}
                        </span>
                        <time className="as-muted" dateTime={bookmark.createdAt} style={{ fontSize: 12 }} data-vt={morphName("bmw", bookmark.id)} data-vt-class="bm-text">
                          {formatRelativeTime(bookmark.createdAt)}
                        </time>
                      </div>
                    </div>
                    <div className="as-table__actions">
                      {rowMenu(bookmark)}
                    </div>
                  </div>
                </SwipeRow>
              ))}
            </div>
          )}

          {/* Card layout */}
          {layout === "card" && bookmarks.length > 0 && (
            <div className="as-bm-cards">
              {bookmarks.map((bookmark) => (
                <PressArticle
                  key={bookmark.id}
                  className={mobile ? "as-card as-card--mobile" : "as-card"}
                  data-appear={mobile ? "" : undefined}
                  data-selected={selected.has(bookmark.id) ? "true" : undefined}
                  data-select-mode={selectMode ? "true" : undefined}
                  data-vt={morphName("bm", bookmark.id)}
                  onClick={(event) => selectOnTap(event, bookmark.id)}
                >
                  {selectMode && (
                    <SelectBox
                      className="as-card__select-wrap"
                      checked={selected.has(bookmark.id)}
                      title={bookmark.title}
                      onChange={() => toggleSelect(bookmark.id)}
                      vt={morphName("bmx", bookmark.id)}
                    />
                  )}
                  {mobile && !bookmark.coverUrl ? null : (
                    <a
                      href={bookmark.url}
                      target="_blank"
                      rel="noreferrer"
                      className="as-card__cover-link"
                      data-vt={morphName("bmc", bookmark.id)}
                      tabIndex={-1}
                      aria-hidden="true"
                    >
                      <CoverImage url={bookmark.coverUrl} title={bookmark.title} compact={mobile} />
                    </a>
                  )}
                  <div className="as-card__body">
                    <div className="as-card__header">
                      <Favicon url={bookmark.faviconUrl} size={14} vt={morphName("bmi", bookmark.id)} />
                      <span className="as-card__domain" data-vt={morphName("bmu", bookmark.id)} data-vt-class="bm-text">{hostname(bookmark.url)}</span>
                    </div>
                    <a
                      data-vt={morphName("bmt", bookmark.id)}
                      data-vt-class="bm-text"
                      className="as-card__title"
                      href={bookmark.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {bookmark.title}
                    </a>
                    {bookmark.description && <p className="as-card__desc" data-vt={morphName("bmd", bookmark.id)} data-vt-class="bm-text">{bookmark.description}</p>}
                    <div className="as-card__footer">
                      <span className="as-tag-list" data-vt={morphName("bmg", bookmark.id)} data-vt-class="bm-text">
                        {bookmark.tags.slice(0, 2).map((tag) => (
                          <Badge key={`${tag.name}-${tag.source}`} variant="neutral">
                            {tag.name}
                          </Badge>
                        ))}
                      </span>
                    </div>
                  </div>
                  <div className="as-card__actions">
                    {rowMenu(bookmark)}
                  </div>
                </PressArticle>
              ))}
            </div>
          )}

          {/* Grid layout */}
          {layout === "grid" && bookmarks.length > 0 && (
            <div
              className="as-bm-grid"
              style={{ "--as-grid-cols": gridColumns } as CSSProperties}
              data-columns={gridColumns}
            >
              {bookmarks.map((bookmark) => (
                <PressArticle
                  key={bookmark.id}
                  className={mobile ? "as-tile as-tile--mobile" : "as-tile"}
                  data-appear={mobile ? "" : undefined}
                  data-selected={selected.has(bookmark.id) ? "true" : undefined}
                  data-select-mode={selectMode ? "true" : undefined}
                  data-vt={morphName("bm", bookmark.id)}
                  onClick={(event) => selectOnTap(event, bookmark.id)}
                >
                  {selectMode && (
                    <SelectBox
                      className="as-card__select-wrap"
                      checked={selected.has(bookmark.id)}
                      title={bookmark.title}
                      onChange={() => toggleSelect(bookmark.id)}
                      vt={morphName("bmx", bookmark.id)}
                    />
                  )}
                  {mobile && !bookmark.coverUrl ? null : (
                    <a
                      href={bookmark.url}
                      target="_blank"
                      rel="noreferrer"
                      className="as-card__cover-link"
                      data-vt={morphName("bmc", bookmark.id)}
                      tabIndex={-1}
                      aria-hidden="true"
                    >
                      <CoverImage url={bookmark.coverUrl} title={bookmark.title} compact={mobile} />
                    </a>
                  )}
                  <div className="as-tile__body">
                    <a
                      data-vt={morphName("bmt", bookmark.id)}
                      data-vt-class="bm-text"
                      className="as-tile__title"
                      href={bookmark.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {bookmark.title}
                    </a>
                    <div className="as-tile__footer">
                      <span className="as-tile__domain">
                        <Favicon url={bookmark.faviconUrl} size={12} vt={morphName("bmi", bookmark.id)} />
                        <span className="as-truncate" data-vt={morphName("bmu", bookmark.id)} data-vt-class="bm-text">{hostname(bookmark.url)}</span>
                      </span>
                    </div>
                  </div>
                  <div className="as-card__actions">
                    {rowMenu(bookmark)}
                  </div>
                </PressArticle>
              ))}
            </div>
          )}
        </section>
      </div>

      {mobile && selectMode ? (
        <div className="as-select-toolbar" data-glass="toolbar" role="toolbar" aria-label="Selection actions">
          <button
            type="button"
            className={`as-select-toolbar__button ${BAR_PRESS}`}
            disabled={selected.size === 0 || bulkDeleteMutation.isPending}
            onClick={() => setConfirmingBulk(true)}
          >
            <Trash2 size={20} aria-hidden="true" />
            Delete{selected.size > 0 ? ` ${selected.size}` : ""}
          </button>
        </div>
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        title="Delete this bookmark?"
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        pending={deleteMutation.isPending}
        onConfirm={() => {
          if (!deleting) return;
          haptic("warning");
          deleteMutation.mutate(deleting.id);
        }}
        onCancel={() => setDeleting(null)}
      >
        <p>
          <strong>{deleting?.title}</strong> is removed from your library and from every paired
          browser. It stays in Recently deleted for 90 days, where you can restore it.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmingBulk}
        title={`Delete ${selected.size} bookmark${selected.size === 1 ? "" : "s"}?`}
        confirmLabel={`Delete ${selected.size}`}
        pendingLabel="Deleting…"
        pending={bulkDeleteMutation.isPending}
        onConfirm={() => {
          haptic("warning");
          bulkDeleteMutation.mutate(Array.from(selected));
        }}
        onCancel={() => setConfirmingBulk(false)}
      >
        <p>
          The selected bookmarks are removed from your library and from every paired browser. They
          stay in Recently deleted for 90 days, where you can restore them.
        </p>
      </ConfirmDialog>

      <AddBookmarkDialog
        open={adding}
        onClose={() => {
          setAdding(false);
          updateParams({ new: false });
        }}
      />

      <EditBookmarkDialog bookmark={editing} onClose={() => setEditing(null)} />

      <FoldersDialog open={managingFolders} onClose={() => setManagingFolders(false)} />

      <RecentlyDeletedDialog open={showingDeleted} onClose={() => setShowingDeleted(false)} />
    </>
  );
}
