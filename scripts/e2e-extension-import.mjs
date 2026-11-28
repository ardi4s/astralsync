// Import from the extension's Options page, in real Chromium with the built MV3 extension.
//   cd extension && bun run build:chrome && cd ..
//   PLAYWRIGHT_CHROME=... NODE_PATH=... ASTRALSYNC_URL=http://localhost:8187 \
//   ASTRALSYNC_OWNER_EMAIL=... ASTRALSYNC_OWNER_PASSWORD=... node scripts/e2e-extension-import.mjs
// Writes to the vault (and undoes it): run it on a throwaway server and database.
import { createRequire } from "node:module";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const require = createRequire(process.env.NODE_PATH ? `${process.env.NODE_PATH}/` : import.meta.url);
const { chromium } = require("playwright");

const base = process.env.ASTRALSYNC_URL ?? "http://localhost:8080";
const email = process.env.ASTRALSYNC_OWNER_EMAIL;
const password = process.env.ASTRALSYNC_OWNER_PASSWORD;
const chrome = process.env.PLAYWRIGHT_CHROME;
const extensionPath = resolve(process.env.EXTENSION_PATH ?? "extension/.output/chrome-mv3");
if (!email || !password) throw new Error("Set ASTRALSYNC_OWNER_EMAIL and ASTRALSYNC_OWNER_PASSWORD.");

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
}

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
csrf = (await owner("POST", "/api/auth/login", { email, password })).csrfToken;
const found = async (q) => (await owner("GET", `/api/bookmarks?q=${encodeURIComponent(q)}`)).bookmarks;

const dir = mkdtempSync(join(tmpdir(), "astralsync-ext-import-"));
const html = join(dir, "bookmarks.html");
writeFileSync(
  html,
  `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p><DT><H3>From extension</H3><DL><p>
<DT><A HREF="https://extimport.example/one" TAGS="x,y">Ext one</A><DT><A HREF="https://extimport.example/two">Ext two</A>
</DL><p><DT><A HREF="javascript:alert(1)">Bad</A></DL><p>`,
);
const junk = join(dir, "junk.txt");
writeFileSync(junk, "not a bookmark file");

const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "astralsync-ext-profile-")), {
  headless: true,
  executablePath: chrome || undefined,
  args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`, "--no-first-run"],
});
let [worker] = context.serviceWorkers();
if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 20000 });
const extId = new URL(worker.url()).host;

// Not paired yet: the button is disabled and says why.
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(`chrome-extension://${extId}/options.html`);
await page.getByRole("heading", { name: "Import bookmarks" }).waitFor();
check("unpaired: Choose a file is disabled", await page.getByRole("button", { name: "Choose a file" }).isDisabled());
check("unpaired: it says to pair first", (await page.getByText("Pair this browser first.").count()) === 1);

// Pair, then reload the options page.
const { code } = await owner("POST", "/api/devices/pairing-code", {});
const pair = await (await fetch(`${base}/api/devices/pair`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ code, name: "E2E import", browser: "Chrome", platform: "Linux" }),
})).json();
await worker.evaluate(
  async ([serverUrl, deviceToken]) =>
    chrome.storage.local.set({ "astralsync:config": { serverUrl, deviceToken, syncBookmarks: false, syncHistory: false, syncTabs: false } }),
  [base, pair.apiKey],
);
await page.reload();
await page.getByRole("heading", { name: "Import bookmarks" }).waitFor();
check("paired: Choose a file is enabled", await page.getByRole("button", { name: "Choose a file" }).isEnabled());

// A file nobody recognises is refused in fixed words.
await page.getByLabel("Bookmarks file").setInputFiles(junk);
await page.getByRole("alert").waitFor();
const refused = await page.getByRole("alert").innerText();
check("a text file is refused with a reason", /not a supported bookmark export/.test(refused), refused);
check("the reason shows no file name", !refused.includes("junk.txt"), refused);

// Preview, then import.
await page.getByLabel("Bookmarks file").setInputFiles(html);
await page.getByTestId("import-preview").waitFor();
check("preview counts 2 new bookmarks", /2 new bookmarks, 1 folders, 2 tags/.test(await page.getByTestId("import-counts").innerText()), await page.getByTestId("import-counts").innerText());
check("preview skips the javascript: link", (await page.getByText("Skipped: 1 not an http or https address").count()) === 1);
check("preview says the format was detected", (await page.getByText("Detected from the file.").count()) === 1);
check("the preview wrote nothing", (await found("extimport.example")).length === 0);

await page.getByRole("button", { name: "Import 2 bookmarks" }).click();
await page.getByTestId("import-done").waitFor();
const imported = await found("extimport.example");
check("import added 2 bookmarks to the vault", imported.length === 2, String(imported.length));
check("they have no source browser (shown as Vault)", imported.every((b) => !b.deviceId), JSON.stringify(imported.map((b) => b.deviceId)));
check("tags came with them", imported.some((b) => b.tags.map((t) => t.name).sort().join() === "x,y"));

// Undo.
await page.getByRole("button", { name: /Undo this import/ }).click();
await page.getByText("Moved 2 bookmarks to Recently deleted.").first().waitFor();
check("undo removed them from the vault", (await found("extimport.example")).length === 0);

// The popup points here.
const popup = await context.newPage();
await popup.goto(`chrome-extension://${extId}/popup.html`);
await popup.getByRole("tab", { name: "Sync" }).click();
check("the popup's Sync tab offers the import", (await popup.getByRole("button", { name: "Import a bookmarks file" }).count()) === 1);

check("no page errors", errors.length === 0, errors.join(" | "));
await context.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
