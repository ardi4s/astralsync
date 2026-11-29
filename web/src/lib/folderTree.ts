import type { Folder } from "./types";

/** Matches the server's limit: a top-level folder is level 1. */
export const MAX_FOLDER_DEPTH = 8;

export type FolderRow = {
  folder: Folder;
  /** 0 for a top-level folder. */
  depth: number;
  /** "Reading / Go" */
  path: string;
};

function byPositionThenName(a: Folder, b: Folder): number {
  return a.position - b.position || a.name.localeCompare(b.name);
}

function childrenIndex(folders: Folder[]): Map<string | null, Folder[]> {
  const ids = new Set(folders.map((f) => f.id));
  const index = new Map<string | null, Folder[]>();
  for (const folder of folders) {
    // A folder whose parent is missing is shown at the top level.
    const key = folder.parentId && ids.has(folder.parentId) ? folder.parentId : null;
    const list = index.get(key) ?? [];
    list.push(folder);
    index.set(key, list);
  }
  for (const list of index.values()) list.sort(byPositionThenName);
  return index;
}

/** Depth-first rows, siblings ordered by position then name. */
export function flattenFolders(folders: Folder[]): FolderRow[] {
  const index = childrenIndex(folders);
  const rows: FolderRow[] = [];
  const seen = new Set<string>();
  const walk = (parent: string | null, depth: number, prefix: string) => {
    for (const folder of index.get(parent) ?? []) {
      if (seen.has(folder.id)) continue; // guards against a cycle in bad data
      seen.add(folder.id);
      const path = prefix ? `${prefix} / ${folder.name}` : folder.name;
      rows.push({ folder, depth, path });
      walk(folder.id, depth + 1, path);
    }
  };
  walk(null, 0, "");
  return rows;
}

export function folderPath(folders: Folder[], id: string): string {
  return flattenFolders(folders).find((row) => row.folder.id === id)?.path ?? "";
}

/** The folder itself and everything below it. */
export function subtreeIds(folders: Folder[], id: string): Set<string> {
  const index = childrenIndex(folders);
  const out = new Set<string>();
  const walk = (cur: string) => {
    if (out.has(cur)) return;
    out.add(cur);
    for (const child of index.get(cur) ?? []) walk(child.id);
  };
  walk(id);
  return out;
}

/** 1 for a folder without subfolders. */
export function subtreeHeight(folders: Folder[], id: string): number {
  const index = childrenIndex(folders);
  const walk = (cur: string, guard: Set<string>): number => {
    if (guard.has(cur)) return 0;
    const next = new Set(guard).add(cur);
    let best = 0;
    for (const child of index.get(cur) ?? []) best = Math.max(best, walk(child.id, next));
    return best + 1;
  };
  return walk(id, new Set());
}

/** 1 for a top-level folder. */
export function depthOf(rows: FolderRow[], id: string): number {
  const row = rows.find((r) => r.folder.id === id);
  return row ? row.depth + 1 : 0;
}

export type ParentChoice = { id: string; label: string; disabled: boolean };

/**
 * Where `folderId` may move. "" is the top level. A folder cannot move into
 * itself or its own subfolders, nor deeper than MAX_FOLDER_DEPTH.
 */
export function parentChoices(folders: Folder[], folderId: string | null): ParentChoice[] {
  const rows = flattenFolders(folders);
  const blocked = folderId ? subtreeIds(folders, folderId) : new Set<string>();
  const height = folderId ? subtreeHeight(folders, folderId) : 1;
  const choices: ParentChoice[] = [{ id: "", label: "Top level", disabled: false }];
  for (const row of rows) {
    const tooDeep = row.depth + 1 + height > MAX_FOLDER_DEPTH;
    choices.push({
      id: row.folder.id,
      label: row.path,
      disabled: blocked.has(row.folder.id) || tooDeep,
    });
  }
  return choices;
}

/** System folders (Stash, Bookmarks bar, …) cannot be renamed, moved or deleted. */
export function isSystemFolder(folder: Folder): boolean {
  return folder.systemKind !== "custom";
}

/**
 * Folders worth a pill: those holding bookmarks themselves, plus the Stash (the place to sort
 * from, even when empty) and the folder being viewed, so it never disappears under the user.
 * Imports leave many empty folders; they stay in Manage Folders.
 */
export function foldersWithBookmarks(folders: Folder[], selectedId = ""): Folder[] {
  return folders.filter((folder) => folder.count > 0 || folder.systemKind === "stash" || folder.id === selectedId);
}

/**
 * Folders that hold bookmarks directly or anywhere below them, for the phone's tree where a
 * folder with only sub-folders must stay reachable. The Stash and `selectedId` always stay.
 */
export function foldersWithContent(folders: Folder[], selectedId = ""): Folder[] {
  const index = childrenIndex(folders);
  const filled = new Set<string>();
  const visit = (folder: Folder, seen: Set<string>): boolean => {
    if (seen.has(folder.id)) return false;
    seen.add(folder.id);
    let any = folder.count > 0;
    for (const child of index.get(folder.id) ?? []) if (visit(child, seen)) any = true;
    if (any) filled.add(folder.id);
    return any;
  };
  for (const folder of folders) visit(folder, new Set());
  return folders.filter((folder) => filled.has(folder.id) || folder.systemKind === "stash" || folder.id === selectedId);
}
