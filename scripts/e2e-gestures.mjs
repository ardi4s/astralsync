// Browser check for the gestures and motion that moved to the `motion` library
// (tailwind-migration task 4). Read-only: it never confirms a delete or saves
// anything, so the seeded vault (and the visual baseline) stay as they are.
// Needs a running server with the built web app and the `playwright` package
// (set NODE_PATH or run from a directory that can resolve it).
//
//   ASTRALSYNC_URL=http://localhost:8099 ASTRALSYNC_OWNER_EMAIL=... \
//   ASTRALSYNC_OWNER_PASSWORD=... node scripts/e2e-gestures.mjs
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
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

async function signIn(page) {
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

async function newPhonePage(options = {}) {
  const context = await browser.newContext({ ...PHONE, ...options });
  await context.addInitScript(() => localStorage.setItem("as:bookmark-layout", "list"));
  const page = await context.newPage();
  await signIn(page);
  // After sign-in: the login page's own 401 from /api/auth/me is expected.
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  return { context, page };
}

/** A real touch drag through CDP: touchstart, `steps` moves over `ms`, touchend. */
async function touchDrag(page, from, to, { steps = 12, ms = 360 } = {}) {
  const cdp = await page.context().newCDPSession(page);
  const point = (x, y) => [{ x: Math.round(x), y: Math.round(y), id: 1, radiusX: 4, radiusY: 4, force: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(from.x, from.y) });
  for (let i = 1; i <= steps; i += 1) {
    await page.waitForTimeout(ms / steps);
    const t = i / steps;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: point(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t),
    });
  }
  // Hold still a moment so the release carries no flick velocity.
  await page.waitForTimeout(120);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: point(to.x, to.y),
  });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

/** Opens the "⋯" action sheet of the first bookmark on the current page; returns the dialog. */
async function tapActions(page) {
  await page.getByRole("button", { name: /^Actions for / }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  return dialog;
}

/** Goes to the library and opens the first bookmark's action sheet. */
async function openActionSheet(page) {
  await page.goto(`${base}/bookmarks?all=1`);
  await page.getByRole("button", { name: /^Actions for / }).first().waitFor();
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: /^Actions for / }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  return dialog;
}

/** Vertical translation of the sheet panel right now (0 when at rest). */
async function sheetOffset(page) {
  return page.evaluate(() => {
    const panel = document.querySelector('[role="dialog"]');
    if (!panel) return null;
    const transform = getComputedStyle(panel).transform;
    if (!transform || transform === "none") return 0;
    const values = transform.match(/matrix(3d)?\(([^)]+)\)/)[2].split(",").map(Number);
    return transform.startsWith("matrix3d") ? values[13] : values[5];
  });
}

