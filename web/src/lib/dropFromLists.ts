import type { QueryClient } from "@tanstack/react-query";
import type { BookmarkListResponse } from "./types";

/** Takes deleted bookmarks out of every cached bookmark list at once. */
export function dropFromLists(queryClient: QueryClient, ids: ReadonlySet<string>): void {
  queryClient.setQueriesData<BookmarkListResponse>({ queryKey: ["bookmarks"] }, (data) => {
    if (!data || !Array.isArray(data.bookmarks)) return data;
    const bookmarks = data.bookmarks.filter((bookmark) => !ids.has(bookmark.id));
    return { ...data, bookmarks, total: Math.max(0, data.total - (data.bookmarks.length - bookmarks.length)) };
  });
}
