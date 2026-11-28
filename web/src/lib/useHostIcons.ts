import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { getBookmarks } from "./api";
import { hostIconMap } from "./hostIcons";

/** Icons for history and tab rows, borrowed from bookmarks on the same host. Shares the ["bookmarks"] invalidation. */
export function useHostIcons(enabled = true) {
  const bookmarks = useQuery({ queryKey: ["bookmarks", "host-icons"], queryFn: () => getBookmarks({}), enabled });
  return useMemo(() => hostIconMap(bookmarks.data?.bookmarks ?? []), [bookmarks.data?.bookmarks]);
}
