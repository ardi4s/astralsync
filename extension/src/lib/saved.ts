import { getConfig, type ExtensionConfig } from "./config";
import { saveLink, failed, type SaveResult } from "./save";
import { isSyncableUrl, normalizeUrl } from "./sync/url";
import { codeOf, vaultFetch } from "./vault";

/** A bookmark as the vault returns it, reduced to what the popup edits. */
export type SavedBookmark = {
  id: string;
  title: string;
  url: string;
  description: string;
  folderId: string;
  folderName: string;
  tags: Array<{ name: string; source: string }>;
};

export type VaultDeps = { config?: ExtensionConfig; fetchImpl?: typeof fetch };

/** Two addresses are the same bookmark when the vault would dedupe them. */
export function sameAddress(a: string, b: string): boolean {
  return normalizeUrl(a) === normalizeUrl(b);
}

/** The text the vault's search can match: no scheme, no fragment. */
export function searchTerm(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname}${parsed.search}`.replace(/\/+$/, "");
  } catch {
    return url;
  }
}

/** The bookmark for this address, or null. Null also when the vault cannot be reached. */
export async function findSaved(url: string, deps: VaultDeps = {}): Promise<SavedBookmark | null> {
  if (!isSyncableUrl(url)) return null;
  try {
    const config = deps.config ?? (await getConfig());
    const reply = await vaultFetch<{ bookmarks: SavedBookmark[] }>(
      config,
      `/api/bookmarks?q=${encodeURIComponent(searchTerm(url))}`,
      {},
      deps.fetchImpl,
    );
    return reply.bookmarks.find((bookmark) => sameAddress(bookmark.url, url)) ?? null;
  } catch {
    return null;
  }
}

/** "a, b ,,a" gives ["a", "b"]: trimmed, no empties, no repeats, at most 50, each at most 64 characters. */
export function parseTags(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(/[,\n]/)) {
    const tag = part.trim().slice(0, 64);
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length === 50) break;
  }
  return out;
}

export type Details = {
  title: string;
  folderId: string;
  notes: string;
  tags: string[];
};

/** Saves the link, then applies the title, folder, notes and tags the owner typed. Never throws. */
export async function saveWithDetails(url: string, details: Details, deps: VaultDeps = {}): Promise<SaveResult> {
  const saved = await saveLink({ url, title: details.title, folderId: details.folderId }, deps);
  if (saved.status === "failed") return saved;
  const touched = details.notes.trim() !== "" || details.tags.length > 0 || details.title.trim() !== saved.title;
  if (!touched) return saved;
  const edited = await editBookmark(saved.bookmarkId, details, deps);
  return edited.status === "failed" ? edited : { ...saved, title: details.title.trim() || saved.title };
}

/** Changes an existing bookmark. Returns a failed result or the same shape as a save. */
export async function editBookmark(
  id: string,
  details: Details,
  deps: VaultDeps = {},
): Promise<SaveResult> {
  try {
    const config = deps.config ?? (await getConfig());
    const reply = await vaultFetch<{ bookmark: SavedBookmark }>(
      config,
      `/api/bookmarks/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          title: details.title.trim(),
          description: details.notes,
          folderId: details.folderId,
          tags: details.tags.map((name) => ({ name, source: "manual" })),
        }),
      },
      deps.fetchImpl,
    );
    return {
      status: "exists",
      message: `Updated in ${reply.bookmark.folderName}.`,
      title: reply.bookmark.title,
      folderName: reply.bookmark.folderName,
      bookmarkId: reply.bookmark.id,
    };
  } catch (error) {
    return failed(codeOf(error));
  }
}
