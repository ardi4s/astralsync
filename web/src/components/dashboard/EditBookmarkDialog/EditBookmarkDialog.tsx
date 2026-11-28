import { field, fieldError, formControl, label } from "../../ui/FormControl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { TAGS_QUERY_KEY, getFolders, getTags, updateBookmark } from "../../../lib/api";
import { flattenFolders } from "../../../lib/folderTree";
import { errorMessage } from "../../../lib/format";
import { useToast } from "../../../lib/toast";
import { tagSuggestions, withDraft } from "../../../lib/tags";
import type { Bookmark } from "../../../lib/types";
import { Button } from "../../ui/Button";
import { Modal } from "../../ui/Modal";
import { cn } from "../../../lib/cn";
import { TagInput } from "../TagInput";
import { address, form, optional, textarea } from "./EditBookmarkDialog.styles";

type Props = {
  bookmark: Bookmark | null;
  onClose: () => void;
};

export function EditBookmarkDialog({ bookmark, onClose }: Props) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const open = bookmark !== null;

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [folderId, setFolderId] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>([]);

  const foldersQuery = useQuery({
    queryKey: ["folders"],
    queryFn: getFolders,
    enabled: open,
  });
  const allTags = useQuery({ queryKey: TAGS_QUERY_KEY, queryFn: getTags, enabled: open });

  useEffect(() => {
    if (!bookmark) return;
    setTitle(bookmark.title);
    setDescription(bookmark.description ?? "");
    setFolderId(bookmark.folderId);
    setTags(bookmark.tags.map((t) => t.name));
    setTagInput("");
  }, [bookmark]);

  const mutation = useMutation({
    mutationFn: (input: Parameters<typeof updateBookmark>[1]) =>
      updateBookmark(bookmark!.id, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
        queryClient.invalidateQueries({ queryKey: ["overview"] }),
      ]);
      notify("Bookmark updated.", "success");
      onClose();
    },
    onError: (error) => notify(errorMessage(error), "danger"),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bookmark) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;
    // Save what is still typed in the tag field too.
    const finalTags = withDraft(tags, tagInput);
    mutation.mutate({
      title: trimmedTitle,
      description: description.trim(),
      folderId,
      tags: finalTags.map((name) => ({ name, source: "manual" })),
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit bookmark"
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            type="submit"
            form="edit-bookmark-form"
            disabled={mutation.isPending}
          >
            {mutation.isPending ? "Saving…" : "Save changes"}
          </Button>
        </>
      }
    >
      <form id="edit-bookmark-form" className={form()} onSubmit={handleSubmit}>
        {bookmark && (
          <p className={address()}>{bookmark.url}</p>
        )}

        <div className={field()}>
          <label className={label()} htmlFor="edit-bookmark-title">
            Title
          </label>
          <input
            id="edit-bookmark-title"
            className={cn(formControl())}
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={1024}
            required
            autoFocus
          />
        </div>

        <div className={field()}>
          <label className={label()} htmlFor="edit-bookmark-description">
            Description <span className={optional()}>(optional)</span>
          </label>
          <textarea
            id="edit-bookmark-description"
            className={cn(formControl(), textarea())}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={4096}
            placeholder="Notes or description…"
          />
        </div>

        <div className={field()}>
          <label className={label()} htmlFor="edit-bookmark-folder">
            Folder
          </label>
          <select
            id="edit-bookmark-folder"
            className={cn(formControl())}
            value={folderId}
            onChange={(e) => setFolderId(e.target.value)}
          >
            {flattenFolders(foldersQuery.data?.folders ?? []).map((row) => (
              <option key={row.folder.id} value={row.folder.id}>
                {row.path}
              </option>
            ))}
          </select>
        </div>

        <div className={field()}>
          <label className={label()} htmlFor="edit-bookmark-tags">
            Tags <span className={optional()}>(Enter or comma to add)</span>
          </label>
          <TagInput
            id="edit-bookmark-tags"
            tags={tags}
            onTagsChange={setTags}
            draft={tagInput}
            onDraftChange={setTagInput}
            suggestions={tagSuggestions(allTags.data?.tags ?? [], tags)}
          />
        </div>

        {mutation.isError && (
          <p className={fieldError()} role="alert">
            {errorMessage(mutation.error)}
          </p>
        )}
      </form>
    </Modal>
  );
}
