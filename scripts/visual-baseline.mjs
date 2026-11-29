// Visual regression check for the web app: Web (1280px) and PWA (390px), light
// and dark. Needs a running server with the built web app and the `playwright`
// package (set NODE_PATH or run from a directory that can resolve it).
//
//   ASTRALSYNC_URL=http://localhost:8097 ASTRALSYNC_OWNER_EMAIL=... \
//   ASTRALSYNC_OWNER_PASSWORD=... node scripts/visual-baseline.mjs --update
//   ... node scripts/visual-baseline.mjs            # compare against baseline
//   ... node scripts/visual-baseline.mjs --strict-styles --only=pwa-light
//
// Two checks per screenshot: pixels, and the computed style of every element
// (keyed by DOM position, not class name). `--strict-styles` makes a style
// difference fatal; it is how a class-for-class migration proves it changed nothing.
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
  { name: "library-list", path: "/bookmarks", pwaPath: "/bookmarks?all=1", layout: "list" },
  { name: "library-card", path: "/bookmarks", pwaPath: "/bookmarks?all=1", layout: "card" },
  { name: "library-grid", path: "/bookmarks", pwaPath: "/bookmarks?all=1", layout: "grid" },
  // Phone only: the folder list Library opens on, a folder, and the Detail screen.
  { name: "library-root", path: "/bookmarks", only: "pwa" },
  { name: "library-folder", path: "/bookmarks?folder=stash", only: "pwa" },
  {
    name: "bookmark-detail",
    path: "/bookmarks?all=1",
    only: "pwa",
    layout: "list",
    setup: async (p) => {
      // The title link; the cover link beside it is hidden from keyboards and screen readers.
      await p.locator('a[href^="/bookmarks/"]:not([aria-hidden])').first().click();
      await p.getByRole("heading", { level: 1 }).first().waitFor();
    },
  },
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
    pwaPath: "/bookmarks?all=1",
    layout: "list",
    setup: async (p) => {
      await p.getByRole("button", { name: /^Actions for / }).first().click();
      await p.getByRole("menu").or(p.getByRole("dialog")).first().waitFor();
    },
  },
  { name: "login", path: "/login", signedOut: true },
  {
    name: "confirm-delete",
    path: "/bookmarks",
    pwaPath: "/bookmarks?all=1",
    layout: "list",
    setup: async (p) => {
      await p.getByRole("button", { name: /^Actions for / }).first().click();
      await p.getByRole("menuitem", { name: "Delete" }).or(p.getByRole("button", { name: "Delete", exact: true })).first().click();
      await p.getByRole("alertdialog").or(p.getByRole("dialog")).last().waitFor();
    },
  },
  {
    name: "pwa-select-mode",
    path: "/bookmarks",
    pwaPath: "/bookmarks?all=1",
    only: "pwa",
    layout: "list",
    setup: async (p) => {
      await p.getByRole("button", { name: "Select", exact: true }).click();
    },
  },
];

/** Computed properties recorded per element (and ::before/::after) for the style diff. */
const STYLE_PROPS = [
  "display", "position", "top", "right", "bottom", "left", "z-index", "float",
  "width", "height", "min-width", "min-height", "max-width", "max-height", "box-sizing",
  "margin-top", "margin-right", "margin-bottom", "margin-left",
  "padding-top", "padding-right", "padding-bottom", "padding-left",
  "border-top-width", "border-right-width", "border-bottom-width", "border-left-width",
  "border-top-style", "border-right-style", "border-bottom-style", "border-left-style",
  "border-top-color", "border-right-color", "border-bottom-color", "border-left-color",
  "border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius",
  "outline-style", "outline-width", "outline-color", "outline-offset",
  "background-color", "background-image", "background-size", "background-position", "background-repeat", "background-clip",
  "box-shadow", "opacity", "visibility", "transform", "transform-origin", "filter", "backdrop-filter",
  "mask-image", "clip-path", "mix-blend-mode", "isolation",
  "color", "font-family", "font-size", "font-weight", "font-style", "line-height", "letter-spacing",
  "font-variant-numeric", "font-feature-settings", "text-align", "text-decoration-line", "text-decoration-color",
  "text-transform", "text-overflow", "white-space", "word-break", "overflow-wrap", "vertical-align",
  "-webkit-line-clamp", "text-underline-offset",
  "overflow-x", "overflow-y", "overscroll-behavior-y", "scrollbar-width", "scrollbar-gutter",
  "flex-direction", "flex-wrap", "flex-grow", "flex-shrink", "flex-basis", "order",
  "align-items", "align-self", "align-content", "justify-content", "justify-items", "justify-self",
  "row-gap", "column-gap", "grid-template-columns", "grid-template-rows", "grid-column-start", "grid-column-end",
  "grid-row-start", "grid-row-end", "grid-auto-flow", "place-items",
  "aspect-ratio", "object-fit", "object-position", "cursor", "pointer-events", "user-select", "touch-action",
  "transition-property", "transition-duration", "transition-timing-function", "transition-delay",
  "animation-name", "animation-duration", "will-change", "content", "list-style-type", "appearance",
  "-webkit-tap-highlight-color", "caret-color", "accent-color", "fill", "stroke", "stroke-width",
  "view-transition-name", "container-type",
];

/**
 * Every element's computed style, keyed by a structural path (tag:nth-child).
 * Class names are left out on purpose: the migration changes them, the result must not.
 */
