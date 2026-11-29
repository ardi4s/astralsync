// Two real Chromium profiles with the built MV3 extension sync one vault.
//
//   cd extension && bun run build:chrome && cd ..
//   PLAYWRIGHT_CHROME=~/.cache/ms-playwright/chromium-1228/chrome-linux/chrome \
//   NODE_PATH=/path/to/node_modules ASTRALSYNC_URL=http://localhost:8099 \
//   ASTRALSYNC_OWNER_EMAIL=... ASTRALSYNC_OWNER_PASSWORD=... node scripts/e2e-extension-sync.mjs
//
// The server must be fresh (seeded vault, no earlier devices).
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = process.env.ASTRALSYNC_URL ?? "http://localhost:8080";
const email = process.env.ASTRALSYNC_OWNER_EMAIL;
const password = process.env.ASTRALSYNC_OWNER_PASSWORD;
const chrome = process.env.PLAYWRIGHT_CHROME;
const extensionPath = resolve(process.env.EXTENSION_PATH ?? "extension/.output/chrome-mv3");
if (!email || !password) throw new Error("Set ASTRALSYNC_OWNER_EMAIL and ASTRALSYNC_OWNER_PASSWORD.");

let passed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`ok   ${name}`);
  } else {
    failures.push(name);
    console.log(`FAIL ${name} ${detail}`);
  }
}

// ---- the vault, as the owner ----
let cookie = "";
let csrf = "";
async function owner(method, path, body) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      cookie,
      ...(method === "GET" ? {} : { "x-csrf-token": csrf }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookie = response.headers.get("set-cookie");
  if (setCookie) cookie = setCookie.split(";")[0];
  return response.status === 204 ? null : response.json();
}
const me = await owner("POST", "/api/auth/login", { email, password });
csrf = me.csrfToken;

async function pairKey(name) {
  const { code } = await owner("POST", "/api/devices/pairing-code", {});
  const response = await fetch(`${base}/api/devices/pair`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code, name, browser: "Chrome", platform: "Linux" }),
  });
  return (await response.json()).apiKey;
}

/** The vault tree as "Folder{Title|url,...}" with the same shape the browsers produce. */
async function vaultShape(key) {
  const snapshot = await (await fetch(`${base}/api/sync/snapshot`, { headers: { authorization: `Bearer ${key}` } })).json();
  const children = new Map();
  const push = (parent, entry) => {
    const list = children.get(parent) ?? [];
    list.push(entry);
    children.set(parent, list);
  };
  for (const folder of snapshot.folders) push(folder.parentId ?? "", { ...folder, kind: 0, title: folder.name });
  for (const bookmark of snapshot.bookmarks) push(bookmark.folderId, { ...bookmark, kind: 1 });
  const render = (parent) =>
    (children.get(parent) ?? [])
      .sort((a, b) => a.position - b.position || a.kind - b.kind || (a.id < b.id ? -1 : 1))
      .map((entry) => (entry.kind === 0 ? `${entry.title}{${render(entry.id)}}` : `${entry.title}|${entry.url}`))
      .join(",");
  return render("");
}

