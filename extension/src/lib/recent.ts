import { getConfig, type ExtensionConfig } from "./config";
import { failed, type SaveResult } from "./save";
import { codeOf, vaultFetch } from "./vault";

export type RecentItem = {
  id: string;
  kind: "history" | "tab";
  title: string;
  url: string;
  /** ISO time: when it was visited, or last seen as an open tab. */
  at: string;
  deviceName: string;
};

type HistoryReply = { events: Array<{ id: string; url: string; title: string; visitedAt: string; deviceName: string }> };
type TabsReply = { tabs: Array<{ id: string; url: string; title: string; lastSeenAt: string; deviceName: string }> };

export type RecentDeps = { config?: ExtensionConfig; fetchImpl?: typeof fetch };

export const RECENT_LIMIT = 30;

/** Newest first, history and open tabs together, at most `limit`. */
export function mergeRecent(history: HistoryReply["events"], tabs: TabsReply["tabs"], limit = RECENT_LIMIT): RecentItem[] {
  const items: RecentItem[] = [
    ...history.map((event) => ({
      id: event.id,
      kind: "history" as const,
      title: event.title,
      url: event.url,
      at: event.visitedAt,
      deviceName: event.deviceName,
    })),
    ...tabs.map((tab) => ({
      id: tab.id,
      kind: "tab" as const,
      title: tab.title,
      url: tab.url,
      at: tab.lastSeenAt,
      deviceName: tab.deviceName,
    })),
  ];
  return items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, limit);
}

/** What the vault holds from this and your other browsers. Read-only. */
export async function loadRecent(deps: RecentDeps = {}): Promise<{ ok: true; items: RecentItem[] } | { ok: false; message: string }> {
  try {
    const config = deps.config ?? (await getConfig());
    const [history, tabs] = await Promise.all([
      vaultFetch<HistoryReply>(config, `/api/history?limit=${RECENT_LIMIT}`, {}, deps.fetchImpl),
      vaultFetch<TabsReply>(config, "/api/tabs", {}, deps.fetchImpl),
    ]);
    return { ok: true, items: mergeRecent(history.events ?? [], tabs.tabs ?? []) };
  } catch (error) {
    return { ok: false, message: failed(codeOf(error)).message };
  }
}

/** Keep (the API calls it promote) is the only write: it makes a bookmark in Inbox. */
export async function promote(item: Pick<RecentItem, "id" | "kind">, deps: RecentDeps = {}): Promise<SaveResult> {
  try {
    const config = deps.config ?? (await getConfig());
    const path = item.kind === "history" ? "history" : "tabs";
    const reply = await vaultFetch<{ created: boolean; bookmark: { id: string; title: string; folderName: string } }>(
      config,
      `/api/${path}/${encodeURIComponent(item.id)}/promote`,
      { method: "POST", body: "{}" },
      deps.fetchImpl,
    );
    const { bookmark } = reply;
    return {
      status: reply.created ? "saved" : "exists",
      message: reply.created ? `Saved to ${bookmark.folderName}.` : `Already saved in ${bookmark.folderName}.`,
      title: bookmark.title,
      folderName: bookmark.folderName,
      bookmarkId: bookmark.id,
    };
  } catch (error) {
    return failed(codeOf(error));
  }
}
