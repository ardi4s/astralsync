import { Plus, X } from "lucide-react";
import {
  AnimatePresence,
  animate,
  motion,
  useReducedMotion,
} from "motion/react";
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { EASE_STANDARD, PLAYED, fade, springEase } from "../../../lib/motion";
import { addTag } from "../../../lib/tags";
import { TagBadge } from "../../library/TagBadge";
import {
  tagBadge,
  tagChip,
  tagEditor,
  tagField,
  tagRemove,
  tagSuggest,
  tagSuggestions,
  tagSuggestionsLabel,
  tagWrap,
} from "./TagInput.styles";

/** How many suggestions are shown at once. */
export const MAX_SUGGESTIONS = 8;

type Props = {
  id: string;
  tags: string[];
  onTagsChange: (tags: string[]) => void;
  /** What is typed but not yet a chip. The form saves it too (`withDraft`). */
  draft: string;
  onDraftChange: (draft: string) => void;
  /** Existing tags, offered while typing. */
  suggestions?: string[];
  describedBy?: string;
};

/** Tags as chips: Enter or a comma adds one, Backspace in an empty field removes the last. */
export function TagInput({
  id,
  tags,
  onTagsChange,
  draft,
  onDraftChange,
  suggestions = [],
  describedBy,
}: Props) {
  // A duplicate typed again nudges the existing chip.
  const [bumped, setBumped] = useState<{ name: string; at: number } | null>(
    null,
  );
  const reduced = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  useBump(box, bumped, reduced);
  const listId = `${id}-suggestions`;
  // Existing tags the owner can tap: the ones that contain what is typed, most used first.
  const typed = draft.trim().toLowerCase();
  const offered = suggestions
    .filter(
      (name) =>
        !tags.includes(name) &&
        (typed === "" || name.toLowerCase().includes(typed)),
    )
    .slice(0, MAX_SUGGESTIONS);

  function commit(value: string) {
    const result = addTag(tags, value);
    if (result.duplicate) setBumped({ name: result.duplicate, at: Date.now() });
    if (result.tags.length !== tags.length) onTagsChange(result.tags);
    onDraftChange("");
  }

  /** The chip leaves the list at once; it shrinks away while its neighbours glide. */
  function remove(name: string) {
    onTagsChange(tags.filter((tag) => tag !== name));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commit(draft);
    } else if (event.key === "Backspace" && draft === "") {
      const last = tags[tags.length - 1];
      if (last) remove(last);
    }
  }

  function handleChange(value: string) {
    // A pasted "a, b, c" becomes three chips.
    if (value.includes(",")) {
      const parts = value.split(",");
      const rest = parts.pop() ?? "";
      let next = tags;
      for (const part of parts) next = addTag(next, part).tags;
      if (next.length !== tags.length) onTagsChange(next);
      onDraftChange(rest);
      return;
    }
    onDraftChange(value);
  }

  return (
    <div className={tagWrap()}>
      <div className={tagEditor()} ref={box}>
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
                  : {
                      opacity: 0,
                      scale: 0.6,
                      transition: { duration: 0.2, ease: EASE_STANDARD },
                    }
              }
              transition={
                reduced
                  ? fade()
                  : { default: PLAYED.bouncy600, layout: PLAYED.snappy360 }
              }
            >
              <span className={tagBadge()} data-tag={tag}>
                <TagBadge name={tag} />
              </span>
              <button
                type="button"
                className={tagRemove()}
                onClick={() => remove(tag)}
                aria-label={`Remove tag ${tag}`}
              >
                <X size={10} />
              </button>
            </motion.span>
          ))}
        </AnimatePresence>
        <input
          id={id}
          className={tagField()}
          type="text"
          value={draft}
          onChange={(event) => handleChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => commit(draft)}
          placeholder={tags.length === 0 ? "e.g. design, tools" : ""}
          autoCapitalize="none"
          autoCorrect="off"
          enterKeyHint="done"
          aria-describedby={describedBy}
        />
      </div>
      {offered.length ? (
        <div role="group" aria-labelledby={listId} className={tagSuggestions()}>
          <span id={listId} className={tagSuggestionsLabel()}>
            {typed ? "Matching tags" : "Your tags"}
          </span>
          {offered.map((name) => (
            <button
              key={name}
              type="button"
              className={tagSuggest()}
              aria-label={`Add tag ${name}`}
              // Keep the typing field focused (and its keyboard open) while a suggestion is tapped.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => commit(name)}
            >
              <TagBadge name={name}>
                <Plus size={11} aria-hidden="true" />
                {name}
              </TagBadge>
            </button>
          ))}
        </div>
      ) : null}
    </div>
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
    const badge = box.current?.querySelector<HTMLElement>(
      `[data-tag="${CSS.escape(bumped.name)}"]`,
    );
    if (!badge) return;
    const controls = animate(
      badge,
      { x: [0, -3, 3, 0], scale: [1, 1.06, 1, 1] },
      { duration: 0.42, times: [0, 0.3, 0.6, 1], ease: BUMP_EASE },
    );
    return () => controls.stop();
  }, [box, bumped, reduced]);
}
