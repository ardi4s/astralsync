// Browser check for "Recently deleted". Same setup as scripts/e2e-folders.mjs.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = process.env.ASTRALSYNC_URL ?? "http://localhost:8080";
const email = process.env.ASTRALSYNC_OWNER_EMAIL;
const password = process.env.ASTRALSYNC_OWNER_PASSWORD;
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

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined });
const consoleErrors = [];
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));

  // Create and delete a bookmark through the API, the way another device would.
  const api = (method, path, body) =>
    page.evaluate(
      async ([method, path, body]) => {
        const me = await (await fetch("/api/auth/me", { credentials: "include" })).json();
        const response = await fetch(path, {
          method,
          credentials: "include",
          headers: { "content-type": "application/json", "x-csrf-token": me.csrfToken },
          body: body ? JSON.stringify(body) : undefined,
        });
        return { status: response.status, json: response.status === 204 ? null : await response.json() };
      },
      [method, path, body],
    );
  const created = await api("POST", "/api/bookmarks", { url: "https://example.com/e2e-restore", title: "Restore me" });
  const id = created.json.bookmark.id;
  const removed = await api("DELETE", `/api/bookmarks/${id}`);
  check("bookmark deleted through the API", removed.status === 204);

  await page.goto(`${base}/bookmarks`);
  check("deleted bookmark is gone from the library", (await page.getByText("Restore me", { exact: true }).count()) === 0);

  await page.getByRole("button", { name: "Recently deleted" }).click();
  const dialog = page.getByRole("dialog", { name: "Recently deleted" });
  await dialog.waitFor();
  check("lists the deleted bookmark", await dialog.getByText("Restore me", { exact: true }).isVisible());
  check("says how long items are kept", await dialog.getByText(/kept for 90 days/).isVisible());

  await dialog.getByRole("button", { name: "Restore Restore me" }).click();
  await dialog.getByText(/Nothing was deleted/).waitFor();
  check("restored item leaves the list", true);

  await dialog.getByRole("button", { name: "Done" }).click();
  await page.getByText("Restore me", { exact: true }).first().waitFor();
  check("restored bookmark is back in the library", true);

  const confirmText = await (async () => {
    await page.getByRole("button", { name: /Actions for Restore me/ }).first().click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    return page.getByRole("dialog", { name: "Delete this bookmark?" }).innerText();
  })();
  check("delete confirmation points to Recently deleted", /Recently deleted/.test(confirmText) && !/cannot be undone/i.test(confirmText), confirmText);
  await page.getByRole("button", { name: "Cancel" }).click();

  // Delete forever and Empty trash.
  const makeDeleted = async (name) => {
    const made = await api("POST", "/api/bookmarks", { url: `https://example.com/e2e-${name}`, title: name });
    await api("DELETE", `/api/bookmarks/${made.json.bookmark.id}`);
  };
  await makeDeleted("Purge one");
  await makeDeleted("Purge two");
  await page.goto(`${base}/bookmarks`);
  await page.getByRole("button", { name: "Recently deleted" }).click();
  const trash = page.getByRole("dialog", { name: "Recently deleted" });
  await trash.waitFor();

  await trash.getByRole("button", { name: "Delete Purge one forever" }).click();
  const sure = page.getByRole("dialog", { name: "Delete forever?" });
  await sure.waitFor();
  check("asks before deleting one forever", /cannot be undone/i.test(await sure.innerText()));
  await sure.getByRole("button", { name: "Cancel" }).click();
  check("cancel keeps it", await trash.getByText("Purge one", { exact: true }).isVisible());

  await trash.getByRole("button", { name: "Delete Purge one forever" }).click();
  await page.getByRole("dialog", { name: "Delete forever?" }).getByRole("button", { name: "Delete forever" }).click();
  await trash.getByText("Purge one", { exact: true }).waitFor({ state: "detached" });
  check("one bookmark is deleted forever", (await trash.getByText("Purge two", { exact: true }).isVisible()));

  await trash.getByRole("button", { name: "Empty trash" }).click();
  const emptying = page.getByRole("dialog", { name: "Empty Recently deleted?" });
  await emptying.waitFor();
  await emptying.getByRole("button", { name: "Delete all forever" }).click();
  await trash.getByText(/Nothing was deleted/).waitFor();
  check("empty trash leaves nothing", (await trash.getByRole("button", { name: "Empty trash" }).count()) === 0);
  await trash.getByRole("button", { name: "Done" }).click();

  await context.close();
} finally {
  await browser.close();
}

const unexpected = consoleErrors.filter((text) => !/favicon|Failed to load resource/i.test(text));
check("no unexpected console errors", unexpected.length === 0, unexpected.join(" | "));
console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length === 0 ? 0 : 1);
