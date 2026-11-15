import {
  getConfig,
  normalizeServerUrl,
  saveStatus,
  type ExtensionConfig,
  type SyncStatus,
} from "./config";

type BookmarkNode = {
  id: string;
  title: string;
  url?: string;
  children?: BookmarkNode[];
};

type Snapshot = {
  bookmarks: Array<{ id: string; title: string; url: string; folderName: string }>;
  folders: Array<{ id: string; name: string; systemKind: string }>;
  cursor: number;
  serverTime: string;
};

type FeatureResult = {
  count: number;
  error?: string;
};

type HistoryItem = {
  url?: string;
  title?: string;
  lastVisitTime?: number;
};

const HISTORY_CURSOR_KEY = "astralsync:history-cursor";
const MANAGED_FOLDER = "AstralSync";
const HISTORY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

let running: Promise<SyncStatus> | null = null;
let suppressBookmarkEventsUntil = 0;

export function suppressBookmarkEvents(): boolean {
  return Date.now() < suppressBookmarkEventsUntil;
}

class SyncRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "SyncRequestError";
    this.status = status;
  }
}

async function request<T>(
  config: ExtensionConfig,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${normalizeServerUrl(config.serverUrl)}${path}`, {
    ...init,
    headers: {
      accept: "application/json",
      ...(init.body ? { "content-type": "application/json" } : {}),
      authorization: `Bearer ${config.deviceToken}`,
      ...init.headers,
    },
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | { error?: { message?: string } }
      | null;
    throw new SyncRequestError(
      response.status,
      response.status === 401
        ? "Device token rejected. Pair this browser again."
        : (payload?.error?.message ?? `Server returned ${response.status}.`),
    );
  }
  return (await response.json()) as T;
}

function normalizeUrl(raw: string): string {
  try {
    const url = new URL(raw);
    url.hash = "";
    if (url.pathname !== "/") url.pathname = url.pathname.replace(/\/+$/, "");
    return url.toString();
  } catch {
    return raw;
  }
}

function findFolder(nodes: BookmarkNode[], title: string): BookmarkNode | null {
  for (const node of nodes) {
    if (!node.url && node.title.toLowerCase() === title.toLowerCase()) return node;
    if (node.children) {
      const found = findFolder(node.children, title);
      if (found) return found;
    }
  }
  return null;
}

function findParent(nodes: BookmarkNode[]): BookmarkNode | null {
  const candidates = ["other bookmarks", "bookmarks menu", "bookmarks toolbar", "bookmarks bar"];
  for (const title of candidates) {
    const found = findFolder(nodes, title);
    if (found) return found;
  }
  return nodes[0] ?? null;
}

async function ensureManagedFolder(): Promise<string | null> {
  if (!browser.bookmarks?.getTree) return null;
  const tree = (await browser.bookmarks.getTree()) as BookmarkNode[];
  const existing = findFolder(tree, MANAGED_FOLDER);
  if (existing) return existing.id;

  const parent = findParent(tree);
  if (!parent) return null;
  const created = await browser.bookmarks.create({
    parentId: parent.id,
    title: MANAGED_FOLDER,
  });
  return created.id;
}

async function syncBookmarkFolder(
  config: ExtensionConfig,
  snapshot: Snapshot,
): Promise<FeatureResult> {
  if (!config.syncBookmarks) return { count: 0 };
  if (!browser.bookmarks?.getChildren) {
    return { count: 0, error: "This browser does not expose the bookmarks API." };
  }

  let folderId: string | null = null;
  try {
    folderId = await ensureManagedFolder();
  } catch (error) {
    return { count: 0, error: error instanceof Error ? error.message : "Bookmark folder failed." };
  }
  if (!folderId) {
    return { count: 0, error: "Could not create the AstralSync bookmark folder." };
  }

  const children = (await browser.bookmarks.getChildren(folderId)) as BookmarkNode[];
  const localByUrl = new Map<string, BookmarkNode>();
  for (const child of children) {
    if (child.url) localByUrl.set(normalizeUrl(child.url), child);
  }
  const serverByUrl = new Map(
    snapshot.bookmarks.map((bookmark) => [normalizeUrl(bookmark.url), bookmark]),
  );

  let pulled = 0;
  suppressBookmarkEventsUntil = Date.now() + 4000;
  for (const bookmark of snapshot.bookmarks) {
    if (localByUrl.has(normalizeUrl(bookmark.url))) continue;
    await browser.bookmarks.create({
      parentId: folderId,
      title: bookmark.title,
      url: bookmark.url,
    });
    pulled += 1;
  }

  let pushed = 0;
  for (const [url, child] of localByUrl) {
    if (serverByUrl.has(url) || !child.url) continue;
    const result = await request<{ created: boolean }>(config, "/api/bookmarks", {
      method: "POST",
      body: JSON.stringify({ url: child.url, title: child.title || undefined }),
    });
    if (result.created) pushed += 1;
  }

  return { count: pulled + pushed };
}

async function syncHistory(config: ExtensionConfig): Promise<FeatureResult> {
  if (!config.syncHistory) return { count: 0 };
  if (!browser.history?.search) {
    return { count: 0, error: "This browser does not expose the history API." };
  }

  const stored = await browser.storage.local.get(HISTORY_CURSOR_KEY);
  const cursor = typeof stored[HISTORY_CURSOR_KEY] === "number" ? stored[HISTORY_CURSOR_KEY] : 0;
  const startTime = cursor
    ? Math.max(cursor - 60_000, Date.now() - HISTORY_WINDOW_MS)
    : Date.now() - HISTORY_WINDOW_MS;

  const items = (await browser.history.search({
    text: "",
    startTime,
    maxResults: 200,
  })) as HistoryItem[];

  let newest = cursor;
  const events = [];
  for (const item of items) {
    if (!item.url || !/^https?:\/\//i.test(item.url)) continue;
    const visitedAt = item.lastVisitTime ?? Date.now();
    newest = Math.max(newest, visitedAt);
    events.push({
      url: item.url,
      title: item.title ?? "",
      visitedAt: new Date(visitedAt).toISOString(),
    });
  }
  if (events.length === 0) return { count: 0 };

  const result = await request<{ accepted: number }>(config, "/api/sync/history", {
    method: "POST",
    body: JSON.stringify({ events }),
  });
  await browser.storage.local.set({ [HISTORY_CURSOR_KEY]: newest });
  return { count: result.accepted };
}

async function syncTabs(config: ExtensionConfig): Promise<FeatureResult> {
  if (!config.syncTabs) return { count: 0 };
  if (!browser.tabs?.query) {
    return { count: 0, error: "This browser does not expose the tabs API." };
  }

  const tabs = await browser.tabs.query({});
  const snapshot = tabs
    .filter((tab) => tab.url && /^https?:\/\//i.test(tab.url) && !tab.incognito)
    .map((tab) => ({
      url: tab.url ?? "",
      title: tab.title ?? "",
      active: tab.active,
    }));

  await request(config, "/api/sync/tabs", {
    method: "POST",
    body: JSON.stringify({ complete: true, tabs: snapshot }),
  });
  return { count: snapshot.length };
}

function describe(result: FeatureResult): string {
  if (result.error) return result.error;
  return `${result.count}`;
}

export function syncNow(): Promise<SyncStatus> {
  if (running) return running;
  running = runSync().finally(() => {
    running = null;
  });
  return running;
}

async function runSync(): Promise<SyncStatus> {
  const config = await getConfig();
  const serverUrl = normalizeServerUrl(config.serverUrl);

  if (!serverUrl || !config.deviceToken) {
    const status: SyncStatus = {
      ok: false,
      message: "Add a server URL and pairing code in Options.",
      syncedAt: null,
    };
    await saveStatus(status);
    return status;
  }

  try {
    const snapshot = await request<Snapshot>(config, "/api/sync/snapshot");
    const [bookmarks, history, tabs] = await Promise.all([
      syncBookmarkFolder(config, snapshot),
      syncHistory(config),
      syncTabs(config),
    ]);

    const errors = [bookmarks.error, history.error, tabs.error].filter(Boolean);
    const parts = [
      `${snapshot.bookmarks.length} vault bookmarks`,
      `${tabs.count} tabs`,
      `${history.count} history`,
    ];
    if (bookmarks.count > 0) parts.push(`${bookmarks.count} bookmark sync events`);
    if (errors.length > 0) parts.push(`Warnings: ${errors.join(" ")}`);

    const status: SyncStatus = {
      ok: errors.length === 0,
      message: errors.length === 0 ? `Synced ${parts.join(" · ")}.` : `Partial sync: ${parts.join(" · ")}.`,
      syncedAt: new Date().toISOString(),
      bookmarkCount: snapshot.bookmarks.length,
      historyCount: history.count,
      tabCount: tabs.count,
    };
    await saveStatus(status);
    return status;
  } catch (error) {
    const status: SyncStatus = {
      ok: false,
      message: error instanceof Error ? error.message : "Could not reach the server.",
      syncedAt: null,
    };
    await saveStatus(status);
    return status;
  }
}

export async function saveCurrentTab(): Promise<{ created: boolean; title: string }> {
  const config = await getConfig();
  if (!normalizeServerUrl(config.serverUrl) || !config.deviceToken) {
    throw new Error("Pair this browser before saving tabs.");
  }
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url || !/^https?:\/\//i.test(tab.url)) {
    throw new Error("This tab has no saveable http(s) URL.");
  }
  const result = await request<{
    created: boolean;
    bookmark: { title: string };
  }>(config, "/api/bookmarks", {
    method: "POST",
    body: JSON.stringify({ url: tab.url, title: tab.title ?? undefined }),
  });
  return { created: result.created, title: result.bookmark.title };
}

export { describe };
