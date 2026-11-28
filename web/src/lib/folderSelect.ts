import { flattenFolders } from "./folderTree";
import type { Folder } from "./types";

/** One row of the folder picker. */
export type FolderOption = {
  /** "" for the default choice (Stash, Top level, Everything). */
  id: string;
  name: string;
  /** 0 for a top-level folder; the indent of the row. */
  depth: number;
  /** "Imported / SAP / SAP IP" */
  path: string;
  /** The path above the folder: "Imported / SAP". Empty at the top level. */
  parent: string;
};

/**
 * The picker's rows: an optional default choice first, then every folder as a tree
 * (parents before children). With a default choice, Stash is not listed again: it is the default.
 */
export function folderOptions(folders: Folder[], defaultLabel?: string): FolderOption[] {
  const rows: FolderOption[] = [];
  if (defaultLabel) rows.push({ id: "", name: defaultLabel, depth: 0, path: defaultLabel, parent: "" });
  for (const row of flattenFolders(folders)) {
    if (defaultLabel && row.folder.systemKind === "stash") continue;
    const parent = row.path.length > row.folder.name.length ? row.path.slice(0, row.path.length - row.folder.name.length - 3) : "";
    rows.push({ id: row.folder.id, name: row.folder.name, depth: row.depth, path: row.path, parent });
  }
  return rows;
}

/** Rows whose path contains every word typed, in file order. An empty query keeps the tree. */
export function filterFolderOptions(options: FolderOption[], query: string): FolderOption[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return options;
  return options.filter((option) => {
    const path = option.path.toLowerCase();
    return words.every((word) => path.includes(word));
  });
}

/** The search field appears once the list is long enough to need it. */
export const SEARCH_THRESHOLD = 7;
