export type Layout = "table" | "list" | "card" | "grid";

export const LAYOUTS: readonly Layout[] = ["table", "list", "card", "grid"];
export const DEFAULT_LAYOUT: Layout = "table";

export const GRID_MIN = 2;
export const GRID_MAX = 8;
export const GRID_DEFAULT = 4;

export const LAYOUT_KEY = "as:bookmark-layout";
export const GRID_COLUMNS_KEY = "as:bookmark-grid-columns";

type StorageLike = Pick<Storage, "getItem" | "setItem">;

export function parseLayout(value: string | null | undefined): Layout {
  return LAYOUTS.find((layout) => layout === value) ?? DEFAULT_LAYOUT;
}

/** Rounds to a whole number and keeps it inside the slider range. */
export function clampGridColumns(value: unknown): number {
  // Number(null) is 0 and Number("") is 0, so only parse real numbers and
  // non-blank strings. Everything else means "no usable value".
  let parsed = NaN;
  if (typeof value === "number") parsed = value;
  else if (typeof value === "string" && value.trim() !== "") parsed = Number(value);
  if (!Number.isFinite(parsed)) return GRID_DEFAULT;
  return Math.min(GRID_MAX, Math.max(GRID_MIN, Math.round(parsed)));
}

/**
 * Phones get a list instead of a table: a table cannot show its columns at that
 * width. The stored preference is untouched, so it returns on a wider screen.
 * With no stored preference (`null`), a phone starts on the list and a wider
 * screen on the table.
 */
export function effectiveLayout(layout: Layout | null, narrow: boolean): Layout {
  if (layout === null) return narrow ? "list" : DEFAULT_LAYOUT;
  return narrow && layout === "table" ? "list" : layout;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    // Access itself can throw when storage is blocked.
    return null;
  }
}

function read(key: string, storage: StorageLike | null): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key: string, value: string, storage: StorageLike | null): void {
  try {
    storage?.setItem(key, value);
  } catch {
    // The choice still applies for this session.
  }
}

export function readLayout(storage: StorageLike | null = defaultStorage()): Layout {
  return parseLayout(read(LAYOUT_KEY, storage));
}

/** The layout the user chose, or `null` when they never did. */
export function readStoredLayout(storage: StorageLike | null = defaultStorage()): Layout | null {
  const value = read(LAYOUT_KEY, storage);
  return LAYOUTS.find((layout) => layout === value) ?? null;
}

export function writeLayout(layout: Layout, storage: StorageLike | null = defaultStorage()): void {
  write(LAYOUT_KEY, layout, storage);
}

export function readGridColumns(storage: StorageLike | null = defaultStorage()): number {
  return clampGridColumns(read(GRID_COLUMNS_KEY, storage));
}

export function writeGridColumns(
  columns: number,
  storage: StorageLike | null = defaultStorage(),
): void {
  write(GRID_COLUMNS_KEY, String(clampGridColumns(columns)), storage);
}
