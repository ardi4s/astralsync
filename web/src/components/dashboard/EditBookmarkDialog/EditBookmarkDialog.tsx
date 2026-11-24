import { formControl } from "../../ui/FormControl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { getFolders, updateBookmark } from "../../../lib/api";
import { flattenFolders } from "../../../lib/folderTree";
import { errorMessage } from "../../../lib/format";
import { useToast } from "../../../lib/toast";
import { EASE_STANDARD, PLAYED, fade, springEase } from "../../../lib/motion";
import type { Bookmark } from "../../../lib/types";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { Modal } from "../../ui/Modal";
import { cn } from "../../../lib/cn";
import { address, form, optional, tagBadge, tagChip, tagEditor, tagField, tagRemove, textarea } from "./EditBookmarkDialog.styles";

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
  // A duplicate typed again nudges the existing chip.
  const [bumped, setBumped] = useState<{ name: string; at: number } | null>(null);
  const reduced = useReducedMotion();
  const tagBox = useRef<HTMLDivElement>(null);
  useBump(tagBox, bumped, reduced);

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
    if (!name) return;
    if (tags.includes(name)) {
      setBumped({ name, at: Date.now() });
      setTagInput("");
      return;
    }
    if (tags.length >= 50) return;
    setTags([...tags, name]);
    setTagInput("");
  }

  /** The chip leaves the list at once; it shrinks away while its neighbours glide. */
  function removeTag(name: string) {
    setTags((current) => current.filter((t) => t !== name));
  }

  function handleTagKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addTag(tagInput);
    } else if (event.key === "Backspace" && tagInput === "") {
      const last = tags[tags.length - 1];
      if (last) removeTag(last);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bookmark) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;
    // Flush any pending tag input.
    const kept = tags;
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
      <form id="edit-bookmark-form" className={form()} onSubmit={handleSubmit}>
        {bookmark && (
          <p className={address()}>{bookmark.url}</p>
        )}

        <div className="as-field">
          <label className="as-label" htmlFor="edit-bookmark-title">
            Title
          </label>
          <input
            id="edit-bookmark-title"
            className={cn("as-input", formControl())}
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
            Description <span className={optional()}>(optional)</span>
          </label>
          <textarea
            id="edit-bookmark-description"
            className={cn("as-input", formControl(), textarea())}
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
            className={cn("as-select", formControl())}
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
            Tags <span className={optional()}>(Enter or comma to add)</span>
          </label>
          <div className={tagEditor()} ref={tagBox}>
            <AnimatePresence initial={false} mode="popLayout">
              {tags.map((tag) => (
                <motion.span
                  key={tag}
                  className={tagChip()}
                  layout={reduced ? false : "position"}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={
                    reduced
                      ? { opacity: 0, transition: fade() }
                      : { opacity: 0, scale: 0.6, transition: { duration: 0.2, ease: EASE_STANDARD } }
                  }
                  transition={reduced ? fade() : { default: PLAYED.bouncy600, layout: PLAYED.snappy360 }}
                >
                  <span className={tagBadge()} data-tag={tag}>
                    <Badge variant="neutral">{tag}</Badge>
                  </span>
                  <button
                    type="button"
                    className={tagRemove()}
                    onClick={() => removeTag(tag)}
                    aria-label={`Remove tag ${tag}`}
                  >
                    <X size={10} />
                  </button>
                </motion.span>
              ))}
            </AnimatePresence>
            <input
              id="edit-bookmark-tags"
              className={tagField()}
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

const BUMP_EASE = springEase("bouncy");

/** A duplicate tag nudges its chip sideways and back (no motion when reduced). */
function useBump(
  box: { current: HTMLElement | null },
  bumped: { name: string; at: number } | null,
  reduced: boolean | null,
) {
  useLayoutEffect(() => {
    if (!bumped || reduced) return;
    const badge = box.current?.querySelector<HTMLElement>(`[data-tag="${CSS.escape(bumped.name)}"]`);
    if (!badge) return;
    const controls = animate(
      badge,
      { x: [0, -3, 3, 0], scale: [1, 1.06, 1, 1] },
      { duration: 0.42, times: [0, 0.3, 0.6, 1], ease: BUMP_EASE },
    );
    return () => controls.stop();
  }, [box, bumped, reduced]);
}
