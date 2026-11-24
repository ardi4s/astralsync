import { formControl } from "../../ui/FormControl";
import { cn } from "../../../lib/cn";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { createBookmark, getFolders } from "../../../lib/api";
import { flattenFolders } from "../../../lib/folderTree";
import { errorMessage } from "../../../lib/format";
import { useToast } from "../../../lib/toast";
import { Button } from "../../ui/Button";
import { StatusButton } from "../../ui/StatusButton";
import { Modal } from "../../ui/Modal";
import { form, optional } from "./AddBookmarkDialog.styles";

type AddBookmarkDialogProps = {
  open: boolean;
  onClose: () => void;
  initialUrl?: string;
  initialTitle?: string;
};

export function AddBookmarkDialog({
  open,
  onClose,
  initialUrl = "",
  initialTitle = "",
}: AddBookmarkDialogProps) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [url, setUrl] = useState(initialUrl);
  const [title, setTitle] = useState(initialTitle);
  const [folderId, setFolderId] = useState("");
  const [validation, setValidation] = useState("");
  const [saved, setSaved] = useState(false);

  const foldersQuery = useQuery({
    queryKey: ["folders"],
    queryFn: getFolders,
    enabled: open,
  });

  useEffect(() => {
    if (!open) return;
    setUrl(initialUrl);
    setTitle(initialTitle);
    setFolderId("");
    setValidation("");
    setSaved(false);
  }, [initialTitle, initialUrl, open]);

  const mutation = useMutation({
    mutationFn: createBookmark,
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
        queryClient.invalidateQueries({ queryKey: ["overview"] }),
      ]);
      notify(result.created ? "Bookmark saved." : "That bookmark already exists.", "success");
      // Let the check land before the dialog leaves.
      setSaved(true);
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.setTimeout(onClose, reduced ? 150 : 650);
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidation("");

    let parsed: URL;
    try {
      parsed = new URL(url.trim());
    } catch {
      setValidation("Enter a complete URL, including https://");
      return;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      setValidation("Only http and https links can be saved.");
      return;
    }

    mutation.mutate({
      url: parsed.toString(),
      title: title.trim() || undefined,
      folderId: folderId || undefined,
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add bookmark"
      description="Saved to Inbox unless you choose another folder."
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Cancel
          </Button>
          <StatusButton
            variant="primary"
            type="submit"
            form="add-bookmark-form"
            status={saved ? "success" : mutation.isPending ? "pending" : "idle"}
            pendingLabel="Saving bookmark"
            successLabel="Saved"
          >
            Save bookmark
          </StatusButton>
        </>
      }
    >
      <form id="add-bookmark-form" className={form()} onSubmit={handleSubmit}>
        <div className="as-field">
          <label className="as-label" htmlFor="bookmark-url">
            URL
          </label>
          <input
            id="bookmark-url"
            className={cn("as-input", formControl())}
            type="url"
            inputMode="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://example.com/article"
            autoFocus
            required
            aria-invalid={validation ? "true" : undefined}
            aria-describedby={validation ? "bookmark-url-error" : undefined}
          />
          {validation ? (
            <p className="as-error" id="bookmark-url-error">
              {validation}
            </p>
          ) : null}
        </div>

        <div className="as-field">
          <label className="as-label" htmlFor="bookmark-title">
            Title <span className={optional()}>(optional)</span>
          </label>
          <input
            id="bookmark-title"
            className={cn("as-input", formControl())}
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Leave blank to use the page title"
            maxLength={200}
          />
        </div>

        <div className="as-field">
          <label className="as-label" htmlFor="bookmark-folder">
            Folder
          </label>
          <select
            id="bookmark-folder"
            className={cn("as-select", formControl())}
            value={folderId}
            onChange={(event) => setFolderId(event.target.value)}
          >
            <option value="">Inbox</option>
            {flattenFolders(foldersQuery.data?.folders ?? [])
              .filter((row) => row.folder.systemKind !== "inbox")
              .map((row) => (
                <option key={row.folder.id} value={row.folder.id}>
                  {row.path}
                </option>
              ))}
          </select>
        </div>

        {mutation.isError ? (
          <p className="as-error" role="alert">
            {errorMessage(mutation.error)}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
