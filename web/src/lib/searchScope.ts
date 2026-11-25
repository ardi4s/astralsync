export type SearchScope = "all" | "bookmarks" | "history" | "tabs";

export const SEARCH_SCOPES: ReadonlyArray<{ id: SearchScope; label: string }> = [
  { id: "all", label: "All" },
  { id: "bookmarks", label: "Bookmarks" },
  { id: "history", label: "History" },
  { id: "tabs", label: "Tabs" },
];

/** The `in` query parameter of /search. Anything unknown means everything. */
export function parseScope(value: string | null | undefined): SearchScope {
  return SEARCH_SCOPES.some((scope) => scope.id === value) ? (value as SearchScope) : "all";
}

/** True when a section (bookmarks, history or tabs) belongs to the chosen scope. */
export function scopeIncludes(scope: SearchScope, section: Exclude<SearchScope, "all">): boolean {
  return scope === "all" || scope === section;
}
