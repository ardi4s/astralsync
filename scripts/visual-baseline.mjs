// Visual regression check for the web app: Web (1280px) and PWA (390px), light
// and dark. Needs a running server with the built web app and the `playwright`
// package (set NODE_PATH or run from a directory that can resolve it).
//
//   ASTRALSYNC_URL=http://localhost:8097 ASTRALSYNC_OWNER_EMAIL=... \
//   ASTRALSYNC_OWNER_PASSWORD=... node scripts/visual-baseline.mjs --update
//   ... node scripts/visual-baseline.mjs            # compare against baseline
//
// The browser clock is frozen at the time stored with the baseline, so relative
// timestamps ("5 hours ago") render the same on every run. Pixels are compared
// in a browser canvas, so no image library is needed. Differences are written
// next to the baseline as `<shot>.diff.png` and `<shot>.actual.png`.
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = process.env.ASTRALSYNC_URL ?? "http://localhost:8080";
const email = process.env.ASTRALSYNC_OWNER_EMAIL;
const password = process.env.ASTRALSYNC_OWNER_PASSWORD;
if (!email || !password) throw new Error("Set ASTRALSYNC_OWNER_EMAIL and ASTRALSYNC_OWNER_PASSWORD.");

const update = process.argv.includes("--update");
const only = process.argv.find((arg) => arg.startsWith("--only="))?.slice(7);
const dir = process.env.VISUAL_DIR ?? join(dirname(fileURLToPath(import.meta.url)), ".visual");
const baselineDir = join(dir, "baseline");
const outDir = join(dir, "out");
/** A channel may differ by this much (anti-aliasing noise) before a pixel counts as changed. */
const CHANNEL_TOLERANCE = Number(process.env.VISUAL_TOLERANCE ?? 8);
/** Share of changed pixels allowed per screenshot. */
const MAX_RATIO = Number(process.env.VISUAL_MAX_RATIO ?? 0.0002);

const metaPath = join(baselineDir, "meta.json");
let fixedNow;
if (update) {
  rmSync(baselineDir, { recursive: true, force: true });
  mkdirSync(baselineDir, { recursive: true });
  fixedNow = Date.now();
  writeFileSync(metaPath, JSON.stringify({ fixedNow, base }, null, 2));
} else {
  if (!existsSync(metaPath)) throw new Error(`No baseline in ${baselineDir}. Run with --update first.`);
  fixedNow = JSON.parse(readFileSync(metaPath, "utf8")).fixedNow;
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
}

const VIEWPORTS = {
  web: { width: 1280, height: 800, isMobile: false, hasTouch: false },
  pwa: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
};

/**
 * Each shot: a route plus an optional setup step. `setup` runs after the page
 * settles and may open a dialog or change a view. `skip` limits a shot to one
 * viewport when the control does not exist in the other.
 */
const SHOTS = [
  { name: "overview", path: "/" },
  {
    name: "overview-scrolled",
    path: "/",
    setup: async (p) => {
      await p.evaluate(() => window.scrollTo(0, 320));
    },
  },
  { name: "library-list", path: "/bookmarks", layout: "list" },
  { name: "library-card", path: "/bookmarks", layout: "card" },
  { name: "library-grid", path: "/bookmarks", layout: "grid" },
  { name: "library-table", path: "/bookmarks", only: "web", layout: "table" },
  { name: "history", path: "/history" },
  { name: "tabs", path: "/tabs" },
  { name: "devices", path: "/devices" },
  { name: "settings", path: "/settings" },
  { name: "more", path: "/more", only: "pwa" },
  { name: "search", path: "/search" },
  { name: "share-target", path: "/share-target" },
  { name: "not-found", path: "/does-not-exist" },
  {
    name: "add-bookmark",
    path: "/",
    setup: async (p) => {
      await p.getByRole("button", { name: "Add bookmark" }).first().click();
      await p.getByRole("dialog").waitFor();
    },
  },
  {
    name: "folders-dialog",
    path: "/bookmarks",
    setup: async (p) => {
      const direct = p.getByRole("button", { name: "Folders", exact: true });
      if (await direct.first().isVisible().catch(() => false)) {
        await direct.first().click();
      } else {
        await p.getByRole("button", { name: "View options" }).click();
        await p.getByRole("button", { name: "Manage Folders" }).click();
      }
      await p.getByRole("dialog", { name: "Folders" }).waitFor();
    },
  },
  {
    name: "action-menu",
    path: "/bookmarks",
    layout: "list",
    setup: async (p) => {
      await p.getByRole("button", { name: /^Actions for / }).first().click();
      await p.getByRole("menu").or(p.getByRole("dialog")).first().waitFor();
    },
  },
  { name: "login", path: "/login", signedOut: true },
];

async function setLayout(page, layout) {
  await page.evaluate((value) => localStorage.setItem("as:bookmark-layout", value), layout);
}

async function signIn(page) {
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

/** Waits for network, fonts, images and two quiet animation frames. */
async function settle(page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].filter((img) => !img.complete).map(
        (img) => new Promise((resolve) => img.addEventListener("load", resolve, { once: true })),
      ),
    );
  });
  await page.waitForTimeout(900);
}

