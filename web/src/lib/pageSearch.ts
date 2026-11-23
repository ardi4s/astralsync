/**
 * The one desktop search field in the top bar. On a list page it filters that
 * page through `?q=` as you type; anywhere else Enter opens /search.
 */
export type PageSearch = {
  /** True when the field filters the current page instead of opening /search. */
  filtersPage: boolean;
  placeholder: string;
  label: string;
};

const PAGES: { prefix: string; placeholder: string; label: string }[] = [
  { prefix: "/bookmarks", placeholder: "Search bookmarks", label: "Search bookmarks" },
  { prefix: "/history", placeholder: "Search history", label: "Search history" },
  { prefix: "/tabs", placeholder: "Search open tabs", label: "Search open tabs" },
];

export function pageSearchFor(pathname: string): PageSearch {
  const page = PAGES.find(({ prefix }) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  if (page) return { filtersPage: true, placeholder: page.placeholder, label: page.label };
  return { filtersPage: false, placeholder: "Search everything", label: "Search everything" };
}

/** `search` with `q` set (trimmed) or removed; other params are kept. */
export function withQuery(search: string, q: string): string {
  const params = new URLSearchParams(search);
  const value = q.trim();
  if (value) params.set("q", value);
  else params.delete("q");
  const next = params.toString();
  return next ? `?${next}` : "";
}

/** Delay before typing in the top bar updates the URL. */
export const PAGE_SEARCH_DEBOUNCE_MS = 200;
