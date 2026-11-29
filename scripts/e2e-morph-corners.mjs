// Browser check: a cover keeps its rounded top corners while the layout morph runs.
// Read-only. At 1440px it changes the grid column count and switches Cards <-> Grid,
// pauses the view-transition animations mid-flight and reads the computed style of
// ::view-transition-group(bmc-<id>) (clip + top radii). Screenshots go to $OUT.
//
//   ASTRALSYNC_URL=http://localhost:8099 ASTRALSYNC_OWNER_EMAIL=... \
//   ASTRALSYNC_OWNER_PASSWORD=... node scripts/e2e-morph-corners.mjs
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = process.env.ASTRALSYNC_URL ?? "http://localhost:8080";
const email = process.env.ASTRALSYNC_OWNER_EMAIL;
const password = process.env.ASTRALSYNC_OWNER_PASSWORD;
const out = process.env.OUT ?? "/tmp";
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

async function open(layout, theme, reducedMotion = "no-preference") {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion, colorScheme: theme });
  await context.addInitScript(
    (value) => {
      localStorage.setItem("as:bookmark-layout", value);
      localStorage.setItem("as:bookmark-grid-columns", "6");
    },
    layout,
  );
  const page = await context.newPage();
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto(`${base}/bookmarks`);
  await page.locator("[data-vt^='bmc-']").first().waitFor();
  await page.waitForTimeout(400);
  return { context, page };
}

/** Pauses the running view-transition animations and reads the first cover group. */
async function freeze(page, delay = 120) {
  await page.waitForTimeout(delay);
  return page.evaluate(() => {
    const animations = document.getAnimations().filter((a) => String(a.effect?.pseudoElement ?? "").startsWith("::view-transition"));
    for (const a of animations) a.pause();
    const names = [...new Set(animations.map((a) => a.effect.pseudoElement))].filter((n) => n.startsWith("::view-transition-group(bmc-"));
    const pseudo = names[0];
    if (!pseudo) return { found: false, count: animations.length };
    const style = getComputedStyle(document.documentElement, pseudo);
    return {
      found: true,
      count: animations.length,
      pseudo,
      overflow: style.overflow,
      topLeft: style.borderTopLeftRadius,
      topRight: style.borderTopRightRadius,
    };
  });
}

async function resume(page) {
  await page.evaluate(() => {
    for (const a of document.getAnimations()) if (String(a.effect?.pseudoElement ?? "").startsWith("::view-transition")) a.finish();
  });
  await page.waitForTimeout(300);
}

for (const theme of ["light", "dark"]) {
  // Column slider in Grid.
  {
    const { context, page } = await open("grid", theme);
    const slider = page.locator("#bookmark-grid-columns");
    await slider.focus();
    await page.keyboard.press("ArrowLeft");
    const state = await freeze(page);
    check(`${theme}: grid column morph names the covers`, state.found, JSON.stringify(state));
    check(`${theme}: grid column morph clips the cover group`, state.overflow === "clip", state.overflow);
    check(`${theme}: grid column morph keeps both top radii`, parseFloat(state.topLeft) > 0 && parseFloat(state.topRight) > 0, `${state.topLeft} ${state.topRight}`);
    await page.screenshot({ path: `${out}/morph-corners-grid-columns-${theme}.png` });
    await resume(page);
    check(`${theme}: names are cleared after the morph`, await page.evaluate(() => !document.documentElement.dataset.morph));
    await context.close();
  }
  // Cards -> Grid.
  {
    const { context, page } = await open("card", theme);
    await page.getByRole("button", { name: /grid/i }).first().click();
    const state = await freeze(page);
    check(`${theme}: cards to grid morph clips the cover group`, state.found && state.overflow === "clip", JSON.stringify(state));
    check(`${theme}: cards to grid keeps both top radii`, parseFloat(state.topLeft) > 0 && parseFloat(state.topRight) > 0, `${state.topLeft} ${state.topRight}`);
    await page.screenshot({ path: `${out}/morph-corners-cards-to-grid-${theme}.png` });
    await resume(page);
    await context.close();
  }
}

// Reduced motion: still a cross-fade with the same clip, and no errors.
{
  const { context, page } = await open("grid", "light", "reduce");
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.locator("#bookmark-grid-columns").focus();
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(500);
  check("reduced motion: morph ends and clears", await page.evaluate(() => !document.documentElement.dataset.morph));
  check("reduced motion: no page errors", errors.length === 0, errors.join("; "));
  await context.close();
}

await browser.close();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
