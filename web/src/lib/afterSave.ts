/** What the owner chose when saving: just save (and close), or save and open it in the Library. */
export type SaveIntent = "close" | "open";

/** The Library view that shows a saved bookmark: its folder, or the Stash when the folder is unknown. */
export function libraryPathFor(bookmark: { folderId?: string | null }): string {
  return `/bookmarks?folder=${encodeURIComponent(bookmark.folderId || "stash")}`;
}

/** How long the saved state shows before the share window closes, so the result is seen. */
export const CLOSE_AFTER_MS = 900;

/**
 * Closes a window the share sheet or the bookmarklet opened. A browser only lets a script close a
 * window that a script opened or that has a single history entry (a share-sheet launch), so this
 * returns whether it was allowed; when it was not, the page keeps showing the result.
 */
export function closeShareWindow(win: Pick<Window, "close"> & { closed?: boolean } = window): boolean {
  try {
    win.close();
  } catch {
    return false;
  }
  return win.closed !== false;
}
