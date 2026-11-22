/** Recent search queries, stored on this device only. Query strings only. */
export const RECENT_SEARCHES_KEY = "astralsync.recentSearches";
export const RECENT_SEARCHES_MAX = 8;

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readRecentSearches(storage: StorageLike | null = defaultStorage()): string[] {
  if (!storage) return [];
  try {
    const parsed: unknown = JSON.parse(storage.getItem(RECENT_SEARCHES_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string" && item.trim() !== "")
      .slice(0, RECENT_SEARCHES_MAX);
  } catch {
    return [];
  }
}

/** Adds a query: trimmed, newest first, case-insensitive dedupe, capped at 8. */
export function addRecentSearch(
  query: string,
  storage: StorageLike | null = defaultStorage(),
): string[] {
  const value = query.trim();
  const current = readRecentSearches(storage);
  if (!value) return current;
  const next = [
    value,
    ...current.filter((item) => item.toLowerCase() !== value.toLowerCase()),
  ].slice(0, RECENT_SEARCHES_MAX);
  try {
    storage?.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    /* storage full or blocked: keep working without history */
  }
  return next;
}

export function clearRecentSearches(storage: StorageLike | null = defaultStorage()): string[] {
  try {
    storage?.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    /* ignore */
  }
  return [];
}
