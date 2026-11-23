import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { getFolders, updateBookmark } from "../../lib/api";
import { flattenFolders } from "../../lib/folderTree";
import { errorMessage } from "../../lib/format";
import { useToast } from "../../lib/toast";
import { useFlip } from "../../lib/useFlip";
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
  // Motion state for the tag editor: chips that just arrived, are on their way
  // out, or were typed again (a duplicate nudges the existing chip).
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [leaving, setLeaving] = useState<Set<string>>(new Set());
  const [bumped, setBumped] = useState<{ name: string; at: number } | null>(null);
  const tagBox = useRef<HTMLDivElement>(null);
  // Mirrors `leaving` for timers, which must not act on a tag typed back in.
  const leavingRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    leavingRef.current = leaving;
  }, [leaving]);
  useFlip(tagBox, tags);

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
    setFresh(new Set());
    leavingRef.current = new Set();
    setLeaving(new Set());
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
    if (!name) return;
    if (tags.includes(name) && !leaving.has(name)) {
      setBumped({ name, at: Date.now() });
      setTagInput("");
      return;
    }
    if (tags.length >= 50) return;
    if (leavingRef.current.has(name)) {
      const next = new Set(leavingRef.current);
      next.delete(name);
      leavingRef.current = next;
      setLeaving(next);
    }
    setTags(tags.includes(name) ? tags : [...tags, name]);
    setFresh((current) => new Set(current).add(name));
    setTagInput("");
  }

  /** The chip shrinks away first; it leaves the list when its animation ends. */
  function removeTag(name: string) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTags((current) => current.filter((t) => t !== name));
      return;
    }
    const next = new Set(leavingRef.current).add(name);
    leavingRef.current = next;
    setLeaving(next);
    // Fallback if animationend never fires (element hidden, tab in background).
    window.setTimeout(() => finishRemove(name), 260);
  }

  function finishRemove(name: string) {
    if (!leavingRef.current.has(name)) return;
    const next = new Set(leavingRef.current);
    next.delete(name);
    leavingRef.current = next;
    setLeaving(next);
    setTags((list) => list.filter((t) => t !== name));
  }

  function handleTagKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addTag(tagInput);
    } else if (event.key === "Backspace" && tagInput === "") {
      const last = [...tags].reverse().find((t) => !leaving.has(t));
      if (last) removeTag(last);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bookmark) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;
    // Flush any pending tag input.
    const kept = tags.filter((t) => !leaving.has(t));
    const finalTags = tagInput.trim()
      ? [...kept, tagInput.trim().toLowerCase().replace(/\s+/g, "-")]
      : kept;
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
            {flattenFolders(foldersQuery.data?.folders ?? []).map((row) => (
              <option key={row.folder.id} value={row.folder.id}>
                {row.path}
              </option>
            ))}
          </select>
        </div>

        <div className="as-field">
          <label className="as-label" htmlFor="edit-bookmark-tags">
            Tags <span className="as-muted">(Enter or comma to add)</span>
          </label>
          <div className="as-tag-editor" ref={tagBox}>
            {tags.map((tag) => (
              <span
                key={tag}
                className="as-tag-editor__chip"
                data-flip={tag}
                data-state={leaving.has(tag) ? "leaving" : fresh.has(tag) ? "entering" : undefined}
                data-bump={bumped?.name === tag ? bumped.at : undefined}
                onAnimationEnd={(event) => {
                  if (event.animationName === "as-tag-out") finishRemove(tag);
                  if (event.animationName === "as-tag-in")
                    setFresh((current) => {
                      const next = new Set(current);
                      next.delete(tag);
                      return next;
                    });
                }}
              >
                {/* Keyed by the bump time so a repeated duplicate replays the nudge. */}
                <span className="as-tag-editor__badge" key={bumped?.name === tag ? bumped.at : 0}>
                  <Badge variant="neutral">{tag}</Badge>
                </span>
                <button
                  type="button"
                  className="as-tag-editor__remove"
                  onClick={() => removeTag(tag)}
                  disabled={leaving.has(tag)}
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
