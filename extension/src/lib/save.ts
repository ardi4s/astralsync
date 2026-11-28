import { getConfig, type ExtensionConfig } from "./config";
import { isSyncableUrl } from "./sync/url";
import { codeOf, failMessage, vaultFetch, type FailCode } from "./vault";

export type SaveInput = {
  url: string;
  title?: string;
  /** Vault folder ID. Empty or missing means Inbox. */
  folderId?: string;
  /** Tag names (already in the vault's form, see `parseTags`). A link that is already saved gains them. */
  tags?: string[];
};

/**
 * The outcome of one save. `message` is a fixed text: it never contains the URL
 * or the title, so it is safe to show anywhere. `title` and `folderName` are
 * data for the caller, not part of the message.
 */
export type SaveResult =
  | {
      status: "saved" | "exists";
      message: string;
      title: string;
      folderName: string;
      bookmarkId: string;
      /** The bookmark's tags after the save (the vault keeps old ones and adds new ones). */
      tags?: string[];
    }
  | { status: "failed"; code: FailCode; message: string };

type BookmarkReply = {
  created: boolean;
  bookmark: { id: string; title: string; folderName: string; tags?: Array<{ name: string }> };
};

export type SaveDeps = {
  config?: ExtensionConfig;
  fetchImpl?: typeof fetch;
};

export function failed(code: FailCode): SaveResult {
  return { status: "failed", code, message: failMessage(code) };
}

/** Saves one http(s) address to the vault. Never throws. */
export async function saveLink(input: SaveInput, deps: SaveDeps = {}): Promise<SaveResult> {
  const url = input.url.trim();
  if (!isSyncableUrl(url)) return failed("bad_url");
  try {
    const config = deps.config ?? (await getConfig());
    const reply = await vaultFetch<BookmarkReply>(
      config,
      "/api/bookmarks",
      {
        method: "POST",
        body: JSON.stringify({
          url,
          title: input.title?.trim() || undefined,
          folderId: input.folderId || undefined,
          tags: input.tags?.length ? input.tags.map((name) => ({ name, source: "manual" })) : undefined,
        }),
      },
      deps.fetchImpl,
    );
    const { bookmark } = reply;
    return {
      status: reply.created ? "saved" : "exists",
      message: reply.created ? `Saved to ${bookmark.folderName}.` : `Already saved in ${bookmark.folderName}.`,
      title: bookmark.title,
      folderName: bookmark.folderName,
      bookmarkId: bookmark.id,
      tags: bookmark.tags?.map((tag) => tag.name) ?? [],
    };
  } catch (error) {
    return failed(codeOf(error));
  }
}

/** Saves the active tab of the current window. */
export async function saveActiveTab(folderId?: string, deps: SaveDeps = {}): Promise<SaveResult> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url) return failed("bad_url");
  return saveLink({ url: tab.url, title: tab.title ?? undefined, folderId }, deps);
}
