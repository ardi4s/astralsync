// Phone top-edge and scrollbar check (tailwind-migration task 12). Read-only.
//
//   ASTRALSYNC_URL=... ASTRALSYNC_OWNER_EMAIL=... ASTRALSYNC_OWNER_PASSWORD=... \
//     node scripts/pwa-top-check.mjs before|after
//
// For / , /bookmarks, /history and /settings, in light and dark, at 390x844
// (DPR 3, touch): a screenshot at scroll 0 and at 400px, saved to
// docs/screenshots/dev/pwa-top/<label>-<theme>-<route>-<0|400>.png (git-ignored).
// Measures
//  (a) scrollbar: scrollWidth vs clientWidth, innerWidth - clientWidth (width a
//      scrollbar takes) and computed scrollbar-width / scrollbar-gutter of <html>;
//  (b) "patahan": in the scrolled screenshot, the largest luminance change between
//      pixel rows 8 css px apart (row = mean over the left 12px strip, the page gutter,
//      where only the backdrop and the bar layer are, never cards or text) from
//      the top of the screen to 32px below the navigation bar. A hard edge or a short fade scores high.
// Limits: display-mode: standalone and env(safe-area-inset-top) cannot be
// emulated in Playwright (the inset is 0), so the status-bar strip itself is
// verified by reading the code, and the band measured here is the navigation bar.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const label = process.argv[2];
if (!["before", "after"].includes(label)) throw new Error("Usage: node scripts/pwa-top-check.mjs before|after");
const base = process.env.ASTRALSYNC_URL ?? "http://localhost:8080";
const email = process.env.ASTRALSYNC_OWNER_EMAIL;
const password = process.env.ASTRALSYNC_OWNER_PASSWORD;
if (!email || !password) throw new Error("Set ASTRALSYNC_OWNER_EMAIL and ASTRALSYNC_OWNER_PASSWORD.");

const outDir = new URL("../docs/screenshots/dev/pwa-top/", import.meta.url).pathname;
mkdirSync(outDir, { recursive: true });
const routes = [["/", "overview"], ["/bookmarks", "bookmarks"], ["/history", "history"], ["/settings", "settings"]];
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined });
const results = [];

for (const scheme of ["light", "dark"]) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
    colorScheme: scheme,
  });
  const page = await context.newPage();
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  const measure = await context.newPage(); // blank page used to decode PNGs

  for (const [route, name] of routes) {
    await page.goto(`${base}${route}`);
    await page.waitForSelector("[data-navbar]");
    await page.waitForTimeout(1500); // covers and the backdrop settle
    for (const y of [0, 400]) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(500);
      const file = `${outDir}${label}-${scheme}-${name}-${y}.png`;
      const png = await page.screenshot({ path: file });
      const info = await page.evaluate(() => {
        const root = document.documentElement;
        const styles = getComputedStyle(root);
        const bar = document.querySelector("[data-navbar]");
        return {
          scrollWidth: root.scrollWidth,
          clientWidth: root.clientWidth,
          scrollbarTakes: window.innerWidth - root.clientWidth,
          scrollbarWidth: styles.scrollbarWidth,
          scrollbarGutter: styles.scrollbarGutter,
          scrollY: Math.round(window.scrollY),
          navBottom: bar ? Math.round(bar.getBoundingClientRect().bottom) : 0,
        };
      });
      let jump = null;
      if (y === 400) {
        const band = Math.min(140, info.navBottom + 32);
        jump = await measure.evaluate(
          async ({ b64, band }) => {
            const image = new Image();
            image.src = `data:image/png;base64,${b64}`;
            await image.decode();
            const scale = image.width / 390;
            const canvas = document.createElement("canvas");
            canvas.width = image.width;
            canvas.height = Math.ceil(band * scale);
            const context2d = canvas.getContext("2d");
            context2d.drawImage(image, 0, 0);
            const data = context2d.getImageData(0, 0, canvas.width, canvas.height).data;
            const rows = [];
            for (let row = 0; row < canvas.height; row += 1) {
              let sum = 0;
              const strip = Math.round(12 * scale);
              for (let x = 0; x < strip; x += 1) {
                const i = (row * canvas.width + x) * 4;
                sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
              }
              rows.push(sum / Math.round(12 * scale));
            }
            let max = 0;
            let at = 0;
            // Luminance change over 8 css px: a 16px fade scores high, a 44px fade low.
            const window = Math.round(8 * scale);
            for (let row = window; row < rows.length; row += 1) {
              const diff = Math.abs(rows[row] - rows[row - window]);
              if (diff > max) { max = diff; at = row; }
            }
            return { max: Number(max.toFixed(2)), atCssPx: Number((at / scale).toFixed(1)) };
          },
          { b64: png.toString("base64"), band },
        );
      }
      results.push({ scheme, route, scroll: y, ...info, patahan: jump?.max ?? null, patahanAtCssPx: jump?.atCssPx ?? null });
    }
  }
  await context.close();
}
await browser.close();

console.log("scheme route          y    scrollW clientW sbTakes sbWidth gutter  navBottom patahan(at px)");
for (const r of results) {
  console.log(
    `${r.scheme.padEnd(6)} ${r.route.padEnd(12)} ${String(r.scroll).padStart(4)} ${String(r.scrollWidth).padStart(7)} ${String(r.clientWidth).padStart(7)} ${String(r.scrollbarTakes).padStart(7)} ${r.scrollbarWidth.padEnd(7)} ${r.scrollbarGutter.padEnd(7)} ${String(r.navBottom).padStart(9)} ${r.patahan ?? "-"}${r.patahan != null ? ` (${r.patahanAtCssPx})` : ""}`,
  );
}
writeFileSync(`${outDir}${label}-metrics.json`, JSON.stringify(results, null, 2));
const overflow = results.filter((r) => r.scrollWidth > r.clientWidth);
console.log(overflow.length ? `HORIZONTAL OVERFLOW in ${overflow.length} cases` : "no horizontal overflow");
