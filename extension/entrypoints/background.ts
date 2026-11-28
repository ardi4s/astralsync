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
import { saveActiveTab } from "../src/lib/save";
import { activeTab, capture } from "../src/lib/capture";
import { FOLDERS_KEY, readFolders, refreshFolders } from "../src/lib/folderCache";
import { applyMenu, buildMenu } from "../src/lib/menu";
import { runMenuAction, type MenuClick, type MenuTab } from "../src/lib/menuActions";
import {
  destinationFor,
  searchBookmarks,
  suggestionsFrom,
  type Disposition,
} from "../src/lib/omnibox";
import { openPicker } from "../src/lib/picker";
import { describeTabs, saveTabs } from "../src/lib/saveTabs";
import { parseTags } from "../src/lib/saved";
import { showPayload } from "../src/lib/toast/show";
import { isPaired } from "../src/lib/vault";
import { getConfig, saveStatus, type SyncStatus } from "../src/lib/config";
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
  void refreshFolders();
  // The user changed bookmarks while the run was writing; pick that up too.
  if (takeRerunRequest()) scheduleSync(1500);
  return status;
}

/** A save changes the vault: pick the new bookmark up soon, and refresh the folder counts. */
function afterSave(): void {
  scheduleSync(1500);
  void refreshFolders();
}

// ---- right-click menu ----

type MenusApi = {
  removeAll: () => Promise<void>;
  create: (spec: Record<string, unknown>, callback?: () => void) => unknown;
  onClicked: { addListener: (listener: (info: MenuClick, tab?: MenuTab) => void) => void };
};

function menusApi(): MenusApi | undefined {
  // Firefox names it `menus` and keeps `contextMenus` as an alias; Chrome and Edge have only `contextMenus`.
  const root = browser as unknown as { contextMenus?: MenusApi; menus?: MenusApi };
  return root.contextMenus ?? root.menus;
}

/** Errors the browser reported while creating items; read by the browser test. */
let menuErrors: string[] = [];
let menuCount = 0;

async function rebuildMenu(): Promise<void> {
  const api = menusApi();
  if (!api) return;
  const [config, cache] = await Promise.all([getConfig(), readFolders()]);
  const firefox = typeof (browser.runtime as unknown as { getBrowserInfo?: unknown }).getBrowserInfo === "function";
  menuErrors = [];
  const specs = buildMenu(cache.folders, { paired: isPaired(config), firefox, saveAllTabs: true });
  menuCount = specs.length;
  await applyMenu(
    {
      removeAll: () => api.removeAll(),
      create: (spec) =>
        api.create(spec, () => {
          const problem = browser.runtime.lastError;
          if (problem) menuErrors.push(problem.message ?? "unknown");
        }),
    },
    specs,
  );
}

let menuTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleMenu(): void {
  if (menuTimer) clearTimeout(menuTimer);
  menuTimer = setTimeout(() => {
    menuTimer = null;
    void rebuildMenu().catch(() => undefined);
  }, 200);
}

const menuHooks = {
  save: (link: { url: string; title?: string; folderId?: string }, tab: MenuTab | undefined) =>
    capture(link, tab, () => afterSave()),
  openPicker,
  openOptions: () => void browser.runtime.openOptionsPage(),
};

// ---- omnibox: type "as" then a space ----

type OmniboxApi = {
  setDefaultSuggestion?: (suggestion: { description: string }) => void;
  onInputStarted?: { addListener: (listener: () => void) => void };
  onInputChanged: {
    addListener: (
      listener: (text: string, suggest: (results: Array<{ content: string; description: string }>) => void) => void,
    ) => void;
  };
  onInputEntered: { addListener: (listener: (text: string, disposition: Disposition) => void) => void };
};

const omniboxOffered = new Set<string>();

function omniboxFirefox(): boolean {
  return typeof (browser.runtime as unknown as { getBrowserInfo?: unknown }).getBrowserInfo === "function";
}

async function omniboxSuggest(text: string) {
  const suggestions = suggestionsFrom(await searchBookmarks(text), text, !omniboxFirefox());
  for (const item of suggestions) omniboxOffered.add(item.content);
  return suggestions;
}

