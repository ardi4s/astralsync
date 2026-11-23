import { OwnWrites } from "./sync/events";
import { BrowserLocalTree, type BookmarksApi } from "./sync/browserTree";
import { FailsafeError, syncBookmarks, type PreviewItem, type Strategy, type SyncReport } from "./sync/engine";
import { rootProblem, type TreeNode } from "./rootPicker";
import { entryFromReport, errorKind, ignoredSummary, writeLog, type LogEntry } from "./syncLog";
import { HttpError, HttpServerApi } from "./sync/serverApi";
import { BrowserStateStore } from "./sync/state";
import {
  getConfig,
  normalizeServerUrl,
  saveStatus,
  type BookmarkReview,
  type ExtensionConfig,
  type SyncStatus,
} from "./config";

type BookmarkNode = {
  id: string;
  title: string;
  url?: string;
  children?: BookmarkNode[];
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
const ROOT_KEY = "astralsync:bookmark-root";
const REVIEW_KEY = "astralsync:bookmark-review";

/**
 * The failsafe's decision state. "pending" waits for the owner; "approved" lets
 * the next run through once; "cancelled" pauses bookmark sync until Sync now.
 */
type ReviewState = BookmarkReview & {
  state: "pending" | "approved" | "cancelled";
  /** A Push once or Pull once that stopped for review continues with the same direction. */
  strategy?: Strategy;
};

async function loadReview(): Promise<ReviewState | null> {
  const stored = await browser.storage.local.get(REVIEW_KEY);
  return (stored[REVIEW_KEY] as ReviewState | undefined) ?? null;
}

async function saveReview(review: ReviewState | null): Promise<void> {
  if (review) await browser.storage.local.set({ [REVIEW_KEY]: review });
  else await browser.storage.local.remove(REVIEW_KEY);
}

/** Apply once: the next run goes through the failsafe and the vault's guard. */
export async function approveReview(): Promise<SyncStatus> {
  const review = await loadReview();
  if (review) await saveReview({ ...review, state: "approved" });
  return syncNow({ manual: true });
}

/** Cancel: nothing is applied, and bookmark sync waits until Sync now is pressed. */
export async function cancelReview(): Promise<SyncStatus> {
  const review = await loadReview();
  if (review) await saveReview({ ...review, state: "cancelled" });
  return syncNow({ manual: false });
}
const HISTORY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

let running: Promise<SyncStatus> | null = null;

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

/** Set when the owner picked the sync folder; a missing chosen folder is then an error, not a reason to make a new one. */
const ROOT_CHOSEN_KEY = "astralsync:bookmark-root-chosen";

class RootMissingError extends Error {}

/**
 * The browser folder bookmark sync works in. Its ID is remembered, so renaming
 * the folder does not make the extension create another one.
 */
async function ensureManagedFolder(): Promise<string | null> {
  if (!browser.bookmarks?.getTree) return null;
  const stored = await browser.storage.local.get([ROOT_KEY, ROOT_CHOSEN_KEY]);
  const remembered = stored[ROOT_KEY];
  if (typeof remembered === "string") {
    const found = await browser.bookmarks.get(remembered).catch(() => []);
    if (found[0] && rootProblem(found[0] as TreeNode) === null) return remembered;
    if (stored[ROOT_CHOSEN_KEY] === true) {
      throw new RootMissingError("The sync folder you chose no longer exists. Choose another in Options.");
    }
  }

  const tree = (await browser.bookmarks.getTree()) as BookmarkNode[];
  let id = findFolder(tree, MANAGED_FOLDER)?.id ?? null;
  if (!id) {
    const parent = findParent(tree);
    if (!parent) return null;
    id = (await browser.bookmarks.create({ parentId: parent.id, title: MANAGED_FOLDER })).id;
  }
  await browser.storage.local.set({ [ROOT_KEY]: id });
  return id;
}

/** The folder bookmark sync uses now, or null before the first run. */
export async function currentRoot(): Promise<{ id: string; chosen: boolean } | null> {
  const stored = await browser.storage.local.get([ROOT_KEY, ROOT_CHOSEN_KEY]);
  const id = stored[ROOT_KEY];
  return typeof id === "string" ? { id, chosen: stored[ROOT_CHOSEN_KEY] === true } : null;
}

/**
 * Makes `id` the sync folder after the owner confirmed it. The next run is a
 * first run: it merges the folder with the vault by URL and deletes nothing, on
 * either side. The previous folder is left exactly as it is.
 */
export async function chooseRoot(id: string): Promise<SyncStatus> {
  const [node] = await browser.bookmarks.get(id).catch(() => []);
  const problem = rootProblem(node as TreeNode | undefined);
  if (problem) throw new Error(problem);
  await browser.storage.local.set({ [ROOT_KEY]: id, [ROOT_CHOSEN_KEY]: true });
  await saveReview(null);
  return syncNow({ manual: true });
}

/** Goes back to the dedicated AstralSync folder, creating it if needed. */
export async function resetRoot(): Promise<SyncStatus> {
  await browser.storage.local.remove([ROOT_KEY, ROOT_CHOSEN_KEY]);
  await saveReview(null);
  return syncNow({ manual: true });
}

/** Recognises bookmark events caused by the sync itself. */
const ownWrites = new OwnWrites();
let rerunRequested = false;

/** A bookmark event arrived. Returns true when it should trigger a sync. */
export function shouldSyncForBookmarkEvent(id: string): boolean {
  return ownWrites.shouldSync(id);
}

/** True once after a run during which the user changed bookmarks. */
export function takeRerunRequest(): boolean {
  const value = rerunRequested;
  rerunRequested = false;
  return value;
}

type BookmarkResult = FeatureResult & {
  /** Kind of the error, for the log; never its message. */
  errorKind?: string;
  report?: SyncReport;
  review?: BookmarkReview;
  paused?: boolean;
  planned?: boolean;
};

type RunMode = {
  manual: boolean;
  /** Push once (upload) or Pull once (download), overriding the configured strategy. */
  once?: Strategy;
  /** Count and list the waiting changes; write nothing. */
  planOnly?: boolean;
};

async function syncBookmarkTree(config: ExtensionConfig, mode: RunMode): Promise<BookmarkResult> {
  if (!config.syncBookmarks) return { count: 0 };
  const { manual } = mode;

  let review = await loadReview();
  if (review?.state === "cancelled") {
    if (!manual) return { count: 0, paused: true };
    // Sync now after a cancel looks again; if the situation is unchanged it stops again.
    await saveReview(null);
    review = null;
  }
  if (!browser.bookmarks?.getSubTree) {
    return { count: 0, error: "This browser does not expose the bookmarks API." };
  }

  let rootId: string | null;
  try {
    rootId = await ensureManagedFolder();
  } catch (error) {
    return { count: 0, error: error instanceof Error ? error.message : "Bookmark folder failed." };
  }
  if (!rootId) return { count: 0, error: "Could not create the AstralSync bookmark folder." };

  const local = new BrowserLocalTree(rootId, browser.bookmarks as unknown as BookmarksApi);
  const server = new HttpServerApi(normalizeServerUrl(config.serverUrl), config.deviceToken);
  // Notify-only: automatic runs plan; Sync now, Push once, Pull once and an approval apply.
  const planOnly = mode.planOnly === true || (config.notifyOnly && !manual && review?.state !== "approved");
  const strategy: Strategy = mode.once ?? review?.strategy ?? config.syncStrategy;
  if (!planOnly) ownWrites.begin();
  try {
    const report = await syncBookmarks(
      { local, server, store: new BrowserStateStore() },
      {
        deletes: true,
        strategy,
        planOnly,
        confirmDeletes: review?.state === "approved",
        onLocalWrite: (id) => ownWrites.wrote(id),
      },
    );
    if (review && !planOnly) await saveReview(null);
    return { count: report.bookmarks, report, planned: planOnly };
  } catch (error) {
    if (error instanceof FailsafeError) {
      const pending: ReviewState = {
        state: "pending",
        deletes: error.deletes,
        additions: error.additions,
        limit: error.limit,
        fromServer: error.fromServer,
        strategy: mode.once,
      };
      await saveReview(pending);
      return {
        count: 0,
        review: { deletes: error.deletes, additions: error.additions, limit: error.limit, fromServer: error.fromServer },
      };
    }
    if (error instanceof HttpError && error.status === 401) throw new SyncRequestError(401, error.message);
    return {
      count: 0,
      error: error instanceof Error ? error.message : "Bookmark sync failed.",
      errorKind: errorKind(error),
    };
  } finally {
    if (!planOnly && ownWrites.end()) rerunRequested = true;
  }
}

async function logRun(bookmarks: BookmarkResult, mode: RunMode): Promise<void> {
  const at = new Date();
  const once = mode.once === "upload" || mode.once === "download" ? mode.once : undefined;
  let entry: LogEntry | null = null;
  if (bookmarks.report) entry = entryFromReport(bookmarks.report, at, once);
  else if (bookmarks.review) {
    entry = {
      at: at.toISOString(),
      outcome: "review",
      pending: { vault: bookmarks.review.deletes, browser: bookmarks.review.additions },
      error: bookmarks.review.fromServer ? "vault-guard" : "failsafe",
    };
  } else if (bookmarks.paused) entry = { at: at.toISOString(), outcome: "paused" };
  else if (bookmarks.error) entry = { at: at.toISOString(), outcome: "failed", error: bookmarks.errorKind ?? "unknown" };
  if (entry) await writeLog(entry);
}

/** What a sync would change now, for the preview. Titles stay in the browser. */
export async function previewBookmarks(): Promise<{ ok: boolean; items?: PreviewItem[]; pending?: { vault: number; browser: number }; message?: string }> {
  const config = await getConfig();
  if (!normalizeServerUrl(config.serverUrl) || !config.deviceToken) return { ok: false, message: "Pair this browser first." };
  const result = await syncBookmarkTree(config, { manual: true, planOnly: true });
  if (result.error) return { ok: false, message: result.error };
  const report = result.report;
  return {
    ok: true,
    items: report?.preview ?? [],
    pending: { vault: report?.pending?.server ?? 0, browser: report?.pending?.local ?? 0 },
  };
}

/** Tells the vault how this browser's bookmark sync stands, for the Devices page. Counts only. */
async function reportStatus(config: ExtensionConfig, bookmarks: BookmarkResult): Promise<void> {
  if (!config.syncBookmarks) return;
  const pending = bookmarks.report?.pending;
  await request(config, "/api/sync/status", {
    method: "POST",
    body: JSON.stringify({
      strategy: config.syncStrategy,
      notifyOnly: config.notifyOnly,
      pending: bookmarks.review
        ? bookmarks.review.deletes + bookmarks.review.additions
        : pending
          ? pending.server + pending.local
          : 0,
      ignored: bookmarks.report?.ignored.length ?? 0,
      needsReview: Boolean(bookmarks.review),
    }),
  }).catch(() => undefined);
}

function changeCount(report: SyncReport | undefined): number {
  if (!report) return 0;
  return [report.created, report.updated, report.moved, report.deleted].reduce(
    (sum, counts) => sum + counts.local + counts.server,
    0,
  );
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

export type SyncNowOptions = {
  /** Started by the owner (popup, options) rather than an alarm or a bookmark event. */
  manual?: boolean;
  /** Push once ("upload") or Pull once ("download"). */
  once?: Strategy;
};

export function syncNow(options: SyncNowOptions = {}): Promise<SyncStatus> {
  if (running) return running;
  running = runSync({ manual: options.manual === true || options.once !== undefined, once: options.once }).finally(() => {
    running = null;
  });
  return running;
}

async function runSync(mode: RunMode): Promise<SyncStatus> {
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
    const [bookmarks, history, tabs] = await Promise.all([
      syncBookmarkTree(config, mode),
      syncHistory(config),
      syncTabs(config),
    ]);

    void reportStatus(config, bookmarks);
    void logRun(bookmarks, mode).catch(() => undefined);
    const ignoredReasons = bookmarks.report ? ignoredSummary(bookmarks.report.ignored) : undefined;

    if (bookmarks.review) {
      const { deletes, additions, limit } = bookmarks.review;
      const what = [deletes > 0 ? `delete ${deletes}` : "", additions > 0 ? `add ${additions}` : ""]
        .filter(Boolean)
        .join(" and ");
      const status: SyncStatus = {
        ok: false,
        message: `Needs review: this sync would ${what} bookmarks or folders, more than the ${limit} allowed without asking.`,
        syncedAt: null,
        historyCount: history.count,
        tabCount: tabs.count,
        review: bookmarks.review,
        ignored: bookmarks.report?.ignored.length,
        ignoredReasons,
      };
      await saveStatus(status);
      return status;
    }

    const errors = [bookmarks.error, history.error, tabs.error].filter(Boolean);
    const parts = [
      `${bookmarks.count} bookmarks`,
      `${tabs.count} tabs`,
      `${history.count} history`,
    ];
    const changed = changeCount(bookmarks.report);
    const waiting = bookmarks.planned ? bookmarks.report?.pending : undefined;
    if (waiting && waiting.server + waiting.local > 0) {
      parts.push(`${waiting.server + waiting.local} bookmark changes waiting (${waiting.server} to the vault, ${waiting.local} to this browser)`);
    } else if (changed > 0) {
      parts.push(`${changed} bookmark changes`);
    }
    if (bookmarks.paused) parts.push("Bookmark sync paused until you press Sync now");
    if (errors.length > 0) parts.push(`Warnings: ${errors.join(" ")}`);

    const status: SyncStatus = {
      ok: errors.length === 0,
      message: errors.length === 0 ? `Synced ${parts.join(" · ")}.` : `Partial sync: ${parts.join(" · ")}.`,
      syncedAt: new Date().toISOString(),
      bookmarkCount: bookmarks.count,
      historyCount: history.count,
      tabCount: tabs.count,
      paused: bookmarks.paused,
      pending: waiting ? { vault: waiting.server, browser: waiting.local } : undefined,
      ignored: bookmarks.report?.ignored.length,
      ignoredReasons,
    };
    await saveStatus(status);
    return status;
  } catch (error) {
    void writeLog({ at: new Date().toISOString(), outcome: "failed", error: errorKind(error) }).catch(() => undefined);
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