async function computedStyles(page) {
  return page.evaluate((props) => {
    const out = {};
    const path = (el) => {
      const parts = [];
      for (let node = el; node && node.nodeType === 1 && node !== document.documentElement; node = node.parentElement) {
        const index = node.parentElement ? [...node.parentElement.children].indexOf(node) + 1 : 1;
        parts.unshift(`${node.tagName.toLowerCase()}:${index}`);
      }
      return parts.join(">");
    };
    const read = (el, pseudo) => {
      const cs = getComputedStyle(el, pseudo);
      if (pseudo && (cs.content === "none" || cs.content === "normal")) return null;
      const entry = {};
      for (const prop of props) entry[prop] = cs.getPropertyValue(prop);
      return entry;
    };
    out.html = read(document.documentElement, null);
    for (const el of document.body.querySelectorAll("*")) {
      if (el.closest("svg") && el.tagName.toLowerCase() !== "svg") continue;
      const key = path(el);
      out[key] = read(el, null);
      for (const pseudo of ["::before", "::after"]) {
        const value = read(el, pseudo);
        if (value) out[`${key}${pseudo}`] = value;
      }
    }
    out.body = read(document.body, null);
    return out;
  }, STYLE_PROPS);
}

/**
 * Rewrites equivalent computed values to one spelling, so only rendered changes
 * count: Tailwind composes box-shadow from five layers (unused ones are a
 * transparent zero shadow), and background position, size and repeat do nothing
 * without a background image.
 */
function normalise(entry) {
  const out = { ...entry };
  const shadow = (out["box-shadow"] ?? "")
    .split(/,(?![^(]*\))/)
    .map((part) => part.trim())
    .filter((part) => part && part !== "none" && !/^rgba\(0, 0, 0, 0\) 0px 0px 0px 0px$/.test(part));
  out["box-shadow"] = shadow.length ? shadow.join(", ") : "none";
  if (out["background-image"] === "none") {
    delete out["background-position"];
    delete out["background-size"];
    delete out["background-repeat"];
  }
  return out;
}

function diffStyles(before, after) {
  const diffs = [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of keys) {
    let a = before[key];
    let b = after[key];
    if (!a || !b) {
      diffs.push(`${key}: ${a ? "removed" : "added"}`);
      continue;
    }
    const animated = a["animation-name"] !== "none" || b["animation-name"] !== "none";
    a = normalise(a);
    b = normalise(b);
    for (const prop of Object.keys(a)) {
      if (a[prop] === b[prop]) continue;
      // Motion is timing-dependent (a pill enables its transition after the first
      // measure; scroll-driven titles start mid-timeline) and is replaced on purpose
      // by the motion library, so it is not part of the at-rest comparison.
      if (prop.startsWith("transition-")) continue;
      // The same holds for which keyframes an animated element runs: an entrance
      // replaced by `motion` leaves no CSS animation behind at rest.
      if (animated && (prop === "transform" || prop === "opacity")) continue;
      if (animated && (prop === "animation-name" || prop === "animation-duration")) continue;
      diffs.push(`${key} ${prop}: ${a[prop]} -> ${b[prop]}`);
    }
  }
  return diffs;
}

async function setLayout(page, layout) {
  await page.addInitScript((value) => localStorage.setItem("as:bookmark-layout", value), layout);
}

async function signIn(page) {
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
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
/** Shots whose computed styles changed. Reported; fatal with --strict-styles. */
const styleFailures = [];
const strictStyles = process.argv.includes("--strict-styles");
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
        // Screenshots must not catch an animation half way: motion is reduced unless VISUAL_MOTION=play.
        reducedMotion: process.env.VISUAL_MOTION === "play" ? "no-preference" : "reduce",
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
        // A fresh tab per shot: no transition state carries over from the previous route.
        let target = await context.newPage();
        await target.clock.setFixedTime(fixedNow);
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
          await target.close();
          target = await tempContext.newPage();
          await target.clock.setFixedTime(fixedNow);
        }
        if (shot.layout) await setLayout(target, shot.layout);
        await target.goto(`${base}${(mode === "pwa" && shot.pwaPath) || shot.path}`);
        await settle(target);
        if (shot.setup) {
          await shot.setup(target);
          await settle(target);
        }
        const png = await target.screenshot({ fullPage: false, animations: "disabled", caret: "hide" });
        const styles = await computedStyles(target);
        if (tempContext) await tempContext.close();
        else await target.close();
        checked += 1;

        const file = join(baselineDir, `${name}.png`);
        const stylesFile = join(baselineDir, `${name}.styles.json`);
        if (update) {
          writeFileSync(file, png);
          writeFileSync(stylesFile, JSON.stringify(styles));
          console.log(`saved ${name}`);
          continue;
        }
        let styleDiffs = [];
        if (existsSync(stylesFile)) {
          styleDiffs = diffStyles(JSON.parse(readFileSync(stylesFile, "utf8")), styles);
          if (styleDiffs.length) {
            styleFailures.push(name);
            writeFileSync(join(outDir, `${name}.styles.txt`), styleDiffs.join("\n"));
          }
        }
        const styleNote = styleDiffs.length ? ` [${styleDiffs.length} style diffs]` : "";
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
            `FAIL ${name} ${result.changed < 0 ? result.size : `${result.changed} px (${(ratio * 100).toFixed(3)}%)`}${styleNote}`,
          );
        } else if (styleDiffs.length) {
          console.log(`STYLE ${name}${styleNote}`);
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
  console.log(`${checked - styleFailures.length}/${checked} identical computed styles`);
  if (failures.length || styleFailures.length) console.log(`Diffs in ${outDir}`);
  if (failures.length || (strictStyles && styleFailures.length)) process.exit(1);
}
