import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { tagHue } from "../lib/tagColor";
import { tagTone } from "../components/library/TagBadge";
import { Copy, RefreshCw, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { PageHeader } from "../components/app/PageHeader";
import { EditBookmarkDialog } from "../components/dashboard/EditBookmarkDialog";
import { ActionMenu, type MenuItem } from "../components/ui/ActionMenu";
import { Button } from "../components/ui/Button";
import { button } from "../components/ui/Button/Button.styles";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { PushLink } from "../components/ui/PushLink";
import { EmptyState, ErrorState, LoadingRows } from "../components/ui/StateViews";
import { ApiError, bulkDeleteBookmarks, fetchBookmarkMetadata, getBookmark } from "../lib/api";
import { cn } from "../lib/cn";
import { dropFromLists } from "../lib/dropFromLists";
import { errorMessage, formatRelativeTime, hostInitial, hostname, pathname } from "../lib/format";
import { haptic } from "../lib/haptics";
import { useToast } from "../lib/toast";
import { usePress } from "../lib/usePress";
import { MOBILE_SHELL_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import {
  actions,
  address,
  chip,
  chips,
  copy,
  detail,
  heading,
  hero,
  heroImage,
  heroInitial,
  meta,
  state,
} from "./BookmarkDetailPage.styles";

/** One bookmark, full screen. Phone only: on a wide screen the library list already shows everything. */
export function BookmarkDetailPage() {
  const { id = "" } = useParams();
  const mobile = useMediaQuery(MOBILE_SHELL_QUERY);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const press = usePress();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);

  // Under "bookmarks" so every edit, delete and refresh that invalidates the list refreshes this too.
  const query = useQuery({ queryKey: ["bookmarks", "detail", id], queryFn: () => getBookmark(id), enabled: mobile });
  const bookmark = query.data?.bookmark;

  const remove = useMutation({
    mutationFn: () => bulkDeleteBookmarks([id]),
    onSuccess: () => {
      // The server has answered: leave now and refresh in the background.
      notify("Bookmark deleted.", "success");
      dropFromLists(queryClient, new Set([id]));
      navigate("/bookmarks", { replace: true });
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
        queryClient.invalidateQueries({ queryKey: ["overview"] }),
        queryClient.invalidateQueries({ queryKey: ["folders"] }),
      ]);
    },
    onError: (error) => notify(errorMessage(error), "danger"),
    onSettled: () => setDeleting(false),
  });

  const refresh = useMutation({
    mutationFn: () => fetchBookmarkMetadata(id),
    onSuccess: () => {
      // The refresh runs in the background on the server.
      setTimeout(() => void queryClient.invalidateQueries({ queryKey: ["bookmarks"] }), 2000);
      notify("Fetching metadata…", "success");
    },
    onError: (error) => notify(errorMessage(error), "danger"),
  });

  if (!mobile) return <Navigate to="/bookmarks" replace />;

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      notify("Link copied.", "success");
    } catch {
      notify("Clipboard access was blocked.", "danger");
    }
  }

  const backTo = bookmark?.folderId ? `/bookmarks?folder=${encodeURIComponent(bookmark.folderId)}` : "/bookmarks";
  const menu: MenuItem[] = bookmark
    ? [
        { id: "copy", label: "Copy link", icon: <Copy size={16} aria-hidden="true" />, onSelect: () => void copyUrl(bookmark.url) },
        {
          id: "refresh",
          label: "Refresh cover and details",
          icon: <RefreshCw size={16} aria-hidden="true" />,
          onSelect: () => refresh.mutate(),
        },
      ]
    : [];

  return (
    <>
      <PageHeader
        bare
        title={bookmark?.title ?? "Bookmark"}
        backTo={backTo}
        backLabel={bookmark?.folderName || "Library"}
        navTrailing={bookmark ? <ActionMenu label="More actions" title={bookmark.title} items={menu} /> : null}
      />

      {query.isLoading ? (
        <div className={state()}>
          <LoadingRows rows={4} />
        </div>
      ) : null}

      {query.isError ? (
        <div className={state()}>
          {query.error instanceof ApiError && query.error.status === 404 ? (
            <EmptyState title="Bookmark not found" description="It may have been deleted. Recently deleted keeps it for 90 days." />
          ) : (
            <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />
          )}
        </div>
      ) : null}

      {bookmark ? (
        <article className={detail()} data-appear="">
          <div className={hero()}>
            {bookmark.coverUrl && !coverFailed ? (
              <img className={heroImage()} src={bookmark.coverUrl} alt="" onError={() => setCoverFailed(true)} />
            ) : (
              <span className={heroInitial()} aria-hidden="true">
                {hostInitial(bookmark.url)}
              </span>
            )}
          </div>

          <h1 className={heading()}>{bookmark.title}</h1>
          <a className={address()} href={bookmark.url} target="_blank" rel="noreferrer">
            {hostname(bookmark.url)}
            {pathname(bookmark.url)}
          </a>

          <ul className={chips()} aria-label="Folder and tags">
            {bookmark.folderName ? (
              <li>
                <PushLink
                  className={chip({ link: true })}
                  to={`/bookmarks?folder=${encodeURIComponent(bookmark.folderId)}`}
                  direction="forward"
                >
                  {bookmark.folderName}
                </PushLink>
              </li>
            ) : null}
            {bookmark.tags.map((tag) => (
              <li key={`${tag.name}-${tag.source}`}>
                <PushLink
                  className={cn(chip({ link: true }), tagTone({ hue: tagHue(tag.name) }))}
                  to={`/bookmarks?tag=${encodeURIComponent(tag.name)}`}
                  direction="forward"
                  data-tag-hue={tagHue(tag.name)}
                >
                  {tag.name}
                </PushLink>
              </li>
            ))}
          </ul>

          {bookmark.description ? <p className={copy()}>{bookmark.description}</p> : null}
          <p className={meta()}>Saved {formatRelativeTime(bookmark.createdAt)}</p>

          <div className={actions()}>
            <motion.a
              className={cn(button({ variant: "primary", size: "lg" }), "flex-1")}
              href={bookmark.url}
              target="_blank"
              rel="noreferrer"
              {...press}
            >
              Open
            </motion.a>
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button
              variant="danger"
              size="lg"
              aria-label="Delete"
              className="size-[50px] flex-none"
              onClick={() => setDeleting(true)}
            >
              <Trash2 size={20} aria-hidden="true" />
            </Button>
          </div>
        </article>
      ) : null}

      <EditBookmarkDialog bookmark={editing ? (bookmark ?? null) : null} onClose={() => setEditing(false)} />

      <ConfirmDialog
        open={deleting}
        title="Delete this bookmark?"
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        pending={remove.isPending}
        onConfirm={() => {
          haptic("warning");
          remove.mutate();
        }}
        onCancel={() => setDeleting(false)}
      >
        <p>
          <strong>{bookmark?.title}</strong> is removed from your library and from every paired browser. It stays in
          Recently deleted for 90 days, where you can restore it.
        </p>
      </ConfirmDialog>
    </>
  );
}