// ---- the browsers ----
async function launch(name) {
  const profile = mkdtempSync(join(tmpdir(), `astralsync-${name}-`));
  const context = await chromium.launchPersistentContext(profile, {
    headless: true,
    executablePath: chrome || undefined,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`, "--no-first-run"],
  });
  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 20000 });
  const id = new URL(worker.url()).host;
  const page = await context.newPage();
  await page.goto(`chrome-extension://${id}/options.html`);
  const key = await pairKey(`E2E ${name}`);
  await worker.evaluate(
    async ([serverUrl, deviceToken]) => {
      await chrome.storage.local.set({
        "astralsync:config": { serverUrl, deviceToken, syncBookmarks: true, syncHistory: false, syncTabs: false },
      });
    },
    [base, key],
  );
  const browser = {
    name,
    context,
    worker,
    key,
    profile,
    sync: () => page.evaluate(() => chrome.runtime.sendMessage({ type: "sync-now" })),
    send: (type) => page.evaluate((message) => chrome.runtime.sendMessage({ type: message }), type),
    id,
    root: () => worker.evaluate(async () => (await chrome.storage.local.get("astralsync:bookmark-root"))["astralsync:bookmark-root"]),
    shape: () =>
      worker.evaluate(async () => {
        const rootId = (await chrome.storage.local.get("astralsync:bookmark-root"))["astralsync:bookmark-root"];
        const [root] = await chrome.bookmarks.getSubTree(rootId);
        const render = (node) =>
          (node.children ?? []).map((child) => (child.url ? `${child.title}|${child.url}` : `${child.title}{${render(child)}}`)).join(",");
        return render(root);
      }),
    /** Runs `fn(chrome.bookmarks, helpers)` in the service worker. */
    edit: (fn, arg) => worker.evaluate(fn, arg),
  };
  return browser;
}

const findIn = async (browser, path) =>
  browser.edit(async (titles) => {
    const rootId = (await chrome.storage.local.get("astralsync:bookmark-root"))["astralsync:bookmark-root"];
    let current = rootId;
    for (const title of titles) {
      const kids = await chrome.bookmarks.getChildren(current);
      const next = kids.find((kid) => kid.title === title);
      if (!next) return null;
      current = next.id;
    }
    return current;
  }, path);

const a = await launch("a");
const b = await launch("b");
try {
  // 1. First run: the vault's tree arrives.
  const first = await a.sync();
  check("first sync succeeds", first?.ok === true, JSON.stringify(first));
  const vault0 = await vaultShape(a.key);
  check("browser A mirrors the vault's folders", (await a.shape()) === vault0, `\nA: ${await a.shape()}\nV: ${vault0}`);
  check("seeded bookmarks arrive inside their folders", /Bookmarks bar\{[^}]*Go by Example\|/.test(await a.shape()));
  await b.sync();
  check("browser B mirrors the vault too", (await b.shape()) === vault0);

  // 2. A personal bookmark outside the sync folder is never touched.
  const personal = await a.edit(async () => {
    const created = await chrome.bookmarks.create({ parentId: "1", title: "Personal E2E", url: "https://personal.example/e2e" });
    return created.id;
  });

  // 3. Nested folders, a move and a reorder in A.
  const other = await findIn(a, ["Other bookmarks"]);
  await a.edit(async ([parentId]) => {
    const reading = await chrome.bookmarks.create({ parentId, title: "Reading" });
    const go = await chrome.bookmarks.create({ parentId: reading.id, title: "Go" });
    await chrome.bookmarks.create({ parentId: go.id, title: "Tour", url: "https://go.dev/tour/" });
    await chrome.bookmarks.create({ parentId: go.id, title: "Spec", url: "https://go.dev/ref/spec" });
    await chrome.bookmarks.create({ parentId: reading.id, title: "Effective Go", url: "https://go.dev/doc/effective_go" });
  }, [other]);
  const goByExample = await findIn(a, ["Bookmarks bar", "Go by Example"]);
  const goFolder = await findIn(a, ["Other bookmarks", "Reading", "Go"]);
  await a.edit(async ([id, parentId]) => chrome.bookmarks.move(id, { parentId, index: 0 }), [goByExample, goFolder]);
  const spec = await findIn(a, ["Other bookmarks", "Reading", "Go", "Spec"]);
  await a.edit(async ([id, parentId]) => chrome.bookmarks.move(id, { parentId, index: 0 }), [spec, goFolder]);

  const second = await a.sync();
  check("sync after edits succeeds", second?.ok === true, JSON.stringify(second));
  const vault1 = await vaultShape(a.key);
  check("the vault has A's nested folders, move and order", (await a.shape()) === vault1, `\nA: ${await a.shape()}\nV: ${vault1}`);
  check(
    "the nesting is right",
    vault1.includes("Reading{Go{Spec|https://go.dev/ref/spec,Go by Example|https://gobyexample.com/,Tour|https://go.dev/tour/},Effective Go|https://go.dev/doc/effective_go}"),
    vault1,
  );
  await b.sync();
  check("browser B receives the same tree", (await b.shape()) === vault1, `\nB: ${await b.shape()}\nV: ${vault1}`);

  // 4. A rename and a downward reorder in B travel back to A.
  const tour = await findIn(b, ["Other bookmarks", "Reading", "Go", "Tour"]);
  await b.edit(async ([id]) => chrome.bookmarks.update(id, { title: "A Tour of Go" }), [tour]);
  const specB = await findIn(b, ["Other bookmarks", "Reading", "Go", "Spec"]);
  const goB = await findIn(b, ["Other bookmarks", "Reading", "Go"]);
  await b.edit(async ([id, parentId]) => chrome.bookmarks.move(id, { parentId, index: 3 }), [specB, goB]); // to the end
  await b.sync();
  await a.sync();
  const vault2 = await vaultShape(a.key);
  check("rename and reorder from B reach the vault", vault2.includes("Go{Go by Example|https://gobyexample.com/,A Tour of Go|https://go.dev/tour/,Spec|https://go.dev/ref/spec}"), vault2);
  check("browser A matches after B's changes", (await a.shape()) === vault2, `\nA: ${await a.shape()}\nV: ${vault2}`);

  // 5. A dashboard change reaches both browsers.
  const folders = (await owner("GET", "/api/folders")).folders;
  const stash = folders.find((folder) => folder.systemKind === "stash");
  await owner("POST", "/api/bookmarks", { url: "https://dashboard.example/e2e", title: "From dashboard", folderId: stash.id });
  await a.sync();
  await b.sync();
  const vault3 = await vaultShape(a.key);
  check("a dashboard bookmark reaches A", (await a.shape()).includes("From dashboard|https://dashboard.example/e2e"));
  check("and B", (await b.shape()) === vault3);

  // 6. A run with nothing to do changes nothing.
  const idle = await a.sync();
  check("an idle run reports no bookmark changes", idle?.ok === true && !/bookmark changes/.test(idle.message), idle?.message);

  // 7. A deletion in A reaches the vault, the Recently deleted list and B.
  const effective = await findIn(a, ["Other bookmarks", "Reading", "Effective Go"]);
  await a.edit(async ([id]) => chrome.bookmarks.remove(id), [effective]);
  await a.sync();
  check("a bookmark deleted in A leaves the vault", !(await vaultShape(a.key)).includes("Effective Go"));
  const deleted = await owner("GET", "/api/bookmarks/deleted");
  const tomb = deleted.bookmarks.find((item) => item.title === "Effective Go");
  check("and is listed in Recently deleted", Boolean(tomb));
  await b.sync();
  check("and leaves B", !(await b.shape()).includes("Effective Go"));
  await a.sync();
  check("and does not come back to A", !(await a.shape()).includes("Effective Go"));

  // Restoring it in the dashboard brings it back everywhere.
  await owner("POST", `/api/bookmarks/${tomb.id}/restore`, {});
  await a.sync();
  await b.sync();
  check("a restored bookmark returns to A", (await a.shape()).includes("Effective Go|https://go.dev/doc/effective_go"));
  check("and to B", (await b.shape()) === (await vaultShape(a.key)));

  // A folder deleted in B goes with its contents.
  const goFolderB = await findIn(b, ["Other bookmarks", "Reading", "Go"]);
  await b.edit(async ([id]) => chrome.bookmarks.removeTree(id), [goFolderB]);
  await b.sync();
  await a.sync();
  const afterFolder = await vaultShape(a.key);
  check("a folder deleted in B leaves the vault with its bookmarks", !afterFolder.includes("Go{") && !afterFolder.includes("A Tour of Go"), afterFolder);
  check("and leaves A", (await a.shape()) === afterFolder, `\nA: ${await a.shape()}\nV: ${afterFolder}`);

  // An edit in the dashboard beats a deletion in a browser.
  const vite = (await owner("GET", "/api/bookmarks?q=vite")).bookmarks[0];
  const viteA = await findIn(a, ["Stash", "Vite Guide"]);
  await a.edit(async ([id]) => chrome.bookmarks.remove(id), [viteA]);
  await owner("PATCH", `/api/bookmarks/${vite.id}`, { title: "Vite Guide (edited)", description: "", folderId: vite.folderId, tags: [] });
  await a.sync();
  check("an edit elsewhere beats a deletion: the bookmark stays in the vault", (await vaultShape(a.key)).includes("Vite Guide (edited)"));
  check("and comes back to the browser that deleted it", (await a.shape()).includes("Vite Guide (edited)"));
  await b.sync();

  // 8. A bookmark event alone triggers a sync, once the edits settle.
  const stashA = await findIn(a, ["Stash"]);
  await a.edit(async ([parentId]) => chrome.bookmarks.create({ parentId, title: "Event driven", url: "https://event.example/e2e" }), [stashA]);
  let arrived = false;
  for (let i = 0; i < 20 && !arrived; i++) {
    await new Promise((done) => setTimeout(done, 500));
    arrived = (await vaultShape(a.key)).includes("Event driven|https://event.example/e2e");
  }
  check("a new bookmark syncs by itself within 10 seconds", arrived);

  // 9. A mass deletion stops for review.
  const before = await vaultShape(a.key);
  const doomed = await a.edit(async () => {
    const rootId = (await chrome.storage.local.get("astralsync:bookmark-root"))["astralsync:bookmark-root"];
    const [root] = await chrome.bookmarks.getSubTree(rootId);
    const ids = [];
    const walk = (node) => {
      for (const child of node.children ?? []) {
        if (child.url) ids.push(child.id);
        else walk(child);
      }
    };
    walk(root);
    return ids.slice(0, 7);
  });
  await a.edit(async (ids) => {
    for (const id of ids) await chrome.bookmarks.remove(id);
  }, doomed);
  const stopped = await a.sync();
  check("deleting 7 bookmarks at once stops for review", Boolean(stopped?.review) && stopped.review.deletes === 7, JSON.stringify(stopped));
  check("and nothing was deleted in the vault", (await vaultShape(a.key)) === before);
  const badge = await a.worker.evaluate(() => chrome.action.getBadgeText({}));
  check("the toolbar badge asks for review", badge === "?", badge);

  // Cancel changes nothing and pauses automatic bookmark sync.
  const cancelled = await a.send("cancel-review");
  check("cancel keeps the vault as it was", (await vaultShape(a.key)) === before && cancelled?.paused === true, JSON.stringify(cancelled));

  // Sync now looks again; the popup offers Apply once.
  await a.sync();
  const popup = await a.context.newPage();
  await popup.goto(`chrome-extension://${a.id}/popup.html`);
  await popup.getByText("Review this bookmark sync").waitFor({ timeout: 10000 });
  check("the popup shows the review with counts", (await popup.locator(".review__counts").innerText()).includes("7"));
  await popup.getByRole("button", { name: "Apply once" }).click();
  await popup.getByText("Review this bookmark sync").waitFor({ state: "detached", timeout: 15000 });
  const applied = await vaultShape(a.key);
  check("Apply once deletes them in the vault", applied !== before && (await a.shape()) === applied);
  check("and they are in Recently deleted", (await owner("GET", "/api/bookmarks/deleted")).bookmarks.length >= 7);

  // The other browser sees a mass deletion arriving and asks too.
  const atB = await b.sync();
  check("browser B also asks before removing them", Boolean(atB?.review), JSON.stringify(atB));
  await b.send("approve-review");
  check("after approval B matches the vault", (await b.shape()) === applied);

  // 10. Choose another sync folder through Options.
  const readingId = await a.edit(async () => {
    const folder = await chrome.bookmarks.create({ parentId: "1", title: "Reading root" });
    await chrome.bookmarks.create({ parentId: folder.id, title: "Already here", url: "https://already.example/e2e" });
    return folder.id;
  });
  const oldRoot = await a.root();
  const oldShape = await a.shape();
  const options = await a.context.newPage();
  await options.goto(`chrome-extension://${a.id}/options.html`);
  await options.getByRole("button", { name: "Choose another folder" }).click();
  const optionTexts = await options.locator("#root-folder option").allTextContents();
  check("the browser's top-level node is not offered", !optionTexts.some((text) => text.trim() === ""), optionTexts.join("|"));
  await options.locator("#root-folder").selectOption(readingId);
  await options.getByRole("button", { name: "Continue" }).click();
  const confirmText = await options.getByRole("alertdialog").innerText();
  check("the confirmation names the folder and counts its bookmarks", /Reading root/.test(confirmText) && /1 bookmarks/.test(confirmText), confirmText);
  await options.getByRole("button", { name: "Sync this folder" }).click();
  await options.getByText("Bookmarks now sync in").waitFor({ timeout: 15000 });
  check("the chosen folder is now the sync folder", (await a.root()) === readingId);
  const vaultNow = await vaultShape(a.key);
  const newShape = await a.shape();
  check("the vault's tree arrives in the chosen folder", newShape === vaultNow, `\nA: ${newShape}\nV: ${vaultNow}`);
  check("what the folder held reaches the vault (Stash)", vaultNow.includes("Already here|https://already.example/e2e"));
  const oldNow = await a.edit(async ([id]) => {
    const [root] = await chrome.bookmarks.getSubTree(id);
    const render = (node) =>
      (node.children ?? []).map((child) => (child.url ? `${child.title}|${child.url}` : `${child.title}{${render(child)}}`)).join(",");
    return render(root);
  }, [oldRoot]);
  check("the previous sync folder is left as it was", oldNow === oldShape);
  await options.close();

  // 11. Notify-only: an automatic run counts and writes nothing.
  await b.sync();
  await b.worker.evaluate(async () => {
    const stored = await chrome.storage.local.get("astralsync:config");
    await chrome.storage.local.set({ "astralsync:config": { ...stored["astralsync:config"], notifyOnly: true } });
  });
  const vaultBefore = await vaultShape(b.key);
  const stashB = await findIn(b, ["Stash"]);
  await b.edit(async ([parentId]) => chrome.bookmarks.create({ parentId, title: "Waiting", url: "https://waiting.example/e2e" }), [stashB]);
  let waitingStatus = null;
  for (let i = 0; i < 20 && !waitingStatus; i++) {
    await new Promise((done) => setTimeout(done, 500));
    const stored = await b.worker.evaluate(async () => (await chrome.storage.local.get("astralsync:status"))["astralsync:status"]);
    if (stored?.pending && stored.pending.vault > 0) waitingStatus = stored;
  }
  check("notify-only: the automatic run counts the change", waitingStatus?.pending?.vault === 1, JSON.stringify(waitingStatus));
  check("and sends nothing to the vault", (await vaultShape(b.key)) === vaultBefore);
  const countBadge = await b.worker.evaluate(() => chrome.action.getBadgeText({}));
  check("and the badge shows how many wait", countBadge === "1", countBadge);
  const previewReply = await b.send("preview");
  check(
    "preview lists the waiting change",
    previewReply?.ok && previewReply.items.some((item) => item.side === "vault" && item.action === "create" && item.title === "Waiting"),
    JSON.stringify(previewReply),
  );
  await b.sync();
  check("Sync now applies it", (await vaultShape(b.key)).includes("Waiting|https://waiting.example/e2e"));
  await b.worker.evaluate(async () => {
    const stored = await chrome.storage.local.get("astralsync:config");
    await chrome.storage.local.set({ "astralsync:config": { ...stored["astralsync:config"], notifyOnly: false } });
  });

  // 12. Receive only: a change made in the browser is undone.
  await a.sync();
  const optionsA = await a.context.newPage();
  await optionsA.goto(`chrome-extension://${a.id}/options.html`);
  await optionsA.getByRole("radio", { name: "Receive only" }).click();
  await optionsA.getByText("This browser now receives only").waitFor();
  await optionsA.close();
  const waitingA = await findIn(a, ["Stash", "Waiting"]);
  await a.edit(async ([id]) => chrome.bookmarks.update(id, { title: "Renamed in A" }), [waitingA]);
  await a.sync();
  check("receive only: a rename in this browser is undone", (await a.shape()).includes("Waiting|https://waiting.example/e2e") && !(await a.shape()).includes("Renamed in A"));
  check("and never reaches the vault", !(await vaultShape(a.key)).includes("Renamed in A"));

  // 13. Push once from B: the vault takes B's state.
  await b.sync();
  const dashboardOnly = await owner("POST", "/api/bookmarks", { url: "https://dashboard-only.example/e2e", title: "Dashboard only" });
  const stashB2 = await findIn(b, ["Stash"]);
  await b.edit(async ([parentId]) => chrome.bookmarks.create({ parentId, title: "Pushed", url: "https://pushed.example/e2e" }), [stashB2]);
  const pushedStatus = await b.send("push-once");
  const afterPush = await vaultShape(b.key);
  check("push once sends the browser's addition", pushedStatus?.ok && afterPush.includes("Pushed|https://pushed.example/e2e"), JSON.stringify(pushedStatus));
  check("and undoes what was added elsewhere", !afterPush.includes("Dashboard only") && Boolean(dashboardOnly?.bookmark?.id));
  check("the browser and the vault match", (await b.shape()) === afterPush);

  // 14. The Devices page shows each browser's sync direction.
  const devices = (await owner("GET", "/api/devices")).devices;
  const deviceA = devices.find((device) => device.name === "E2E a");
  check("Devices reports the direction a browser uses", deviceA?.sync?.strategy === "download", JSON.stringify(deviceA?.sync));

  // 15. Items that cannot sync are reported, by reason, without titles.
  const stashB3 = await findIn(b, ["Stash"]);
  await b.edit(async ([parentId]) => chrome.bookmarks.create({ parentId, title: "Secret script", url: "javascript:void(0)" }), [stashB3]);
  const withIgnored = await b.sync();
  check("an unsupported bookmark is counted as not synced", withIgnored?.ignored >= 1 && withIgnored.ignoredReasons?.[0]?.reason === "unsupported-url", JSON.stringify(withIgnored));
  check("and stays in the browser untouched", (await b.shape()).includes("Secret script|javascript:void(0)"));
  check("and never reaches the vault", !(await vaultShape(b.key)).includes("Secret script"));
  const optionsB = await b.context.newPage();
  await optionsB.goto(`chrome-extension://${b.id}/options.html`);
  await optionsB.getByTestId("sync-log").waitFor();
  check("Options lists why items are not synced", /not http or https/.test(await optionsB.getByTestId("ignored").innerText()));
  check("Options shows the sync log", (await optionsB.getByTestId("sync-log").locator("li").count()) > 3);
  const logText = JSON.stringify(await b.worker.evaluate(async () => (await chrome.storage.local.get("astralsync:sync-log"))["astralsync:sync-log"]));
  check("the stored log holds no addresses or titles", !/https?:|javascript|example|Secret|Waiting|Pushed/i.test(logText), logText.slice(0, 300));
  await optionsB.close();

  // 16. An unreachable vault backs off, then recovers.
  const setServer = (url) =>
    b.worker.evaluate(async (serverUrl) => {
      const stored = await chrome.storage.local.get("astralsync:config");
      await chrome.storage.local.set({ "astralsync:config": { ...stored["astralsync:config"], serverUrl } });
    }, url);
  await setServer("http://127.0.0.1:9");
  const down = await b.sync();
  const backoff = await b.worker.evaluate(async () => (await chrome.storage.local.get("astralsync:backoff"))["astralsync:backoff"]);
  check("a failed sync schedules a retry", down?.ok === false && Boolean(down.retryAt) && backoff?.failures === 1, JSON.stringify({ down, backoff }));
  await b.sync();
  const backoff2 = await b.worker.evaluate(async () => (await chrome.storage.local.get("astralsync:backoff"))["astralsync:backoff"]);
  check("and waits longer after the next failure", backoff2?.failures === 2 && backoff2.nextAt - Date.now() > 90_000, JSON.stringify(backoff2));
  await setServer(base);
  const up = await b.sync();
  const backoff3 = await b.worker.evaluate(async () => (await chrome.storage.local.get("astralsync:backoff"))["astralsync:backoff"]);
  check("Sync now recovers at once and clears the wait", up?.ok === true && backoff3?.failures === 0, JSON.stringify({ up, backoff3 }));

  // 17. Nothing outside the sync folder changed or reached the vault.
  const outside = await a.edit(async ([id]) => (await chrome.bookmarks.get(id))[0], [personal]);
  check("a bookmark outside the sync folder is untouched", outside?.title === "Personal E2E" && outside.parentId === "1");
  check("and never reached the vault", !(await vaultShape(a.key)).includes("personal.example"));
} finally {
  await a.context.close();
  await b.context.close();
  rmSync(a.profile, { recursive: true, force: true });
  rmSync(b.profile, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length === 0 ? 0 : 1);
