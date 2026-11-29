// Quick capture in a real Chromium with the built MV3 extension: the save result
// toast, the keyboard command path, the right-click menu, the picker, save all
// tabs, the omnibox suggestions and Promote from the popup.
//
//   cd extension && bun run build:chrome && cd ..
//   PLAYWRIGHT_CHROME=~/.cache/ms-playwright/chromium-1228/chrome-linux/chrome \
//   NODE_PATH=/path/to/node_modules ASTRALSYNC_URL=http://localhost:8187 \
//   ASTRALSYNC_OWNER_EMAIL=... ASTRALSYNC_OWNER_PASSWORD=... node scripts/e2e-extension-capture.mjs
//
// The server must be fresh (seeded vault). Browser shortcuts, native menus and
// the address bar cannot be driven from a script, so those are exercised through
// the same background functions they call (message "run-command", "menu-click",
// "omnibox"); what the browser itself does with the manifest is on the manual
// checklist in docs/browser-matrix.md.
import { createRequire } from "node:module";
import { mkdtempSync } from "node:fs";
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
    headers: { "content-type": "application/json", cookie, ...(method === "GET" ? {} : { "x-csrf-token": csrf }) },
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

const vaultBookmarks = async (q = "") => (await owner("GET", `/api/bookmarks${q ? `?q=${encodeURIComponent(q)}` : ""}`)).bookmarks;
const vaultFolders = async () => (await owner("GET", "/api/folders")).folders;