/** Samples the sheet's transform every frame for `ms`, starting before `action`. */
async function sampleSheetOpen(page, action, ms = 450) {
  await page.evaluate((duration) => {
    window.__sheetSamples = [];
    const start = performance.now();
    const tick = () => {
      const panel = document.querySelector('[role="dialog"]');
      if (panel) window.__sheetSamples.push(getComputedStyle(panel).transform);
      if (performance.now() - start < duration) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, ms);
  await action();
  await page.waitForTimeout(ms + 100);
  return page.evaluate(() => window.__sheetSamples);
}

try {
  // ---- Phone, normal motion ----
  const phone = await newPhonePage();
  const page = phone.page;

  // The sheet springs up from the bottom edge (positive control for the reduced check).
  await page.goto(`${base}/bookmarks?all=1`);
  await page.getByRole("button", { name: /^Actions for / }).first().waitFor();
  await page.waitForTimeout(400);
  const openSamples = await sampleSheetOpen(page, () => tapActions(page));
  const moved = openSamples.filter((value) => value && value !== "none");
  check("sheet springs up from the bottom when it opens", moved.length > 0, JSON.stringify(openSamples.slice(0, 4)));
  await page.waitForTimeout(300);
  check("sheet rests at its place", (await sheetOffset(page)) === 0);

  // Small drag on the header: the sheet follows, then snaps back.
  let dialog = page.getByRole("dialog");
  let header = await dialog.locator(":scope > div").first().boundingBox();
  const grab = { x: header.x + 40, y: header.y + 10 };
  await touchDrag(page, grab, { x: grab.x, y: grab.y + 40 });
  await page.waitForTimeout(80);
  check("small drag leaves the sheet open", await dialog.isVisible());
  await page.waitForTimeout(700);
  const rest = await sheetOffset(page);
  check("small drag snaps back to rest", rest !== null && Math.abs(rest) < 0.5, `offset ${rest}`);

  // Long drag past 30% of the sheet: it closes.
  const panelBox = await dialog.boundingBox();
  await touchDrag(page, grab, { x: grab.x, y: grab.y + panelBox.height * 0.6 });
  await dialog.waitFor({ state: "detached", timeout: 1500 }).catch(() => {});
  check("drag past the threshold closes the sheet", (await page.getByRole("dialog").count()) === 0);

  // Fast short flick: closes too (velocity, not distance).
  dialog = await openActionSheet(page);
  await page.waitForTimeout(500);
  header = await dialog.locator(":scope > div").first().boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const tp = (y) => [{ x: Math.round(header.x + 40), y: Math.round(y), id: 1, radiusX: 4, radiusY: 4, force: 1 }];
  // Under 30% of the height, but fast: two quick moves and an immediate release.
  const short = (await dialog.boundingBox()).height * 0.2;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: tp(header.y + 10) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: tp(header.y + 10 + short / 2) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: tp(header.y + 10 + short) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
  await page.getByRole("dialog").waitFor({ state: "detached", timeout: 1500 }).catch(() => {});
  check("fast flick closes the sheet", (await page.getByRole("dialog").count()) === 0);

  // Swipe a library row left: it asks first. Cancel; never confirm.
  await page.goto(`${base}/bookmarks?all=1`);
  const row = page.locator("[data-appear]").first();
  await row.waitFor();
  await page.waitForTimeout(800);
  const rowBox = await row.boundingBox();
  const y = rowBox.y + rowBox.height / 2;
  await touchDrag(page, { x: 300, y }, { x: 120, y }, { steps: 10, ms: 260 });
  const confirm = page.getByRole("dialog", { name: "Delete this bookmark?" });
  await confirm.waitFor({ timeout: 1500 }).catch(() => {});
  check("swipe left asks for confirmation", await confirm.isVisible());
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await confirm.waitFor({ state: "detached", timeout: 1500 }).catch(() => {});
  check("cancel keeps the bookmark", (await page.getByRole("dialog").count()) === 0 && (await row.isVisible()));
  await page.waitForTimeout(700);
  const rowTransform = await row.evaluate((element) => getComputedStyle(element.parentElement).transform);
  check("row springs back after the swipe", rowTransform === "none" || rowTransform === "matrix(1, 0, 0, 1, 0, 0)", rowTransform);

  // Tab bar pill slides to the tapped tab.
  const nav = page.getByRole("navigation", { name: "Main" });
  const pillOf = async () =>
    nav.locator('span[aria-hidden="true"]').first().evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { x: rect.x, w: rect.width };
    });
  const historyTab = nav.getByRole("link", { name: "History" });
  await historyTab.tap();
  await page.waitForURL(/\/history/);
  await page.waitForTimeout(700);
  const tabBox = await historyTab.boundingBox();
  const pill = await pillOf();
  check("tab bar pill moves to the tapped tab", Math.abs(pill.x - tabBox.x) < 1.5 && Math.abs(pill.w - tabBox.width) < 1.5, JSON.stringify({ pill, tabBox }));

  // Press feedback: a held touch scales a control down to 0.96.
  const search = nav.locator("xpath=..").getByRole("link", { name: "Search" });
  const box = await search.boundingBox();
  const press = await page.context().newCDPSession(page);
  const at = [{ x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2), id: 1, radiusX: 4, radiusY: 4, force: 1 }];
  await press.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at });
  await page.waitForTimeout(250);
  const pressed = await search.evaluate((element) => getComputedStyle(element).transform);
  await press.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  await press.detach();
  check("press scales a control to 0.96", /^matrix\(0\.96, 0, 0, 0\.96/.test(pressed), pressed);
  await page.waitForTimeout(600);
  const released = await search.evaluate((element) => getComputedStyle(element).transform);
  check("release springs it back", released === "none" || released === "matrix(1, 0, 0, 1, 0, 0)", released);
  await phone.context.close();

  // ---- Phone, reduced motion: the sheet fades in, nothing moves ----
  const reduced = await newPhonePage({ reducedMotion: "reduce" });
  await reduced.page.goto(`${base}/bookmarks?all=1`);
  await reduced.page.getByRole("button", { name: /^Actions for / }).first().waitFor();
  await reduced.page.waitForTimeout(400);
  const reducedSamples = await sampleSheetOpen(reduced.page, () => tapActions(reduced.page));
  check(
    "reduced motion: sheet opens with no transform animation",
    reducedSamples.length > 0 && reducedSamples.every((value) => value === "none"),
    JSON.stringify([...new Set(reducedSamples)]),
  );
  await reduced.context.close();

  // ---- Desktop: the filter chip pill slides to the chip that was clicked ----
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const web = await desktop.newPage();
  await signIn(web);
  web.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await web.goto(`${base}/bookmarks`);
  const chips = web.getByRole("group", { name: "Folders" });
  const target = chips.getByRole("button").nth(1);
  await target.waitFor();
  await web.waitForTimeout(500);
  const chipPill = chips.locator('span[aria-hidden="true"]').first();
  const before = await chipPill.boundingBox();
  await target.click();
  await web.waitForTimeout(90);
  const during = await chipPill.boundingBox();
  await web.waitForTimeout(700);
  const after = await chipPill.boundingBox();
  const targetBox = await target.boundingBox();
  check("filter pill animates (mid-flight between chips)", during.x > before.x + 1 && during.x < after.x - 1, JSON.stringify({ before: before.x, during: during.x, after: after.x }));
  check("filter pill lands on the clicked chip", Math.abs(after.x - targetBox.x) < 1.5 && Math.abs(after.width - targetBox.width) < 1.5, JSON.stringify({ after, targetBox }));
  await desktop.close();
} finally {
  await browser.close();
}

check("no console errors", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
