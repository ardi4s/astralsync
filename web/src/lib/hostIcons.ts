/**
 * Site icons for rows that are not bookmarks (history, open tabs). The server caches an icon
 * only for a saved bookmark, so a row borrows the icon of a bookmark on the same host. Nothing
 * is fetched for the other hosts: the row keeps the host's first letter.
 */
import { hostname } from "./format";

type WithIcon = { url: string; faviconUrl: string };

/** host (without "www.") → the server-cached icon address of a bookmark on that host. */
export function hostIconMap(bookmarks: WithIcon[]): Map<string, string> {
  const icons = new Map<string, string>();
  for (const bookmark of bookmarks) {
    if (!bookmark.faviconUrl) continue;
    const host = hostname(bookmark.url);
    if (host && !icons.has(host)) icons.set(host, bookmark.faviconUrl);
  }
  return icons;
}

/** The icon for a page address, or "" when no bookmark shares its host. */
export function iconForUrl(icons: Map<string, string>, url: string): string {
  return icons.get(hostname(url)) ?? "";
}
