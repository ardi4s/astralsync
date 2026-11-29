import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Folder, Pencil, Plus, RefreshCw, SlidersHorizontal, Trash2, Undo2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { BrowserChips } from "../components/app/BrowserChips";
import { childFolders, FolderRows } from "../components/app/FolderRows";
import { PageHeader } from "../components/app/PageHeader";
import { AddBookmarkDialog } from "../components/dashboard/AddBookmarkDialog";
import { EditBookmarkDialog } from "../components/dashboard/EditBookmarkDialog";
import { FoldersDialog } from "../components/dashboard/FoldersDialog";
import { RecentlyDeletedDialog } from "../components/dashboard/RecentlyDeletedDialog";
import { BookmarkCards } from "../components/library/BookmarkCards";
import { BookmarkGrid } from "../components/library/BookmarkGrid";
import { BookmarkList } from "../components/library/BookmarkList";
import { BookmarkTable } from "../components/library/BookmarkTable";
import { BulkBar } from "../components/library/BulkBar";
import { GridSizeControl } from "../components/library/GridSizeControl";
import { LayoutToggle } from "../components/library/LayoutToggle";
import { LibraryEmpty } from "../components/library/LibraryEmpty";
import { SelectToolbar } from "../components/library/SelectToolbar";
import { ActionMenu, type MenuItem } from "../components/ui/ActionMenu";
import { Button } from "../components/ui/Button";
import { FilterBar } from "../components/ui/FilterBar";
import { NavBarButton } from "../components/ui/NavBarButton";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { ErrorState, LoadingRows } from "../components/ui/StateViews";
import { bulkDeleteBookmarks, fetchBookmarkMetadata, getBookmarks } from "../lib/api";
import { browserChips, filterBookmarksByBrowser, parseBrowser } from "../lib/browserFilter";
import { errorMessage, hostname } from "../lib/format";
import {
  clampGridColumns,
  effectiveLayout,
  readGridColumns,
  readStoredLayout,
  writeGridColumns,
  writeLayout,
  type Layout,
} from "../lib/layout";
import { flattenFolders, foldersWithBookmarks, foldersWithContent } from "../lib/folderTree";
import { haptic } from "../lib/haptics";
import { runMorph } from "../lib/layoutMorph";
import { dropFromLists } from "../lib/dropFromLists";
import { useToast } from "../lib/toast";
import type { Bookmark as BookmarkType } from "../lib/types";
import { MOBILE_SHELL_QUERY, PHONE_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import { useTransientBack } from "../lib/useTransientBack";
import { library, libraryMain } from "./BookmarksPage.styles";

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

export function BookmarksPage() {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [adding, setAdding] = useState(params.get("new") === "1");
  const [managingFolders, setManagingFolders] = useState(false);
  const [showingDeleted, setShowingDeleted] = useState(params.get("deleted") === "1");
  const [editing, setEditing] = useState<BookmarkType | null>(null);
  const [deleting, setDeleting] = useState<BookmarkType | null>(null);
  const [confirmingBulk, setConfirmingBulk] = useState(false);
  const [storedLayout, setLayout] = useLayout();
  const phone = useMediaQuery(PHONE_QUERY);
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const layout = effectiveLayout(storedLayout, phone);
  const [gridColumns, shownColumns, setGridColumns] = useGridColumns();
  const [sort, setSort] = useState<SortKey>("newest");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const folderId = params.get("folder") ?? "";
  const search = params.get("q") ?? "";
  const showAll = params.get("all") === "1";
  // A tag from Home (or a typed link): a flat list of the bookmarks that carry it.
  const tag = (params.get("tag") ?? "").trim().toLowerCase();
  // Phone: the browser chip. It is a flat list of what one browser saved, across folders.
  const device = mobile ? parseBrowser(params.get("device")) : "";

  // Clear selection when the list changes.
  useEffect(() => {
    setSelected(new Set());
  }, [search, folderId, sort, device, tag]);

  const bookmarksQuery = useQuery({
    queryKey: ["bookmarks", search, folderId, sort, tag],
    queryFn: () =>
      getBookmarks({
        q: search || undefined,
        folderId: folderId || undefined,
        tag: tag || undefined,
        sort: sort !== "newest" ? sort : undefined,
      }),
    // A new search, folder, sort or tag keeps the current rows until the answer arrives, so the
    // list glides to the result (lib/listMotion.ts) instead of cutting to a skeleton and back.
    placeholderData: keepPreviousData,
  });

  /**
   * Refresh in the background. The server has already answered, so the dialog closes and the
   * toast shows at once; waiting for the refetches made "Deleting…" hang for seconds. The
   * deleted rows leave the lists now (`dropFromLists`), and the refetch confirms it.
   */
  function refreshLists(removedIds: string[] = []) {
    if (removedIds.length > 0) dropFromLists(queryClient, new Set(removedIds));
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
      queryClient.invalidateQueries({ queryKey: ["folders"] }),
      queryClient.invalidateQueries({ queryKey: ["overview"] }),
    ]);
  }

  const deleteMutation = useMutation({
    mutationFn: (id: string) => bulkDeleteBookmarks([id]),
    onSuccess: (_result, id) => {
      notify("Bookmark deleted.", "success");
      refreshLists([id]);
    },
    onError: (error) => notify(errorMessage(error), "danger"),
    onSettled: () => setDeleting(null),
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: string[]) => bulkDeleteBookmarks(ids),
    onSuccess: (result, ids) => {
      setSelected(new Set());
      notify(`${result.deleted} bookmark${result.deleted !== 1 ? "s" : ""} deleted.`, "success");
      refreshLists(ids);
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

  function chooseBrowser(id: string) {
    const draft = new URLSearchParams(params);
    if (id) draft.set("device", id);
    else draft.delete("device");
    setParams(draft, { replace: true });
  }

  function clearTag() {
    const draft = new URLSearchParams(params);
    draft.delete("tag");
    setParams(draft, { replace: true });
  }

  function updateParams(next: { q?: string; folder?: string; new?: boolean; deleted?: boolean }) {
    const draft = new URLSearchParams(params);
    if (next.q !== undefined) {
      if (next.q.trim()) draft.set("q", next.q.trim());
      else draft.delete("q");
    }
    if (next.folder !== undefined) {
      if (next.folder) draft.set("folder", next.folder);
      else draft.delete("folder");
    }
    if (next.deleted === false) draft.delete("deleted");
    if (next.new !== undefined) {
      if (next.new) draft.set("new", "1");
      else draft.delete("new");
    }
    setParams(draft, { replace: true });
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

  const inScope = useMemo(() => bookmarksQuery.data?.bookmarks ?? [], [bookmarksQuery.data?.bookmarks]);
  const browsers = useMemo(() => browserChips(inScope), [inScope]);
  const bookmarks = useMemo(() => filterBookmarksByBrowser(inScope, device), [inScope, device]);
  const folders = flattenFolders(bookmarksQuery.data?.folders ?? []).map((row) => ({ ...row.folder, name: row.path }));
  const total = bookmarksQuery.data?.total ?? 0;
  // "All bookmarks" is the whole vault, whatever the search or folder narrows the list to.
  const vaultTotal = (bookmarksQuery.data?.folders ?? []).reduce((sum, folder) => sum + folder.count, 0);
  const pillFolders = foldersWithBookmarks(folders, folderId);

  // Phone: Library opens on the folders. A folder, "All bookmarks" or a search opens the list.
  const allFolders = bookmarksQuery.data?.folders ?? [];
  const filledFolders = foldersWithContent(allFolders, folderId);
  const currentFolder = folderId
    ? allFolders.find((folder) => folder.id === folderId || (folderId === "stash" && folder.systemKind === "stash"))
    : undefined;
  const atRoot = mobile && !folderId && !search && !showAll && !device && !tag;
  // Folders show at the root and inside a folder; "All bookmarks" and a search are flat lists.
  const folderRows =
    mobile && !search && !device && !tag && (atRoot || currentFolder) ? childFolders(filledFolders, atRoot ? null : (currentFolder?.id ?? null)) : [];
  const parentFolder = currentFolder?.parentId ? allFolders.find((folder) => folder.id === currentFolder.parentId) : undefined;
  const listed = atRoot ? [] : bookmarks;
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

  const shownTotal = device ? bookmarks.length : total;
  const countText = bookmarksQuery.data
    ? `${shownTotal} ${shownTotal === 1 ? "bookmark" : "bookmarks"}`
    : "";

  const screenTitle = search ? "Results" : tag ? `#${tag}` : atRoot ? "Library" : showAll ? "All bookmarks" : (currentFolder?.name ?? "Library");
  const backTo = search
    ? `/search?q=${encodeURIComponent(search)}`
    : tag
      ? "/"
      : parentFolder
      ? `/bookmarks?folder=${encodeURIComponent(parentFolder.id)}`
      : "/bookmarks";
  const topFolders = childFolders(allFolders, null);
  const screenSubtitle = !bookmarksQuery.data
    ? undefined
    : search
      ? `${total} ${total === 1 ? "match" : "matches"} for “${search}”`
      : tag
      ? `${total} ${total === 1 ? "bookmark" : "bookmarks"} tagged ${tag}`
      : atRoot
      ? `${total} ${total === 1 ? "bookmark" : "bookmarks"} in ${topFolders.length} ${topFolders.length === 1 ? "folder" : "folders"}`
      : countText || undefined;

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
        title={mobile ? (selectMode ? (selected.size ? `${selected.size} Selected` : "Select Items") : screenTitle) : "Bookmarks"}
        subtitle={mobile && !selectMode ? screenSubtitle : undefined}
        backTo={mobile && (search || folderId || showAll || tag) ? backTo : undefined}
        backLabel={
          mobile && (search || folderId || showAll || tag)
            ? search
              ? "Search"
              : tag
                ? "Vault"
                : (parentFolder?.name ?? "Library")
            : undefined
        }
        search={
          mobile && !selectMode ? (
            <BrowserChips browsers={browsers} value={device} onChange={chooseBrowser} total={inScope.length} />
          ) : undefined
        }
        description="Curated links sync both ways. History and tabs stay read-only until you keep them."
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
              {atRoot ? null : (
                <NavBarButton onClick={toggleSelectMode} disabled={bookmarks.length === 0}>
                  Select
                </NavBarButton>
              )}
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
      />

      <div className={library()}>
        <section className={libraryMain()} aria-label="Bookmark list">
          {mobile ? null : (
            <FilterBar
              label="Folders"
              value={folderId}
              onChange={(id) => updateParams({ folder: id })}
              chips={[
                { id: "", label: "All bookmarks", count: bookmarksQuery.data ? vaultTotal : undefined },
                ...pillFolders.map((folder) => ({ id: folder.id, label: folder.name, count: folder.count })),
              ]}
              meta={tag ? `Tagged ${tag} · ${countText}` : countText}
            >
              {tag ? (
                <Button size="sm" variant="secondary" onClick={clearTag} aria-label={`Clear tag ${tag}`}>
                  <X size={14} aria-hidden="true" />#{tag}
                </Button>
              ) : null}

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

              <LayoutToggle layout={layout} onChange={setLayout} phone={phone} />

              {layout === "grid" && !phone && <GridSizeControl value={shownColumns} onChange={setGridColumns} />}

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
            <BulkBar
              count={selected.size}
              allSelected={allSelected}
              deleting={bulkDeleteMutation.isPending}
              onSelectAll={toggleSelectAll}
              onClear={() => setSelected(new Set())}
              onDelete={() => setConfirmingBulk(true)}
            />
          )}

          {bookmarksQuery.isError ? (
            <ErrorState
              message={errorMessage(bookmarksQuery.error)}
              onRetry={() => bookmarksQuery.refetch()}
            />
          ) : null}

          {bookmarksQuery.isLoading ? <LoadingRows rows={8} /> : null}

          {folderRows.length > 0 ? <FolderRows folders={folderRows} allCount={atRoot ? vaultTotal : undefined} /> : null}

          {!atRoot && !bookmarksQuery.isLoading && !bookmarksQuery.isError && bookmarks.length === 0 && folderRows.length === 0 ? (
            <LibraryEmpty filtered={Boolean(search || folderId || device || tag)} onAdd={() => setAdding(true)} />
          ) : null}

          {layout === "table" && listed.length > 0 && (
            <BookmarkTable
              bookmarks={bookmarks}
              caption={search ? `Results for "${search}"` : "All curated bookmarks"}
              selectMode={selectMode}
              selected={selected}
              allSelected={allSelected}
              selectAllRef={selectAllRef}
              onToggleAll={toggleSelectAll}
              onToggle={toggleSelect}
              renderMenu={rowMenu}
            />
          )}

          {/* On a phone, list rows swipe: right edits, left deletes. */}
          {layout === "list" && listed.length > 0 && (
            <BookmarkList
              bookmarks={bookmarks}
              selectMode={selectMode}
              selected={selected}
              swipeable={phone}
              detail={mobile}
              onEdit={setEditing}
              onDelete={setDeleting}
              onToggle={toggleSelect}
              onTap={selectOnTap}
              renderMenu={rowMenu}
            />
          )}

          {layout === "card" && listed.length > 0 && (
            <BookmarkCards
              bookmarks={bookmarks}
              mobile={mobile}
              selectMode={selectMode}
              selected={selected}
              onToggle={toggleSelect}
              onTap={selectOnTap}
              renderMenu={rowMenu}
            />
          )}

          {layout === "grid" && listed.length > 0 && (
            <BookmarkGrid
              bookmarks={bookmarks}
              columns={gridColumns}
              mobile={mobile}
              selectMode={selectMode}
              selected={selected}
              onToggle={toggleSelect}
              onTap={selectOnTap}
              renderMenu={rowMenu}
            />
          )}
        </section>
      </div>

      {mobile && selectMode ? (
        <SelectToolbar
          count={selected.size}
          deleting={bulkDeleteMutation.isPending}
          onDelete={() => setConfirmingBulk(true)}
        />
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

      <RecentlyDeletedDialog
        open={showingDeleted}
        onClose={() => {
          setShowingDeleted(false);
          if (params.get("deleted")) updateParams({ deleted: false });
        }}
      />
    </>
  );
}
