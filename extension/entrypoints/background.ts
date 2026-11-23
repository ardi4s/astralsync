import {
  approveReview,
  cancelReview,
  chooseRoot,
  previewBookmarks,
  resetRoot,
  shouldSyncForBookmarkEvent,
  syncNow,
  takeRerunRequest,
} from "../src/lib/sync";
import { saveCurrentTab } from "../src/lib/sync";
import { saveStatus, type SyncStatus } from "../src/lib/config";
import { NO_BACKOFF, afterRun, shouldRun, type Backoff, type Trigger } from "../src/lib/schedule";

const BACKOFF_KEY = "astralsync:backoff";

async function loadBackoff(): Promise<Backoff> {
  const stored = await browser.storage.local.get(BACKOFF_KEY);
  return { ...NO_BACKOFF, ...(stored[BACKOFF_KEY] as Partial<Backoff> | undefined) };
}

function isOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

/**
 * Runs a sync unless the last ones failed and the wait is not over. The owner's
 * Sync now always runs; so does the first trigger after the browser comes back online.
 */
async function trigger(kind: Trigger): Promise<SyncStatus | null> {
  const backoff = await loadBackoff();
  const online = isOnline();
  const run = shouldRun(backoff, kind, Date.now(), online);
  await browser.storage.local.set({ [BACKOFF_KEY]: { ...backoff, wasOnline: online } });
  if (!run) return null;
  return runSync(kind === "manual");
}

let debounceTimer: ReturnType<typeof setTimeout> | null = null;

async function runSync(manual = false): Promise<SyncStatus> {
  return finish(await syncNow({ manual }));
}

async function finish(status: SyncStatus): Promise<SyncStatus> {
  // A review or a pause is a decision waiting for the owner, not a failure.
  const succeeded = status.ok || Boolean(status.review) || Boolean(status.paused);
  const backoff = afterRun(await loadBackoff(), succeeded, Date.now());
  await browser.storage.local.set({ [BACKOFF_KEY]: backoff });
  if (!succeeded && backoff.nextAt > 0) {
    status = { ...status, retryAt: new Date(backoff.nextAt).toISOString() };
    await saveStatus(status);
  }
  await setBadge(status);
  // The user changed bookmarks while the run was writing; pick that up too.
  if (takeRerunRequest()) scheduleSync(1500);
  return status;
}

function scheduleSync(delayMs = 2500): void {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void trigger("event");
  }, delayMs);
}

async function setBadge(status: SyncStatus): Promise<void> {
  // Browser action badges are painted by the browser, not CSS.
  const waiting = status.pending ? status.pending.vault + status.pending.browser : 0;
  const look = status.review
    ? { color: "#ffae00", text: "?" } // token-exception: amber-700, waiting for review
    : waiting > 0
      ? { color: "#ffae00", text: waiting > 99 ? "99+" : String(waiting) } // token-exception: amber-700, notify-only
      : status.ok
      ? { color: "#0f7b3f", text: "on" } // token-exception: no CSS in the service worker
      : { color: "#b42318", text: "!" }; // token-exception: no CSS in the service worker
  // MV3 has `action`; Firefox's MV2 build has `browserAction`.
  const action = browser.action ?? (browser as unknown as { browserAction?: typeof browser.action }).browserAction;
  if (!action) return;
  await action.setBadgeBackgroundColor({ color: look.color }).catch(() => {});
  await action.setBadgeText({ text: look.text }).catch(() => {});
}

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    browser.alarms.create("astralsync-sync", { periodInMinutes: 1 });
    void trigger("alarm");
  });

  // Firefox's background page gets this event; Chrome's service worker relies on
  // the alarm noticing that navigator.onLine came back.
  globalThis.addEventListener?.("online", () => void trigger("online"));

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === "astralsync-sync") void trigger("alarm");
  });

  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (typeof message !== "object" || message === null) return false;
    const type = (message as { type?: string }).type;
    if (type === "sync-now") {
      void runSync(true).then(sendResponse);
      return true;
    }
    if (type === "approve-review") {
      void approveReview().then(finish).then(sendResponse);
      return true;
    }
    if (type === "push-once" || type === "pull-once") {
      void syncNow({ once: type === "push-once" ? "upload" : "download" })
        .then(finish)
        .then(sendResponse);
      return true;
    }
    if (type === "preview") {
      void previewBookmarks().then(sendResponse);
      return true;
    }
    if (type === "choose-root") {
      const id = (message as { id?: unknown }).id;
      if (typeof id !== "string") return false;
      void chooseRoot(id)
        .then(finish)
        .then((status) => sendResponse({ ok: true, status }))
        .catch((error: unknown) =>
          sendResponse({ ok: false, message: error instanceof Error ? error.message : "Could not use that folder." }),
        );
      return true;
    }
    if (type === "reset-root") {
      void resetRoot()
        .then(finish)
        .then((status) => sendResponse({ ok: true, status }));
      return true;
    }
    if (type === "cancel-review") {
      void cancelReview().then(finish).then(sendResponse);
      return true;
    }
    if (type === "save-current-tab") {
      void saveCurrentTab()
        .then((result) => sendResponse({ ok: true, ...result }))
        .catch((error: unknown) =>
          sendResponse({
            ok: false,
            message: error instanceof Error ? error.message : "Could not save this tab.",
          }),
        );
      return true;
    }
    if (type === "open-options") {
      void browser.runtime.openOptionsPage();
      sendResponse({ ok: true });
      return true;
    }
    return false;
  });

  // Bookmark edits are the main sync signal. Events for items the sync itself
  // just wrote are recognised by ID and do not trigger another run. Each event
  // restarts the timer, so a burst of edits (an import, a drag of many items)
  // is synced once it has settled.
  const onBookmarkEvent = (id: string) => {
    if (shouldSyncForBookmarkEvent(id)) scheduleSync(1500);
  };
  browser.bookmarks?.onCreated.addListener((id) => onBookmarkEvent(id));
  browser.bookmarks?.onChanged.addListener((id) => onBookmarkEvent(id));
  browser.bookmarks?.onRemoved.addListener((id) => onBookmarkEvent(id));
  browser.bookmarks?.onMoved.addListener((id) => onBookmarkEvent(id));

  browser.tabs?.onCreated.addListener(() => scheduleSync(5000));
  browser.tabs?.onRemoved.addListener(() => scheduleSync(5000));
  browser.tabs?.onActivated.addListener(() => scheduleSync(5000));
  browser.tabs?.onUpdated.addListener((_tabId, changeInfo) => {
    if (changeInfo.url || changeInfo.status === "complete") scheduleSync(5000);
  });
  browser.history?.onVisited.addListener(() => scheduleSync(8000));

  void trigger("alarm");
});
