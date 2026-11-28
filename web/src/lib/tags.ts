/** Tag rules shared by the add and edit forms. The server keeps the same limits. */
export const MAX_TAGS = 50;
export const MAX_TAG_LENGTH = 64;

/** "  UX Research " → "ux-research". Empty when nothing is left. */
export function normalizeTag(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "-").slice(0, MAX_TAG_LENGTH);
}

export type AddResult = { tags: string[]; duplicate?: string };

/** Adds one typed tag. A tag already in the list is reported so its chip can nudge. */
export function addTag(tags: readonly string[], value: string): AddResult {
  const name = normalizeTag(value);
  if (!name) return { tags: [...tags] };
  if (tags.includes(name)) return { tags: [...tags], duplicate: name };
  if (tags.length >= MAX_TAGS) return { tags: [...tags] };
  return { tags: [...tags, name] };
}

/** The tags to save: the chips plus whatever is still typed in the field. */
export function withDraft(tags: readonly string[], draft: string): string[] {
  return addTag(tags, draft).tags;
}

/** Existing tags to offer, most used first, without those already chosen. All of them unless `limit` is given. */
export function tagSuggestions(all: ReadonlyArray<{ name: string }>, chosen: readonly string[], limit = Infinity): string[] {
  const taken = new Set(chosen);
  return all.map((tag) => tag.name).filter((name) => !taken.has(name)).slice(0, limit);
}
