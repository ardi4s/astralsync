import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { getFolders, updateBookmark } from "../../lib/api";
import { errorMessage } from "../../lib/format";
import { useToast } from "../../lib/toast";
import type { Bookmark } from "../../lib/types";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";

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

  function addTag(value: string) {
    const name = value.trim().toLowerCase().replace(/\s+/g, "-");
    if (!name || tags.includes(name) || tags.length >= 50) return;
    setTags([...tags, name]);
    setTagInput("");
  }

  function removeTag(name: string) {
    setTags(tags.filter((t) => t !== name));
  }

  function handleTagKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addTag(tagInput);
    } else if (event.key === "Backspace" && tagInput === "" && tags.length > 0) {
      setTags(tags.slice(0, -1));
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bookmark) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;
    // Flush any pending tag input.
    const finalTags = tagInput.trim()
      ? [...tags, tagInput.trim().toLowerCase().replace(/\s+/g, "-")]
      : tags;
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
      <form id="edit-bookmark-form" className="as-stack" onSubmit={handleSubmit}>
        {bookmark && (
          <p className="as-muted" style={{ fontSize: 12, fontFamily: "var(--font-mono)", wordBreak: "break-all" }}>
            {bookmark.url}
          </p>
        )}

        <div className="as-field">
          <label className="as-label" htmlFor="edit-bookmark-title">
            Title
          </label>
          <input
            id="edit-bookmark-title"
            className="as-input"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={1024}
            required
            autoFocus
          />
        </div>

        <div className="as-field">
          <label className="as-label" htmlFor="edit-bookmark-description">
            Description <span className="as-muted">(optional)</span>
          </label>
          <textarea
            id="edit-bookmark-description"
            className="as-input as-textarea"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={4096}
            placeholder="Notes or description…"
          />
        </div>

        <div className="as-field">
          <label className="as-label" htmlFor="edit-bookmark-folder">
            Folder
          </label>
          <select
            id="edit-bookmark-folder"
            className="as-select"
            value={folderId}
            onChange={(e) => setFolderId(e.target.value)}
          >
            {foldersQuery.data?.folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          </select>
        </div>

        <div className="as-field">
          <label className="as-label" htmlFor="edit-bookmark-tags">
            Tags <span className="as-muted">(Enter or comma to add)</span>
          </label>
          <div className="as-tag-editor">
            {tags.map((tag) => (
              <span key={tag} className="as-tag-editor__chip">
                <Badge variant="neutral">{tag}</Badge>
                <button
                  type="button"
                  className="as-tag-editor__remove"
                  onClick={() => removeTag(tag)}
                  aria-label={`Remove tag ${tag}`}
                >
                  <X size={10} />
                </button>
              </span>
            ))}
            <input
              id="edit-bookmark-tags"
              className="as-tag-editor__input"
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={handleTagKeyDown}
              onBlur={() => addTag(tagInput)}
              placeholder={tags.length === 0 ? "e.g. design, tools" : ""}
            />
          </div>
        </div>

        {mutation.isError && (
          <p className="as-error" role="alert">
            {errorMessage(mutation.error)}
          </p>
        )}
      </form>
    </Modal>
  );
}
