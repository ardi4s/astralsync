import { syncNow, suppressBookmarkEvents } from "../src/lib/sync";
import { saveCurrentTab } from "../src/lib/sync";
import type { SyncStatus } from "../src/lib/config";

let debounceTimer: ReturnType<typeof setTimeout> | null = null;

async function runSync(): Promise<SyncStatus> {
  const status = await syncNow();
  await setBadge(status.ok);
  return status;
}

function scheduleSync(delayMs = 2500): void {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void runSync();
  }, delayMs);
}

async function setBadge(ok: boolean): Promise<void> {
  // Browser action badges are painted by Chrome, not CSS.
  await browser.action.setBadgeBackgroundColor({ color: ok ? "#0f7b3f" : "#b42318" }).catch(() => {}); // token-exception: no CSS in the service worker
  await browser.action.setBadgeText({ text: ok ? "on" : "!" }).catch(() => {});
}

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    browser.alarms.create("astralsync-sync", { periodInMinutes: 1 });
    void runSync();
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === "astralsync-sync") void runSync();
  });

  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (typeof message !== "object" || message === null) return false;
    const type = (message as { type?: string }).type;
    if (type === "sync-now") {
      void runSync().then(sendResponse);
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

  // Bookmark edits are the main sync signal. Ignore the echo of bookmarks the
  // extension just wrote from the server snapshot to prevent a feedback loop.
  browser.bookmarks?.onCreated.addListener(() => {
    if (!suppressBookmarkEvents()) scheduleSync(1500);
  });
  browser.bookmarks?.onChanged.addListener(() => {
    if (!suppressBookmarkEvents()) scheduleSync(1500);
  });
  browser.bookmarks?.onRemoved.addListener(() => {
    if (!suppressBookmarkEvents()) scheduleSync(1500);
  });
  browser.bookmarks?.onMoved.addListener(() => {
    if (!suppressBookmarkEvents()) scheduleSync(1500);
  });

  browser.tabs?.onCreated.addListener(() => scheduleSync(5000));
  browser.tabs?.onRemoved.addListener(() => scheduleSync(5000));
  browser.tabs?.onActivated.addListener(() => scheduleSync(5000));
  browser.tabs?.onUpdated.addListener((_tabId, changeInfo) => {
    if (changeInfo.url || changeInfo.status === "complete") scheduleSync(5000);
  });
  browser.history?.onVisited.addListener(() => scheduleSync(8000));

  void runSync();
});