// ---- the browser ----
const profile = mkdtempSync(join(tmpdir(), "astralsync-capture-"));
const context = await chromium.launchPersistentContext(profile, {
  headless: true,
  executablePath: chrome || undefined,
  args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`, "--no-first-run"],
});
let [worker] = context.serviceWorkers();
if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 20000 });
const extId = new URL(worker.url()).host;
const key = await pairKey("E2E capture");
await worker.evaluate(
  async ([serverUrl, deviceToken]) => {
    await chrome.storage.local.set({
      "astralsync:config": { serverUrl, deviceToken, syncBookmarks: false, syncHistory: false, syncTabs: false },
    });
  },
  [base, key],
);
const ext = await context.newPage();
await ext.goto(`chrome-extension://${extId}/options.html`);
const send = (message) => ext.evaluate((m) => chrome.runtime.sendMessage(m), message);

// Pages the extension may script: served by the test, so no real site is contacted.
await context.route("https://capture.test/**", (route) =>
  route.fulfill({
    contentType: "text/html",
    body: `<!doctype html><title>Capture page ${new URL(route.request().url()).pathname}</title><body><h1>page</h1><a href="https://capture.test/linked">a link</a></body>`,
  }),
);

async function openPage(path) {
  const page = await context.newPage();
  await page.goto(`https://capture.test${path}`);
  await page.bringToFront();
  return page;
}

const shotsDir = process.env.CAPTURE_SHOTS;
const shot = async (page, name) => {
  if (shotsDir) await page.screenshot({ path: join(shotsDir, `${name}.png`) });
};

const toastOf = (page) => page.locator("#astralsync-toast-host");

try {
  // ---- T3: the result toast and the shortcut path ----
  const page = await openPage("/first");
  const first = await send({ type: "run-command", command: "save-to-stash" });
  check("the shortcut path saves the active tab", first?.status === "saved", JSON.stringify(first));
  await toastOf(page).waitFor({ timeout: 5000 });
  const toast = page.locator("#astralsync-toast-host .toast");
  await page.waitForTimeout(300);
  await shot(page, "toast-saved");
  check("a toast appears in the page", await toast.isVisible());
  check("the toast says Saved", (await toast.locator(".title").innerText()) === "Saved");
  check("the toast names the folder", (await toast.locator(".detail").innerText()).includes("Stash"));
  check("the toast is a polite live region", (await toast.getAttribute("role")) === "status");
  const text = await toast.innerText();
  check("the toast never shows the address or the page title", !text.includes("capture.test") && !text.includes("Capture page"), text);
  check("the bookmark is in the vault Stash", (await vaultBookmarks("capture.test/first")).some((b) => b.folderName === "Stash"));

  await page.bringToFront();
  const again = await send({ type: "run-command", command: "save-to-stash" });
  check("saving the same page again reports it exists", again?.status === "exists", JSON.stringify(again));
  check("the toast says Already saved", (await toast.locator(".title").innerText()) === "Already saved");
  check("the vault holds one copy", (await vaultBookmarks("capture.test/first")).length === 1);
  check("there is only one toast at a time", (await page.locator("#astralsync-toast-host").count()) === 1);

  await toast.locator(".close").click();
  await toastOf(page).waitFor({ state: "detached", timeout: 3000 });
  check("the toast closes from its button", (await toastOf(page).count()) === 0);

  await page.mouse.move(5, 5); // a pointer resting on the toast keeps it open, by design
  await page.bringToFront();
  await send({ type: "run-command", command: "save-to-stash" });
  await toastOf(page).waitFor({ state: "detached", timeout: 8000 });
  check("an untouched toast goes away by itself", (await toastOf(page).count()) === 0);

  // A failed save says why, in words.
  await worker.evaluate(async () => {
    const stored = (await chrome.storage.local.get("astralsync:config"))["astralsync:config"];
    await chrome.storage.local.set({ "astralsync:config": { ...stored, serverUrl: "http://127.0.0.1:1" } });
  });
  const second = await openPage("/second");
  const failed = await send({ type: "run-command", command: "save-to-stash" });
  check("an unreachable vault gives a failed result", failed?.status === "failed" && failed?.code === "unreachable", JSON.stringify(failed));
  await toastOf(second).waitFor({ timeout: 5000 });
  check("the failed toast says Failed with a reason", (await second.locator("#astralsync-toast-host .title").innerText()) === "Failed");
  check("the failed toast is an alert", (await second.locator("#astralsync-toast-host .toast").getAttribute("role")) === "alert");
  check("the reason is specific", /reach the vault/.test(await second.locator("#astralsync-toast-host .detail").innerText()));
  await worker.evaluate(async ([url]) => {
    const stored = (await chrome.storage.local.get("astralsync:config"))["astralsync:config"];
    await chrome.storage.local.set({ "astralsync:config": { ...stored, serverUrl: url } });
  }, [base]);

  // A page the extension cannot script: the result waits for the popup.
  const blank = await context.newPage();
  await blank.goto("about:blank");
  await blank.bringToFront();
  const held = await send({ type: "run-command", command: "save-to-stash" });
  check("a page that cannot be scripted gives a failed result without a toast", held?.status === "failed" && held?.code === "bad_url", JSON.stringify(held));
  // openPopup needs a focused window and often fails; make that deterministic here.
  await worker.evaluate(() => {
    chrome.action.openPopup = async () => {
      throw new Error("no focused window");
    };
  });
  await blank.bringToFront();
  const held2 = await send({ type: "run-command", command: "save-to-stash" });
  check("the refused popup leaves the result held", held2?.status === "failed");
  const heldValue = await worker.evaluate(async () => (await chrome.storage.local.get("astralsync:last-save"))["astralsync:last-save"]);
  check("the held result is the Failed text", heldValue?.payload?.title === "Failed" && /http/.test(heldValue?.payload?.detail ?? ""), JSON.stringify(heldValue));
  const tooltip = await worker.evaluate(() => chrome.action.getTitle({}));
  check("the toolbar tooltip carries the words as the last resort", /Failed\./.test(tooltip), tooltip);
  const popupTab = await context.newPage();
  await popupTab.goto(`chrome-extension://${extId}/popup.html`);
  check("opening the popup shows the held result once", /Failed\./.test(await popupTab.locator(".status").innerText()));
  await popupTab.reload();
  check("and not again", (await popupTab.locator(".status").count()) === 0);
  await popupTab.close();

  // ---- T4/T5: folder cache and the right-click menu ----
  const mkFolder = async (name, parentId) => (await owner("POST", "/api/folders", { name, parentId: parentId ?? null })).folder;
  const reading = await mkFolder("Reading");
  const go = await mkFolder("Go", reading.id);
  const tour = await mkFolder("Tour", go.id);
  await send({ type: "refresh-folders" });
  const cached = await worker.evaluate(async () => (await chrome.storage.local.get("astralsync:folders"))["astralsync:folders"]);
  check("the folder cache holds the nested folders", cached?.some((f) => f.name === "Tour" && f.parentId === go.id), JSON.stringify(cached?.map((f) => f.name)));
  const built = await send({ type: "menu-errors" });
  check("the browser accepted every menu item", built?.errors?.length === 0, JSON.stringify(built));
  check("the menu has the tree, the separators and New folder", built?.count >= 10, JSON.stringify(built));
  await ext.reload();
  check("Options shows how many folders are cached", /\d+ folders cached, refreshed/.test(await ext.locator('[data-testid="folder-cache"]').innerText()));

  const pageA = await openPage("/menu-page");
  const tabIdOf = (needle) =>
    worker.evaluate(async (n) => (await chrome.tabs.query({})).find((t) => t.url?.includes(n))?.id, needle);
  const pageTab = await tabIdOf("/menu-page");
  const inFolder = await send({ type: "menu-click", click: { menuItemId: `save:${tour.id}` }, tabId: pageTab });
  await toastOf(pageA).waitFor({ timeout: 5000 });
  check("clicking a nested folder saves into it", (await vaultBookmarks("capture.test/menu-page")).some((b) => b.folderName === "Tour"));
  check("the toast names that folder", (await pageA.locator("#astralsync-toast-host .detail").innerText()).includes("Tour"));
  const savedTitle = (await vaultBookmarks("capture.test/menu-page"))[0]?.title;
  check("a page is saved with its own title", /Capture page/.test(savedTitle ?? ""), savedTitle);

  await pageA.mouse.move(5, 5);
  await send({ type: "menu-click", click: { menuItemId: `save:${go.id}`, linkUrl: "https://capture.test/linked" }, tabId: pageTab });
  await pageA.waitForTimeout(600);
  const linked = await vaultBookmarks("capture.test/linked");
  check("right-clicking a link saves the link, not the page", linked.length === 1 && linked[0].folderName === "Go", JSON.stringify(linked.map((b) => b.folderName)));

  await send({ type: "menu-click", click: { menuItemId: "save:" }, tabId: pageTab });
  await pageA.waitForTimeout(600);
  check("the Stash fallback item saves to Stash", (await vaultBookmarks("capture.test/menu-page")).length === 1);

  // A vault with more folders than the menu shows.
  for (let i = 0; i < 155; i += 1) await mkFolder(`Bulk ${String(i).padStart(3, "0")}`);
  await send({ type: "refresh-folders" });
  const big = await send({ type: "menu-errors" });
  check("a vault with 160+ folders still builds a menu without errors", big?.errors?.length === 0, JSON.stringify(big));
  check("the menu is capped near 150 folders plus its fixed items", big?.count > 150 && big?.count < 175, JSON.stringify(big));

  // ---- T6: the picker window ----
  const openPicker = async (query) => {
    const picker = await context.newPage();
    await picker.goto(`chrome-extension://${extId}/picker.html?${query}`);
    return picker;
  };
  const q = (o) => new URLSearchParams(o).toString();
  const target = "https://capture.test/picked";
  let picker = await openPicker(q({ mode: "choose", url: target, title: "Picked", tab: String(pageTab) }));
  await picker.getByRole("tree", { name: "Folders" }).waitFor();
  await picker.getByRole("treeitem", { name: /Reading/ }).first().waitFor();
  check("the picker lists the top-level folders collapsed", (await picker.getByRole("treeitem", { name: /^Go\b/ }).count()) === 0);
  await picker.getByRole("button", { name: "Expand Reading" }).click();
  await picker.getByRole("button", { name: "Expand Go" }).click();
  check("expanding shows nested folders", (await picker.getByRole("treeitem", { name: /Tour/ }).count()) === 1);
  await shot(picker, "picker-tree");
  await picker.getByLabel("Search folders").fill("tou");
  check("search lists a deep folder with its path", /Reading \/ Go/.test(await picker.getByRole("treeitem", { name: /Tour/ }).innerText()));
  await picker.getByRole("treeitem", { name: /Tour/ }).click();
  check("the save button names the chosen folder", (await picker.getByRole("button", { name: /^Save to/ }).innerText()) === "Save to Reading / Go / Tour");
  await picker.getByLabel("Search folders").fill("");
  await picker.getByRole("tree").focus();
  await picker.keyboard.press("ArrowUp");
  check("arrow keys move the selection", (await picker.getByRole("button", { name: /^Save to/ }).innerText()) === "Save to Reading / Go");
  await picker.getByRole("button", { name: /^Save to/ }).click();
  await picker.waitForEvent("close", { timeout: 8000 }).catch(() => undefined);
  check("saving closes the picker", picker.isClosed());
  check("the link landed in the chosen folder", (await vaultBookmarks("capture.test/picked")).some((b) => b.folderName === "Go"));
  await pageA.bringToFront();

  // New folder: validation, then create and save.
  picker = await openPicker(q({ mode: "new", url: "https://capture.test/fresh", title: "Fresh", tab: String(pageTab) }));
  await picker.getByLabel("Folder name").waitFor();
  check("New folder mode opens with the form and the name focused", await picker.getByLabel("Folder name").evaluate((el) => el === document.activeElement));
  await picker.getByRole("button", { name: "Create folder and save" }).click();
  check("an empty name is refused in words", /Give the folder a name/.test(await picker.getByRole("alert").innerText()));
  await picker.getByRole("treeitem", { name: /Reading/ }).first().click();
  await picker.getByLabel("Folder name").fill("go");
  await picker.getByRole("button", { name: "Expand Reading" }).click();
  await picker.getByRole("button", { name: "Create folder and save" }).click();
  await shot(picker, "picker-new-folder");
  const dup = await picker.getByRole("alert").innerText();
  check("a duplicate sibling name is refused", /already exists/.test(dup), dup);
  await picker.getByLabel("Folder name").fill("E2E Fresh");
  await picker.getByRole("button", { name: "Create folder and save" }).click();
  await picker.waitForEvent("close", { timeout: 8000 }).catch(() => undefined);
  check("creating closes the picker", picker.isClosed());
  const fresh = (await vaultFolders()).find((f) => f.name === "E2E Fresh");
  check("the new folder exists inside the chosen parent", fresh?.parentId === reading.id, JSON.stringify(fresh));
  check("the link was saved into the new folder", (await vaultBookmarks("capture.test/fresh")).some((b) => b.folderName === "E2E Fresh"));
  await pageA.bringToFront();

  // Opened without a link, the picker explains itself.
  picker = await openPicker("");
  check("the picker without a link says how to open it", /right-click menu/.test(await picker.getByRole("alert").innerText()));
  await picker.close();

  // ---- T7: the popup's quick save ----
  const popupFor = async (tabId) => {
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extId}/popup.html?tab=${tabId}`);
    return popup;
  };
  const pageB = await openPage("/popup-new");
  const popupTabId = await tabIdOf("/popup-new");
  let popup = await popupFor(popupTabId);
  await popup.getByLabel("Title").waitFor();
  await popup.getByText("Not saved yet").waitFor({ timeout: 8000 });
  check("a new page says it is not saved yet", (await popup.getByTestId("already-saved").count()) === 0);
  check("the title is filled in from the page", /Capture page/.test(await popup.getByLabel("Title").inputValue()));
  check("the folder list shows nested folders as paths", (await popup.getByLabel("Folder").locator("option", { hasText: "Reading / Go / Tour" }).count()) === 1);
  await popup.getByLabel("Folder").selectOption({ label: "Reading / Go" });
  await popup.getByLabel("Tags", { exact: true }).fill("alpha, beta , alpha");
  await popup.getByLabel("Notes").fill("why I kept it");
  await shot(popup, "popup-save");
  check("the popup offers Save and Save and open", (await popup.getByRole("button", { name: "Save and open" }).count()) === 1);
  const popupClosed = popup.waitForEvent("close", { timeout: 8000 }).then(() => true, () => false);
  await popup.getByRole("button", { name: "Save", exact: true }).click();
  check("Save closes the popup by itself", await popupClosed);
  await toastOf(pageB).waitFor({ timeout: 5000 });
  check("and the page shows Saved with the folder", /Go/.test(await pageB.locator("#astralsync-toast-host .toast .detail").innerText()));
  const kept = (await vaultBookmarks("capture.test/popup-new"))[0];
  check("the bookmark is in the chosen folder", kept?.folderName === "Go", JSON.stringify(kept?.folderName));
  check("tags are saved once each", kept?.tags?.map((t) => t.name).sort().join() === "alpha,beta", JSON.stringify(kept?.tags));
  check("notes are saved", kept?.description === "why I kept it", kept?.description);
  popup = await popupFor(popupTabId);
  await popup.getByTestId("already-saved").waitFor({ timeout: 8000 });
  check("the popup now shows where it is saved", /Saved in Go/.test(await popup.getByTestId("already-saved").innerText()));
  check("the button becomes Update", (await popup.getByRole("button", { name: "Update", exact: true }).count()) === 1);
  check("reopening the popup on a saved page shows the indicator", /Saved in Go/.test(await popup.getByTestId("already-saved").innerText()));
  check("and fills the tags back in", (await popup.getByLabel("Tags", { exact: true }).inputValue()) === "alpha, beta");
  await shot(popup, "popup-saved");
  await popup.getByLabel("Notes").fill("changed my mind");
  const updateClosed = popup.waitForEvent("close", { timeout: 8000 }).then(() => true, () => false);
  await popup.getByRole("button", { name: "Update", exact: true }).click();
  check("Update closes the popup too", await updateClosed);
  check("Update changes the bookmark and does not add one", (await vaultBookmarks("capture.test/popup-new")).length === 1 && (await vaultBookmarks("capture.test/popup-new"))[0].description === "changed my mind");

  // Save and open: saves, opens the bookmark's folder in the vault, and the popup closes.
  await openPage("/popup-open");
  popup = await popupFor(await tabIdOf("/popup-open"));
  await popup.getByText("Not saved yet").waitFor({ timeout: 8000 });
  await popup.getByLabel("Folder").selectOption({ label: "Reading / Go" });
  const library = context.waitForEvent("page", { predicate: (p) => p.url().includes("/bookmarks?folder="), timeout: 8000 }).catch(() => null);
  const openClosed = popup.waitForEvent("close", { timeout: 8000 }).then(() => true, () => false);
  await popup.getByRole("button", { name: "Save and open" }).click();
  const libraryTab = await library;
  check("Save and open closes the popup", await openClosed);
  const goId = (await vaultBookmarks("capture.test/popup-open"))[0]?.folderId;
  check("Save and open opens the bookmark's folder in the vault", Boolean(libraryTab && goId && libraryTab.url().endsWith(`/bookmarks?folder=${goId}`)), libraryTab?.url());
  check("Save and open saved it in the chosen folder", (await vaultBookmarks("capture.test/popup-open"))[0]?.folderName === "Go");
  await libraryTab?.close();

  const odd = await context.newPage();
  await odd.goto("chrome://version");
  const oddId = await tabIdOf("chrome://version");
  popup = await popupFor(oddId);
  await popup.getByText(/cannot be saved/).waitFor({ timeout: 8000 });
  check("a browser page cannot be saved, and the form is off", await popup.getByRole("button", { name: "Save", exact: true }).isDisabled());
  await popup.close();
  await odd.close();

  // ---- T8: the omnibox ----
  await owner("POST", "/api/bookmarks", { url: "https://capture.test/omni-a", title: "Zebra <b>guide</b> & \"more\"" });
  await owner("POST", "/api/bookmarks", { url: "https://capture.test/omni-b", title: "Another zebra page" });
  const sugg = await send({ type: "omnibox-suggest", text: "zebra" });
  check("the omnibox suggests matching bookmarks", Array.isArray(sugg) && sugg.length === 2, JSON.stringify(sugg));
  check("a suggestion's content is the address to open", sugg.some((x) => x.content === "https://capture.test/omni-a"));
  check("matches are highlighted", sugg.every((x) => x.description.includes("<match>") ));
  const markup = sugg.find((x) => x.content.endsWith("omni-a")).description;
  check("a title with markup in it is escaped", markup.includes("&lt;b&gt;") && !markup.includes("<b>") && markup.includes("&amp;") && markup.includes("&quot;"), markup);
  check("no suggestion for nothing", (await send({ type: "omnibox-suggest", text: "qqqqnotfound" })).length === 0);
  const many = await send({ type: "omnibox-suggest", text: "capture.test" });
  check("at most five suggestions", many.length <= 5 && many.length >= 1, String(many.length));

  const opened = await send({ type: "omnibox-enter", text: "https://capture.test/omni-a", disposition: "newForegroundTab" });
  check("Enter on a suggestion opens that bookmark", opened?.url === "https://capture.test/omni-a");
  await ext.waitForTimeout(1200);
  const opened2 = await worker.evaluate(async () => (await chrome.tabs.query({})).some((t) => (t.url || t.pendingUrl) === "https://capture.test/omni-a"));
  check("in a new tab", opened2);
  const searched = await send({ type: "omnibox-enter", text: "zebra stripes", disposition: "newBackgroundTab" });
  check("Enter with words opens the dashboard search", searched?.url === `${base}/search?q=zebra%20stripes`, searched?.url);
  const typedUrl = await send({ type: "omnibox-enter", text: "https://not-a-bookmark.example/", disposition: "newBackgroundTab" });
  check("a typed address that is not a bookmark is searched, not opened", typedUrl?.url.startsWith(`${base}/search?q=`), typedUrl?.url);

  // ---- T9: save all tabs ----
  // Tabs opened by the extension itself (the omnibox) are not always known to the test, so close by the browser's own list.
  await worker.evaluate(async () => {
    const all = await chrome.tabs.query({});
    await chrome.tabs.remove(all.filter((t) => !t.url?.endsWith("/options.html")).map((t) => t.id));
  });
  for (const path of ["/t1", "/t2", "/t3", "/t1#again"]) await openPage(path);
  const blankTab = await context.newPage();
  await blankTab.goto("about:blank");
  await blankTab.bringToFront();
  popup = await context.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup.getByRole("button", { name: "Save all tabs" }).click();
  await popup.getByTestId("save-all-count").waitFor();
  const countText = await popup.getByTestId("save-all-count").innerText();
  check("it counts the web tabs and says what is left out", /3 tabs will go into one new folder/.test(countText) && /not web pages/.test(countText) && /repeated address/.test(countText), countText);
  check("the folder name defaults to the date", /^Tabs \d{4}-\d\d-\d\d \d\d:\d\d$/.test(await popup.getByLabel("New folder name").inputValue()));
  await popup.getByLabel("New folder name").fill("E2E Tabs");
  await shot(popup, "popup-save-all");
  await popup.getByRole("button", { name: "Save 3 tabs" }).click();
  await popup.getByTestId("save-all-result").waitFor({ timeout: 15000 });
  check("the result says how many were added", /Added 3 tabs to E2E Tabs/.test(await popup.getByTestId("save-all-result").innerText()));
  const tabsFolder = (await vaultFolders()).find((f) => f.name === "E2E Tabs");
  check("one new top-level folder holds them", tabsFolder && tabsFolder.parentId === null && tabsFolder.count === 3, JSON.stringify(tabsFolder));
  const inTabs = (await vaultBookmarks()).filter((b) => b.folderName === "E2E Tabs").map((b) => new URL(b.url).pathname).sort().join();
  check("with each address once", inTabs === "/t1,/t2,/t3", inTabs);
  await popup.close();

  // From the right-click menu the same thing asks in a small window.
  const winTab = await tabIdOf("/t2");
  const pickerOpened = context.waitForEvent("page", { timeout: 8000 });
  await send({ type: "menu-click", click: { menuItemId: "save-all-tabs" }, tabId: winTab });
  const tabsPicker = await pickerOpened;
  await tabsPicker.waitForLoadState();
  check("the menu item opens the confirmation window", tabsPicker.url().includes("mode=tabs"), tabsPicker.url());
  await tabsPicker.getByTestId("save-all-count").waitFor();
  await tabsPicker.getByLabel("New folder name").fill("E2E Tabs");
  await tabsPicker.getByRole("button", { name: /^Save \d+ tabs?$/ }).click();
  await tabsPicker.getByTestId("save-all-result").waitFor({ timeout: 15000 });
  check("a name that is taken is refused in words", /already exists/.test(await tabsPicker.getByTestId("save-all-result").innerText()));
  await tabsPicker.close();

  // ---- T10: Promote from the popup ----
  const devKey = key;
  await fetch(`${base}/api/sync/history`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${devKey}` },
    body: JSON.stringify({ events: [{ url: "https://promote.test/history-item", title: "Promote history item", visitedAt: new Date().toISOString() }] }),
  });
  await fetch(`${base}/api/sync/tabs`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${devKey}` },
    body: JSON.stringify({ complete: true, tabs: [{ url: "https://promote.test/open-tab", title: "Promote open tab", active: true }] }),
  });
  popup = await context.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup.getByRole("tab", { name: "Recent" }).click();
  const list = popup.getByRole("list", { name: "Recent history and open tabs" });
  await list.waitFor({ timeout: 8000 });
  await shot(popup, "popup-recent");
  check("Recent lists the vault's history and open tabs", (await list.getByText("Promote history item").count()) === 1 && (await list.getByText("Promote open tab").count()) === 1);
  check("each row says what it is", /History/.test(await list.getByText("Promote history item").locator("xpath=..").innerText()) && /Open tab/.test(await list.getByText("Promote open tab").locator("xpath=..").innerText()));
  check("nothing is a bookmark before promoting", (await vaultBookmarks("promote.test")).length === 0);
  await popup.getByRole("button", { name: "Keep Promote history item" }).click();
  await popup.getByRole("button", { name: "Keep Promote open tab" }).click();
  await popup.getByText("Saved", { exact: true }).first().waitFor({ timeout: 8000 });
  await popup.waitForTimeout(500);
  const promoted = await vaultBookmarks("promote.test");
  check("promoting makes bookmarks in Stash", promoted.length === 2 && promoted.every((b) => b.folderName === "Stash"), JSON.stringify(promoted.map((b) => [b.url, b.folderName])));
  check("the rows show the result", (await popup.getByText("Saved", { exact: true }).count()) === 2);
  await popup.reload();
  await popup.getByRole("tab", { name: "Recent" }).click();
  await popup.getByRole("button", { name: "Keep Promote open tab" }).waitFor();
  await popup.getByRole("button", { name: "Keep Promote open tab" }).click();
  await popup.getByText("Already saved").waitFor({ timeout: 8000 });
  check("promoting twice says Already saved", (await vaultBookmarks("promote.test")).length === 2);
  check("history and tabs are still there (read-only)", (await owner("GET", "/api/tabs")).tabs.some((t) => t.title === "Promote open tab"));
  await popup.close();

  // The sync tab keeps the sync controls.
  popup = await context.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup.getByRole("tab", { name: "Sync" }).click();
  check("the Sync tab has Sync now, Preview, Push once and Pull once", (await popup.getByRole("button", { name: /^(Sync now|Preview|Push once|Pull once)$/ }).count()) === 4);
  await popup.close();
} finally {
  await context.close();
}

console.log(`\n${passed} checks passed${failures.length ? `, ${failures.length} failed: ${failures.join("; ")}` : ""}`);
process.exit(failures.length ? 1 : 0);
