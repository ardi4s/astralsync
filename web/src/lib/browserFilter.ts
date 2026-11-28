/**
 * "Which browser" filter for the phone's History, Open tabs, Library and Search.
 * A browser is a paired device ("Chrome on Windows"). History and tabs always come
 * from one; a bookmark has one only when a browser saved it (sync, quick save,
 * Keep), so the rest are the vault's own.
 */
import type { Bookmark } from "./types";

/** Chip id for bookmarks no browser saved (added in the dashboard or by the share target). */
export const VAULT_ID = "vault";
export const VAULT_NAME = "Vault";

export type BrowserChip = { id: string; name: string; count: number };

type HasBrowser = { deviceId: string; deviceName: string };

/** The chip id a bookmark falls under. */
export function bookmarkBrowser(bookmark: Pick<Bookmark, "deviceId">): string {
  return bookmark.deviceId || VAULT_ID;
}

/** The `device` URL parameter: a known id, or "" for everything. */
export function parseBrowser(value: string | null | undefined): string {
  return value?.trim() ?? "";
}

/** One chip per browser, most rows first, then by name; the vault chip is named "Vault". */
export function browserChips(rows: HasBrowser[]): BrowserChip[] {
  const byId = new Map<string, BrowserChip>();
  for (const row of rows) {
    const id = row.deviceId || VAULT_ID;
    const chip = byId.get(id) ?? { id, name: row.deviceId ? row.deviceName || "Unknown browser" : VAULT_NAME, count: 0 };
    chip.count += 1;
    byId.set(id, chip);
  }
  return [...byId.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Bookmarks of one browser; "" keeps all. */
export function filterBookmarksByBrowser<T extends Pick<Bookmark, "deviceId">>(rows: T[], browser: string): T[] {
  return browser ? rows.filter((row) => bookmarkBrowser(row) === browser) : rows;
}

/** Rows of one browser; "" keeps all. History and tab rows always have a deviceId. */
export function filterByBrowser<T extends { deviceId: string }>(rows: T[], browser: string): T[] {
  return browser ? rows.filter((row) => row.deviceId === browser) : rows;
}
