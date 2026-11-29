import { field, fieldError, formControl, label } from "../../ui/FormControl";
import { cn } from "../../../lib/cn";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { libraryPathFor, type SaveIntent } from "../../../lib/afterSave";
import { TAGS_QUERY_KEY, createBookmark, getFolders, getTags } from "../../../lib/api";
import { FolderSelect } from "../../ui/FolderSelect";
import { errorMessage } from "../../../lib/format";
import { tagSuggestions, withDraft } from "../../../lib/tags";
import { useToast } from "../../../lib/toast";
import { Button } from "../../ui/Button";
import { StatusButton } from "../../ui/StatusButton";
import { Modal } from "../../ui/Modal";
import { TagInput } from "../TagInput";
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
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState("");
  const [validation, setValidation] = useState("");
  const [saved, setSaved] = useState(false);
  // Which button was pressed: Save closes the dialog, Save and open also opens the bookmark's folder.
  const [intent, setIntentState] = useState<SaveIntent>("close");
  // Read by onSuccess, which may run before a re-render has picked up the new state.
  const intentRef = useRef<SaveIntent>("close");
  const setIntent = (next: SaveIntent) => {
    intentRef.current = next;
    setIntentState(next);
  };
  const navigate = useNavigate();

  const foldersQuery = useQuery({
    queryKey: ["folders"],
    queryFn: getFolders,
    enabled: open,
  });
  const allTags = useQuery({ queryKey: TAGS_QUERY_KEY, queryFn: getTags, enabled: open });

  useEffect(() => {
    if (!open) return;
    setUrl(initialUrl);
    setTitle(initialTitle);
    setFolderId("");
    setTags([]);
    setTagDraft("");
    setValidation("");
    setSaved(false);
    setIntent("close");
  }, [initialTitle, initialUrl, open]);

  // How many tags the last save sent, for the "already exists" message.
  const sentTags = useRef(0);
  const mutation = useMutation({
    mutationFn: createBookmark,
    onSuccess: async (result) => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
        queryClient.invalidateQueries({ queryKey: ["folders"] }),
        queryClient.invalidateQueries({ queryKey: ["overview"] }),
      ]);
      notify(
        result.created
          ? "Bookmark saved."
          : sentTags.current > 0
            ? "That bookmark already exists. Tags added."
            : "That bookmark already exists.",
        "success",
      );
      if (intentRef.current === "open") {
        onClose();
        navigate(libraryPathFor(result.bookmark));
        return;
      }
      // Let the check land before the dialog leaves.
      setSaved(true);
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.setTimeout(onClose, reduced ? 150 : 650);
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // The submitter is the button pressed; Enter in a field counts as Save.
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    setIntent(submitter?.dataset.intent === "open" ? "open" : "close");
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

    const finalTags = withDraft(tags, tagDraft);
    sentTags.current = finalTags.length;
    mutation.mutate({
      url: parsed.toString(),
      title: title.trim() || undefined,
      folderId: folderId || undefined,
      tags: finalTags.length ? finalTags.map((name) => ({ name, source: "manual" as const })) : undefined,
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add bookmark"
      description="Saved to Stash unless you choose another folder."
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            type="submit"
            form="add-bookmark-form"
            data-intent="open"
            disabled={mutation.isPending || saved}
          >
            {mutation.isPending && intent === "open" ? "Saving…" : "Save and open"}
          </Button>
          <StatusButton
            variant="primary"
            type="submit"
            form="add-bookmark-form"
            data-intent="close"
            status={saved ? "success" : mutation.isPending && intent === "close" ? "pending" : "idle"}
            disabled={mutation.isPending}
            pendingLabel="Saving bookmark"
            successLabel="Saved"
          >
            Save
          </StatusButton>
        </>
      }
    >
      <form id="add-bookmark-form" className={form()} onSubmit={handleSubmit}>
        <div className={field()}>
          <label className={label()} htmlFor="bookmark-url">
            URL
          </label>
          <input
            id="bookmark-url"
            className={cn(formControl())}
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
            <p className={fieldError()} id="bookmark-url-error">
              {validation}
            </p>
          ) : null}
        </div>

        <div className={field()}>
          <label className={label()} htmlFor="bookmark-title">
            Title <span className={optional()}>(optional)</span>
          </label>
          <input
            id="bookmark-title"
            className={cn(formControl())}
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Leave blank to use the page title"
            maxLength={200}
          />
        </div>

        <div className={field()}>
          <label className={label()} htmlFor="bookmark-folder">
            Folder
          </label>
          <FolderSelect
            id="bookmark-folder"
            folders={foldersQuery.data?.folders ?? []}
            value={folderId}
            onChange={setFolderId}
            defaultLabel="Stash"
          />
        </div>

        <div className={field()}>
          <label className={label()} htmlFor="bookmark-tags">
            Tags <span className={optional()}>(optional, Enter or comma to add)</span>
          </label>
          <TagInput
            id="bookmark-tags"
            tags={tags}
            onTagsChange={setTags}
            draft={tagDraft}
            onDraftChange={setTagDraft}
            suggestions={tagSuggestions(allTags.data?.tags ?? [], tags)}
          />
        </div>

        {mutation.isError ? (
          <p className={fieldError()} role="alert">
            {errorMessage(mutation.error)}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
