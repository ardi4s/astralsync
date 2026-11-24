import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fieldError } from "../../ui/FormControl";
import { Undo2 } from "lucide-react";
import { getDeletedBookmarks, restoreBookmark } from "../../../lib/api";
import { errorMessage, formatRelativeTime, hostname } from "../../../lib/format";
import { useToast } from "../../../lib/toast";
import { Button } from "../../ui/Button";
import { Modal } from "../../ui/Modal";
import { list, meta, note, row, text, title } from "./RecentlyDeletedDialog.styles";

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
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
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
                  {hostname(bookmark.url)} · deleted {formatRelativeTime(bookmark.deletedAt)} · from{" "}
                  {bookmark.folderExists ? bookmark.folderName : `${bookmark.folderName} (gone, restores to Inbox)`}
                </span>
              </div>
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
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