/** Counts pixels that differ by more than the tolerance; returns a diff image too. */
async function compare(page, expected, actual) {
  return page.evaluate(
    async ({ a, b, tolerance }) => {
      const load = (src) =>
        new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = `data:image/png;base64,${src}`;
        });
      const [ia, ib] = await Promise.all([load(a), load(b)]);
      if (ia.width !== ib.width || ia.height !== ib.height) {
        return { changed: -1, total: 0, size: `${ia.width}x${ia.height} vs ${ib.width}x${ib.height}` };
      }
      const canvas = document.createElement("canvas");
      canvas.width = ia.width;
      canvas.height = ia.height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(ia, 0, 0);
      const da = ctx.getImageData(0, 0, ia.width, ia.height);
      ctx.clearRect(0, 0, ia.width, ia.height);
      ctx.drawImage(ib, 0, 0);
      const db = ctx.getImageData(0, 0, ib.width, ib.height);
      const out = ctx.createImageData(ia.width, ia.height);
      let changed = 0;
      for (let i = 0; i < da.data.length; i += 4) {
        const delta = Math.max(
          Math.abs(da.data[i] - db.data[i]),
          Math.abs(da.data[i + 1] - db.data[i + 1]),
          Math.abs(da.data[i + 2] - db.data[i + 2]),
          Math.abs(da.data[i + 3] - db.data[i + 3]),
        );
        const hit = delta > tolerance;
        if (hit) changed += 1;
        out.data[i] = hit ? 255 : da.data[i] * 0.3;
        out.data[i + 1] = hit ? 0 : da.data[i + 1] * 0.3;
        out.data[i + 2] = hit ? 0 : da.data[i + 2] * 0.3;
        out.data[i + 3] = 255;
      }
      ctx.putImageData(out, 0, 0);
      const diff = changed ? canvas.toDataURL("image/png").split(",")[1] : null;
      return { changed, total: da.data.length / 4, diff };
    },
    { a: expected.toString("base64"), b: actual.toString("base64"), tolerance: CHANNEL_TOLERANCE },
  );
}

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined });
const failures = [];
let checked = 0;

try {
  for (const [mode, viewport] of Object.entries(VIEWPORTS)) {
    for (const theme of ["light", "dark"]) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        isMobile: viewport.isMobile,
        hasTouch: viewport.hasTouch,
        deviceScaleFactor: viewport.deviceScaleFactor ?? 1,
        colorScheme: theme,
        reducedMotion: "no-preference",
      });
      await context.addInitScript((value) => {
        localStorage.setItem("astralsync-theme", value);
      }, theme);
      const page = await context.newPage();
      await page.clock.setFixedTime(fixedNow);
      const signedOut = await context.newPage();
      await signedOut.clock.setFixedTime(fixedNow);
      await signIn(page);
      const compareStage = await browser.newPage();

      for (const shot of SHOTS) {
        if (shot.only && shot.only !== mode) continue;
        const name = `${mode}-${theme}-${shot.name}`;
        if (only && !name.includes(only)) continue;
        // A signed-out shot needs a context without the session cookie.
        let target = page;
        let tempContext = null;
        if (shot.signedOut) {
          tempContext = await browser.newContext({
            viewport: { width: viewport.width, height: viewport.height },
            isMobile: viewport.isMobile,
            hasTouch: viewport.hasTouch,
            deviceScaleFactor: viewport.deviceScaleFactor ?? 1,
            colorScheme: theme,
          });
          await tempContext.addInitScript((value) => localStorage.setItem("astralsync-theme", value), theme);
          target = await tempContext.newPage();
          await target.clock.setFixedTime(fixedNow);
        }
        if (shot.layout) await setLayout(target, shot.layout);
        await target.goto(`${base}${shot.path}`);
        await settle(target);
        if (shot.setup) {
          await shot.setup(target);
          await settle(target);
        }
        const png = await target.screenshot({ fullPage: false, animations: "disabled", caret: "hide" });
        if (tempContext) await tempContext.close();
        checked += 1;

        const file = join(baselineDir, `${name}.png`);
        if (update) {
          writeFileSync(file, png);
          console.log(`saved ${name}`);
          continue;
        }
        if (!existsSync(file)) {
          failures.push(`${name}: no baseline`);
          console.log(`FAIL ${name} no baseline`);
          continue;
        }
        const result = await compare(compareStage, readFileSync(file), png);
        const ratio = result.changed < 0 ? 1 : result.changed / result.total;
        if (ratio > MAX_RATIO) {
          failures.push(name);
          writeFileSync(join(outDir, `${name}.actual.png`), png);
          if (result.diff) writeFileSync(join(outDir, `${name}.diff.png`), Buffer.from(result.diff, "base64"));
          console.log(
            `FAIL ${name} ${result.changed < 0 ? result.size : `${result.changed} px (${(ratio * 100).toFixed(3)}%)`}`,
          );
        } else {
          console.log(`ok   ${name}${result.changed ? ` (${result.changed} px within tolerance)` : ""}`);
        }
      }
      await compareStage.close();
      await signedOut.close();
      await context.close();
    }
  }
} finally {
  await browser.close();
}

if (update) {
  console.log(`\n${checked} baseline screenshots in ${baselineDir}`);
} else {
  const total = readdirSync(baselineDir).filter((f) => f.endsWith(".png")).length;
  console.log(`\n${checked - failures.length}/${checked} match (${total} in baseline)`);
  if (failures.length) {
    console.log(`Diffs in ${outDir}`);
    process.exit(1);
  }
}
