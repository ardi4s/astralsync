// Browser check for the library grid layout (tailwind-migration task 8).
// Read-only. At 1280px it picks 2 to 8 columns (stored the way the slider stores
// them) and asserts that the grid has that many tracks, that the slider and its
// output agree, and that every tile fits inside the grid. At 390px it checks the
// phone floor (tiles drop columns instead of overflowing).
//
//   ASTRALSYNC_URL=http://localhost:8099 ASTRALSYNC_OWNER_EMAIL=... \
//   ASTRALSYNC_OWNER_PASSWORD=... node scripts/e2e-grid-columns.mjs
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

async function open(viewport, columns, mobile = false) {
  const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, reducedMotion: "reduce" });
  await context.addInitScript(
    ([layout, cols]) => {
      localStorage.setItem("as:bookmark-layout", layout);
      localStorage.setItem("as:bookmark-grid-columns", String(cols));
    },
    ["grid", columns],
  );
  const page = await context.newPage();
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto(`${base}/bookmarks${mobile ? "?all=1" : ""}`);
  await page.locator("[data-columns]").waitFor();
  await page.waitForTimeout(400);
  return { context, page };
}

const measure = (page) =>
  page.evaluate(() => {
    const grid = document.querySelector("[data-columns]");
    const box = grid.getBoundingClientRect();
    const tiles = [...grid.children].map((tile) => tile.getBoundingClientRect());
    const slider = document.querySelector("#bookmark-grid-columns");
    return {
      requested: Number(grid.dataset.columns),
      tracks: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
      display: getComputedStyle(grid).display,
      tiles: tiles.length,
      inside: tiles.every((rect) => rect.left >= box.left - 0.5 && rect.right <= box.right + 0.5),
      slider: slider ? Number(slider.value) : null,
      output: slider ? Number(document.querySelector("output").textContent) : null,
    };
  });

for (let columns = 2; columns <= 8; columns += 1) {
  const { context, page } = await open({ width: 1280, height: 800 }, columns);
  const m = await measure(page);
  check(`1280px, ${columns} columns: grid has ${columns} tracks`, m.display === "grid" && m.tracks === columns, JSON.stringify(m));
  check(`1280px, ${columns} columns: slider and output show ${columns}`, m.slider === columns && m.output === columns, JSON.stringify(m));
  check(`1280px, ${columns} columns: every tile is inside the grid`, m.tiles > 0 && m.inside, JSON.stringify(m));
  await context.close();
}

for (const columns of [2, 8]) {
  const { context, page } = await open({ width: 390, height: 844 }, columns, true);
  const m = await measure(page);
  check(`390px, ${columns} requested: no more than ${columns} tracks and tiles fit`, m.tracks >= 1 && m.tracks <= columns && m.inside, JSON.stringify(m));
  check(`390px: no slider on a phone`, m.slider === null, JSON.stringify(m));
  await context.close();
}

await browser.close();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
