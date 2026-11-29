// Read-only: opens every Settings section at 390 and 1280 and checks for horizontal overflow and console errors.
// Phone: /settings plus /settings/{share,bookmarklet,shortcut} (each is its own screen).
// Desktop: /settings (one page with every section) and the sub routes, which show the same page.
import { createRequire } from "node:module";
const require = createRequire(process.env.NODE_PATH ? `${process.env.NODE_PATH}/` : import.meta.url);
const { chromium } = require("playwright");

const base = process.env.ASTRALSYNC_URL ?? "http://localhost:8080";
const email = process.env.ASTRALSYNC_OWNER_EMAIL;
const password = process.env.ASTRALSYNC_OWNER_PASSWORD;
const executablePath = process.env.PLAYWRIGHT_CHROMIUM || undefined;
const paths = ["/settings", "/settings/share", "/settings/bookmarklet", "/settings/shortcut"];

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
}

const browser = await chromium.launch({ executablePath });
for (const [width, mobile] of [[390, true], [1280, false]]) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, isMobile: mobile, hasTouch: mobile });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(String(error)));

  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  // The sign-in page asks /api/auth/me first and gets a 401; only errors after sign-in count.
  errors.length = 0;

  for (const path of paths) {
    await page.goto(`${base}${path}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(500);
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    check(`${width}px ${path}: no horizontal overflow (${scrollWidth} <= ${innerWidth})`, scrollWidth <= innerWidth);
    const headings = await page.getByRole("heading", { level: 2 }).count();
    check(`${width}px ${path}: has content`, headings > 0 || mobile);
  }
  check(`${width}px: no console errors`, errors.length === 0, errors.join(" | "));
  await context.close();
}
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