async function omniboxEnter(text: string, disposition: Disposition): Promise<string> {
  const url = await destinationFor(text, await getConfig(), omniboxOffered);
  if (disposition === "currentTab") await browser.tabs.update({ url });
  else await browser.tabs.create({ url, active: disposition === "newForegroundTab" });
  return url;
}

function setupOmnibox(): void {
  const omnibox = (browser as unknown as { omnibox?: OmniboxApi }).omnibox;
  if (!omnibox) return;
  omnibox.setDefaultSuggestion?.({
    description: omniboxFirefox() ? "Search your AstralSync bookmarks" : "Search your AstralSync bookmarks: <match>%s</match>",
  });
  let latest = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  omnibox.onInputChanged.addListener((text, suggest) => {
    const ticket = (latest += 1);
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      void omniboxSuggest(text).then((suggestions) => {
        if (ticket === latest) suggest(suggestions); // otherwise the owner kept typing
      });
    }, 150);
  });

  omnibox.onInputEntered.addListener((text, disposition) => void omniboxEnter(text, disposition));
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

  const saveActiveToInbox = () =>
    activeTab().then((tab) =>
      capture({ url: tab?.url ?? "", title: tab?.title ?? undefined }, tab, () => afterSave()),
    );

  browser.commands?.onCommand.addListener((command) => {
    if (command === "save-to-inbox") void saveActiveToInbox();
  });

  setupOmnibox();
  void rebuildMenu().catch(() => undefined);
  menusApi()?.onClicked.addListener((info, tab) => void runMenuAction(info, tab, menuHooks));
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && (FOLDERS_KEY in changes || "astralsync:config" in changes)) scheduleMenu();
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
      void saveActiveTab().then((result) => {
        if (result.status !== "failed") afterSave();
        sendResponse(result);
      });
      return true;
    }
    if (type === "run-command") {
      // The same path as the keyboard shortcut. The browser gives no way to press a shortcut from a test.
      if ((message as { command?: unknown }).command === "save-to-inbox") {
        void saveActiveToInbox().then((result) => sendResponse(result));
        return true;
      }
      return false;
    }
    if (type === "menu-click") {
      // The same path as a click in the browser's menu; a script cannot open the native menu.
      const click = (message as { click?: MenuClick }).click;
      const tabId = (message as { tabId?: number }).tabId;
      if (!click) return false;
      void (async () => {
        const tab = tabId === undefined ? await activeTab() : await browser.tabs.get(tabId);
        await runMenuAction(click, tab, menuHooks);
        sendResponse({ ok: true });
      })();
      return true;
    }
    if (type === "menu-errors") {
      void rebuildMenu().then(() => setTimeout(() => sendResponse({ errors: menuErrors, count: menuCount }), 300));
      return true;
    }
    if (type === "omnibox-suggest" || type === "omnibox-enter") {
      // The address bar cannot be typed into from a script; these run the same functions its events do.
      const { text, disposition } = message as { text?: string; disposition?: Disposition };
      void (type === "omnibox-suggest"
        ? omniboxSuggest(String(text ?? "")).then(sendResponse)
        : omniboxEnter(String(text ?? ""), disposition ?? "newForegroundTab").then((url) => sendResponse({ url })));
      return true;
    }
    if (type === "save-all-tabs") {
      const { name, windowId, toast, tags } = message as { name?: string; windowId?: number; toast?: boolean; tags?: unknown };
      void (async () => {
        const tabs = await browser.tabs.query(windowId === undefined ? { currentWindow: true } : { windowId });
        const tagList = Array.isArray(tags) ? parseTags(tags.filter((tag) => typeof tag === "string").join(",")) : [];
        const outcome = await saveTabs(String(name ?? ""), tabs, {}, tagList);
        // A failure is already written in the window that asked; only a success needs a toast.
        if (toast && outcome.ok) {
          const target = tabs.find((candidate) => candidate.active);
          await showPayload(describeTabs(outcome), target).catch(() => undefined);
        }
        if (outcome.ok) afterSave();
        sendResponse(outcome);
      })();
      return true;
    }
    if (type === "after-save") {
      afterSave();
      sendResponse({ ok: true });
      return true;
    }
    if (type === "refresh-folders") {
      void refreshFolders().then((cache) => sendResponse({ ok: cache !== null }));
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
