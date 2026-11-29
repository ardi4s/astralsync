import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fieldError } from "../../ui/FormControl";
import { Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { getDeletedBookmarks, purgeAllDeletedBookmarks, purgeDeletedBookmark, restoreBookmark } from "../../../lib/api";
import { errorMessage, formatRelativeTime, hostname } from "../../../lib/format";
import { useToast } from "../../../lib/toast";
import { Button } from "../../ui/Button";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { Modal } from "../../ui/Modal";
import { actions, host, list, meta, note, row, text, title } from "./RecentlyDeletedDialog.styles";

type Props = {
  open: boolean;
  onClose: () => void;
};

/** Deleted bookmarks, kept for a while so a mistake or a stale browser can be undone. */
export function RecentlyDeletedDialog({ open, onClose }: Props) {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const query = useQuery({ queryKey: ["bookmarks", "deleted"], queryFn: getDeletedBookmarks, enabled: open });
  const bookmarks = query.data?.bookmarks ?? [];
  const days = query.data?.retentionDays ?? 90;

  // What the owner is asked to delete for good: one bookmark, or all of them.
  const [confirming, setConfirming] = useState<{ id: string; title: string } | "all" | null>(null);

  const purge = useMutation({
    mutationFn: (target: { id: string } | "all") =>
      target === "all" ? purgeAllDeletedBookmarks() : purgeDeletedBookmark(target.id),
    onSuccess: (result) => {
      setConfirming(null);
      notify(result.purged === 1 ? "Deleted forever." : `${result.purged} bookmarks deleted forever.`, "success");
      void queryClient.invalidateQueries({ queryKey: ["bookmarks", "deleted"] });
    },
    onError: (error) => {
      setConfirming(null);
      notify(errorMessage(error), "danger");
    },
  });

  const restore = useMutation({
    mutationFn: (id: string) => restoreBookmark(id),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
        queryClient.invalidateQueries({ queryKey: ["folders"] }),
        queryClient.invalidateQueries({ queryKey: ["overview"] }),
      ]);
      notify(`Restored “${result.bookmark.title}”.`, "success");
    },
    onError: (error) => notify(errorMessage(error), "danger"),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Recently deleted"
      description={`Deleted bookmarks are kept for ${days} days. Restoring one brings it back to every paired browser.`}
      footer={
        <>
          {bookmarks.length > 0 ? (
            <Button variant="danger" onClick={() => setConfirming("all")}>
              Empty trash
            </Button>
          ) : null}
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      {query.isError ? (
        <p className={fieldError()} role="alert">
          {errorMessage(query.error)}
        </p>
      ) : query.isLoading ? (
        <p className={note()} aria-busy="true">
          Loading…
        </p>
      ) : bookmarks.length === 0 ? (
        <p className={note()}>Nothing was deleted in the last {days} days.</p>
      ) : (
        <ul className={list()} aria-label="Deleted bookmarks">
          {bookmarks.map((bookmark) => (
            <li key={bookmark.id} className={row()}>
              <div className={text()}>
                <span className={title()}>{bookmark.title}</span>
                <span className={meta()}>
                  <span className={host()}>{hostname(bookmark.url)}</span> · deleted {formatRelativeTime(bookmark.deletedAt)} · from{" "}
                  {bookmark.folderExists ? bookmark.folderName : `${bookmark.folderName} (gone, restores to Stash)`}
                </span>
              </div>
              <div className={actions()}>
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={`Restore ${bookmark.title}`}
                  disabled={restore.isPending && restore.variables === bookmark.id}
                  onClick={() => restore.mutate(bookmark.id)}
                >
                  <Undo2 size={14} aria-hidden="true" />
                  Restore
                </Button>
                <Button
                  size="sm"
                  variant="tertiary"
                  aria-label={`Delete ${bookmark.title} forever`}
                  onClick={() => setConfirming({ id: bookmark.id, title: bookmark.title })}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={confirming !== null}
        title={confirming === "all" ? "Empty Recently deleted?" : "Delete forever?"}
        confirmLabel={confirming === "all" ? "Delete all forever" : "Delete forever"}
        pendingLabel="Deleting…"
        pending={purge.isPending}
        onCancel={() => setConfirming(null)}
        onConfirm={() => confirming && purge.mutate(confirming)}
      >
        <p>
          {confirming === "all"
            ? `All ${bookmarks.length} bookmarks here are removed for good.`
            : confirming
              ? `“${confirming.title}” is removed for good.`
              : ""}{" "}
          This cannot be undone and it cannot be restored later.
        </p>
      </ConfirmDialog>
    </Modal>
  );
}
