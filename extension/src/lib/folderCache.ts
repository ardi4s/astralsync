import { getConfig } from "./config";
import type { VaultFolder } from "./folderTree";
import { vaultFetch } from "./vault";

export const FOLDERS_KEY = "astralsync:folders";
const CHECKED_KEY = "astralsync:folders-checked";

export type FolderCache = { folders: VaultFolder[]; checkedAt: string | null };

/** What the menus and the picker read. Empty until the first refresh. */
export async function readFolders(): Promise<FolderCache> {
  const stored = await browser.storage.local.get([FOLDERS_KEY, CHECKED_KEY]);
  return {
    folders: (stored[FOLDERS_KEY] as VaultFolder[] | undefined) ?? [],
    checkedAt: (stored[CHECKED_KEY] as string | undefined) ?? null,
  };
}

function sameFolders(a: VaultFolder[], b: VaultFolder[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Fetches the folder list and stores it. The list is only rewritten when it
 * changed, because the menu is rebuilt on every rewrite. Returns the cache, or
 * null when the vault could not be reached (the old cache stays).
 */
export async function refreshFolders(fetchImpl?: typeof fetch): Promise<FolderCache | null> {
  try {
    const config = await getConfig();
    const reply = await vaultFetch<{ folders: VaultFolder[] }>(config, "/api/folders", {}, fetchImpl);
    const folders = reply.folders.map((folder) => ({
      id: folder.id,
      name: folder.name,
      parentId: folder.parentId ?? null,
      systemKind: folder.systemKind ?? "",
      position: folder.position ?? 0,
      count: folder.count ?? 0,
    }));
    const current = await readFolders();
    const checkedAt = new Date().toISOString();
    if (!sameFolders(current.folders, folders)) await browser.storage.local.set({ [FOLDERS_KEY]: folders });
    await browser.storage.local.set({ [CHECKED_KEY]: checkedAt });
    return { folders, checkedAt };
  } catch {
    return null;
  }
}
