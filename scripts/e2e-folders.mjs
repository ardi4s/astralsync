// Browser check for the folder manager. Needs a running server with the built
// web app and the `playwright` package (set NODE_PATH or run from a directory
// that can resolve it).
//
//   ASTRALSYNC_URL=http://localhost:8099 ASTRALSYNC_OWNER_EMAIL=... \
//   ASTRALSYNC_OWNER_PASSWORD=... node scripts/e2e-folders.mjs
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

// PLAYWRIGHT_CHROMIUM points at a Chromium binary when the bundled one is missing.
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined,
});
const consoleErrors = [];

async function signIn(page) {
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

try {
  // Desktop
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await desktop.newPage();
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await signIn(page);
  await page.goto(`${base}/bookmarks`);
  await page.getByRole("button", { name: "Folders", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Folders" });
  await dialog.waitFor();
  check("folders dialog opens", await dialog.isVisible());

  await dialog.getByRole("button", { name: "New folder" }).click();
  await dialog.getByLabel("Name", { exact: true }).fill("Reading");
  await dialog.getByRole("button", { name: "Create folder" }).click();
  await dialog.getByRole("list", { name: "All folders" }).getByText("Reading", { exact: true }).waitFor();
  check("top-level folder created", true);

  await dialog.getByRole("button", { name: "New subfolder in Reading" }).click();
  await dialog.getByLabel("Name", { exact: true }).fill("Go");
  await dialog.getByRole("button", { name: "Create folder" }).click();
  await dialog.getByRole("list", { name: "All folders" }).getByText("Go", { exact: true }).waitFor();
  check("subfolder created", true);

  const goRow = dialog.locator("li", { hasText: /^Go/ });
  const readingRow = dialog.locator("li", { hasText: /^Reading/ });
  const goIndent = (await goRow.first().boundingBox()).x + 0;
  const goName = (await goRow.first().locator("[data-folder-name]").boundingBox()).x;
  const readingName = (await readingRow.first().locator("[data-folder-name]").boundingBox()).x;
  check("subfolder is indented", goName > readingName, `${goName} vs ${readingName} (${goIndent})`);

  await dialog.getByRole("button", { name: "Rename Go" }).click();
  await dialog.getByLabel("Name", { exact: true }).fill("Golang");
  await dialog.getByRole("button", { name: "Save name" }).click();
  await dialog.getByText("Golang", { exact: true }).waitFor();
  check("folder renamed", true);

  await dialog.getByRole("button", { name: "Move Golang" }).click();
  const options = await dialog.getByLabel(/Move “Golang” to/).locator("option").evaluateAll((nodes) =>
    nodes.map((node) => ({ text: node.textContent, disabled: node.disabled })),
  );
  const self = options.find((option) => option.text === "Reading / Golang");
  check(
    "move offers top level and blocks itself",
    options[0].text === "Top level" && !options[0].disabled && self?.disabled === true,
    JSON.stringify(options),
  );
  await dialog.getByLabel(/Move “Golang” to/).selectOption("");
  await dialog.getByRole("button", { name: "Move folder" }).click();
  await dialog.getByRole("button", { name: "New folder" }).waitFor();
  const movedX = (await dialog.locator("li", { hasText: /^Golang/ }).first().locator("[data-folder-name]").boundingBox()).x;
  check("folder moved to top level", Math.abs(movedX - readingName) < 2, `${movedX} vs ${readingName}`);

  await dialog.getByRole("button", { name: "Delete Golang" }).click();
  check("delete asks first", await dialog.getByText(/Delete “Golang”\?/).isVisible());
  await dialog.getByRole("button", { name: "Cancel" }).click();
  check("cancel keeps the folder", await dialog.getByText("Golang", { exact: true }).isVisible());
  await dialog.getByRole("button", { name: "Delete Golang" }).click();
  await dialog.getByRole("button", { name: "Delete folder" }).click();
  await dialog.getByRole("button", { name: "New folder" }).waitFor();
  check("folder deleted", (await dialog.getByText("Golang", { exact: true }).count()) === 0);

  check("system folder has no delete button", (await dialog.getByRole("button", { name: "Delete Stash" }).count()) === 0);

  await dialog.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Add bookmark" }).first().click();
  // The folder field is a tree under a button (FolderSelect), not a native select.
  await page.getByRole("dialog").getByRole("button", { name: /Folder/ }).first().click();
  const addOptions = (await page.getByRole("option").allTextContents()).map((text) => text.trim());
  check("add dialog lists the new folder", addOptions.some((text) => text.startsWith("Reading")), addOptions.join("|"));
  await desktop.close();

  // Phone
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const mobile = await phone.newPage();
  mobile.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await signIn(mobile);
  await mobile.goto(`${base}/bookmarks`);
  await mobile.getByRole("button", { name: "View options" }).click();
  await mobile.getByRole("button", { name: "Manage Folders" }).click();
  const sheet = mobile.getByRole("dialog", { name: "Folders" });
  await sheet.waitFor();
  const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("no horizontal overflow at 390px", overflow <= 0, `overflow ${overflow}`);
  const sheetBox = await sheet.boundingBox();
  check("sheet fits the screen", sheetBox.x >= 0 && sheetBox.x + sheetBox.width <= 391, JSON.stringify(sheetBox));
  await phone.close();
} finally {
  await browser.close();
}

const unexpected = consoleErrors.filter((text) => !/favicon|Failed to load resource/i.test(text));
check("no unexpected console errors", unexpected.length === 0, unexpected.join(" | "));

console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length === 0 ? 0 : 1);
